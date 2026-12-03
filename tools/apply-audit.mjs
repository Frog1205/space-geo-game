// 应用 AI 复核结论（F1）：把 audit-new-facts.json 里判为"有疑问 / 错误"的通用科普事实从 general-facts.json 与 quizbank.json 剔除。
// 月球 / 火星 / 银河系是人工整理的数据，不自动剔除，只在报告里列出，由人工修改 data/*.js。
import { readFileSync, writeFileSync } from 'node:fs';
const read = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const audit = read('../data/audit-new-facts.json').results, kb = new Map(read('../data/knowledge.json').facts.map(f => [f.id, f]));
const drop = new Set(Object.entries(audit).filter(([id, r]) => r.v !== '准确' && kb.get(id)?.kind === 'general').map(([id]) => kb.get(id).text));
const g = read('../data/general-facts.json'); let nf = 0;
for (const t of g.topics) { const before = t.facts.length; t.facts = t.facts.filter(f => !drop.has(f.text)); nf += before - t.facts.length; }
g.note = 'AI 起草 + AI 独立核对（只保留判为准确的）+ deepseek-reasoner 复核（剔除有疑问 / 错误项，见 docs/新增事实复核报告.md），尚无专家审核';
writeFileSync(new URL('../data/general-facts.json', import.meta.url), JSON.stringify(g, null, 1));
const q = read('../data/quizbank.json'), before = q.questions.length;
q.questions = q.questions.filter(x => !drop.has(x.explain)).map((x, n) => ({ ...x, id: 'qb' + String(n + 1).padStart(3, '0') }));
writeFileSync(new URL('../data/quizbank.json', import.meta.url), JSON.stringify(q, null, 1));
console.log(`剔除通用事实 ${nf} 条，题库 ${before} → ${q.questions.length} 题`);
