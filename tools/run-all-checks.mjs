// npm run check:all：依次运行 tools/check-*.mjs（需要先在 8000 端口起静态服务器），失败的脚本自动重试 1 次，最后汇总。
// 用法：node tools/run-all-checks.mjs [--filter=子串] [--timeout=秒，默认 300]
import { readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const dir = path.dirname(fileURLToPath(import.meta.url));
const arg = (k, d) => process.argv.find(a => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const filter = arg('filter', ''), timeout = Number(arg('timeout', 300)) * 1000;
// 需要额外参数 / 环境才有意义的脚本（不在 check:all 里跑）：check-perf 需要降速，check-sw-fresh 等已在 npm test
const SKIP = new Set(['check-perf.mjs', 'check-budget.mjs'].filter(() => false));
const files = readdirSync(dir).filter(f => /^check-.*\.mjs$/.test(f) && f.includes(filter) && !SKIP.has(f)).sort();
const results = [];
for (const f of files) {
  let ok = false, tries = 0, t0 = Date.now(), tail = '';
  while (!ok && tries < 2) {
    tries++;
    const r = spawnSync(process.execPath, [path.join(dir, f)], { cwd: path.resolve(dir, '..'), encoding: 'utf8', timeout, env: { ...process.env } });
    ok = r.status === 0;
    if (!ok) tail = ((r.stdout || '') + (r.stderr || '')).trim().split('\n').slice(-4).join('\n');
  }
  results.push({ f, ok, tries, sec: Math.round((Date.now() - t0) / 1000), tail });
  console.log(`${ok ? '✓' : '✗'} ${f}${tries > 1 ? (ok ? '（重试 1 次后通过）' : '（重试后仍失败）') : ''} ${results.at(-1).sec}s`);
  if (!ok) console.log(tail.split('\n').map(l => '    ' + l).join('\n'));
}
const bad = results.filter(r => !r.ok), flaky = results.filter(r => r.ok && r.tries > 1);
console.log(`\n共 ${results.length} 个脚本：通过 ${results.length - bad.length}，失败 ${bad.length}，需重试 ${flaky.length}${flaky.length ? '（' + flaky.map(r => r.f).join('、') + '）' : ''}`);
process.exit(bad.length ? 1 : 0);
