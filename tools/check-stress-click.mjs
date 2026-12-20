// Q33 快速操作竞态压力测试：固定种子随机快速点击 HUD、切换天体、开关浮层、连发 Esc / history.back（每种设备 30 秒）。先起静态服务器（8000）。
// 断言：无未捕获异常 / 控制台错误；结束后 window.__game 仍可用，能回到地球并开卡片。
import { chromium, devices, launchBrowser } from '../tests/lib/browser.mjs';
import { existsSync } from 'node:fs';
const url = process.argv.find(a => a.startsWith('http')) || 'http://localhost:8000/';
const SECS = Number(process.env.SECS || 30);
const b = await launchBrowser();
let bad = 0, n = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log('  ✗', m); } };
for (const mode of ['pc', 'mobile']) {
  let seed = Number(process.env.SEED || 33) + (mode === 'pc' ? 0 : 1); const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32;
  const ctx = await b.newContext(mode === 'pc' ? { viewport: { width: 1400, height: 860 }, serviceWorkers: 'block' } : { ...devices['iPhone 13'], serviceWorkers: 'block' });
  await ctx.addInitScript(() => { try { if (!localStorage.getItem('xingtu-progress-v1')) localStorage.setItem('xingtu-progress-v1', JSON.stringify({ xp: 100000, ageAsked: true, onboarded: true })); } catch {} });
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && !/501/.test(m.text()) && errs.push(m.text()));
  await p.goto(url); await p.waitForSelector('#btn-start'); await p.waitForFunction(() => window.__game?.hub, null, { timeout: 60000 });
  await p.click('#btn-start'); await p.waitForTimeout(600);
  await p.evaluate(() => window.__game.enterEarth());
  await p.waitForFunction(() => window.__game.earth.active && !window.__game.earth.fly, null, { timeout: 90000 }); await p.waitForTimeout(500);
  const BTNS = ['#btn-home', '#btn-detective', '#btn-guess', '#btn-craft', '#btn-daily', '#btn-search', '#btn-passport', '#btn-settings', '#guide-chat', '#card-fly', '#card-ask', '#btn-postcard', '#g-quit', '#q-exit'];
  const t0 = Date.now(); let acts = 0;
  while (Date.now() - t0 < SECS * 1000) {
    const r = rnd();
    try {
      if (r < 0.5) { const s = BTNS[Math.floor(rnd() * BTNS.length)]; await p.evaluate((s) => document.querySelector(s)?.click(), s); }
      else if (r < 0.62) { const k = ['enterEarth', 'enterMoon', 'enterMars', 'enterGalaxy'][Math.floor(rnd() * 4)]; await p.evaluate((k) => window.__game[k]?.(), k); }
      else if (r < 0.77) await p.evaluate((u) => { const g = window.__game; const items = g.earth.active ? [...g.earth.items.values()] : []; if (items.length) g.openCard(items[Math.floor(u * items.length)].item); }, rnd());
      else if (r < 0.9) await p.keyboard.press('Escape');
      else await p.evaluate(() => history.back());
    } catch (e) {
      // Q87：history.back() 可能把页面退到应用之外（about:blank），此时 window.__game 为 undefined——是驱动导航所致，不是游戏崩溃；下面的"回到应用"逻辑会把页面拉回来
      const left = !p.url().startsWith(url) || await p.evaluate(() => !window.__game).catch(() => true);
      if (!/Execution context|navigation|Target closed/.test(String(e)) && !(left && /Cannot read properties of undefined/.test(String(e)))) errs.push('驱动错误 ' + e.message);
    }
    acts++; await p.waitForTimeout(40 + Math.floor(rnd() * 120));
    if (!p.url().startsWith(url) || !(await p.evaluate(() => !!window.__game?.hub).catch(() => false))) { await p.goto(url); await p.waitForFunction(() => window.__game?.hub, null, { timeout: 60000 }); await p.click('#btn-start'); await p.waitForTimeout(500); }
  }
  // 收尾：清掉所有浮层，回到地球，开卡片
  for (let i = 0; i < 8; i++) { await p.keyboard.press('Escape'); await p.waitForTimeout(150); }
  await p.waitForTimeout(1500);
  const alive = await p.evaluate(() => !!window.__game && typeof window.__game.enterEarth === 'function').catch(() => false);
  ok(alive, `${mode}：window.__game 应仍可用`);
  if (alive) {
    await p.evaluate(() => { const hb = document.querySelector('#btn-home'); if (hb && !hb.classList.contains('hidden')) hb.click(); }); await p.waitForTimeout(1200);
    await p.evaluate(() => window.__game.enterEarth());
    const entered = await p.waitForFunction(() => window.__game.earth.active && !window.__game.earth.fly, null, { timeout: 60000 }).then(() => true).catch(() => false);
    ok(entered, `${mode}：压力后应能再次进入地球`);
    await p.evaluate(() => window.__game.openCard([...window.__game.earth.items.values()].find(x => x.item.kind === 'city').item)); await p.waitForTimeout(700);
    ok(await p.evaluate(() => !document.querySelector('#card').classList.contains('hidden')), `${mode}：压力后应能打开卡片`);
  }
  ok(errs.length === 0, `${mode}：${acts} 次操作后的异常 / 错误：${errs.slice(0, 3).join(' | ')}`);
  console.log(`  ${mode}：${acts} 次随机操作`);
  await ctx.close();
}
console.log(`${n - bad}/${n} 项通过`); await b.close(); process.exit(bad ? 1 : 0);
