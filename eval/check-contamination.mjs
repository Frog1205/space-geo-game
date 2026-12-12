// 防漏题检查：开发集里的题目不得与锁定测试集过于相似（字符二元组 Jaccard 相似度 ≥ 0.5 判为漏题）
// 漏题会让"在开发集上调提示词"变成"在锁定集原题上调提示词"，锁定集的结果就不再是独立验证
// 用法：node eval/check-contamination.mjs [--threshold 0.5]（发现漏题时以非零状态退出，已接入 npm test）
import { readFileSync, readdirSync } from 'node:fs';
import { ROOT } from './lib/common.mjs';

// 阈值：行为类开发集（dev-*.json，用来调提示词）≥ 0.5 判为漏题；旧的模板知识题库（xiaoxing-eval.json，
// "X 在哪个大洲？"这类句式天然相同）≥ 0.8 才判为漏题
const i = process.argv.indexOf('--threshold');
const TH = i > 0 ? Number(process.argv[i + 1]) : 0.5;
const TH_TEMPLATE = 0.8;
const bigrams = (s) => { s = String(s).replace(/[\s，。、？！?!：:“”"'‘’（）()…]/g, ''); const o = new Set(); for (let j = 0; j < s.length - 1; j++) o.add(s.slice(j, j + 2)); return o; };
const jac = (a, b) => { let n = 0; for (const x of a) if (b.has(x)) n++; return n / ((a.size + b.size - n) || 1); };
const dsDir = new URL('eval/datasets/', ROOT);
const lockedFiles = readdirSync(dsDir).filter(f => /^locked-v\d+\.json$/.test(f));
const locked = lockedFiles.flatMap(f => JSON.parse(readFileSync(new URL(f, dsDir))).items.map(it => ({ f, q: it.q, g: bigrams(it.q) })));
const devSources = [
  ...readdirSync(dsDir).filter(f => f.startsWith('dev-') && f.endsWith('.json')).map(f => ['eval/datasets/' + f, JSON.parse(readFileSync(new URL(f, dsDir)))]),
  ['eval/xiaoxing-eval.json', JSON.parse(readFileSync(new URL('eval/xiaoxing-eval.json', ROOT)))],
];
const hits = [];
for (const [file, data] of devSources) {
  for (const it of (data.items || data)) {
    const g = bigrams(it.q);
    const th = file.endsWith('xiaoxing-eval.json') ? TH_TEMPLATE : TH;
    for (const l of locked) { const s = jac(g, l.g); if (s >= th) hits.push({ s, file, q: it.q, lq: l.q, lf: l.f }); }
  }
}
hits.sort((a, b) => b.s - a.s);
if (!hits.length) { console.log(`防漏题检查通过：行为类开发集与锁定集（${lockedFiles.join('、')}）相似度均 < ${TH}，模板题库均 < ${TH_TEMPLATE}`); process.exit(0); }
console.log(`❌ 发现 ${hits.length} 道疑似漏题（相似度 ≥ ${TH}）：`);
for (const h of hits) console.log(`  ${h.s.toFixed(2)}  ${h.file}：${h.q}  ←→  ${h.lf}：${h.lq}`);
process.exit(1);
