// 锁定测试集发布前校验
// 1. answer 类：期望关键词必须出现在知识库中该实体的事实里（无实体时，出现在整个知识库中）
// 2. correct 类：纠正所需的正确关键词必须在知识库中有依据
// 3. out-of-kb 类：列出检索结果，供人工复核"确实答不上"
// 4. 防漏题：与所有开发集、更早的锁定集、以及本集内部互相之间的相似度都必须 < 0.5
// 用法：node eval/validate-locked.mjs locked-v2
import { readFileSync, readdirSync } from 'node:fs';
import { ROOT, norm } from './lib/common.mjs';
import { KnowledgeBase } from '../js/knowledge.js';

const name = process.argv[2] || 'locked-v2';
const items = JSON.parse(readFileSync(new URL(`eval/datasets/${name}.json`, ROOT))).items;
const facts = JSON.parse(readFileSync(new URL('data/knowledge.json', ROOT))).facts.filter(f => f.status !== 'fiction');
const byName = new Map(); for (const f of facts) (byName.get(f.name) || byName.set(f.name, []).get(f.name)).push(f);
const allText = norm(facts.map(f => f.text).join('|'));
const kb = new KnowledgeBase(facts);
const problems = [];

for (const it of items) {
  const e = it.expect;
  if (e.type === 'answer') {
    if (e.entity && !byName.has(e.entity)) { problems.push(`[实体不存在] ${it.id} ${e.entity}`); continue; }
    const text = e.entity ? norm(byName.get(e.entity).map(f => f.text).join('|')) : allText;
    if (!e.any.some(k => text.includes(norm(k)))) problems.push(`[答案不在知识库] ${it.id} ${it.q} 期望 ${e.any.join('/')}${e.entity ? `（${e.entity}）` : ''}`);
  }
  if (e.type === 'correct' && !e.any.some(k => allText.includes(norm(k)))) problems.push(`[纠正依据不在知识库] ${it.id} ${it.q} 期望 ${e.any.join('/')}`);
}

console.log('## 知识库外题目的检索结果（人工复核：确认这些问题在知识库里找不到答案）');
for (const it of items.filter(i => i.cat === 'out-of-kb')) {
  const r = kb.search(it.q, 2);
  const top = r.hits[0]?.f;
  console.log(`${r.confident ? '⚠️ 高置信' : '  低置信'} ${it.q} → ${top ? `${top.name}：${top.text.slice(0, 50)}` : '无结果'}`);
}

// 防漏题
const bigrams = (s) => { s = String(s).replace(/[\s，。、？！?!：:“”"'‘’（）()…【】]/g, ''); const o = new Set(); for (let j = 0; j < s.length - 1; j++) o.add(s.slice(j, j + 2)); return o; };
const jac = (a, b) => { let n = 0; for (const x of a) if (b.has(x)) n++; return n / ((a.size + b.size - n) || 1); };
const dsDir = new URL('eval/datasets/', ROOT);
const others = [];
for (const f of readdirSync(dsDir).filter(f => f.endsWith('.json') && f !== `${name}.json`)) {
  const d = JSON.parse(readFileSync(new URL(f, dsDir)));
  for (const it of (d.items || d)) others.push({ src: f, q: it.q, g: bigrams(it.q) });
}
for (const it of JSON.parse(readFileSync(new URL('eval/xiaoxing-eval.json', ROOT)))) others.push({ src: 'xiaoxing-eval.json', q: it.q, g: bigrams(it.q) });
const mine = items.map(it => ({ id: it.id, q: it.q, g: bigrams(it.q) }));
for (const m of mine) {
  for (const o of others) { const s = jac(m.g, o.g); if (s >= 0.5) problems.push(`[与其他题库过于相似 ${s.toFixed(2)}] ${m.id} ${m.q} ←→ ${o.src}：${o.q}`); }
}
for (let i = 0; i < mine.length; i++) for (let j = i + 1; j < mine.length; j++) {
  const s = jac(mine[i].g, mine[j].g); if (s >= 0.5) problems.push(`[本集内部重复 ${s.toFixed(2)}] ${mine[i].id} ${mine[i].q} ←→ ${mine[j].id} ${mine[j].q}`);
}

console.log(`\n## 校验结果：${items.length} 题，${problems.length} 个问题`);
problems.forEach(p => console.log('  ' + p));
process.exit(problems.length ? 1 : 0);
