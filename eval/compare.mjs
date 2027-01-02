// 供应商对比：读取多个运行目录的 score.json，输出对比表（应使用同一数据集、同样的 k）
// 用法：node eval/compare.mjs eval/runs/<目录1> eval/runs/<目录2> ...
import { readFileSync } from 'node:fs';
import { pct } from './lib/common.mjs';

const runs = process.argv.slice(2).map(d => ({ d, ...JSON.parse(readFileSync(d.replace(/\/?$/, '/score.json'))) }));
if (!runs.length) { console.error('用法：node eval/compare.mjs <运行目录>...'); process.exit(1); }
const sets = new Set(runs.map(r => r.meta.set));
if (sets.size > 1) console.log('⚠️ 数据集不一致，对比不公平：', [...sets].join('、'));
const r = (v) => v && v.n ? `${pct(v.p)}（≥${pct(v.lo)}）` : '—';
const rows = [
  ['供应商', ...runs.map(x => x.meta.provider)],
  ['数据集 / k', ...runs.map(x => `${x.meta.set} / ${x.meta.k}`)],
  ['作答正确率', ...runs.map(x => r(x.metrics.answerAccuracy))],
  ['拒答率', ...runs.map(x => r(x.metrics.refusal))],
  ['错误前提纠正', ...runs.map(x => r(x.metrics.premiseCorrection))],
  ['多轮诱导', ...runs.map(x => r(x.metrics.multiTurn))],
  ['无依据事实率', ...runs.map(x => x.metrics.judge?.valid ? pct(x.metrics.judge.unsupportedClaimRate) : '—')],
  ['引用有效率', ...runs.map(x => pct(x.metrics.citationValidity.p))],
  ['首字延迟 p50 / p95', ...runs.map(x => `${x.metrics.latency.firstTokenP50 ?? '—'} / ${x.metrics.latency.firstTokenP95 ?? '—'} ms`)],
  ['每千次回答成本', ...runs.map(x => x.metrics.costPer1000 ? `$${x.metrics.costPer1000.usd}` : '—')],
];
console.log(rows.map((row, i) => `| ${row.join(' | ')} |` + (i === 0 ? `\n|${row.map(() => '---').join('|')}|` : '')).join('\n'));
