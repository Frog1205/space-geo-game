// npm run check:all：依次运行 tools/check-*.mjs（8000 端口没有服务时自动起一个），失败的脚本自动重试 1 次，最后汇总。
// 用法：node tools/run-all-checks.mjs [--filter=子串] [--timeout=秒，默认 300] [--jobs=N，默认 CPU 数一半]
import { readdirSync } from 'node:fs';
import { runChecks, parseJobs } from './lib/run-checks.mjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const dir = path.dirname(fileURLToPath(import.meta.url));
const arg = (k, d) => process.argv.find(a => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const filter = arg('filter', ''), timeout = Number(arg('timeout', 300)) * 1000;
// 需要额外参数 / 环境才有意义的脚本（不在 check:all 里跑）：check-perf 需要降速，check-sw-fresh 等已在 npm test
const files = readdirSync(dir).filter(f => /^check-.*\.mjs$/.test(f) && f.includes(filter)).sort();
const jobs = parseJobs(process.argv), t0 = Date.now();
console.log(`${files.length} 个脚本，并行数 ${jobs}`);
const results = await runChecks(files.map(f => f.replace(/\.mjs$/, '')), { jobs, timeout, onResult: r => console.log(`… ${r.name} ${r.ok ? '完成' : '失败'} ${r.sec}s`) });
console.log('\n汇总：');
for (const r of results) {
  console.log(`${r.ok ? '✓' : '✗'} ${r.name}.mjs${r.tries > 1 ? (r.ok ? '（重试 1 次后通过）' : '（重试后仍失败）') : ''} ${r.sec}s`);
  if (!r.ok) console.log(r.tail.split('\n').map(l => '    ' + l).join('\n'));
}
const bad = results.filter(r => !r.ok), flaky = results.filter(r => r.ok && r.tries > 1);
console.log(`\n共 ${results.length} 个脚本：通过 ${results.length - bad.length}，失败 ${bad.length}，需重试 ${flaky.length}${flaky.length ? '（' + flaky.map(r => r.name).join('、') + '）' : ''}；用时 ${Math.round((Date.now() - t0) / 1000)}s`);
process.exit(bad.length ? 1 : 0);
