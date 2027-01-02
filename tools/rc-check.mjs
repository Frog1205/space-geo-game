// Q81 npm run rc：发布前一键检查。依次运行 npm test、sw 新鲜度、首屏预算、静态包（生成 / 一致性 / 冒烟），输出汇总；任一失败退出码为 1。
// 用法：node tools/rc-check.mjs [--skip-test]（--skip-test 只跑后两项，用于自检）
import { spawnSync } from 'node:child_process';
const root = new URL('../', import.meta.url).pathname;
const steps = [
  ...(process.argv.includes('--skip-test') ? [] : [['npm test', 'npm', ['test']]]),
  ['sw 缓存清单新鲜度', process.execPath, ['tools/check-sw-fresh.mjs']],
  ['首屏体积预算', process.execPath, ['tools/check-budget.mjs']],
  ['静态包生成（dist/）', process.execPath, ['tools/build-static.mjs']],
  ['静态包与源码一致', process.execPath, ['tools/verify-dist.mjs']],
  ['静态包冒烟（PC + iPhone 13）', process.execPath, ['tests/smoke.mjs', '--base=dist']],
  ['静态包子路径冒烟（/space-geo-game/，SW 离线）', process.execPath, ['tests/smoke.mjs', '--base=dist', '--prefix=/space-geo-game/']],
];
const rows = [];
for (const [name, cmd, args] of steps) {
  const t0 = Date.now();
  const r = spawnSync(cmd, args, { cwd: root, encoding: 'utf8' });
  const ok = r.status === 0;
  const tail = ok ? '' : ((r.stdout || '') + (r.stderr || '')).trim().split('\n').slice(-3).join(' | ');
  rows.push({ name, ok, sec: ((Date.now() - t0) / 1000).toFixed(0), tail });
}
console.log('\n=== 发布前检查汇总 ===');
for (const r of rows) console.log(`${r.ok ? '✅' : '❌'} ${r.name}（${r.sec}s）${r.tail ? '\n   ' + r.tail : ''}`);
const bad = rows.filter(r => !r.ok).length;
console.log(bad ? `\n${bad} 项失败` : '\n全部通过（check:all / playtest / 真机仍需另行运行，见 docs/发布候选清单.md）');
process.exit(bad ? 1 : 0);
