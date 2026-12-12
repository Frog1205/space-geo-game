// 批量生成 91 条城市故事线草稿（三步任务链）→ data/quests.json（审核状态 ai-draft）
// 用法：NODE_USE_ENV_PROXY=1 DEEPSEEK_API_KEY=proxy-injected node tools/build-quests.mjs [--limit 10] [--template]
// 路线由脚本按真实距离确定（城市 → 最近的地貌 → 再下一个最近的地貌）；DeepSeek 只负责写"虚构线索"和把事实改写成儿童口吻。
// 校验：所有引用的事实 id 必须存在且属于该步地点；改写后的事实句里出现的数字必须出现在所引用的事实原文里。
import { readFileSync, writeFileSync } from 'node:fs';
import { CITIES } from '../data/cities.js';
import { LANDFORMS } from '../data/landforms.js';

const args = process.argv.slice(2);
const arg = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : (args[i + 1]?.startsWith('--') || args[i + 1] === undefined ? true : args[i + 1]); };
const LIMIT = Number(arg('limit', 0)) || CITIES.length, TEMPLATE = arg('template', false) === true;
const kb = JSON.parse(readFileSync(new URL('../data/knowledge.json', import.meta.url), 'utf8')).facts;
const byId = new Map(kb.map(f => [f.id, f]));
const factsOf = (entity) => kb.filter(f => f.entity === entity && f.status !== 'fiction' && !f.dispute);

const rad = (d) => d * Math.PI / 180;
const dist = (a, b) => { const x = rad(b.lon - a.lon) * Math.cos(rad((a.lat + b.lat) / 2)), y = rad(b.lat - a.lat); return Math.round(Math.hypot(x, y) * 6371); };
const nearest = (from, pool, skip = []) => pool.filter(p => p.id !== from.id && !skip.includes(p.id)).map(p => ({ p, d: dist(from, p) })).sort((a, b) => a.d - b.d)[0];

// 每步可引用的事实（给模型看的候选）
function candidates(entity) {
  const all = factsOf(entity.id);
  const prefer = entity.kind === 'city' ? ['地理', '位置'] : ['简介', '关键数据', '位置'];
  return prefer.map(t => all.find(f => f.topic === t)).filter(Boolean).slice(0, 3);
}
const numbers = (t) => (String(t).match(/\d+(?:\.\d+)?/g) || []);

function route(city) {
  const l1 = nearest(city, LANDFORMS), l2 = nearest(l1.p, LANDFORMS, [l1.p.id]);
  return [{ e: city, d: 0 }, { e: l1.p, d: l1.d }, { e: l2.p, d: l2.d }];
}

const SYSTEM = `你是儿童地理科普游戏《星图旅人》的剧情编剧。请为一条"三步任务链"写文字，面向 9–65 岁玩家，语气轻松有趣。
严格规则：
1. 只输出 JSON，不要多余文字。格式：{"title":"任务名（8字内）","steps":[{"fact_ids":["f0001"],"fact_line":"…","clue":"…"},{…},{…}],"ending":"…"}，steps 必须正好 3 项，对应给定的 3 个地点。
2. fact_line：用一两句话把你引用的事实改写给孩子听，只能使用下面给出的事实里的内容，数字必须与原文一致，不能添加任何新的数字、年份、排名或"之最"。
3. clue：虚构剧情，30–60 字，以任务线索的口吻，引导玩家前往下一个地点（第 3 步引导玩家回顾旅程）。可以出现游戏吉祥物，但不要写成真实发生的事，不涉及政治、宗教、暴力。
4. ending：虚构剧情的结尾，30–50 字，庆祝任务完成。
5. fact_ids 只能从该步给出的事实 id 中选，每步选 1–2 个。`;

