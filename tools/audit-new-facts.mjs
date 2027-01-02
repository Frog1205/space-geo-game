// 新增事实 AI 复核（F1）：用 deepseek-reasoner 对月球 / 火星 / 银河系 / 通用科普事实逐条独立复核
// 输出 data/audit-new-facts.json（逐条结论）；报告由 --report 生成 docs/新增事实复核报告.md
// 用法：NODE_USE_ENV_PROXY=1 DEEPSEEK_API_KEY=proxy-injected node tools/audit-new-facts.mjs [--limit 3] [--report]
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
const args = process.argv.slice(2);
const read = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const OUT = new URL('../data/audit-new-facts.json', import.meta.url);
const KEY = process.env.DEEPSEEK_API_KEY || 'proxy-injected';
const SYSTEM = `你是严谨的地理 / 天文 / 航天审稿人，以中学教材、NASA / ESA / 国家航天局公开资料和主流科学共识为准。逐条审核给定表述：
- "准确"：表述正确（数字允许合理的四舍五入）；
- "有疑问"：数字或说法有争议、过时、容易误解、表述过于笼统导致可能误导，或你没有把握；
- "错误"：与公认事实不符。
只输出 JSON：{"r":[{"id":"f0001","v":"准确|有疑问|错误","note":"一句话理由（仅在非准确时填写）","fix":"建议的正确说法（仅在错误时填写）"}]}，数量与输入一致，不要输出别的文字。`;
async function chat(batch) {
  for (let t = 0; t < 3; t++) {
    try {
      const res = await fetch('https://api.deepseek.com/chat/completions', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${KEY}` },
        body: JSON.stringify({ model: 'deepseek-reasoner', max_tokens: 8000, messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: JSON.stringify(batch.map(f => ({ id: f.id, text: f.text }))) }] }), signal: AbortSignal.timeout(280000) });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const text = (await res.json()).choices[0].message.content || '';
      const m = text.match(/\{[\s\S]*\}/); if (!m) throw new Error('no json');
      return JSON.parse(m[0]).r || [];
    } catch (e) { if (t === 2) { console.error('批次失败', String(e.message).slice(0, 60)); return []; } await new Promise(r => setTimeout(r, 1500)); }
  }
}
if (!args.includes('--report')) {
  // --since f1430：只复核编号大于它的新事实，并把结论合并进已有的 audit-new-facts.json（旧结论不动）
  const sinceIdx = args.indexOf('--since'), SINCE = sinceIdx >= 0 ? args[sinceIdx + 1] : null;
  const kb = read('../data/knowledge.json').facts.filter(f => ['moon', 'mars', 'galaxy', 'general'].includes(f.kind) && (!SINCE || f.id > SINCE));
  const LIMIT = Number(args[args.indexOf('--limit') + 1]) || kb.length;
  const todo = kb.slice(0, LIMIT), batches = []; for (let i = 0; i < todo.length; i += 20) batches.push(todo.slice(i, i + 20));
  const results = {}; let next = 0;
  await Promise.all(Array.from({ length: 4 }, async () => { while (next < batches.length) { const b = batches[next++]; for (const r of await chat(b)) if (r && typeof r.id === 'string') results[r.id] = { v: r.v, note: r.note || '', fix: r.fix || '' }; } }));
  const prev = SINCE && existsSync(OUT) ? read('../data/audit-new-facts.json') : null;
  const keepOld = prev ? Object.fromEntries(Object.entries(prev.results).filter(([id]) => id <= SINCE)) : {};   // 编号大于 SINCE 的旧结论可能已经过期（事实被剔除后编号会前移），先清掉再合并
  const merged = prev ? { ...keepOld, ...results } : results;
  const out = { generated: new Date().toISOString().slice(0, 10), model: 'deepseek-reasoner（独立于出题的 deepseek-chat 调用）', note: 'AI 复核，不能替代专家审核', total: Object.keys(merged).length, results: merged };
  writeFileSync(OUT, JSON.stringify(out, null, 1));
  const c = (v) => Object.values(results).filter(r => r.v === v).length;   // 本次复核的结果（--since 时只统计新事实）
  console.log(`复核 ${Object.keys(results).length}/${todo.length}：准确 ${c('准确')}，有疑问 ${c('有疑问')}，错误 ${c('错误')}`);
}
