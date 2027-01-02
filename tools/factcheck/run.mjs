// 高风险事实溯源：对照 Wikidata（带引用的结构化数据）和 GeoNames 核对知识库高风险事实
// 用法（云端需走代理）：NODE_USE_ENV_PROXY=1 node tools/factcheck/run.mjs
// 输出：data/sources.json（逐条证据与判定）、docs/事实溯源报告.md
// 只做标注，不修改 data/knowledge.json
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';
import { NUMERIC, LANDFORM_WD } from './specs.mjs';
import { CITIES } from '../../data/cities.js';
import { LANDFORMS } from '../../data/landforms.js';

const ROOT = new URL('../../', import.meta.url);
const CACHE = new URL('./.cache/', import.meta.url);
mkdirSync(CACHE, { recursive: true });
const UA = 'xingtu-factcheck/0.1 (educational geography game; fact verification)';
const TODAY = new Date().toISOString().slice(0, 10);
const kb = JSON.parse(readFileSync(new URL('data/knowledge.json', ROOT)));
const high = kb.facts.filter(f => f.risk === 'high');

// ---------- Wikidata ----------
async function sparql(query) {
  for (let i = 0; i < 4; i++) {
    const res = await fetch('https://query.wikidata.org/sparql', {
      method: 'POST', body: new URLSearchParams({ query, format: 'json' }),
      headers: { 'User-Agent': UA, Accept: 'application/sparql-results+json', 'Content-Type': 'application/x-www-form-urlencoded' },
    });
    if (res.ok) return (await res.json()).results.bindings;
    await new Promise(r => setTimeout(r, 2000 * (i + 1)));
  }
  throw new Error('SPARQL 请求失败');
}
const lit = (s) => JSON.stringify(s) + '@en';

// 英文标签 → 候选 QID 列表（按站点链接数从多到少，最多 4 个）
async function resolveLabels(labels) {
  const rows = await sparql(`SELECT ?label ?item ?sl WHERE { VALUES ?label { ${labels.map(lit).join(' ')} } ?item rdfs:label ?label ; wikibase:sitelinks ?sl . }`);
  const cands = {};
  for (const r of rows) (cands[r.label.value] ||= []).push({ qid: r.item.value.split('/').pop(), sl: +r.sl.value });
  return Object.fromEntries(Object.entries(cands).map(([l, v]) => [l, v]));
}
const asList = (w) => Array.isArray(w) ? w : [w];
// 合并所有备选名称的候选，按站点链接数统一排序；排除没有任何站点链接、或不足最热门条目 25% 的冷门同名条目（船只、建筑、小地名等）
const candidatesOf = (w, map) => {
  const all = asList(w).flatMap(l => map[l] || []).sort((a, b) => b.sl - a.sl);
  const max = all[0]?.sl || 0;
  return [...new Set(all.filter(x => x.sl > 0 && x.sl >= max * 0.25).slice(0, 4).map(x => x.qid))];
};

const UNIT = { Q11573: 1, Q828224: 1000, Q174728: 0.01, Q3710: 0.3048, Q253276: 1609.344, Q25343: 1, Q712226: 1e6, Q232291: 2589988.11, Q35852: 1e4, Q81292: 1e4 };
// 取某属性的全部数值（换算为国际单位）及其引用
async function quantities(qids, prop) {
  const rows = await sparql(`SELECT ?item ?amt ?unit ?rank ?url ?statedLabel WHERE {
    VALUES ?item { ${qids.map(q => 'wd:' + q).join(' ')} }
    ?item p:${prop} ?st . ?st psv:${prop} ?v ; wikibase:rank ?rank . ?v wikibase:quantityAmount ?amt ; wikibase:quantityUnit ?unit .
    OPTIONAL { ?st prov:wasDerivedFrom ?ref . OPTIONAL { ?ref pr:P854 ?url } OPTIONAL { ?ref pr:P248 ?stated . ?stated rdfs:label ?statedLabel FILTER(lang(?statedLabel) = "en") } }
  }`);
  const out = {};
  for (const r of rows) {
    const q = r.item.value.split('/').pop(), unit = r.unit.value.split('/').pop();
    const factor = UNIT[unit];
    if (factor === undefined) continue;
    const value = +r.amt.value * factor;
    const list = out[q] ||= [];
    let e = list.find(x => Math.abs(x.value - value) < 1e-6);
    if (!e) list.push(e = { value, rank: r.rank.value.split('#').pop(), refs: [] });
    const ref = r.url?.value || r.statedLabel?.value;
    if (ref && !e.refs.includes(ref)) e.refs.push(ref);
  }
  return out;
}
async function coords(qids) {
  const rows = await sparql(`SELECT ?item ?c WHERE { VALUES ?item { ${qids.map(q => 'wd:' + q).join(' ')} } ?item wdt:P625 ?c . }`);
  const out = {};
  for (const r of rows) {
    const m = r.c.value.match(/Point\(([-\d.]+) ([-\d.]+)\)/);
    if (m) (out[r.item.value.split('/').pop()] ||= []).push({ lon: +m[1], lat: +m[2] });
  }
  return out;
}

