// 多尺寸布局回归：固定元素不超出视口、互相不重叠。先起静态服务器（8000）。
import { chromium } from '../tests/lib/pw.mjs';
import { existsSync } from 'node:fs';
const exe = ['/opt/pw-browsers/chromium', chromium.executablePath()].find(p => existsSync(p));
const args = ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
const ALL = [[320, 568], [375, 667], [667, 375], [844, 390], [768, 1024], [1920, 1080]];
const only = process.argv[2];   // 可选：只测一个尺寸，如 node tools/check-layout.mjs 667x375
const SIZES = only ? ALL.filter(([w, h]) => `${w}x${h}` === only) : ALL;
const SEL = ['#hud', '#layers', '#guide', '#card', '.quest', '#chat', '#onboard', '#toasts'];
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('✗', m); } };
for (const [w, h] of SIZES) {
  const mobile = w < 800;
  const b = await chromium.launch({ executablePath: exe, args });
  const ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: mobile, isMobile: mobile, deviceScaleFactor: 1, serviceWorkers: 'block' });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e) + (process.env.LAP ? ' @ ' + (e.stack || '').split('\n')[1] : '')));
  await p.goto('http://localhost:8000/'); await p.waitForFunction(() => window.__game?.earth, null, { timeout: 120000 }); await p.click('#btn-start');
  await p.waitForFunction(() => window.__game?.earth && document.querySelector('#title').classList.contains('hidden'), null, { timeout: 60000 }); await p.waitForTimeout(800);
  const rects = (ids) => p.evaluate((ids) => ids.map(sel => { const e = document.querySelector(sel); if (!e || e.classList.contains('hidden')) return null; const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); if (!r.width || !r.height || cs.display === 'none' || cs.visibility === 'hidden') return null; return { sel, l: r.left, t: r.top, r: r.right, b: r.bottom }; }).filter(Boolean), ids);
  const T0 = Date.now(); const lap = (m) => process.env.LAP && console.log(((Date.now() - T0) / 1000).toFixed(1), m);
  const check = async (label) => {
    lap('check ' + label);
    const rs = await rects(SEL);
    for (const r of rs) ok(r.l >= -1 && r.t >= -1 && r.r <= w + 1 && r.b <= h + 1, `${w}x${h} [${label}] ${r.sel} 超出视口 (${Math.round(r.l)},${Math.round(r.t)},${Math.round(r.r)},${Math.round(r.b)})`);
    for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) {
      const a = rs[i], c = rs[j]; if (a.sel === '#toasts' || c.sel === '#toasts') continue;
      if (w <= 700 && (a.sel === '#chat' || c.sel === '#chat')) {   // Q38：手机上聊天是全屏抽屉，必须完全盖住其他元素（而不是跳过检查）
        const ch = a.sel === '#chat' ? a : c, o = ch === a ? c : a;
        ok(ch.l <= o.l + 1 && ch.t <= o.t + 1 && ch.r >= o.r - 1 && ch.b >= o.b - 1, `${w}x${h} [${label}] #chat 未完全盖住 ${o.sel}`);
        continue;
      }
      const ox = Math.min(a.r, c.r) - Math.max(a.l, c.l), oy = Math.min(a.b, c.b) - Math.max(a.t, c.t);
      ok(!(ox > 4 && oy > 4), `${w}x${h} [${label}] ${a.sel} 与 ${c.sel} 重叠 ${Math.round(ox)}x${Math.round(oy)}`);
    }
  };
  if (process.env.SENIOR) await p.evaluate(() => { window.__game.progress.setting?.('age', 'senior'); document.body.classList.add('age-senior'); });   // Q32：SENIOR=1 长辈模式
  await p.evaluate(() => window.__game.progress.flag('onboarded', true)); await p.waitForTimeout(200);
  await check('基础');
  // 打开城市卡片
  await p.evaluate(() => { const c = window.__game.earth; const it = c.items?.find?.(i => i.kind === 'city') || null; window.__game.openCard(it || { id: 'beijing', kind: 'city' }); }).catch(() => {});
  await p.waitForTimeout(500); await check('卡片');
  // 开始城市任务（卡片 + 任务面板同时出现）
  await p.evaluate(() => document.querySelector('#card-quest, [data-quest-start], .quest-start')?.click()); await p.waitForTimeout(400); await check('卡片+任务');
  await p.evaluate(() => document.querySelector('#guide-chat')?.click()); await p.waitForTimeout(400); await check('聊天');
  // 新手引导横幅 + 侦探任务面板同时出现（F4）：互不重叠
  await p.evaluate(() => { const g = window.__game; g.progress.addXP(5000, 'layout-check'); g.progress.flag('onboarded', false); });
  await p.evaluate(() => document.querySelector('#chat')?.classList.add('hidden'));
  await p.evaluate(() => window.__game.startOnboarding());
  await p.waitForTimeout(400);
  await p.evaluate(() => document.querySelector('#btn-detective')?.click()); await p.waitForTimeout(600);
  ok(await p.evaluate(() => !document.querySelector('#onboard').classList.contains('hidden') && !document.querySelector('#quest').classList.contains('hidden')), `${w}x${h} 引导横幅未结束时侦探任务面板应能打开`);
  await check('引导+侦探任务');
  // Q5：帮助 / 配方册 / 搜索 / 猜地点 / 路线页签（小屏与横屏）：面板不超出视口、触控区 ≥ 44px、猜地点面板不遮挡 HUD 与图层按钮
  await p.evaluate(() => document.querySelector('#q-exit')?.click()); await p.waitForTimeout(300);
  await p.evaluate(() => { document.querySelector('#chat')?.classList.add('hidden'); window.__game.enterEarth(); });
  await p.waitForFunction(() => !document.querySelector('#btn-guess').classList.contains('hidden'), null, { timeout: 60000 }); await p.waitForTimeout(800);
  const panel = async (label, open, sel, close) => {
    await p.evaluate(open); await p.waitForSelector(`${sel}:not(.hidden)`, { timeout: 20000 }).catch(() => {}); await p.waitForTimeout(500);
    const info = await p.evaluate((sel) => {
      const root = document.querySelector(sel); if (!root || root.classList.contains('hidden')) return null;
      const box = root.classList.contains('modal') ? (root.querySelector('.modal-box, .panel, .card, :scope > div') || root) : root;
      const r = box.getBoundingClientRect(), small = [];
      for (const e of root.querySelectorAll('button, [role=button], input, select, a[href]')) {
        const q = e.getBoundingClientRect(); if (!q.width || !q.height || e.closest('.hidden') || getComputedStyle(e).visibility === 'hidden' || e.disabled) continue;
        if (q.bottom < 0 || q.top > innerHeight) continue;   // 在可滚动区域下方的先不算
        if (q.width < 44 || q.height < 44) small.push(`${e.id || e.className || e.tagName}:${Math.round(q.width)}x${Math.round(q.height)}`);
      }
      return { l: r.left, t: r.top, r: r.right, b: r.bottom, small, scrollW: root.scrollWidth, clientW: root.clientWidth };
    }, sel);
    if (!info && process.env.LAP) console.log(label, errs, await p.evaluate(() => JSON.stringify({ mode: document.body.className, btns: ['#btn-search', '#btn-guess'].map(x => [x, document.querySelector(x)?.className, getComputedStyle(document.querySelector(x)).display]), toasts: document.querySelector('#toasts').textContent })));
    ok(!!info, `${w}x${h} [${label}] 面板应能打开`);
    if (info) {
      ok(info.l >= -1 && info.t >= -1 && info.r <= w + 1 && info.b <= h + 1, `${w}x${h} [${label}] 面板超出视口 (${Math.round(info.l)},${Math.round(info.t)},${Math.round(info.r)},${Math.round(info.b)})`);
      ok(info.scrollW <= info.clientW + 1, `${w}x${h} [${label}] 出现横向滚动 (${info.scrollW}>${info.clientW})`);
      if (w <= 720) ok(info.small.length === 0, `${w}x${h} [${label}] 触控区不足 44px：${info.small.slice(0, 4).join('、')}`);
    }
    if (close) await p.evaluate(close);
    await p.waitForTimeout(250);
    return info;
  };
  const closeModals = () => document.querySelectorAll('.modal:not(.hidden):not(#celebrate)').forEach(m => m.classList.add('hidden'));
  await panel('帮助', async () => { document.querySelector('#btn-settings').click(); await new Promise(r => setTimeout(r, 200)); document.querySelector('#set-help').click(); }, '#help', closeModals);
  await panel('配方册', async () => { document.querySelector('#btn-craft').click(); for (let i = 0; i < 100 && !document.querySelector('#craft-book-btn'); i++) await new Promise(r => setTimeout(r, 100)); document.querySelector('#craft-book-btn').click(); }, '#craft', closeModals);
  await panel('搜索', () => document.querySelector('#btn-search').click(), '#search', closeModals);
  await panel('路线页签', async () => { document.querySelector('#btn-passport').click(); for (let i = 0; i < 100 && !document.querySelector('#pp-tabs [data-tab=routes]'); i++) await new Promise(r => setTimeout(r, 100)); document.querySelector('#pp-tabs [data-tab=routes]').click(); }, '#passport', closeModals);
  await panel('猜地点', () => document.querySelector('#btn-guess').click(), '#guess', null);
  { const rs = await rects(['#guess', '#hud', '#layers', '#guide']); const g = rs[0];
    for (const r of rs.slice(1)) if (g && r) { const ox = Math.min(g.r, r.r) - Math.max(g.l, r.l), oy = Math.min(g.b, r.b) - Math.max(g.t, r.t); ok(!(ox > 4 && oy > 4), `${w}x${h} [猜地点] #guess 与 ${r.sel} 重叠 ${Math.round(ox)}x${Math.round(oy)}`); } }
  await p.evaluate(() => document.querySelector('#g-quit')?.click());
  ok(errs.length === 0, `${w}x${h} 控制台错误 ${errs[0]}`);
  await b.close();
}
console.log(bad ? `不达标 ${bad} 项` : '多尺寸布局检查通过'); process.exit(bad ? 1 : 0);
