// 关键事实命中率：期望关键词是否出现在前 6 条检索结果的文本里（比"实体命中"更接近"能不能答出来"）。用法：node tools/eval-kid-fact-recall.mjs dev-kid-colloquial dev-kid-colloquial2
import { readFileSync } from 'fs';
const { KnowledgeBase } = await import('../js/knowledge.js');
const kb = new KnowledgeBase(JSON.parse(readFileSync(new URL('../data/knowledge.json', import.meta.url))).facts);
for (const name of process.argv.slice(2)) {
  const items = JSON.parse(readFileSync(new URL(`../eval/datasets/${name}.json`, import.meta.url))).items;
  let hit = 0; const miss = [];
  for (const it of items) {
    const txt = kb.search(it.q, 6).hits.map(h => h.f.text).join('').replace(/\s/g, '');
    if (it.expect.any.some(a => txt.includes(a.replace(/\s/g, '')))) hit++; else miss.push(`${it.q}（${it.expect.any.join('/')}）`);
  }
  console.log(`${name} 关键事实命中 ${hit}/${items.length} = ${(hit/items.length*100).toFixed(1)}%`); console.log('  ' + miss.join('\n  '));
}
