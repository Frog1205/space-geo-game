// Q35 极端缩放与大字号：320×480、deviceScaleFactor 3、html 字号 150%。各界面里按钮不被截断（scrollWidth > clientWidth）、不被遮挡（中心点命中自身）。先起静态服务器（8000）。
import { chromium } from '../tests/lib/pw.mjs';
import { existsSync } from 'node:fs';
const url = process.argv.find(a => a.startsWith('http')) || 'http://localhost:8000/';
const exe = ['/opt/pw-browsers/chromium', chromium.executablePath()].find(p => existsSync(p));
const b = await chromium.launch({ ...(exe ? { executablePath: exe } : {}), args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let bad = 0, n = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log('  ✗', m); } };
const ctx = await b.newContext({ viewport: { width: 320, height: 480 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true, serviceWorkers: 'block' });
await ctx.addInitScript(() => { try { if (!localStorage.getItem('xingtu-progress-v1')) localStorage.setItem('xingtu-progress-v1', JSON.stringify({ xp: 100000, ageAsked: true, onboarded: true })); } catch {} });
const p = await ctx.newPage(); const errs = [];
p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && !/501/.test(m.text()) && errs.push(m.text()));
const wait = (ms) => p.waitForTimeout(ms);
const scan = async (label) => {
  const r = await p.evaluate(() => {
    const out = [];
    const root = [...document.querySelectorAll('#card, #chat, .modal, #title, #hud, #guide, #guess, .quest')].filter(e => !e.classList.contains('hidden') && getComputedStyle(e).display !== 'none');
    const ov = root.filter(e => e.matches('#card, #chat, .modal')), top = ov.length ? [ov[ov.length - 1]] : (root.length ? root : [document.body]);
    const seen = new Set();
    for (const rt of top) for (const e of rt.querySelectorAll('button, .btn, [role=button]')) {
      if (seen.has(e)) continue; seen.add(e);
      const cs = getComputedStyle(e), q = e.getBoundingClientRect();
      if (!q.width || !q.height || cs.visibility === 'hidden' || e.closest('.hidden') || e.disabled) continue;
      const name = e.id || (e.textContent || '').trim().slice(0, 8) || e.className;
      if (e.scrollWidth > e.clientWidth + 2 && cs.overflow !== 'visible') out.push(`截断 ${name}（${e.scrollWidth}>${e.clientWidth}）`);
      // 可点击：视口内的按钮，中心点命中自身；位于可滚动容器里被滚出的不算
      const cx = q.left + q.width / 2, cy = q.top + q.height / 2;
      if (cx < 0 || cy < 0 || cx > innerWidth || cy > innerHeight) { const sc = e.closest('.modal-box, .chat-log, .card, .modal, [style*="overflow"]'); if (!sc) out.push(`在视口外 ${name}（${Math.round(cx)},${Math.round(cy)}）`); continue; }
      const hit = document.elementFromPoint(cx, cy);
      if (hit && !(e === hit || e.contains(hit) || hit.contains(e))) out.push(`被遮挡 ${name} ← ${hit.id || hit.className || hit.tagName}`);
    }
    return out;
  });
  ok(!r.length, `${label}：${r.slice(0, 4).join('；')}`);
};
await p.goto(url); await p.waitForSelector('#btn-start'); await p.waitForFunction(() => window.__game?.hub, null, { timeout: 60000 });
if (!process.env.NOFONT) await p.addStyleTag({ content: 'html { font-size: 150% !important; }' }); await wait(400);
await scan('标题页');
await p.click('#btn-start'); await wait(800); await scan('枢纽');
await p.evaluate(() => window.__game.enterEarth());
await p.waitForFunction(() => window.__game.earth.active && !window.__game.earth.fly, null, { timeout: 90000 }); await wait(600); await scan('地球');
await p.evaluate(() => window.__game.openCard([...window.__game.earth.items.values()].find(x => x.item.kind === 'city').item)); await wait(700); await scan('卡片');
await p.keyboard.press('Escape'); await wait(400);
await p.evaluate(() => document.querySelector('#btn-settings').click()); await wait(700); await scan('设置');
await p.keyboard.press('Escape'); await wait(400);
await p.evaluate(() => document.querySelector('#guide-chat').click()); await wait(900); await scan('小星');
await p.keyboard.press('Escape'); await wait(400);
await p.evaluate(() => document.querySelector('#btn-passport').click()); await wait(800); await scan('图鉴');
ok(errs.length === 0, `控制台错误 ${errs[0]}`);
console.log(`${n - bad}/${n} 项通过`); await b.close(); process.exit(bad ? 1 : 0);
