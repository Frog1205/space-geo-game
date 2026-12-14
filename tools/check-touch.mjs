// 触控手势回归（Q12）：iPhone 13 与 Pixel 7，用 CDP Input.dispatchTouchEvent 发真实触摸。先起静态服务器（8000）。
// 覆盖：单指拖动转动、双指张合（受 min/max 限制且不触发页面缩放）、轻点地标开卡片、从地标拖动不误触、
//       卡片 / 聊天面板内滑动不转动地球、月球场景重复拖动与轻点。
import { chromium, devices } from '../tests/lib/pw.mjs';
import { existsSync } from 'node:fs';
const url = process.argv.find(a => a.startsWith('http')) || 'http://localhost:8000/';
const exe = ['/opt/pw-browsers/chromium', chromium.executablePath()].find(p => existsSync(p));
const b = await chromium.launch({ ...(exe ? { executablePath: exe } : {}), args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let bad = 0, n = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log('  ✗', m); } };

async function run(name) {
  console.log('【' + name + '】');
  const ctx = await b.newContext({ ...devices[name], serviceWorkers: 'block' });
  await ctx.addInitScript(() => { try { if (!localStorage.getItem('xingtu-progress-v1')) localStorage.setItem('xingtu-progress-v1', JSON.stringify({ xp: 100000, flags: { ageAsked: true, onboarded: true } })); } catch {} });
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && !/501/.test(m.text()) && errs.push(m.text()));
  const cdp = await ctx.newCDPSession(p);
  const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((q, i) => ({ x: q.x, y: q.y, id: i })) });
  const wait = (ms) => p.waitForTimeout(ms);
  async function drag(from, to, steps = 12) {
    await touch('touchStart', [from]);
    for (let i = 1; i <= steps; i++) { await touch('touchMove', [{ x: from.x + (to.x - from.x) * i / steps, y: from.y + (to.y - from.y) * i / steps }]); await wait(16); }
    await touch('touchEnd', []); await wait(400);
  }
  async function tap(pt) { await touch('touchStart', [pt]); await wait(60); await touch('touchEnd', []); await wait(500); }
  async function pinch(c, r0, r1, steps = 12) {
    const at = (r) => [{ x: c.x - r, y: c.y }, { x: c.x + r, y: c.y }];
    await touch('touchStart', at(r0));
    for (let i = 1; i <= steps; i++) { await touch('touchMove', at(r0 + (r1 - r0) * i / steps)); await wait(16); }
    await touch('touchEnd', []); await wait(500);
  }
  const cam = (sc) => p.evaluate((sc) => { const c = window.__game[sc].camera.position; return { az: Math.atan2(c.x, c.z), d: c.length() }; }, sc);
  const scale = () => p.evaluate(() => window.visualViewport.scale);
  const cardOpen = () => p.evaluate(() => !document.querySelector('#card').classList.contains('hidden'));
  const closeCard = async () => { await p.evaluate(() => window.__game.closeCard?.() ?? document.querySelector('#card-close')?.click()); await wait(300); };
  const angDiff = (a, c) => Math.abs(Math.atan2(Math.sin(a - c), Math.cos(a - c)));
  // 找一个朝向镜头、屏幕中部、不被界面遮挡的地标
  const markerPt = (sc) => p.evaluate((sc) => {
    const s = window.__game[sc], w = innerWidth, h = innerHeight;
    for (const m of s.markers) {
      if (s.markerVisible && !s.markerVisible(m)) continue;
      if (!s.facing(m.pos)) continue;
      const q = s.screenPos(m.pos);
      if (q.x > w * 0.2 && q.x < w * 0.8 && q.y > h * 0.3 && q.y < h * 0.6) return q;
    }
    return null;
  }, sc);
  async function scene(sc, enter) {
    await p.evaluate((e) => window.__game[e](), enter);
    await p.waitForFunction((sc) => { const s = window.__game[sc]; return s && s.active && s.controls.enabled && !s.fly && !document.querySelector('#btn-home').classList.contains('hidden'); }, sc, { timeout: 90000 });
    await p.evaluate((sc) => { const s = window.__game[sc]; s.controls.autoRotate = false; s.controls.enableDamping = false; s.camera.position.setLength(3.4); }, sc);
    await wait(500);
  }
  async function basics(sc, enter, label) {
    await scene(sc, enter);
    const { innerWidth: W, innerHeight: H } = await p.evaluate(() => ({ innerWidth, innerHeight }));
    const mid = { x: W / 2, y: H * 0.72 };   // 避开卡片与顶部 HUD
    let a = await cam(sc);
    await drag(mid, { x: mid.x - 120, y: mid.y }); let z = await cam(sc);
    ok(angDiff(a.az, z.az) > 0.05, `${label} ①单指拖动后方位角应改变（${a.az.toFixed(3)}→${z.az.toFixed(3)}）`);
    const pt = await markerPt(sc);
    if (!pt) { ok(false, `${label} 找不到屏幕中部的可见地标`); return; }
    await closeCard();
    await tap(pt);
    ok(await cardOpen(), `${label} ③轻点地标应打开卡片`);
    await closeCard();
    // ④ 从地标开始拖动 > 10px 后松手：不应打开卡片
    const pt2 = await markerPt(sc) || pt;
    await drag(pt2, { x: pt2.x + 8, y: pt2.y + 30 });
    ok(!(await cardOpen()), `${label} ④从地标拖动后不应打开卡片`);
    return { W, H, mid };
  }

  await p.goto(url); await p.waitForSelector('#btn-start'); await p.click('#btn-start');
  if (await p.locator('#age-skip').isVisible().catch(() => false)) await p.click('#age-skip');
  await p.waitForFunction(() => window.__game?.hub);
  const r = await basics('earth', 'enterEarth', '地球');
  if (r) {
    const { W, H, mid } = r;
    // ② 双指张合
    const d0 = (await cam('earth')).d;
    await pinch({ x: W / 2, y: H * 0.6 }, 40, 140);
    const d1 = (await cam('earth')).d;
    console.log(`  距离 ${d0.toFixed(2)}→${d1.toFixed(2)}`);
    ok(d1 < d0 - 0.1, `②双指张开应拉近（${d0.toFixed(2)}→${d1.toFixed(2)}）`);
    for (let i = 0; i < 4; i++) await pinch({ x: W / 2, y: H * 0.6 }, 30, Math.min(W / 2 - 10, 150));
    const dmin = (await cam('earth')).d; ok(dmin >= 1.22 - 0.02, `②拉近不应小于 minDistance 1.22（${dmin.toFixed(2)}）`);
    for (let i = 0; i < 5; i++) await pinch({ x: W / 2, y: H * 0.6 }, Math.min(W / 2 - 10, 150), 20);
    const dmax = (await cam('earth')).d; ok(dmax <= 6 + 0.02 && dmax > d1, `②捏合应拉远且不超过 maxDistance 6（${dmax.toFixed(2)}）`);
    ok(Math.abs((await scale()) - 1) < 0.001, `②页面缩放应保持 1（${await scale()}）`);
    await p.evaluate(() => window.__game.earth.camera.position.setLength(3.4)); await wait(300);
    // ⑤ 卡片内滑动不转动地球
    const pt = await markerPt('earth');
    if (pt) {
      await tap(pt);
      if (await cardOpen()) {
        const box = await p.evaluate(() => { const r = document.querySelector('#card').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, sh: document.querySelector('#card').scrollHeight, ch: document.querySelector('#card').clientHeight }; });
        const a = await cam('earth'); const st0 = await p.evaluate(() => document.querySelector('#card').scrollTop);
        await drag({ x: box.x, y: box.y + 50 }, { x: box.x, y: box.y - 50 });
        const z = await cam('earth'); const st1 = await p.evaluate(() => document.querySelector('#card').scrollTop);
        ok(angDiff(a.az, z.az) < 0.01 && Math.abs(a.d - z.d) < 0.01, `⑤卡片内滑动不应转动地球（方位角 ${a.az.toFixed(3)}→${z.az.toFixed(3)}）`);
        if (box.sh > box.ch + 4) ok(st1 > st0, `⑤卡片可滚动时应滚动（scrollTop ${st0}→${st1}）`);
        await closeCard();
      } else ok(false, '⑤未能打开卡片');
    }
    // ⑤ 聊天面板
    await p.evaluate(() => document.querySelector('#guide-chat')?.click()); await wait(500);
    const chat = await p.evaluate(() => { const l = document.querySelector('.chat-log'); const r = l.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, vis: r.height > 0 }; });
    if (chat.vis) {
      const a = await cam('earth');
      await drag({ x: chat.x, y: chat.y + 40 }, { x: chat.x - 60, y: chat.y - 40 });
      const z = await cam('earth');
      ok(angDiff(a.az, z.az) < 0.01, `⑤聊天面板内滑动不应转动地球（${a.az.toFixed(3)}→${z.az.toFixed(3)}）`);
    } else ok(false, '⑤聊天面板未打开');
    await p.evaluate(() => document.querySelector('[data-chat-close]')?.click()); await wait(300);
  }
  // ⑥ 月球：重复 ①③
  await p.click('#btn-home'); await p.waitForFunction(() => document.querySelector('#btn-home').classList.contains('hidden'), null, { timeout: 60000 }); await wait(500);
  await basics('moon', 'enterMoon', '月球');
  ok(errs.length === 0, `控制台错误：${errs[0]}`);
  console.log('  拖动/拉近/拉远/卡片内/聊天内 数值见断言；视口缩放', await scale());
  await ctx.close();
}
for (const n of ['iPhone 13', 'Pixel 7']) await run(n);
console.log(`共 ${n} 项断言`);
console.log(bad ? `❌ 触控检查 ${bad} 项未通过` : '触控检查通过');
await b.close(); process.exit(bad ? 1 : 0);
