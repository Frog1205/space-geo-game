// 儿童口语检索评测：对 eval/datasets/dev-kid-colloquial.json，检查期望实体是否出现在前 K 条检索结果中（不调用大模型）
import { readFileSync } from 'fs';
import { KnowledgeBase } from '../js/knowledge.js';
const kb = new KnowledgeBase(JSON.parse(readFileSync(new URL('../data/knowledge.json', import.meta.url))).facts);
const items = JSON.parse(readFileSync(new URL('../eval/datasets/dev-kid-colloquial.json', import.meta.url))).items;
const K = Number(process.argv[2] || 6);
let h1 = 0, hk = 0; const fails = [];
for (const it of items) {
  const r = kb.search(it.q, K);
  const ok = (h) => h.f.entity === it.kb;
  if (r.hits[0] && ok(r.hits[0])) h1++;
  if (r.hits.some(ok)) hk++; else fails.push(`${it.id} ${it.q} → ${r.hits.slice(0, 2).map(h => h.f.name).join(' / ') || '无结果'}（应为 ${it.kb}）`);
}
console.log(`儿童口语 ${items.length} 题：Top1 ${(h1 / items.length * 100).toFixed(1)}%  Top${K} ${(hk / items.length * 100).toFixed(1)}%`);
if (fails.length) console.log('未命中：\n  ' + fails.join('\n  '));
