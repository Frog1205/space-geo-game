// Q28 资源泄漏守卫：反复进出 地球 / 月球 / 火星 / 银河 10 轮，renderer.info.memory 的几何体 / 纹理数不应持续增长。先起静态服务器（8000）。
import { chromium } from '../tests/lib/pw.mjs';
import { existsSync } from 'node:fs';
const exe = ['/opt/pw-browsers/chromium', chromium.executablePath()].find(p => existsSync(p));
const b = await chromium.launch({ executablePath: exe, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let bad = 0, n = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log('  ✗', m); } };
const ctx = await b.newContext({ viewport: { width: 1200, height: 800 }, serviceWorkers: 'block' });
await ctx.addInitScript(() => { try { localStorage.setItem('xingtu-progress-v1', JSON.stringify({ xp: 999999, ageAsked: true, onboarded: true })); } catch {} });
const p = await ctx.newPage(); const errs = [];
p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && !/501/.test(m.text()) && errs.push(m.text()));
await p.goto('http://localhost:8000/'); await p.waitForSelector('#btn-start'); await p.waitForFunction(() => window.__game?.hub);
await p.click('#btn-start'); await p.waitForTimeout(800);
const ROUNDS = +process.env.LEAK_ROUNDS || 10, hist = [];
const mem = () => p.evaluate(() => { const m = window.__game.renderer.info.memory; return { g: m.geometries, t: m.textures }; });
const goto = async (fn, test) => {
  await p.evaluate(fn); await p.waitForFunction(test, null, { timeout: 120000 }).catch(() => ok(false, `进入超时：${fn}`));
  await p.waitForTimeout(300);
};
const home = async () => { await p.evaluate(() => document.querySelector('#btn-home').click()); await p.waitForFunction(() => !['earth', 'moon', 'mars', 'galaxy'].some(k => (k === 'earth' ? window.__game.earth : window.__game.planets[k])?.active), null, { timeout: 60000 }).catch(() => ok(false, '回枢纽超时')); await p.waitForTimeout(400); };
for (let r = 1; r <= ROUNDS; r++) {
  await goto(() => window.__game.enterEarth(), () => window.__game.earth.active && !window.__game.earth.fly); await home();
  for (const k of ['Moon', 'Mars', 'Galaxy']) {
    const key = k.toLowerCase();
    await goto(new Function(`return window.__game.enter${k}()`), new Function(`return !!window.__game.planets.${key}?.active`));
    await home();
  }
  hist.push(await mem()); process.stdout.write(`  · 第 ${r} 轮 geometries=${hist[r - 1].g} textures=${hist[r - 1].t}\n`);
}
const a = hist[1], z = hist[ROUNDS - 1];
const grow = (x, y) => (y - x) / Math.max(1, x);
ok(grow(a.g, z.g) <= 0.05, `几何体第 ${ROUNDS} 轮比第 2 轮增长 ${(grow(a.g, z.g) * 100).toFixed(1)}%（${a.g}→${z.g}），超过 5%`);
ok(grow(a.t, z.t) <= 0.05, `纹理第 ${ROUNDS} 轮比第 2 轮增长 ${(grow(a.t, z.t) * 100).toFixed(1)}%（${a.t}→${z.t}），超过 5%`);
ok(!errs.length, '控制台错误：' + errs.slice(0, 3).join(' | '));
console.log(`${n - bad}/${n} 项通过`); await b.close(); process.exit(bad ? 1 : 0);
