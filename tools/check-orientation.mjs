// 横竖屏与窗口缩放（Q13）：iPhone 13 竖→横→竖，PC 1400×860→800×600→1400×860；在枢纽 / 地球 / 月球各检查。先起静态服务器（8000）。
import { chromium, devices } from '../tests/lib/pw.mjs';
import { existsSync } from 'node:fs';
const url = process.argv.find(a => a.startsWith('http')) || 'http://localhost:8000/';
const exe = ['/opt/pw-browsers/chromium', chromium.executablePath()].find(p => existsSync(p));
const b = await chromium.launch({ ...(exe ? { executablePath: exe } : {}), args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let bad = 0, n = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log('  ✗', m); } };

async function run(label, ctxOpt, sizes) {
  console.log('【' + label + '】');
  const ctx = await b.newContext({ ...ctxOpt, serviceWorkers: 'block' });
  await ctx.addInitScript(() => { try { if (!localStorage.getItem('xingtu-progress-v1')) localStorage.setItem('xingtu-progress-v1', JSON.stringify({ xp: 100000, flags: { ageAsked: true, onboarded: true } })); } catch {} });
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && !/501/.test(m.text()) && errs.push(m.text()));
  const wait = (ms) => p.waitForTimeout(ms);
  await p.goto(url); await p.waitForSelector('#btn-start'); await p.click('#btn-start');
  if (await p.locator('#age-skip').isVisible().catch(() => false)) await p.click('#age-skip');
  await p.waitForFunction(() => window.__game?.hub);
  const goHome = async () => { if (await p.locator('#btn-home').isVisible()) { await p.click('#btn-home'); await p.waitForFunction(() => document.querySelector('#btn-home').classList.contains('hidden'), null, { timeout: 60000 }); await wait(400); } };
  const enter = async (sc, fn) => {
    await goHome(); await p.evaluate((f) => window.__game[f](), fn);
    await p.waitForFunction((sc) => { const s = window.__game[sc]; return s && s.active && !s.fly && !document.querySelector('#btn-home').classList.contains('hidden'); }, sc, { timeout: 90000 });
    await wait(500);
  };
  async function inspect(tag, hasCard) {
    const r = await p.evaluate(() => {
      const W = innerWidth, H = innerHeight, c = window.__game.renderer.domElement.getBoundingClientRect();
      const de = document.documentElement;
      return { W, H, cw: Math.round(c.width), ch: Math.round(c.height), sw: de.scrollWidth, sh: de.scrollHeight, bw: document.body.scrollWidth };
    });
    ok(Math.abs(r.cw - r.W) <= 1 && Math.abs(r.ch - r.H) <= 1, `${tag} ①画布 ${r.cw}×${r.ch} 应等于视口 ${r.W}×${r.H}`);
    ok(r.sw <= r.W + 1 && r.bw <= r.W + 1, `${tag} ①不应有横向滚动（scrollWidth ${r.sw} > ${r.W}）`);
    if (hasCard) {
      const c = await p.evaluate(() => {
        const e = document.querySelector('#card'), x = document.querySelector('#card-close'), r = e.getBoundingClientRect(), q = x.getBoundingClientRect();
        const top = document.elementFromPoint(q.x + q.width / 2, q.y + q.height / 2);
        return { vis: !e.classList.contains('hidden'), l: r.left, t: r.top, r: r.right, b: r.bottom, W: innerWidth, H: innerHeight, closeOk: top === x || x.contains(top), cl: q.left, cr: q.right, ct: q.top, cb: q.bottom };
      });
      ok(c.vis, `${tag} ②卡片应已打开`);
      ok(c.l >= -1 && c.t >= -1 && c.r <= c.W + 1 && c.b <= c.H + 1, `${tag} ②卡片超出视口（${Math.round(c.l)},${Math.round(c.t)} → ${Math.round(c.r)},${Math.round(c.b)} / ${c.W}×${c.H}）`);
      ok(c.closeOk && c.cl >= 0 && c.cr <= c.W && c.ct >= 0 && c.cb <= c.H, `${tag} ②关闭按钮应在屏内且可点`);
    }
  }
  async function labels(sc, tag) {
    const r = await p.evaluate((sc) => {
      const s = window.__game[sc], W = innerWidth, H = innerHeight; let shown = 0, out = 0;
      for (const m of s.markers) {
        const e = m.el; if (!e || !e.classList.contains('on')) continue;   // 标签显示靠 .on 类
        const q = e.getBoundingClientRect(); if (!q.width) continue;
        shown++; if (q.right < 0 || q.left > W || q.bottom < 0 || q.top > H) out++;
      }
      return { shown, out };
    }, sc);
    ok(r.shown > 0, `${tag} ③应至少有 1 个可见地标标签（否则检查无效）`);
    ok(r.out === 0, `${tag} ③有 ${r.out}/${r.shown} 个可见地标标签在屏幕外`);
  }
  const scenes = [['hub', null], ['earth', 'enterEarth'], ['moon', 'enterMoon']];
  for (const [w, h] of sizes) {
    await p.setViewportSize({ width: w, height: h }); await wait(700);
    for (const [sc, fn] of scenes) {
      const tag = `${w}×${h} ${sc}`;
      if (sc === 'hub') { await goHome(); await wait(300); await inspect(tag, false); continue; }
      await enter(sc, fn); await inspect(tag, false); await labels(sc, tag);
      const item = await p.evaluate(async (sc) => { const s = window.__game[sc]; const m = s.markers[0]; return m ? m.item || m : null; }, sc);
      if (item) { await p.evaluate((sc) => { const s = window.__game[sc]; window.__game.openCard(s.markers[0].item); }, sc); await wait(500); await inspect(tag, true); await p.evaluate(() => document.querySelector('#card-close')?.click()); await wait(300); }
    }
  }
  ok(errs.length === 0, `${label} 控制台错误：${errs[0]}`);
  await ctx.close();
}
await run('iPhone 13 竖→横→竖', devices['iPhone 13'], [[390, 844], [844, 390], [390, 844]]);
await run('PC 1400×860→800×600→1400×860', { viewport: { width: 1400, height: 860 } }, [[1400, 860], [800, 600], [1400, 860]]);
console.log(`共 ${n} 项断言`);
console.log(bad ? `❌ 横竖屏检查 ${bad} 项未通过` : '横竖屏检查通过');
await b.close(); process.exit(bad ? 1 : 0);
