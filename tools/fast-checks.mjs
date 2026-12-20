// Q89 快速检查：按改动文件映射到相关 check 脚本（见 tools/lib/check-map.mjs）。需先在 8000 端口起静态服务器。
// 用法：node tools/fast-checks.mjs [--base=origin/dev] [--dry] [--thorough] | --verify（只断言映射覆盖所有 check 脚本，已在 npm test 里）
// 实测耗时（云端软件渲染，12-20）：仅改 css/ 时约 9 分钟（CORE ≈ 6.5 分钟 + 快速 CSS 脚本 ≈ 2.5 分钟，按 check:all 单项耗时累加）（见看板 Q89）；无映射命中时只跑 CORE 9 个（约 6–7 分钟）。--thorough 加跑慢脚本。
import { readdirSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { CORE, MAP, FULL_ONLY } from './lib/check-map.mjs';
const all = readdirSync(new URL('.', import.meta.url)).filter(f => /^check-.*\.mjs$/.test(f)).map(f => f.replace(/\.mjs$/, ''));
const mapped = new Set([...CORE, ...FULL_ONLY, ...MAP.flatMap(m => [...m[1], ...(m[2] || [])])]);
if (process.argv.includes('--verify')) {
  const missing = all.filter(f => !mapped.has(f)), ghost = [...mapped].filter(f => !all.includes(f));
  if (missing.length || ghost.length) { if (missing.length) console.log('✗ 未映射的检查脚本（加入 MAP / CORE，或明确列入 FULL_ONLY）：', missing.join(' ')); if (ghost.length) console.log('✗ 映射里引用了不存在的脚本：', ghost.join(' ')); process.exit(1); }
  console.log(`check-map 覆盖检查通过（${all.length} 个脚本）`); process.exit(0);
}
const base = process.argv.find(a => a.startsWith('--base='))?.slice(7) || 'origin/dev';
const git = (args) => spawnSync('git', args, { encoding: 'utf8' }).stdout.split('\n').filter(Boolean);
const changed = [...new Set([...git(['diff', '--name-only', base]), ...git(['ls-files', '--others', '--exclude-standard'])])];
const thorough = process.argv.includes('--thorough');   // 加跑慢脚本（css-snapshot、overlay-stack 等）
const pick = new Set(CORE);
for (const f of changed) {
  for (const [re, list, slow = []] of MAP) if (re.test(f)) [...list, ...(thorough ? slow : [])].forEach(s => pick.add(s));
  const m = /^tools\/(check-[\w-]+)\.mjs$/.exec(f); if (m) pick.add(m[1]);
}
const run = [...pick].filter(s => all.includes(s) && existsSync(new URL(`${s}.mjs`, import.meta.url))).sort();
console.log(`改动 ${changed.length} 个文件 → 运行 ${run.length} 个检查：${run.join(' ')}`);
if (process.argv.includes('--dry')) process.exit(0);
const fails = [];
for (const s of run) {
  const t0 = Date.now(); let ok = false;
  for (let i = 0; i < 2 && !ok; i++) ok = spawnSync(process.execPath, [new URL(`${s}.mjs`, import.meta.url).pathname], { encoding: 'utf8', timeout: 300000 }).status === 0;
  console.log(`${ok ? '✓' : '✗'} ${s} ${Math.round((Date.now() - t0) / 1000)}s`); if (!ok) fails.push(s);
}
console.log(fails.length ? `失败：${fails.join(' ')}` : '快速检查全部通过'); process.exit(fails.length ? 1 : 0);
