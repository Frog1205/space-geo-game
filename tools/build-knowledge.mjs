// 由游戏数据生成小星知识库：每条事实带来源、审核状态、风险等级
// 用法：node tools/build-knowledge.mjs
import { writeFileSync, readFileSync, existsSync } from 'fs';
import { pathToFileURL } from 'url';
import { createHash } from 'crypto';
import { CITIES } from '../data/cities.js';
import { LANDFORMS, LANDFORM_TYPES } from '../data/landforms.js';
import { CONTINENTS, OCEANS } from '../data/world.js';
import { MOON, MOON_BODY, MOON_TYPES } from '../data/moon.js';
import { MARS, MARS_BODY, MARS_TYPES, MARS_COMPARE, compareNote } from '../data/mars.js';
import { GALAXY, GALAXY_BODY } from '../data/galaxy.js';

const SRC_TEXTBOOK = '中国中小学地理教材常用数据（待逐条补充出处）';
const SRC_PUBLIC = '公开资料整理（待逐条补充出处）';
const facts = [];
let n = 0;
// 风险分级：含数字 / "之最" / 有争议说法 → 高风险，需专家优先审核
function risk(text) {
  if (/另一说|一说|争议/.test(text)) return 'high';
  if (/\d/.test(text) || /最|第一|第二|第三|唯一/.test(text)) return 'high';
  return 'medium';
}
function add(entity, topic, text, { source = SRC_PUBLIC, fiction = false } = {}) {
  text = text.trim();
  if (!text) return;
  facts.push({
    id: 'f' + String(++n).padStart(4, '0'),
    entity: entity.id, name: entity.name, kind: entity.kind, topic, text,
    source: fiction ? '游戏原创（虚构剧情）' : source,
    status: fiction ? 'fiction' : 'ai-draft',   // ai-draft → ai-checked → expert-verified
    risk: fiction ? 'none' : risk(text),
  });
}
const sentences = (s) => s.split(/(?<=。)/).map(x => x.trim()).filter(Boolean);
const ll = (lat, lon) => `${lat >= 0 ? '北纬' : '南纬'}${Math.abs(lat).toFixed(1)}度、${lon >= 0 ? '东经' : '西经'}${Math.abs(lon).toFixed(1)}度`;