async function ask(city, stops) {
  const user = stops.map((s, i) => `第${i + 1}步 地点：${s.e.name}（${s.e.kind === 'city' ? '城市' : '地貌'}）\n可引用事实：\n${candidates(s.e).map(f => `[${f.id}] ${f.text}`).join('\n')}`).join('\n\n') +
    `\n\n路线：${stops.map(s => s.e.name).join(' → ')}。请写出这条任务链。`;
  const res = await fetch('https://api.deepseek.com/chat/completions', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.DEEPSEEK_API_KEY || 'proxy-injected'}` },
    body: JSON.stringify({ model: 'deepseek-chat', temperature: 0.8, max_tokens: 900, response_format: { type: 'json_object' }, messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: user }] }),
    signal: AbortSignal.timeout(60000),
  });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  return JSON.parse((await res.json()).choices[0].message.content);
}

function template(city, stops) {
  const tpl = (s, next) => ({ fact_ids: [candidates(s.e)[0].id], fact_line: candidates(s.e)[0].text, clue: next ? `（虚构剧情）线索卡上写着：下一站，去「${next.e.name}」看看吧！` : '（虚构剧情）线索卡的最后一行写着：回头看看这一路的发现吧！' });
  return { title: `${city.name}寻宝记`, steps: stops.map((s, i) => tpl(s, stops[i + 1])), ending: '（虚构剧情）三张线索卡拼在一起，闪出了一道彩虹，任务完成！' };
}

function validate(city, stops, q) {
  const errs = [];
  if (!q || typeof q.title !== 'string' || !Array.isArray(q.steps) || q.steps.length !== 3 || typeof q.ending !== 'string') return ['结构不对'];
  q.steps.forEach((st, i) => {
    const allowed = new Set(candidates(stops[i].e).map(f => f.id));
    if (!Array.isArray(st.fact_ids) || !st.fact_ids.length) errs.push(`第${i + 1}步没有事实 id`);
    for (const id of st.fact_ids || []) {
      if (!byId.has(id)) errs.push(`id 不存在 ${id}`);
      else if (byId.get(id).entity !== stops[i].e.id) errs.push(`id ${id} 不属于第${i + 1}步地点`);
      else if (!allowed.has(id)) errs.push(`id ${id} 不在候选里`);
    }
    const src = (st.fact_ids || []).map(id => byId.get(id)?.text || '').join('');
    for (const n of numbers(st.fact_line)) if (!src.includes(n)) errs.push(`第${i + 1}步事实句出现原文没有的数字 ${n}`);
    for (const m of String(st.fact_line).match(/最.|第一|唯一/g) || []) if (!src.includes(m)) errs.push(`第${i + 1}步事实句出现原文没有的"${m}"`);
    if (typeof st.clue !== 'string' || st.clue.length < 8 || st.clue.length > 120) errs.push(`第${i + 1}步线索长度不对`);
    if (typeof st.fact_line !== 'string' || st.fact_line.length < 4) errs.push(`第${i + 1}步事实句缺失`);
  });
  return errs;
}

const out = [], failed = [];
async function one(city) {
  const stops = route(city);
  let q, errs = ['未生成'];
  for (let t = 0; t < 3 && errs.length; t++) {
    try { q = TEMPLATE ? template(city, stops) : await ask(city, stops); errs = validate(city, stops, q); } catch (e) { errs = [String(e.message).slice(0, 80)]; }
    if (errs.length && !TEMPLATE) await new Promise(r => setTimeout(r, 800));
  }
  if (errs.length) { failed.push({ city: city.id, errs }); return; }
  const mark = (t) => /虚构/.test(t) ? t : '（虚构剧情）' + t;
  out.push({
    city: city.id, cityName: city.name, title: q.title, status: 'ai-draft', fiction: true,
    steps: q.steps.map((st, i) => ({ n: i + 1, at: stops[i].e.id, atName: stops[i].e.name, distKm: stops[i].d, factIds: st.fact_ids, factLine: st.fact_line, clue: mark(st.clue), next: stops[i + 1]?.e.id || null })),
    ending: mark(q.ending),
  });
}
const todo = CITIES.slice(0, LIMIT); let next = 0;
await Promise.all(Array.from({ length: 6 }, async () => { while (next < todo.length) { const c = todo[next++]; await one(c); } }));
out.sort((a, b) => Number(a.city.split('-')[1]) - Number(b.city.split('-')[1]));
if (!args.includes('--dry')) writeFileSync(new URL('../data/quests.json', import.meta.url), JSON.stringify({ version: 1, generated: new Date().toISOString().slice(0, 10), status: 'ai-draft', note: '剧情为虚构（ai-draft，待人工抽审）；事实句只来自 knowledge.json', quests: out }, null, 1));
console.log(`生成 ${out.length}/${todo.length} 条，失败 ${failed.length}`, failed.slice(0, 5));
