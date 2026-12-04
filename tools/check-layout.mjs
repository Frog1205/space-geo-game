// 多尺寸布局回归：固定元素不超出视口、互相不重叠。先起静态服务器（8000）。
import { chromium } from 'playwright';
import { existsSync } from 'node:fs';
const exe = ['/opt/pw-browsers/chromium', chromium.executablePath()].find(p => existsSync(p));
const args = ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
const SIZES = [[320, 568], [375, 667], [667, 375], [768, 1024], [1920, 1080]];
const SEL = ['#hud', '#layers', '#guide', '#card', '.quest', '#chat', '#onboard', '#toasts'];
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('✗', m); } };
for (const [w, h] of SIZES) {
  const mobile = w < 800;
  const b = await chromium.launch({ executablePath: exe, args });
  const ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: mobile, isMobile: mobile, deviceScaleFactor: 1, serviceWorkers: 'block' });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.goto('http://localhost:8000/'); await p.click('#btn-start');
  await p.waitForFunction(() => window.__game?.earth && document.querySelector('#title').classList.contains('hidden'), null, { timeout: 60000 }); await p.waitForTimeout(800);
  const rects = (ids) => p.evaluate((ids) => ids.map(sel => { const e = document.querySelector(sel); if (!e || e.classList.contains('hidden')) return null; const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); if (!r.width || !r.height || cs.display === 'none' || cs.visibility === 'hidden') return null; return { sel, l: r.left, t: r.top, r: r.right, b: r.bottom }; }).filter(Boolean), ids);
  const check = async (label) => {
    const rs = await rects(SEL);
    for (const r of rs) ok(r.l >= -1 && r.t >= -1 && r.r <= w + 1 && r.b <= h + 1, `${w}x${h} [${label}] ${r.sel} 超出视口 (${Math.round(r.l)},${Math.round(r.t)},${Math.round(r.r)},${Math.round(r.b)})`);
    for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) {
      const a = rs[i], c = rs[j]; if (a.sel === '#toasts' || c.sel === '#toasts') continue;
      if (mobile && (a.sel === '#chat' || c.sel === '#chat')) continue;   // 手机上聊天是全屏抽屉，覆盖 HUD 是设计如此
      const ox = Math.min(a.r, c.r) - Math.max(a.l, c.l), oy = Math.min(a.b, c.b) - Math.max(a.t, c.t);
      ok(!(ox > 4 && oy > 4), `${w}x${h} [${label}] ${a.sel} 与 ${c.sel} 重叠 ${Math.round(ox)}x${Math.round(oy)}`);
    }
  };
  await p.evaluate(() => window.__game.progress.flag('onboarded', true)); await p.waitForTimeout(200);
  await check('基础');
  // 打开城市卡片
  await p.evaluate(() => { const c = window.__game.earth; const it = c.items?.find?.(i => i.kind === 'city') || null; window.__game.openCard(it || { id: 'beijing', kind: 'city' }); }).catch(() => {});
  await p.waitForTimeout(500); await check('卡片');
  // 开始城市任务（卡片 + 任务面板同时出现）
  await p.evaluate(() => document.querySelector('#card-quest, [data-quest-start], .quest-start')?.click()); await p.waitForTimeout(400); await check('卡片+任务');
  await p.evaluate(() => document.querySelector('#guide-chat')?.click()); await p.waitForTimeout(400); await check('聊天');
  ok(errs.length === 0, `${w}x${h} 控制台错误 ${errs[0]}`);
  await b.close();
}
console.log(bad ? `不达标 ${bad} 项` : '多尺寸布局检查通过'); process.exit(bad ? 1 : 0);
