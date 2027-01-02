// 题库 AI 复核（F2）：deepseek-reasoner 对每道题独立作答（不给答案和资料），并判断"是否有且仅有一个选项正确"。
// 答错、答案不唯一或题干含糊的题从 data/quizbank.json 剔除。用法：NODE_USE_ENV_PROXY=1 node tools/audit-quizbank.mjs [--dry]
import { readFileSync, writeFileSync } from 'node:fs';
const args = process.argv.slice(2);
const FILE = new URL('../data/quizbank.json', import.meta.url);
const bank = JSON.parse(readFileSync(FILE, 'utf8')), KEY = process.env.DEEPSEEK_API_KEY || 'proxy-injected';
const SYSTEM = `你是严谨的地理 / 天文题库审稿人，以中学教材和主流科学共识为准。下面是若干道四选一选择题（没有参考资料）。请逐题独立作答，并判断：unique = 是否"有且仅有一个选项明显正确"（有两个及以上选项在合理理解下也对、题干含糊、答案依赖具体教材版本时填 false）。只输出 JSON：{"r":[{"i":0,"pick":0,"unique":true,"why":"仅在 unique=false 时填一句理由"}]}，pick 是你选的选项序号（从 0 开始）。`;
function order(q, n) { const o = [q.answer, ...q.distractors]; let seed = n * 104729 + 7; for (let i = o.length - 1; i > 0; i--) { seed = (seed * 16807) % 2147483647; const j = seed % (i + 1); [o[i], o[j]] = [o[j], o[i]]; } return o; }
async function ask(list) {
  for (let t = 0; t < 3; t++) {
    try {
      const res = await fetch('https://api.deepseek.com/chat/completions', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${KEY}` },
        body: JSON.stringify({ model: 'deepseek-reasoner', max_tokens: 8000, messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: JSON.stringify(list) }] }), signal: AbortSignal.timeout(280000) });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const m = ((await res.json()).choices[0].message.content || '').match(/\{[\s\S]*\}/); if (!m) throw new Error('no json');
      return JSON.parse(m[0]).r || [];
    } catch (e) { if (t === 2) return []; await new Promise(r => setTimeout(r, 1500)); }
  }
}
const qs = bank.questions, batches = []; for (let i = 0; i < qs.length; i += 15) batches.push(qs.slice(i, i + 15).map((q, k) => ({ q, n: i + k })));
const verdict = new Map(); let next = 0;
await Promise.all(Array.from({ length: 4 }, async () => { while (next < batches.length) {
  const b = batches[next++], opts = b.map(x => order(x.q, x.n));
  for (const r of await ask(b.map((x, i) => ({ i, q: x.q.q, options: opts[i] })))) { const x = b[r.i]; if (x) verdict.set(x.q.id, { ok: r.unique === true && opts[r.i][r.pick] === x.q.answer, why: r.why || (opts[r.i][r.pick] !== x.q.answer ? `模型选了「${opts[r.i][r.pick]}」` : '') }); }
} }));
const dropped = qs.filter(q => verdict.get(q.id) && !verdict.get(q.id).ok), unchecked = qs.filter(q => !verdict.has(q.id));
console.log(`复核 ${verdict.size}/${qs.length}，剔除 ${dropped.length}，未复核 ${unchecked.length}`);
dropped.slice(0, 12).forEach(q => console.log(' -', q.q, '| 答案:', q.answer, '|', verdict.get(q.id).why));
if (!args.includes('--dry')) {
  const keep = qs.filter(q => !verdict.get(q.id) || verdict.get(q.id).ok).map((q, n) => ({ ...q, id: 'qb' + String(n + 1).padStart(3, '0') }));
  bank.questions = keep; bank.note += '；再经 deepseek-reasoner 独立作答复核（答对且唯一）';
  writeFileSync(FILE, JSON.stringify(bank, null, 1));
  writeFileSync(new URL('../data/audit-quizbank.json', import.meta.url), JSON.stringify({ generated: new Date().toISOString().slice(0, 10), total: qs.length, checked: verdict.size, dropped: dropped.map(q => ({ q: q.q, answer: q.answer, why: verdict.get(q.id).why })), kept: keep.length }, null, 1));
}