for (const [k, c] of Object.entries(CONTINENTS)) {
  const e = { id: 'cont-' + k, name: c.name, kind: 'continent' };
  add(e, '概况', `${c.name}（${c.en}）是七大洲之一。${c.short}`, { source: SRC_TEXTBOOK });
  for (const [a, b] of c.stats) add(e, a, `${c.name}的${a}：${b}。`, { source: SRC_TEXTBOOK });
  sentences(c.detail).forEach(s => add(e, '详解', `${c.name}：${s}`, { source: SRC_TEXTBOOK }));
}
for (const [k, o] of Object.entries(OCEANS)) {
  const e = { id: 'ocean-' + k, name: o.name, kind: 'ocean' };
  add(e, '概况', `${o.name}（${o.en}）：${o.short}`, { source: SRC_TEXTBOOK });
  for (const [a, b] of o.stats) add(e, a, `${o.name}的${a}：${b}。`, { source: SRC_TEXTBOOK });
  sentences(o.detail).forEach(s => add(e, '详解', `${o.name}：${s}`, { source: SRC_TEXTBOOK }));
}
for (const l of LANDFORMS) {
  const e = { id: l.id, name: l.name, kind: 'landform' };
  const t = LANDFORM_TYPES[l.type].label, cont = CONTINENTS[l.cont].name;
  add(e, '位置', `${l.name}是一处${t}地貌，位于${cont}，大约在${ll(l.lat, l.lon)}。`);
  add(e, '关键数据', `${l.name}的关键数据：${l.stat}。`, { source: SRC_TEXTBOOK });
  add(e, '简介', `${l.name}：${l.short}`);
  sentences(l.detail).forEach(s => add(e, '详解', `${l.name}：${s}`));
}
for (const c of CITIES) {
  const e = { id: c.id, name: c.name, kind: 'city' };
  const cont = CONTINENTS[c.cont].name;
  add(e, '位置', `${c.name}（${c.en}）位于${cont}，大约在${ll(c.lat, c.lon)}。`);
  add(e, '人口', `${c.name}都市区人口约${c.pop}万（不同统计口径差异较大，为近似值）。`);
  add(e, '地理', `${c.name}：${c.geo}`);
  add(e, '城市故事', `${c.name}的游戏城市故事（虚构）：${c.story}`, { fiction: true });
}
// 月球 Lite：追加在末尾，保证已有事实 id 不变
{
  const e = { id: 'moon-body', name: '月球', kind: 'moon' };
  add(e, '概况', '月球是地球唯一的天然卫星。', { source: SRC_TEXTBOOK });
  for (const [a, b] of MOON_BODY) add(e, a, `月球的${a}：${b}。`, { source: SRC_TEXTBOOK });
}
for (const m of MOON) {
  const e = { id: m.id, name: m.name, kind: 'moon' };
  add(e, '位置', `${m.name}是月球上的一处${MOON_TYPES[m.type].label}，大约在月面${m.lat >= 0 ? '北纬' : '南纬'}${Math.abs(m.lat).toFixed(1)}度、${m.lon >= 0 ? '东经' : '西经'}${Math.abs(m.lon).toFixed(1)}度。`);
  add(e, '关键数据', `${m.name}的关键数据：${m.stat}。`, { source: SRC_TEXTBOOK });
  add(e, '简介', `${m.name}：${m.short}`);
  sentences(m.detail).forEach(s => add(e, '详解', `${m.name}：${s}`));
}
// 火星 Lite：同样追加在末尾（在月球之后）
{
  const e = { id: 'mars-body', name: '火星', kind: 'mars' };
  add(e, '概况', '火星是太阳系里离太阳第四近的行星，因为表面是红色的，也叫"红色星球"。', { source: SRC_TEXTBOOK });
  for (const [a, b] of MARS_BODY) add(e, a, `火星的${a}：${b}。`, { source: SRC_TEXTBOOK });
}
for (const m of MARS) {
  const e = { id: m.id, name: m.name, kind: 'mars' };
  add(e, '位置', `${m.name}是火星上的一处${MARS_TYPES[m.type].label}，大约在火星面${m.lat >= 0 ? '北纬' : '南纬'}${Math.abs(m.lat).toFixed(1)}度、${m.lon >= 0 ? '东经' : '西经'}${Math.abs(m.lon).toFixed(1)}度。`);
  add(e, '关键数据', `${m.name}的关键数据：${m.stat}。`, { source: SRC_TEXTBOOK });
  add(e, '简介', `${m.name}：${m.short}`);
  sentences(m.detail).forEach(s => add(e, '详解', `${m.name}：${s}`));
}
// 银河系 Lite：追加在火星之后
{
  const e = { id: 'gal-body', name: '银河系', kind: 'galaxy' };
  add(e, '概况', '银河系是我们的太阳系所在的星系，夜空中的银河就是从里面看到的银河系的盘面。', { source: SRC_TEXTBOOK });
  for (const [a, b] of GALAXY_BODY) add(e, a, `银河系的${a}：${b}。`, { source: SRC_TEXTBOOK });
}
for (const g of GALAXY) {
  const e = { id: g.id, name: g.name, kind: 'galaxy' };
  add(e, '关键数据', `${g.name}的关键数据：${g.stat}。`, { source: SRC_TEXTBOOK });
  add(e, '简介', `${g.name}：${g.short}`);
  sentences(g.detail).forEach(x => add(e, '详解', `${g.name}：${x}`));
}
// 通用地理 / 天文知识点（D4）：追加在银河系之后；由 tools/build-general-facts.mjs 生成，AI 起草 + AI 核对，状态 ai-draft
// 前 BASE_TOPICS 个主题是 D4 的原始 48 个；之后用 --append 追加的主题（C5 起）放在「火星对比事实」之后，这样已发布的事实 id 都不变
const BASE_TOPICS = 48;
const generalTopics = existsSync(new URL('../data/general-facts.json', import.meta.url)) ? JSON.parse(readFileSync(new URL('../data/general-facts.json', import.meta.url), 'utf8')).topics : [];
const addGeneral = (from, to) => generalTopics.forEach((t, i) => {
  if (i < from || i >= to) return;
  const e = { id: 'gen-' + i, name: t.name, kind: 'general' };
  for (const f of t.facts) add(e, '知识点', f.text, { source: '通用科普知识（AI 起草 + AI 核对，待专家审核）' });
});
addGeneral(0, BASE_TOPICS);
// 火星与地球对比（C4）：追加在通用知识点之后；数值来自两个已有的「关键数据」事实，倍数由脚本计算，不手写
for (const c of Object.values(MARS_COMPARE)) {
  const e = { id: c.a.entity, name: c.a.label, kind: 'mars' };
  add(e, '地球对比', `${c.title.replace('？', '')}：${c.a.label}（火星）${c.a.value}，${c.b.label}（地球）${c.b.value}。${compareNote(c)}`, { source: '由两个已有「关键数据」事实的数值直接计算（倍数四舍五入到 1 位小数）；原始数值待专家审核' });
}
// C5 起追加的通用主题（gen-48 及以后）
addGeneral(BASE_TOPICS, Infinity);
// 事实溯源（E1）判为 mismatch / unverified 的条目标上 dispute，小星引用时要提示"不同资料说法不完全一样"
const srcFile = new URL('../data/sources.json', import.meta.url);
if (existsSync(srcFile)) {
  const verdict = new Map(JSON.parse(readFileSync(srcFile, 'utf8')).facts.map(x => [x.factId, x.verdict]));
  for (const f of facts) if (['mismatch', 'unverified'].includes(verdict.get(f.id))) f.dispute = verdict.get(f.id);
}
// 专家审核（Q49）：data/reviews.json 键为知识条目 id，值 {verdict, note, reviewer, date}
// 通过 → expert-verified；有误 / 存疑 → expert-flagged（带 note）；条目内容不变。环境变量仅供 check-review 使用
const reviewFile = process.env.REVIEWS_FILE ? pathToFileURL(process.env.REVIEWS_FILE) : new URL('../data/reviews.json', import.meta.url);
const outFile = process.env.KNOWLEDGE_OUT ? pathToFileURL(process.env.KNOWLEDGE_OUT) : new URL('../data/knowledge.json', import.meta.url);
const VERDICTS = { pass: 'expert-verified', wrong: 'expert-flagged', doubt: 'expert-flagged' };
const reviews = existsSync(reviewFile) ? JSON.parse(readFileSync(reviewFile, 'utf8')) : {};
const ids = new Set(facts.map(f => f.id));
for (const id of Object.keys(reviews)) {
  if (!ids.has(id)) console.warn('警告：reviews.json 里的 id 不存在于知识库：' + id);
  else if (!VERDICTS[reviews[id]?.verdict]) console.warn('警告：未知 verdict：' + id + ' ' + reviews[id]?.verdict);
}
for (const f of facts) {
  const r = reviews[f.id];
  if (!r || typeof r !== 'object' || f.status === 'fiction' || !VERDICTS[r.verdict]) continue;
  f.status = VERDICTS[r.verdict];
  if (f.status === 'expert-flagged') f.note = r.note || '';
}
// 审核待修清单（Q52）：expert-flagged 条目 → 对应数据文件与字段，输出 docs/审核待修.md；没有时写"暂无"
const FILES = { continent: 'data/world.js', ocean: 'data/world.js', landform: 'data/landforms.js', city: 'data/cities.js', moon: 'data/moon.js', mars: 'data/mars.js', galaxy: 'data/galaxy.js', general: 'data/general-facts.json' };
function locate(f) {
  const file = FILES[f.kind] || '（未知）';
  const t = f.topic;
  let field;
  if (f.kind === 'continent' || f.kind === 'ocean') field = t === '概况' ? 'short' : t === '详解' ? 'detail' : `stats["${t}"]`;
  else if (f.kind === 'city') field = { 位置: 'lat / lon / cont / en', 人口: 'pop', 地理: 'geo', 城市故事: 'story' }[t] || t;
  else if (f.kind === 'general') field = `topics[${f.entity.slice(4)}].facts（${f.name}）`;
  else if (f.entity.endsWith('-body')) field = t === '概况' ? '（概况句写在 tools/build-knowledge.mjs）' : `${f.kind.toUpperCase()}_BODY["${t}"]`;
  else if (t === '地球对比') field = 'MARS_COMPARE（data/mars.js）';
  else field = { 位置: 'lat / lon / type', 关键数据: 'stat', 简介: 'short', 详解: 'detail' }[t] || t;
  return { file, field };
}
const repairFile = process.env.REPAIR_OUT ? pathToFileURL(process.env.REPAIR_OUT) : new URL('../docs/审核待修.md', import.meta.url);
{
  const flagged = facts.filter(f => f.status === 'expert-flagged');
  const VL = { wrong: '有误', doubt: '存疑' };
  let md = '# 审核待修清单\n\n> 由 `node tools/build-knowledge.mjs` 自动生成，不要手改。专家标为"有误 / 存疑"的条目会列在这里；数据改好后在审核工作台重新标"通过"，条目即自动消失。\n\n';
  if (!flagged.length) md += '暂无。\n';
  else {
    md += `共 ${flagged.length} 条。\n\n| id | 名称 | 原文 | 审核意见 | 审核人 | 日期 | 数据文件 | 字段 |\n|---|---|---|---|---|---|---|---|\n`;
    const cell = (x) => String(x ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ');
    for (const f of flagged) {
      const r = reviews[f.id], { file, field } = locate(f);
      md += `| ${f.id} | ${cell(f.name)} | ${cell(f.text)} | ${cell(VL[r.verdict])}：${cell(r.note)} | ${cell(r.reviewer)} | ${cell(r.date)} | \`${file}\` | ${cell(field)} |\n`;
    }
  }
  writeFileSync(repairFile, md);
}
const stat = facts.reduce((m, f) => (m[f.risk] = (m[f.risk] || 0) + 1, m), {});
writeFileSync(outFile, JSON.stringify({ version: 1, generated: createHash('sha256').update(JSON.stringify(facts)).digest('hex').slice(0, 10), facts }, null, 0)); // 内容哈希：内容不变则文件不变
const high = facts.filter(f => f.risk === 'high');
const done = high.filter(f => f.status === 'expert-verified').length;
console.log('facts', facts.length, stat);
console.log(`已审核高风险事实 ${done} / ${high.length}（有误或存疑 ${facts.filter(f => f.status === 'expert-flagged').length} 条）`);
