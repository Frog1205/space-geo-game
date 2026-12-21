// 回归门禁：把最新一次开发集评测与 eval/baseline.json 比较；下降超过容差则以非零状态退出（用于阻止合并到 main）
// 用法：node eval/gate.mjs [运行目录]      更新基线：node eval/gate.mjs <运行目录> --update-baseline
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { ROOT, pct } from './lib/common.mjs';

const args = process.argv.slice(2);
let dir = args.find(a => !a.startsWith('--'));
if (!dir) {
  const runs = readdirSync(new URL('eval/runs/', ROOT)).filter(d => d.includes('-dev-') && existsSync(new URL(`eval/runs/${d}/score.json`, ROOT))).sort();
  if (!runs.length) { console.error('没有找到已评分的开发集运行，请先运行 eval/run.mjs 与 eval/score.mjs'); process.exit(2); }
  dir = new URL(`eval/runs/${runs.at(-1)}/`, ROOT).pathname;
}
const cur = JSON.parse(readFileSync(dir.replace(/\/?$/, '/score.json'))).metrics;
const baseFile = new URL('eval/baseline.json', ROOT);
const pick = (m) => ({ answerAccuracy: m.answerAccuracy.p, refusal: m.refusal.p, citationValidity: m.citationValidity.p });
if (args.includes('--update-baseline')) {
  writeFileSync(baseFile, JSON.stringify({ updated: new Date().toISOString(), from: dir, ...pick(cur) }, null, 1));
  console.log('基线已更新');
  process.exit(0);
}
if (!existsSync(baseFile)) { console.error('还没有基线，请先运行：node eval/gate.mjs <运行目录> --update-baseline'); process.exit(2); }
const base = JSON.parse(readFileSync(baseFile)), now = pick(cur);
const TOL = { answerAccuracy: 0.03, refusal: 0.05, citationValidity: 0 };
let fail = false;
for (const k of Object.keys(TOL)) {
  const drop = (base[k] ?? 0) - (now[k] ?? 0), bad = drop > TOL[k] + 1e-9;
  fail ||= bad;
  console.log(`${bad ? '❌' : '✅'} ${k}：基线 ${pct(base[k])} → 当前 ${pct(now[k])}（容差 ${pct(TOL[k])}）`);
}
process.exit(fail ? 1 : 0);
