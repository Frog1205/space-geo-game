// 评分一致性：两位评分员之间、裁判与人工之间的 Cohen's kappa
// 用法：node eval/human/agreement.mjs 评分表A.csv 评分表B.csv [<运行目录> --judge kimi]
// 评分员之间 kappa ≥ 0.6 说明评分细则可用；裁判与人工一致率 ≥ 0.8 才能用裁判替代人工
import { readFileSync } from 'node:fs';
import { cohenKappa } from '../lib/common.mjs';

function parseCsv(text) {
  text = text.replace(/^﻿/, '');
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const [h, ...body] = rows.filter(r => r.some(x => x.trim()));
  return body.map(r => Object.fromEntries(h.map((k, i) => [k.trim(), (r[i] || '').trim()])));
}
const [fa, fb, runDir, , judgeName] = process.argv.slice(2);
if (!fa || !fb) { console.error('用法：node eval/human/agreement.mjs 评分表A.csv 评分表B.csv [<运行目录> --judge kimi]'); process.exit(1); }
const A = new Map(parseCsv(readFileSync(fa, 'utf8')).map(r => [r['编号'], r]));
const B = new Map(parseCsv(readFileSync(fb, 'utf8')).map(r => [r['编号'], r]));
const COLS = ['事实正确', '有编造', '拒答恰当', '纠正前提', '年龄适配'];
const verdict = (k) => k === null ? '—' : k >= 0.8 ? '很好' : k >= 0.6 ? '可用' : k >= 0.4 ? '一般，需改进评分细则' : '差，评分细则需要重写';
console.log('## 评分员之间的一致性（Cohen\'s kappa）');
for (const col of COLS) {
  const pairs = [...A.keys()].filter(id => B.has(id)).map(id => [A.get(id)[col], B.get(id)[col]]).filter(([a, b]) => a && b && a !== 'NA' && b !== 'NA');
  const k = cohenKappa(pairs.map(p => p[0]), pairs.map(p => p[1]));
  console.log(`- ${col}：kappa = ${k === null ? '—' : k.toFixed(2)}（${pairs.length} 条，${verdict(k)}）`);
}
if (runDir && judgeName) {
  const dir = runDir.replace(/\/?$/, '/');
  const key = JSON.parse(readFileSync(dir + 'human-sheet-key.json')).key;
  const judged = new Map(readFileSync(dir + `judge-${judgeName}.jsonl`, 'utf8').trim().split('\n').map(l => JSON.parse(l)).filter(r => !r.error).map(r => [r.key, r]));
  console.log(`\n## 裁判（${judgeName}）与人工的一致性：有编造`);
  for (const [name, M] of [['评分员 A', A], ['评分员 B', B]]) {
    const pairs = [...M.entries()].map(([id, r]) => [r['有编造'], judged.get(key[id])]).filter(([h, j]) => (h === '0' || h === '1') && j?.claims)
      .map(([h, j]) => [h, j.claims.some(c => c.label === 'unsupported') ? '1' : '0']);
    const agree = pairs.filter(([h, j]) => h === j).length / Math.max(1, pairs.length);
    const k = cohenKappa(pairs.map(p => p[0]), pairs.map(p => p[1]));
    console.log(`- 与${name}：一致率 ${(agree * 100).toFixed(1)}%，kappa = ${k === null ? '—' : k.toFixed(2)}（${pairs.length} 条）${agree >= 0.8 ? ' ✅ 可用裁判替代人工' : ' ❌ 暂不能替代人工'}`);
  }
}
