// Q36/Q37 HUD（横屏另检查 HUD 不进入画面中央 40%） 各宽度（及横屏）下不溢出：子元素与按钮都在视口内、按钮互不重叠、等级条宽度 ≥ 48px。先起静态服务器（8000）。
import { chromium } from '../tests/lib/pw.mjs';
import { existsSync } from 'node:fs';
const url = process.argv.find(a => a.startsWith('http')) || 'http://localhost:8000/';
const exe = ['/opt/pw-browsers/chromium', chromium.executablePath()].find(p => existsSync(p));
const b = await chromium.launch({ ...(exe ? { executablePath: exe } : {}), args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let bad = 0, n = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log('  ✗', m); } };
const SIZES = [[320, 640], [360, 740], [375, 812], [390, 844], [414, 896], [480, 800], [600, 900], [768, 1024], [900, 1100], [1024, 768], [667, 375], [844, 390]];
for (const [w, h] of SIZES) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: w < 900, isMobile: w < 900, serviceWorkers: 'block' });
  await ctx.addInitScript(() => { try { localStorage.setItem('xingtu-progress-v1', JSON.stringify({ xp: 100000, ageAsked: true, onboarded: true })); } catch {} });
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && !/501/.test(m.text()) && errs.push(m.text()));
  await p.goto(url); await p.waitForSelector('#btn-start'); await p.waitForFunction(() => window.__game?.hub, null, { timeout: 90000 });
  await p.click('#btn-start'); await p.waitForTimeout(800);
  const check = async (label) => {
    const r = await p.evaluate(() => {
      const hud = document.querySelector('#hud'), out = [];
      if (!hud || getComputedStyle(hud).display === 'none') return ['#hud 不可见'];
      const vis = e => { const q = e.getBoundingClientRect(), cs = getComputedStyle(e); return q.width > 0 && q.height > 0 && cs.visibility !== 'hidden' && !e.closest('.hidden'); };
      const name = e => e.id || (e.textContent || '').trim().slice(0, 6) || e.className;
      const kids = [...hud.querySelectorAll('*')].filter(vis);
      for (const e of kids) { const q = e.getBoundingClientRect(); if (q.left < -0.5 || q.right > innerWidth + 0.5 || q.top < -0.5 || q.bottom > innerHeight + 0.5) out.push(`溢出视口 ${name(e)}（${Math.round(q.left)}–${Math.round(q.right)}）`); }
      const btns = kids.filter(e => e.matches('button, .btn, [role=button]'));
      for (let i = 0; i < btns.length; i++) for (let j = i + 1; j < btns.length; j++) {
        if (btns[i].contains(btns[j]) || btns[j].contains(btns[i])) continue;
        const a = btns[i].getBoundingClientRect(), c = btns[j].getBoundingClientRect();
        if (Math.min(a.right, c.right) - Math.max(a.left, c.left) > 1 && Math.min(a.bottom, c.bottom) - Math.max(a.top, c.top) > 1) out.push(`按钮重叠 ${name(btns[i])} / ${name(btns[j])}`);
      }
      if (innerWidth > innerHeight && innerWidth < 900) { const hb = Math.max(...kids.map(e => e.getBoundingClientRect().bottom)); if (hb > innerHeight * 0.3) out.push(`横屏 HUD 底部 ${Math.round(hb)}px 进入画面中央 40%（> ${Math.round(innerHeight * 0.3)}）`); }
      const bar = [...hud.querySelectorAll('[id*=level], [class*=level], [class*=xp], [id*=xp]')].filter(vis).map(e => e.getBoundingClientRect().width).filter(x => x > 0);
      const barMax = bar.length ? Math.max(...bar) : null;
      if (barMax !== null && barMax < 48) out.push(`等级条过窄 ${Math.round(barMax)}px`);
      return out;
    });
    ok(!r.length, `${w}×${h} ${label}：${r.slice(0, 4).join('；')}`);
  };
  await check('枢纽');
  await p.evaluate(() => window.__game.enterEarth());
  await p.waitForFunction(() => window.__game.earth.active && !window.__game.earth.fly, null, { timeout: 120000 }); await p.waitForTimeout(600);
  await check('地球');
  ok(errs.length === 0, `${w}×${h} 控制台错误 ${errs[0]}`);
  await ctx.close();
}
console.log(`${n - bad}/${n} 项通过`); await b.close(); process.exit(bad ? 1 : 0);
