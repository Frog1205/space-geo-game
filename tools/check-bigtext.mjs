// 长辈大字档检查（Q14）：产品的"大字"= 设置里的"长辈"年龄档（body.age-senior，字号为 px，不随根字号缩放，故不测根字号 150%/200%）。
// iPhone 13 与 PC，依次打开 标题 / 枢纽 / 卡片 / 小星聊天 / 设置 / 侦探模式 / 图鉴，断言：
//   可见按钮最小 44×44、无横向滚动、按钮 / 文字不被裁切（scrollWidth ≤ clientWidth）、可见按钮两两不重叠。先起静态服务器（8000）。
import { chromium, devices } from '../tests/lib/pw.mjs';
import { existsSync } from 'node:fs';
const url = process.argv.find(a => a.startsWith('http')) || 'http://localhost:8000/';
const exe = ['/opt/pw-browsers/chromium', chromium.executablePath()].find(p => existsSync(p));
const b = await chromium.launch({ ...(exe ? { executablePath: exe } : {}), args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let bad = 0, n = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log('  ✗', m); } };

async function audit(p, tag) {
  const r = await p.evaluate(() => {
    const W = innerWidth, H = innerHeight, de = document.documentElement;
    const vis = (e) => { const s = getComputedStyle(e), q = e.getBoundingClientRect(); if (s.display === 'none' || s.visibility === 'hidden' || +s.opacity === 0 || q.width < 1 || q.height < 1) return null; if (q.right < 0 || q.left > W || q.bottom < 0 || q.top > H) return null; for (let a = e; a && a !== document.body; a = a.parentElement) { if (a.classList.contains('hidden') || getComputedStyle(a).display === 'none') return null; } const t = document.elementFromPoint(Math.min(W - 1, Math.max(0, q.left + q.width / 2)), Math.min(H - 1, Math.max(0, q.top + q.height / 2))); if (!t || !(t === e || e.contains(t) || t.contains(e))) return null; return q; };   // 被弹层盖住的不算
    const name = (e) => (e.id ? '#' + e.id : (e.className && typeof e.className === 'string' ? '.' + e.className.split(' ')[0] : e.tagName)) + ':' + (e.textContent || '').trim().slice(0, 8);
    const btns = [...document.querySelectorAll('button, .btn, [role=button]')].map(e => ({ e, q: vis(e) })).filter(x => x.q && !x.e.closest('.labels,#earth-labels,#hub-labels,#moon-labels,#mars-labels,#galaxy-labels'));
    const small = btns.filter(({ q }) => q.width < 43.5 || q.height < 43.5).map(({ e, q }) => `${name(e)} ${Math.round(q.width)}×${Math.round(q.height)}`);
    const overlaps = [];
    for (let i = 0; i < btns.length; i++) for (let j = i + 1; j < btns.length; j++) {
      const a = btns[i], c = btns[j]; if (a.e.contains(c.e) || c.e.contains(a.e)) continue;
      const w = Math.min(a.q.right, c.q.right) - Math.max(a.q.left, c.q.left), h = Math.min(a.q.bottom, c.q.bottom) - Math.max(a.q.top, c.q.top);
      if (w > 3 && h > 3) overlaps.push(`${name(a.e)} × ${name(c.e)}`);
    }
    const clipped = [...document.querySelectorAll('button, .btn, .msg, .card-body, .qchip, .set-row span')].filter(e => vis(e) && !e.querySelector('.badge, .dot, [class*=badge]') && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflowX !== 'auto' && getComputedStyle(e).overflowX !== 'scroll').map(e => `${name(e)} ${e.scrollWidth}>${e.clientWidth}`);
    return { sw: de.scrollWidth, W, small, overlaps, clipped };
  });
  ok(r.sw <= r.W + 1, `${tag} 不应有横向滚动（${r.sw}>${r.W}）`);
  ok(!r.small.length, `${tag} 按钮小于 44×44：${r.small.slice(0, 6).join('；')}`);
  ok(!r.overlaps.length, `${tag} 按钮重叠：${r.overlaps.slice(0, 4).join('；')}`);
  ok(!r.clipped.length, `${tag} 文字被裁切：${r.clipped.slice(0, 4).join('；')}`);
}

async function run(label, ctxOpt) {
  console.log('【' + label + '】');
  const ctx = await b.newContext({ ...ctxOpt, serviceWorkers: 'block' });
  await ctx.addInitScript(() => { try { if (!localStorage.getItem('xingtu-progress-v1')) localStorage.setItem('xingtu-progress-v1', JSON.stringify({ xp: 100000, ageAsked: true, settings: { age: 'senior', depth: 'detail', ttsRate: 'slow' } })); } catch {} });
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && !/501/.test(m.text()) && errs.push(m.text()));
  const wait = (ms) => p.waitForTimeout(ms);
  await p.goto(url); await p.waitForSelector('#btn-start');
  await p.waitForFunction(() => document.body.classList.contains('age-senior') && window.__game?.hub);
  await audit(p, '标题页');
  await p.click('#btn-start');
  await wait(800);
  await audit(p, '枢纽');
  await p.evaluate(() => window.__game.enterEarth());
  await p.waitForFunction(() => window.__game.earth.active && !window.__game.earth.fly, null, { timeout: 90000 }); await wait(600);
  await audit(p, '地球');
  await p.evaluate(() => { const e = window.__game.earth; window.__game.openCard([...e.items.values()].find(x => x.item.kind === 'city').item); }); await wait(600);
  await audit(p, '卡片');
  await p.evaluate(() => document.querySelector('#card-close').click()); await wait(300);
  await p.evaluate(() => document.querySelector('#guide-chat').click()); await wait(500);
  await audit(p, '小星聊天');
  await p.evaluate(() => document.querySelector('[data-chat-close]').click()); await wait(300);
  await p.evaluate(() => document.querySelector('#btn-settings').click()); await wait(500);
  await audit(p, '设置');
  await p.keyboard.press('Escape'); await wait(300);
  if (await p.locator('#btn-detective').isVisible()) { await p.click('#btn-detective'); await wait(700); await audit(p, '侦探模式'); await p.evaluate(() => window.__game.stopDetective?.()); await wait(300); }
  await p.evaluate(() => document.querySelector('#btn-passport').click()); await wait(1500);   // 等弹层 pop 动画结束，避免按尺寸被缩放测小
  await audit(p, '图鉴');
  ok(errs.length === 0, `${label} 控制台错误：${errs[0]}`);
  await ctx.close();
}
await run('iPhone 13', devices['iPhone 13']);
await run('PC 1400×860', { viewport: { width: 1400, height: 860 } });
console.log(`共 ${n} 项断言`);
console.log(bad ? `❌ 大字档检查 ${bad} 项未通过` : '大字档检查通过');
await b.close(); process.exit(bad ? 1 : 0);
