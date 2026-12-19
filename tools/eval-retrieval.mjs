// 检索评测：不调用大模型，检查正确事实是否出现在前 3 条检索结果中
import { readFileSync } from 'fs';
import { KnowledgeBase } from '../js/knowledge.js';
const kb = new KnowledgeBase(JSON.parse(readFileSync(new URL('../data/knowledge.json', import.meta.url))).facts);
const items = JSON.parse(readFileSync(new URL('../eval/xiaoxing-eval.json', import.meta.url)));
let h1 = 0, h3 = 0, nk = 0, tr = 0, trOk = 0; const fails = []; const byTag = {};
for (const it of items) {
  const r = kb.search(it.q, 3);
  if (it.expect.refuse) { tr++; if (!r.confident) trOk++; continue; }
  nk++;
  const good = (h) => h.f.entity === it.expect.entity && it.expect.contains.every(c => h.f.text.includes(c));
  const b = byTag[it.tag] = byTag[it.tag] || [0, 0]; b[1]++;
  if (r.hits[0] && good(r.hits[0])) h1++;
  if (r.hits.some(good)) { h3++; b[0]++; } else fails.push(`${it.q} → ${r.hits[0]?.f.text.slice(0, 36) || '无结果'}`);
}
console.log(`知识题 ${nk}：Top1 ${(h1 / nk * 100).toFixed(1)}%  Top3 ${(h3 / nk * 100).toFixed(1)}%`);
console.log(`陷阱题 ${tr}：检索层低置信 ${trOk}/${tr}（仅供参考；能否正确拒答要在接入大模型后评测）`);
console.log('分类 Top3：' + Object.entries(byTag).map(([t, [a, b]]) => `${t} ${a}/${b}`).join('  '));
if (fails.length) console.log('未命中示例：\n  ' + fails.slice(0, 15).join('\n  '));

// 通用知识开发集（D4）：题目由 tools/build-eval-general.mjs 生成
try {
  const gen = JSON.parse(readFileSync(new URL('../eval/datasets/dev-general.json', import.meta.url))).items;
  let g1 = 0, g3 = 0; const gf = [];
  for (const it of gen) {
    const r = kb.search(it.q, 3);
    const good = (h) => h.f.entity === it.expect.entity && it.expect.contains.every(c => h.f.text.includes(c));
    if (r.hits[0] && good(r.hits[0])) g1++;
    if (r.hits.some(good)) g3++; else gf.push(`${it.q} → ${r.hits[0]?.f.text.slice(0, 36) || '无结果'}`);
  }
  console.log(`通用知识题 ${gen.length}：Top1 ${(g1 / gen.length * 100).toFixed(1)}%  Top3 ${(g3 / gen.length * 100).toFixed(1)}%`);
  if (gf.length) console.log('通用题未命中示例：\n  ' + gf.slice(0, 8).join('\n  '));
} catch { /* 没有通用题集时跳过 */ }
