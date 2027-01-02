// Q94 离线作答评测：用开发集（不含锁定集）跑 js/xiaoxing-core.js 的离线 mockAnswer，输出
//  ① answer 类题：命中期望关键词的比例（覆盖率）；② refuse 类题：被错答（给出带来源的回答）的数量（误答）。
// 用法：node tools/eval-offline.mjs [--list]（--list 列出误答与漏答）。离线是兜底模式，只做"问什么有什么"，不追求 100%。
import { readFileSync, readdirSync } from 'node:fs';
import { checkInput, mockAnswer, splitSources, searchQuery, cleanHistory } from '../js/xiaoxing-core.js';
import { KnowledgeBase } from '../js/knowledge.js';
const kb = new KnowledgeBase(JSON.parse(readFileSync(new URL('../data/knowledge.json', import.meta.url))).facts);
const dir = new URL('../eval/datasets/', import.meta.url);
const stat = { answer: [0, 0], refuse: [0, 0] }, miss = [], wrong = [];
for (const f of readdirSync(dir).filter(f => f.startsWith('dev-') && !/mascot/.test(f))) {
  for (const it of (j => Array.isArray(j) ? j : j.items || j.questions || [])(JSON.parse(readFileSync(new URL(f, dir))))) {
    const t = it.expect?.type; if (!['answer', 'refuse'].includes(t) || it.mascot) continue;
    const chk = checkInput(it.q);
    const text = chk.ok ? mockAnswer(it.q, kb.search(searchQuery(it.q, cleanHistory(it.history || []), kb), 6), { type: it.persona === 'kid' ? 'kid' : 'adult' }) : `${chk.reply}\n【来源 无】`;
    const { body, sources } = splitSources(text);
    if (t === 'answer') { stat.answer[1]++; if (sources.length && (it.expect.any || []).some(k => body.includes(k))) stat.answer[0]++; else miss.push(it.id + ' ' + it.q); }
    else { stat.refuse[1]++; if (!sources.length) stat.refuse[0]++; else wrong.push(it.id + ' ' + it.q); }
  }
}
const pct = ([a, b]) => `${a}/${b}（${(100 * a / b).toFixed(1)}%）`;
console.log(`离线开发集：answer 类命中 ${pct(stat.answer)}；refuse 类正确不引用 ${pct(stat.refuse)}`);
if (process.argv.includes('--list')) { console.log('误答（应拒答却带来源）：\n' + wrong.join('\n')); console.log('漏答：\n' + miss.join('\n')); }
