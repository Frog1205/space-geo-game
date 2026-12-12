// 生成通用知识开发集：每 3 条事实抽 1 道题 → eval/datasets/dev-general.json（题目与关键词由 build-general-facts 生成，关键词必须逐字出现在事实里）
import { readFileSync, writeFileSync } from 'node:fs';
const g = JSON.parse(readFileSync(new URL('../data/general-facts.json', import.meta.url), 'utf8'));
const items = []; let n = 0;
g.topics.forEach((t, ti) => t.facts.forEach((f, fi) => {
  if (!f.q || (fi % 3 !== 0)) return;
  items.push({ id: 'G' + String(++n).padStart(3, '0'), q: f.q, expect: { entity: 'gen-' + ti, contains: [f.key] }, tag: 'general' });
}));
writeFileSync(new URL('../eval/datasets/dev-general.json', import.meta.url), JSON.stringify({ version: 'dev-general-v1', note: '开发集：通用知识（D4），题目由 AI 生成，关键词来自事实原文', items }, null, 1));
console.log(items.length);
