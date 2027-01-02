// 校验 data/quizbank.json：≥300 题、id 唯一、正确项逐字出现在来源事实里、干扰项不在事实里、四个选项互不相同、来源事实存在于知识库
import { readFileSync } from 'node:fs';
const read = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const qs = read('../data/quizbank.json').questions, kb = read('../data/knowledge.json').facts, errs = [], ids = new Set();
const texts = new Set(kb.filter(f => f.kind === 'general').map(f => f.text));
if (qs.length < 300) errs.push(`题目应 ≥ 300，实际 ${qs.length}`);
for (const q of qs) {
  if (ids.has(q.id)) errs.push(`id 重复 ${q.id}`); ids.add(q.id);
  const opts = [q.answer, ...q.distractors];
  if (opts.length !== 4 || new Set(opts).size !== 4) errs.push(`${q.id} 选项不是 4 个互不相同的`);
  if (!q.explain.includes(q.answer)) errs.push(`${q.id} 正确项不在来源事实里`);
  if (q.distractors.some(d => q.explain.includes(d))) errs.push(`${q.id} 干扰项出现在事实里`);
  if (q.q.includes(q.answer)) errs.push(`${q.id} 题干泄露答案`);
  if (!texts.has(q.explain)) errs.push(`${q.id} 来源事实不在知识库里`);
  if (!/^gen-\d+$/.test(q.topic)) errs.push(`${q.id} topic 无效`);
  if (q.status !== 'ai-draft' && q.status !== 'ai-checked' && q.status !== 'expert-verified') errs.push(`${q.id} 审核状态无效`);
}
console.log(`quizbank ${qs.length} 题，错误 ${errs.length}`); errs.slice(0, 20).forEach(e => console.log(' -', e));
process.exit(errs.length ? 1 : 0);
