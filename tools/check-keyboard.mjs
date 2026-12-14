// H9 月球 / 火星 / 银河键盘操作回归：方向键与 +/- 应改变相机位置。先起静态服务器（8000）。
import { chromium } from '../tests/lib/pw.mjs';
import { existsSync } from 'node:fs';
const exe = ['/opt/pw-browsers/chromium', chromium.executablePath()].find(p => existsSync(p));
const args = ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('✗', m); } };
const b = await chromium.launch({ executablePath: exe, args });
const ctx = await b.newContext({ viewport: { width: 1400, height: 860 }, serviceWorkers: 'block' });
const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e)));
await p.goto('http://localhost:8000/'); await p.waitForFunction(() => window.__game?.earth, null, { timeout: 120000 });
await p.click('#btn-start'); await p.waitForFunction(() => document.querySelector('#title').classList.contains('hidden'), null, { timeout: 60000 });
await p.evaluate(() => { const g = window.__game; g.progress.flag('onboarded', true); g.progress.state.xp = 999999; g.hub.refresh(); });
const cam = (k) => p.evaluate((k) => { const c = window.__game[k].camera.position; return [c.x, c.y, c.z]; }, k);
const dist = (a) => Math.hypot(...a), delta = (a, c) => Math.hypot(a[0] - c[0], a[1] - c[1], a[2] - c[2]);
for (const [k, enter] of [['earth', 'enterEarth'], ['moon', 'enterMoon'], ['mars', 'enterMars'], ['galaxy', 'enterGalaxy']]) {
  if (k !== 'earth') { await p.click('#btn-home'); await p.waitForFunction(() => window.__game.hub && !document.querySelector('#hub-labels')?.classList.contains('hidden'), null, { timeout: 15000 }).catch(() => {}); await p.waitForTimeout(1500); }
  await p.evaluate((f) => window.__game[f](), enter); await p.waitForTimeout(4000);
  await p.evaluate(() => document.querySelector('#toasts').innerHTML = '');
  await p.focus('canvas').catch(() => {}); await p.evaluate(() => document.activeElement?.blur?.());
  for (const key of ['ArrowLeft', 'ArrowUp']) {
    const a = await cam(k); await p.keyboard.press(key); await p.keyboard.press(key); await p.waitForTimeout(500);
    ok(delta(a, await cam(k)) > 1e-4, `${k} 按 ${key} 相机没动`);
  }
  for (const [key, dir] of [['+', -1], ['-', 1]]) {
    const a = dist(await cam(k)); for (let i = 0; i < 3; i++) await p.keyboard.press(key); await p.waitForTimeout(600);
    const d = dist(await cam(k)); ok((d - a) * dir > 1e-4, `${k} 按 ${key} 距离应${dir < 0 ? '变近' : '变远'}：${a.toFixed(3)} → ${d.toFixed(3)}`);
  }
}
ok(errs.length === 0, `页面异常 ${errs[0]}`);
await b.close();
console.log(bad ? `✗ ${bad} 项失败` : '✓ check-keyboard 通过'); process.exit(bad ? 1 : 0);
