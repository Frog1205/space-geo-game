// Q34 屏幕旋转与窗口缩放回归：打开浮层后反复改视口，canvas 跟随、浮层不超出新视口、打开状态保持、无控制台错误。先起静态服务器（8000）。
import { chromium, devices } from '../tests/lib/pw.mjs';
import { existsSync } from 'node:fs';
const url = process.argv.find(a => a.startsWith('http')) || 'http://localhost:8000/';
const exe = ['/opt/pw-browsers/chromium', chromium.executablePath()].find(p => existsSync(p));
const b = await chromium.launch({ ...(exe ? { executablePath: exe } : {}), args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let bad = 0, n = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log('  ✗', m); } };
const STATES = {
  卡片: { open: () => window.__game.openCard([...window.__game.earth.items.values()].find(x => x.item.kind === 'city').item), sel: '#card' },
  小星: { open: () => document.querySelector('#guide-chat').click(), sel: '#chat' },
  图鉴: { open: () => document.querySelector('#btn-passport').click(), sel: '#passport' },
  猜地点: { open: () => document.querySelector('#btn-guess').click(), sel: '#guess' },
};
const PLANS = { mobile: [[844, 390], [390, 844], [844, 390], [390, 844]], pc: [[480, 700], [1920, 1080], [1400, 860], [480, 700]] };
for (const mode of ['mobile', 'pc']) for (const [name, st] of Object.entries(STATES)) {
  const tag = `${mode} ${name}`;
  const ctx = await b.newContext(mode === 'pc' ? { viewport: { width: 1400, height: 860 }, serviceWorkers: 'block' } : { ...devices['iPhone 13'], serviceWorkers: 'block' });
  await ctx.addInitScript(() => { try { if (!localStorage.getItem('xingtu-progress-v1')) localStorage.setItem('xingtu-progress-v1', JSON.stringify({ xp: 100000, ageAsked: true, onboarded: true })); } catch {} });
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && !/501/.test(m.text()) && errs.push(m.text()));
  const wait = (ms) => p.waitForTimeout(ms);
  await p.goto(url); await p.waitForSelector('#btn-start'); await p.waitForFunction(() => window.__game?.hub, null, { timeout: 60000 });
  await p.click('#btn-start'); await wait(600);
  await p.evaluate(() => window.__game.enterEarth());
  await p.waitForFunction(() => window.__game.earth.active && !window.__game.earth.fly, null, { timeout: 90000 }); await wait(500);
  await p.evaluate(st.open, null); await wait(900);
  const isOpen = () => p.evaluate((s) => { const e = document.querySelector(s); return !!e && !e.classList.contains('hidden') && getComputedStyle(e).display !== 'none'; }, st.sel);
  if (name === '猜地点') await p.waitForFunction(() => window.__game.guessState(), null, { timeout: 15000 }).catch(() => {});
  ok(await isOpen(), `${tag}：应先打开`);
  for (const [w, h] of PLANS[mode]) {
    await p.setViewportSize({ width: w, height: h }); await wait(900);
    const r = await p.evaluate(({ s }) => {
      const cv = document.querySelector('canvas'), e = document.querySelector(s), q = e.getBoundingClientRect();
      const box = e.classList.contains('modal') ? (e.querySelector('.modal-box, :scope > div') || e) : e, bq = box.getBoundingClientRect();
      const hud = document.querySelector('#hud').getBoundingClientRect();
      return { cw: cv.clientWidth, ch: cv.clientHeight, iw: innerWidth, ih: innerHeight, l: bq.left, t: bq.top, r: bq.right, b: bq.bottom, hudR: hud.right, hudB: hud.bottom, open: !e.classList.contains('hidden') };
    }, { s: st.sel });
    ok(Math.abs(r.cw - r.iw) <= 1 && Math.abs(r.ch - r.ih) <= 1, `${tag} ${w}x${h}：canvas 应跟随视口（${r.cw}x${r.ch} vs ${r.iw}x${r.ih}）`);
    ok(r.open, `${tag} ${w}x${h}：旋转 / 缩放后浮层应保持打开`);
    ok(r.l >= -1 && r.t >= -1 && r.r <= r.iw + 1 && r.b <= r.ih + 1, `${tag} ${w}x${h}：浮层超出视口 (${Math.round(r.l)},${Math.round(r.t)},${Math.round(r.r)},${Math.round(r.b)})`);
    ok(r.hudR <= r.iw + 1 && r.hudB <= r.ih + 1, `${tag} ${w}x${h}：HUD 超出视口`);
  }
  // 状态仍可正常关闭
  await p.keyboard.press('Escape'); await wait(500);
  if (name !== '猜地点') ok(!(await isOpen()), `${tag}：缩放后 Esc 仍应能关闭`);
  ok(errs.length === 0, `${tag}：控制台错误 ${errs[0]}`);
  await ctx.close();
}
console.log(`${n - bad}/${n} 项通过`); await b.close(); process.exit(bad ? 1 : 0);
