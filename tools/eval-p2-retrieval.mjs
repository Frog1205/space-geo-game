// 错误前提与多轮开发集的检索评测（P2）：期望实体是否出现在前 6 条检索结果里（与服务端相同：searchQuery + search(…, 6)）
import { readFileSync } from 'fs';
import { KnowledgeBase } from '../js/knowledge.js';
import { searchQuery } from '../js/xiaoxing-core.js';
const kb = new KnowledgeBase(JSON.parse(readFileSync(new URL('../data/knowledge.json', import.meta.url))).facts);
for (const name of ['dev-falsepremise', 'dev-multiturn2']) {
  const items = JSON.parse(readFileSync(new URL(`../eval/datasets/${name}.json`, import.meta.url))).items;
  let hit = 0; const fails = [];
  for (const it of items) {
    const r = kb.search(searchQuery(it.q, it.history || [], kb), 6);
    if (r.hits.some(h => h.f.entity === it.kb)) hit++; else fails.push(`${it.id} ${it.q}（应为 ${it.kb}）→ ${r.hits.slice(0, 2).map(h => h.f.name).join(' / ')}`);
  }
  console.log(`${name} ${items.length} 题：Top6 命中 ${(hit / items.length * 100).toFixed(1)}%`);
  if (fails.length) console.log('  未命中：\n    ' + fails.join('\n    '));
}