// ---------- GeoNames ----------
async function geonamesCities() {
  const file = new URL('cities15000.txt', CACHE);
  if (!existsSync(file)) {
    const res = await fetch('https://download.geonames.org/export/dump/cities15000.zip', { headers: { 'User-Agent': UA } });
    if (!res.ok) throw new Error('GeoNames 下载失败 ' + res.status);
    const zip = Buffer.from(await res.arrayBuffer());
    // 读取中央目录，解出唯一的 cities15000.txt
    const eocd = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
    const cdOffset = zip.readUInt32LE(eocd + 16);
    const csize = zip.readUInt32LE(cdOffset + 20), lho = zip.readUInt32LE(cdOffset + 42);
    const start = lho + 30 + zip.readUInt16LE(lho + 26) + zip.readUInt16LE(lho + 28);
    writeFileSync(file, inflateRawSync(zip.subarray(start, start + csize)));
  }
  return readFileSync(file, 'utf8').split('\n').filter(Boolean).map(l => {
    const c = l.split('\t');
    return { id: c[0], name: c[1], ascii: c[2], alt: c[3], lat: +c[4], lon: +c[5], fcode: c[7], cc: c[8], pop: +c[14] };
  });
}

// ---------- 工具 ----------
function distKm(a, b) {
  const R = 6371, rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad, dLon = (b.lon - a.lon) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
function within(v, ours, tol) {
  if (tol.min !== undefined) return v >= tol.min && v <= tol.max;
  if (tol.abs !== undefined) return Math.abs(v - ours) <= tol.abs;
  return Math.abs(v - ours) <= Math.abs(ours) * tol.rel;
}
const fmt = (v, prop) => prop === 'P2046' ? `${(v / 1e6).toLocaleString('en-US', { maximumFractionDigits: 0 })} km²`
  : (prop === 'P2043' && Math.abs(v) >= 10000) ? `${(v / 1000).toLocaleString('en-US', { maximumFractionDigits: 1 })} km` : `${+v.toFixed(2)} m`;
const factsOf = (entity, match) => high.filter(f => f.entity === entity && (!match || f.text.includes(match)));

// 不能自动核对的事实：按内容给出建议的一手来源
function suggestSource(f) {
  if (f.kind === 'city' && f.topic === '人口') return '联合国《世界城市化展望》都市区人口表（population.un.org/wup），或各国统计局都市区数据';
  if (/教材|课程/.test(f.source)) return '《义务教育地理课程标准（2022年版）》及现行教材（人教版 / 湘教版）对应章节';
  if (/海沟|潜水器|奋斗者/.test(f.text)) return '中国科学院深海科学与工程研究所 / 新华社 2020 年报道';
  if (/珠峰|中尼/.test(f.text)) return '自然资源部 2020 年 12 月 8 日珠峰高程公告';
  if (/世界文化遗产|世界自然遗产|遗产/.test(f.text)) return '联合国教科文组织世界遗产名录（whc.unesco.org）';
  if (/年前|万年|亿年|年历史/.test(f.text)) return '同行评审文献或国家地质调查机构（如 USGS）资料';
  if (/人口|定居/.test(f.text)) return '联合国人口司或各国统计局最新数据';
  if (/温度|气温|°C/.test(f.text)) return '世界气象组织（WMO）极端天气记录档案';
  return '权威百科（中国大百科全书）或该地物主管机构 / 国家公园官网';
}

// ---------- 主流程 ----------
const results = new Map(high.map(f => [f.id, { factId: f.id, entity: f.entity, name: f.name, kind: f.kind, topic: f.topic, text: f.text, checks: [] }]));
const addCheck = (f, c) => results.get(f.id).checks.push(c);

console.log('解析 Wikidata 条目…');
const labels = [...new Set([...NUMERIC.flatMap(s => asList(s.wd)), ...LANDFORM_WD.flatMap(x => asList(x[0]))])];
const qid = await resolveLabels(labels);
const missing = labels.filter(l => !qid[l]?.length);
if (missing.length) console.log('未找到的 Wikidata 条目：', missing.join('、'));

console.log('核对数值…');
const byProp = {};
for (const s of NUMERIC) for (const q of candidatesOf(s.wd, qid)) {
  (byProp[s.prop] ||= new Set()).add(q);
  if (s.prop === 'P4511') (byProp.P2044 ||= new Set()).add(q); // 深度缺失时用负海拔核对
}
const qty = {};
for (const [prop, set] of Object.entries(byProp)) qty[prop] = await quantities([...set], prop);
let unlinked = 0;
for (const s of NUMERIC) {
  const facts = factsOf(s.entity, s.match);
  if (!facts.length) { unlinked++; console.log('  规格未匹配到事实：', s.claim, s.match); continue; }
  // 在候选条目中取第一个有该属性数值的；深度属性缺失时，用负海拔的绝对值代替
  const cands = candidatesOf(s.wd, qid);
  let q = cands.find(c => qty[s.prop]?.[c]?.length) || null, vals = q ? qty[s.prop][q] : [], viaElev = false;
  if (!q && s.prop === 'P4511') {
    q = cands.find(c => (qty.P2044?.[c] || []).some(v => v.value < 0)) || null;
    if (q) { vals = qty.P2044[q].filter(v => v.value < 0).map(v => ({ ...v, value: -v.value })); viaElev = true; }
  }
  if (!q) q = cands[0] || null;
  let verdict, note = '', chosen = null;
  if (!cands.length) { verdict = 'unverified'; note = `Wikidata 未找到条目 "${asList(s.wd).join(' / ')}"`; }
  else if (!vals.length) { verdict = 'unverified'; note = `Wikidata 条目 ${q} 没有该属性（${s.prop}）的数值`; }
  else {
    chosen = vals.filter(v => within(v.value, s.ours, s.tol)).sort((a, b) => Math.abs(a.value - s.ours) - Math.abs(b.value - s.ours))[0];
    if (chosen) verdict = 'verified';
    else { verdict = s.scope ? 'scope' : 'mismatch'; chosen = vals.find(v => v.rank === 'PreferredRank') || vals[0]; note = s.scope || ''; }
  }
  for (const f of facts) addCheck(f, {
    claim: s.claim, ours: fmt(s.ours, s.prop), method: viaElev ? 'wikidata（负海拔换算深度）' : 'wikidata', source: q ? `https://www.wikidata.org/wiki/${q}#${viaElev ? 'P2044' : s.prop}` : null,
    sourceValues: vals.map(v => fmt(v.value, s.prop)), matchedValue: chosen ? fmt(chosen.value, s.prop) : null,
    references: chosen ? chosen.refs.slice(0, 3) : [], verdict, note,
  });
}

console.log('核对地貌坐标…');
const lq = [...new Set(LANDFORM_WD.flatMap(x => candidatesOf(x[0], qid)))];
const lc = await coords(lq);
LANDFORMS.forEach((l, i) => {
  const [label, radius] = LANDFORM_WD[i];
  // 候选条目中取离知识库标注点最近的坐标，避免同名条目（如同名城镇）造成误判
  const opts = candidatesOf(label, qid).flatMap(q => (lc[q] || []).map(p => ({ q, p, d: distKm({ lat: l.lat, lon: l.lon }, p) }))).sort((a, b) => a.d - b.d);
  for (const f of factsOf(l.id).filter(f => f.topic === '位置')) {
    if (!opts.length) { addCheck(f, { claim: '坐标', ours: `${l.lat}, ${l.lon}`, method: 'wikidata', source: null, verdict: 'unverified', note: `Wikidata 未找到 "${asList(label).join(' / ')}" 的坐标` }); continue; }
    const { q, p, d } = opts[0];
    addCheck(f, {
      claim: '坐标', ours: `${l.lat}, ${l.lon}`, method: 'wikidata', source: `https://www.wikidata.org/wiki/${q}#P625`,
      sourceValues: [`${p.lat.toFixed(2)}, ${p.lon.toFixed(2)}`], distanceKm: Math.round(d),
      verdict: d <= radius ? (radius > 100 ? 'approx' : 'verified') : 'mismatch',
      note: radius > 100 ? `大范围或线状地物，允许偏差 ${radius} 公里` : `允许偏差 ${radius} 公里`,
    });
  }
});

console.log('核对城市坐标与人口（GeoNames + Wikidata）…');
const gn = await geonamesCities();
const cityQ = await resolveLabels(CITIES.map(c => c.en));
const cityPop = await quantities([...new Set(CITIES.flatMap(c => candidatesOf(c.en, cityQ)))], 'P1082');
for (const c of CITIES) {
  const nameLc = c.en.toLowerCase();
  const cands = gn.filter(g => g.name.toLowerCase() === nameLc || g.ascii.toLowerCase() === nameLc || g.alt.toLowerCase().split(',').includes(nameLc))
    .map(g => ({ ...g, d: distKm(c, g) })).sort((a, b) => a.d - b.d);
  const g = cands.find(x => x.d < 200) || cands[0];
  for (const f of factsOf(c.id).filter(f => f.topic === '位置')) {
    addCheck(f, g ? {
      claim: '坐标', ours: `${c.lat}, ${c.lon}`, method: 'geonames', source: `https://www.geonames.org/${g.id}`,
      sourceValues: [`${g.lat.toFixed(2)}, ${g.lon.toFixed(2)}`], distanceKm: Math.round(g.d),
      verdict: g.d <= 30 ? 'verified' : g.d <= 80 ? 'approx' : 'mismatch', note: g.d <= 30 ? '' : '与 GeoNames 城市中心点偏差较大',
    } : { claim: '坐标', ours: `${c.lat}, ${c.lon}`, method: 'geonames', verdict: 'unverified', note: 'GeoNames 未找到同名城市' });
  }
  for (const f of factsOf(c.id).filter(f => f.topic === '人口')) {
    const q = candidatesOf(c.en, cityQ).find(x => cityPop[x]?.length) || null, wdv = q ? cityPop[q] : [];
    const wdBest = wdv.length ? Math.max(...wdv.map(v => v.value)) : null;
    const ref = g?.pop || wdBest;
    const ratio = ref ? c.pop * 1e4 / ref : null;
    addCheck(f, {
      claim: '都市区人口', ours: `${c.pop} 万`, method: 'geonames+wikidata', source: q ? `https://www.wikidata.org/wiki/${q}#P1082` : (g ? `https://www.geonames.org/${g.id}` : null),
      sourceValues: [g ? `GeoNames 城区 ${(g.pop / 1e4).toFixed(0)} 万` : null, wdBest ? `Wikidata 最大值 ${(wdBest / 1e4).toFixed(0)} 万` : null].filter(Boolean),
      ratio: ratio ? +ratio.toFixed(2) : null,
      verdict: 'scope',
      note: `口径不同：知识库为都市区估算，GeoNames / Wikidata 多为城区或行政区人口${ratio && (ratio < 0.5 || ratio > 6) ? '；两者差距异常大，需优先人工核对' : ''}。正式数据应取自联合国《世界城市化展望》`,
    });
  }
}

// 其余高风险事实：标为需人工核对，并给出建议来源
for (const r of results.values()) {
  if (!r.checks.length) r.checks.push({ claim: '文字描述（排名、历史事件、成因等）', method: 'manual', verdict: 'manual', note: '无法用结构化数据自动核对', suggestedSource: suggestSource(high.find(f => f.id === r.factId)) });
}
const ORDER = ['mismatch', 'unverified', 'manual', 'scope', 'approx', 'verified'];
for (const r of results.values()) r.verdict = ORDER.find(v => r.checks.some(c => c.verdict === v));

// ---------- 输出 ----------
const list = [...results.values()];
const count = (v) => list.filter(r => r.verdict === v).length;
const summary = Object.fromEntries(ORDER.map(v => [v, count(v)]));
writeFileSync(new URL('data/sources.json', ROOT), JSON.stringify({
  version: 1, generated: TODAY, scope: `knowledge.json 中 risk=high 的 ${high.length} 条事实`,
  method: '数值：Wikidata（属性值 + 引用）；坐标：Wikidata P625 / GeoNames cities15000；人口：GeoNames + Wikidata（口径不同，仅作对照）；其余：人工核对清单',
  verdicts: { verified: '与来源一致（在允许误差内）', approx: '大范围地物，位置大致一致', scope: '与来源不一致，但属于已知的统计口径差异', manual: '需要人工对照一手来源核对', unverified: '自动核对未找到来源数据', mismatch: '与来源不一致，需优先人工复核' },
  summary, facts: list,
}, null, 1));

const label = { mismatch: '❌ 不一致', unverified: '❔ 未找到来源', manual: '📝 需人工核对', scope: '⚖️ 口径差异', approx: '📍 大致一致', verified: '✅ 一致' };
const rows = (v) => list.filter(r => r.verdict === v);
const checkLine = (c) => `${c.claim}：知识库 ${c.ours ?? '—'}；来源 ${c.matchedValue || (c.sourceValues || []).join(' / ') || '—'}${c.distanceKm !== undefined ? `（相距 ${c.distanceKm} 公里）` : ''}${c.ratio ? `（知识库 / 来源 = ${c.ratio}）` : ''}`;
let md = `# 高风险事实溯源报告\n\n> 生成日期：${TODAY} · 范围：知识库中 ${high.length} 条高风险事实 · 生成脚本：\`tools/factcheck/run.mjs\` · 逐条证据：\`data/sources.json\`\n\n`;
md += `## 结论\n\n| 判定 | 条数 | 含义 |\n|---|---|---|\n` + ORDER.map(v => `| ${label[v]} | ${count(v)} | ${({ verified: '与来源一致（在允许误差内）', approx: '大范围地物，位置大致一致', scope: '不一致，但属于已知的统计口径差异', manual: '无法自动核对，需对照一手来源', unverified: '自动核对时来源缺少数据', mismatch: '与来源不一致，需优先人工复核' })[v]} |`).join('\n');
md += `\n\n**重要说明**：Wikidata 与 GeoNames 是带引用的汇编数据，不是一手来源。"一致"只表示与这些数据库相符；所有事实仍需地理老师对照一手来源签字确认。本报告的作用是把证据和差异摆到审核者面前，优先审核"不一致"和"需人工核对"两类。\n\n`;
md += `## ❌ 不一致（${count('mismatch')} 条，优先复核）\n\n` + (rows('mismatch').map(r => `- **${r.name}**（${r.factId}）：${r.text}\n` + r.checks.filter(c => c.verdict === 'mismatch').map(c => `  - ${checkLine(c)}${c.source ? ` · [来源](${c.source})` : ''}${c.references?.length ? ` · 引用：${c.references.join('；')}` : ''}${c.note ? ` · ${c.note}` : ''}`).join('\n')).join('\n') || '无') + '\n\n';
md += `## ❔ 未找到来源数据（${count('unverified')} 条）\n\n` + (rows('unverified').map(r => `- **${r.name}**（${r.factId}）：${r.checks.filter(c => c.verdict === 'unverified').map(c => `${c.claim}：${c.note}`).join('；')}`).join('\n') || '无') + '\n\n';
md += `## ⚖️ 口径差异（${count('scope')} 条）\n\n`;
const scopeNonPop = rows('scope').filter(r => r.topic !== '人口');
md += (scopeNonPop.map(r => `- **${r.name}**（${r.factId}）：` + r.checks.filter(c => c.verdict === 'scope').map(c => `${checkLine(c)} · ${c.note}`).join('；')).join('\n') || '') + '\n';
const pop = rows('scope').filter(r => r.topic === '人口');
const odd = pop.filter(r => r.checks.some(c => c.ratio && (c.ratio < 0.5 || c.ratio > 6)));
md += `\n- **城市人口 ${pop.length} 条**：知识库用的是都市区估算，GeoNames / Wikidata 多为城区或行政区人口，不能直接比较，正式数据需取自联合国《世界城市化展望》。其中 ${odd.length} 条差距异常（知识库 / 来源 < 0.5 或 > 6），建议优先核对：${odd.map(r => r.name).join('、') || '无'}\n\n`;
md += `## 📝 需人工核对（${count('manual')} 条）\n\n按建议来源分组：\n\n`;
const groups = {};
for (const r of rows('manual')) { const s = r.checks[0].suggestedSource; (groups[s] ||= []).push(r); }
for (const [s, rs] of Object.entries(groups).sort((a, b) => b[1].length - a[1].length)) md += `### ${s}（${rs.length} 条）\n\n` + rs.map(r => `- ${r.factId} ${r.text}`).join('\n') + '\n\n';
md += `## 📍 大致一致 / ✅ 一致\n\n共 ${count('approx') + count('verified')} 条，逐条证据见 \`data/sources.json\`。\n`;
writeFileSync(new URL('docs/事实溯源报告.md', ROOT), md);
console.log('完成：', summary, unlinked ? `（${unlinked} 条规格未匹配到事实）` : '');
