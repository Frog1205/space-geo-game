// 生成通用知识选择题库（Q2）→ data/quizbank.json（ai-draft）
// 每条事实一道四选一：正确选项必须逐字出现在事实里，干扰项不能出现在事实里；不合格的题丢弃
// 用法：NODE_USE_ENV_PROXY=1 DEEPSEEK_API_KEY=proxy-injected node tools/build-quiz-bank.mjs [--limit 3] [--dry]
import { readFileSync, writeFileSync } from 'node:fs';
const args = process.argv.slice(2);
const g = JSON.parse(readFileSync(new URL('../data/general-facts.json', import.meta.url), 'utf8'));
const KEY = process.env.DEEPSEEK_API_KEY || 'proxy-injected';
const LIMIT = Number(args[args.indexOf('--limit') + 1]) || g.topics.length;
const SYSTEM = `你是中小学地理与天文题库编辑。请根据给定的每条事实，各出一道四选一选择题。
要求：① 题干完整、口语化，适合 9–65 岁；不能出现"根据上文"；题干里不能直接泄露答案；② answer 是正确答案的文字，必须是事实原文里逐字出现的 1–12 个汉字（或数字+单位），并且能直接回答题干；③ distractors 是 3 个错误但看起来合理的选项，文字长度与 answer 相近，且都不能出现在事实原文里；④ 只输出 JSON：{"qs":[{"i":0,"q":"…","answer":"…","distractors":["…","…","…"]}, …]}`;
async function chat(user) {
  for (let t = 0; t < 3; t++) {
    try {
      const res = await fetch('https://api.deepseek.com/chat/completions', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${KEY}` },
        body: JSON.stringify({ model: 'deepseek-chat', temperature: 0.5, max_tokens: 3500, response_format: { type: 'json_object' }, messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: user }] }), signal: AbortSignal.timeout(90000) });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return JSON.parse((await res.json()).choices[0].message.content);
    } catch (e) { if (t === 2) throw e; await new Promise(r => setTimeout(r, 1000)); }
  }
}
// 第二关：另一次独立调用，不给事实，只给题目和乱序选项，要求答题并判断"是否有且仅有一个正确选项"；答错或有歧义的题丢弃
const VERIFY = `你是严谨的地理 / 天文审题人。下面是若干道四选一选择题（没有给出参考资料）。请逐题作答，并判断是否"有且仅有一个选项明显正确"。只输出 JSON：{"r":[{"i":0,"pick":0,"unique":true}, …]}，pick 是你选的选项序号（从 0 开始），unique 表示是否只有一个选项正确（有两个及以上选项也说得通就填 false，题干含糊也填 false）。`;
async function verify(list) {
  const res = await fetch('https://api.deepseek.com/chat/completions', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${KEY}` },
    body: JSON.stringify({ model: 'deepseek-chat', temperature: 0, max_tokens: 3000, response_format: { type: 'json_object' }, messages: [{ role: 'system', content: VERIFY }, { role: 'user', content: JSON.stringify(list) }] }), signal: AbortSignal.timeout(90000) });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  return JSON.parse((await res.json()).choices[0].message.content).r || [];
}
function shuffled(q, n) {   // 确定性乱序，保证每次校验顺序一致
  const o = [q.answer, ...q.distractors]; let seed = n * 7919 + 13;
  for (let i = o.length - 1; i > 0; i--) { seed = (seed * 16807) % 2147483647; const j = seed % (i + 1); [o[i], o[j]] = [o[j], o[i]]; }
  return o;
}
async function filterVerified(questions) {
  const keep = [];
  for (let off = 0; off < questions.length; off += 12) {
    const chunk = questions.slice(off, off + 12), opts = chunk.map((q, i) => shuffled(q, off + i));
    let r = []; try { r = await verify(chunk.map((q, i) => ({ i, q: q.q, options: opts[i] }))); } catch { /* 这批全部丢弃 */ }
    chunk.forEach((q, i) => { const v = r.find(x => x.i === i); if (v && v.unique === true && opts[i][v.pick] === q.answer) keep.push(q); });
  }
  return keep;
}
// 第三关（--strict）：给出题目与正确答案，逐题判断"3 个干扰项是否都肯定是错的""题干是否清楚具体、不是靠常识就能猜"。任一项不满足则丢弃
const STRICT = `你是极其挑剔的题库审稿人。每道题给出题干、正确答案和 3 个干扰项。请判断：① allWrong：3 个干扰项是否都"肯定是错的"（只要有一个干扰项在某种合理理解下也算对，就填 false）；② clear：题干是否清楚、具体、有教学价值（含糊、同义反复、用常识或语感就能蒙对的填 false）。只输出 JSON：{"r":[{"i":0,"allWrong":true,"clear":true}, …]}`;
async function strict(list) {
  const res = await fetch('https://api.deepseek.com/chat/completions', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${KEY}` },
    body: JSON.stringify({ model: 'deepseek-chat', temperature: 0, max_tokens: 3000, response_format: { type: 'json_object' }, messages: [{ role: 'system', content: STRICT }, { role: 'user', content: JSON.stringify(list) }] }), signal: AbortSignal.timeout(90000) });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  return JSON.parse((await res.json()).choices[0].message.content).r || [];
}
if (args.includes('--strict')) {
  const cur = JSON.parse(readFileSync(new URL('../data/quizbank.json', import.meta.url), 'utf8')), keep = [];
  for (let off = 0; off < cur.questions.length; off += 12) {
    const chunk = cur.questions.slice(off, off + 12);
    let r = []; try { r = await strict(chunk.map((q, i) => ({ i, q: q.q, answer: q.answer, distractors: q.distractors }))); } catch { /* 这批丢弃 */ }
    chunk.forEach((q, i) => { const v = r.find(x => x.i === i); if (v && v.allWrong === true && v.clear === true) keep.push(q); });
  }
  cur.questions = keep.map((q, n) => ({ ...q, id: 'qb' + String(n + 1).padStart(3, '0') }));
  cur.note = '由 general-facts 事实生成的选择题（AI 起草；脚本校验正确项来自事实原文；经不看资料的独立作答校验；再经"干扰项肯定错误、题干清楚"的严格审题），待专家审核';
  writeFileSync(new URL('../data/quizbank.json', import.meta.url), JSON.stringify(cur, null, 1));
  console.log(`严格审题：保留 ${keep.length} 道`); process.exit(0);
}
if (args.includes('--reverify')) {
  const cur = JSON.parse(readFileSync(new URL('../data/quizbank.json', import.meta.url), 'utf8'));
  const kept = await filterVerified(cur.questions);
  cur.questions = kept.map((q, n) => ({ ...q, id: 'qb' + String(n + 1).padStart(3, '0') }));
  cur.note = '由 general-facts 事实生成的选择题（AI 起草，脚本校验正确项来自事实原文，再经一次不看资料的独立作答校验：答对且唯一），待专家审核';
  writeFileSync(new URL('../data/quizbank.json', import.meta.url), JSON.stringify(cur, null, 1));
  console.log(`二次校验：保留 ${kept.length} 道`); process.exit(0);
}
const topics = g.topics.slice(0, LIMIT), out = [];
let next = 0, drop = 0;
async function worker() {
  while (next < topics.length) {
    const ti = next++, t = topics[ti];
    for (let off = 0; off < t.facts.length; off += 7) {   // 每次 7 条，避免输出过长
      const chunk = t.facts.slice(off, off + 7);
      let qs = [];
      try { qs = (await chat(JSON.stringify(chunk.map((f, i) => ({ i, text: f.text }))))).qs || []; } catch { /* 这批放弃 */ }
      chunk.forEach((f, i) => {
        const q = qs.find(x => x.i === i);
        const opts = q && [q.answer, ...(q.distractors || [])];
        const ok = q && typeof q.q === 'string' && q.q.length >= 8 && q.q.length <= 80 && opts.length === 4 && opts.every(o => typeof o === 'string' && o.length >= 1 && o.length <= 20)
          && new Set(opts).size === 4 && f.text.includes(q.answer) && q.distractors.every(d => !f.text.includes(d)) && !q.q.includes(q.answer);
        if (!ok) { drop++; return; }
        out.push({ ti, fi: off + i, topic: 'gen-' + ti, topicName: t.name, q: q.q, answer: q.answer, distractors: q.distractors, fact: f.text });
      });
    }
  }
}
await Promise.all(Array.from({ length: 5 }, worker));
out.sort((a, b) => a.ti - b.ti || a.fi - b.fi);
let verifiedPool = out;
const questions = out.map((x, n) => ({ id: 'qb' + String(n + 1).padStart(3, '0'), topic: x.topic, topicName: x.topicName, q: x.q, answer: x.answer, distractors: x.distractors, explain: x.fact, status: 'ai-draft' }));
if (!args.includes('--dry')) writeFileSync(new URL('../data/quizbank.json', import.meta.url), JSON.stringify({ version: 1, generated: new Date().toISOString().slice(0, 10), status: 'ai-draft', note: '由 general-facts 事实生成的选择题（AI 起草，脚本校验正确项来自事实原文），待专家审核', questions }, null, 1));
console.log(`题目 ${questions.length} 道（丢弃 ${drop} 道）`);
