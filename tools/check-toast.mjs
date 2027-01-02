// Q74：toast 可见性回归。先起静态服务器（8000）。
// ① #toasts 是 role=status 的礼貌播报区；② 减少动画模式下 toast 必须可见（opacity 1）；③ 普通档约 2.7 秒后消失；④ 长辈档 5 秒后仍可见、约 5.4 秒后消失。
import { chromium, devices, launchBrowser } from '../tests/lib/browser.mjs';
import { existsSync } from 'node:fs';
const url = process.argv.find(a => a.startsWith('http')) || 'http://localhost:8000/';
const b = await launchBrowser();
let bad = 0, n = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log('  ✗', m); } };
async function page(settings) {
  const ctx = await b.newContext({ viewport: { width: 1000, height: 700 }, serviceWorkers: 'block' });
  await ctx.addInitScript((st) => { try { localStorage.setItem('xingtu-progress-v1', JSON.stringify({ xp: 100000, flags: { ageAsked: true, onboarded: true }, settings: st })); } catch {} }, settings);
  const p = await ctx.newPage(); await p.goto(url);
  await p.waitForSelector('#btn-start', { timeout: 60000 }); await p.waitForTimeout(300);
  return { ctx, p };
}
const fire = (p) => p.evaluate(() => { window.dispatchEvent(new Event('xt-save-fail')); });
const state = (p) => p.evaluate(() => { const t = document.querySelector('#toasts .toast'); return t ? +getComputedStyle(t).opacity : -1; });
{
  const { ctx, p } = await page({ age: 'adult' });
  ok(await p.evaluate(() => document.querySelector('#toasts').getAttribute('role') === 'status' && document.querySelector('#toasts').getAttribute('aria-live') === 'polite'), '#toasts 应为 role=status aria-live=polite');
  await fire(p); await p.waitForTimeout(600); ok((await state(p)) > 0.9, '普通档 toast 应可见');
  await p.waitForTimeout(2600); ok((await state(p)) === -1, '普通档 toast 约 2.7 秒后应移除');
  await p.evaluate(() => document.body.classList.add('reduce-motion')); await fire(p); await p.waitForTimeout(1200);
  ok((await state(p)) === 1, '减少动画模式下 toast 应保持可见（不能瞬间淡出）');
  await ctx.close();
}
{
  const { ctx, p } = await page({ age: 'senior', depth: 'senior' });
  await fire(p); await p.waitForTimeout(5000); ok((await state(p)) > 0, '长辈档 toast 5 秒后应仍在');
  await p.waitForTimeout(1200); ok((await state(p)) === -1, '长辈档 toast 约 5.4 秒后应移除');
  // 12-19 审查：带"重试"的 toast 停留 8 秒，6 秒时不能已经淡成透明（否则是可点击的隐形按钮）
  await p.evaluate(() => { const el = document.createElement('div'); el.className = 'toast toast-retry'; el.textContent = 'x'; document.querySelector('#toasts').appendChild(el); });
  await p.waitForTimeout(6000); ok(await p.evaluate(() => +getComputedStyle(document.querySelector('.toast-retry')).opacity) > 0.9, '长辈档重试 toast 6 秒时应仍可见');
  await ctx.close();
}
// 12-19 审查：长文案 toast 在 iPhone 13（长辈档字号最大）不能超出屏幕
{
  const ctx = await b.newContext({ ...devices['iPhone 13'], serviceWorkers: 'block' });
  await ctx.addInitScript(() => { try { localStorage.setItem('xingtu-progress-v1', JSON.stringify({ xp: 100, flags: { ageAsked: true, onboarded: true }, settings: { age: 'senior', depth: 'senior' } })); } catch {} });
  const p = await ctx.newPage(); await p.goto(url); await p.waitForSelector('#btn-start', { timeout: 60000 });
  await fire(p); await p.waitForTimeout(800);
  const r = await p.evaluate(() => { const e = document.querySelector('#toasts .toast').getBoundingClientRect(); return { l: e.left, r: e.right, w: innerWidth }; });
  ok(r.l >= 0 && r.r <= r.w, `iPhone 13 长辈档长 toast 不应超出屏幕（${Math.round(r.l)}–${Math.round(r.r)} / ${r.w}）`);
  await ctx.close();
}
// Q79 ① 1 秒内连续 XP 提示合并成一条；错误 / 存档失败提示不受影响
{
  const { ctx, p } = await page({ age: 'adult' });
  await p.evaluate(() => { const g = window.__game; g.progress.addXP(10, 't'); g.progress.addXP(10, 't'); g.progress.addXP(10, 't'); });
  await p.waitForTimeout(300);
  const xp = await p.evaluate(() => [...document.querySelectorAll('#toasts .toast.xp')].map(e => e.textContent));
  ok(xp.length === 1 && /^\+30 XP ×3$/.test(xp[0]), `连续 3 次 +10 XP 应合并为一条"+30 XP ×3"（实际 ${JSON.stringify(xp)}）`);
  await fire(p); await p.waitForTimeout(200);
  ok(await p.evaluate(() => document.querySelectorAll('#toasts .toast').length) === 2, '存档失败提示应单独保留，不被 XP 合并吞掉');
  await p.waitForTimeout(1300);
  await p.evaluate(() => window.__game.progress.addXP(10, 't')); await p.waitForTimeout(200);
  ok((await p.evaluate(() => [...document.querySelectorAll('#toasts .toast.xp')].map(e => e.textContent))).includes('+10 XP'), '超过 1 秒后的 XP 应另起一条（不带 ×）');
  await ctx.close();
}
// Q79 ② toast-retry 在 320×568 与 844×390 横屏：文字换行、按钮完整在屏内
for (const [w, h] of [[320, 568], [844, 390]]) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
  await ctx.addInitScript(() => { try { localStorage.setItem('xingtu-progress-v1', JSON.stringify({ xp: 100, flags: { ageAsked: true, onboarded: true }, settings: { age: 'senior', depth: 'senior' } })); } catch {} });
  const p = await ctx.newPage(); await p.goto(url); await p.waitForSelector('#btn-start', { timeout: 60000 });
  await p.evaluate(() => { const el = document.createElement('div'); el.className = 'toast toast-retry'; const s = document.createElement('span'); s.textContent = '这个功能暂时打不开，请检查网络后再试'; const bt = document.createElement('button'); bt.className = 'btn btn-small'; bt.textContent = '🔄 重试'; el.append(s, bt); document.querySelector('#toasts').appendChild(el); });
  await p.waitForTimeout(500);
  const r = await p.evaluate(() => { const t = document.querySelector('.toast-retry').getBoundingClientRect(), bt = document.querySelector('.toast-retry button').getBoundingClientRect(); return { tl: t.left, tr: t.right, bl: bt.left, br: bt.right, bt: bt.top, bb: bt.bottom, w: innerWidth, h: innerHeight, sw: document.documentElement.scrollWidth }; });
  ok(r.tl >= 0 && r.tr <= r.w + 0.5, `${w}×${h} retry toast 不应超出屏幕（${Math.round(r.tl)}–${Math.round(r.tr)} / ${r.w}）`);
  ok(r.bl >= 0 && r.br <= r.w + 0.5 && r.bt >= 0 && r.bb <= r.h, `${w}×${h} 重试按钮应完整在屏内`);
  ok(r.sw <= r.w + 1, `${w}×${h} 不应出现横向滚动`);
  await ctx.close();
}
// Q79 ③ 手机侦探模式（body.questing）：toast 不遮挡任务条里的按钮
{
  const ctx = await b.newContext({ ...devices['iPhone 13'], serviceWorkers: 'block' });
  await ctx.addInitScript(() => { try { localStorage.setItem('xingtu-progress-v1', JSON.stringify({ xp: 100000, flags: { ageAsked: true, onboarded: true }, settings: { age: 'adult' } })); } catch {} });
  const p = await ctx.newPage(); await p.goto(url); await p.waitForSelector('#btn-start', { timeout: 60000 });
  await p.click('#btn-start'); await p.waitForFunction(() => window.__game?.hub, null, { timeout: 120000 }).catch(() => {});
  await p.evaluate(() => window.__game.enterEarth()); await p.waitForFunction(() => window.__game?.earth, null, { timeout: 120000 }); await p.waitForTimeout(1200);
  await p.evaluate(() => document.querySelector('#btn-detective').click()); await p.waitForTimeout(1200);
  const q = await p.evaluate(() => document.body.classList.contains('questing'));
  ok(q, '应进入侦探模式（body.questing）');
  await p.evaluate(() => { window.__game.progress.addXP(10, 't'); window.dispatchEvent(new Event('xt-save-fail')); }); await p.waitForTimeout(700);
  const hit = await p.evaluate(() => {
    const ts = [...document.querySelectorAll('#toasts .toast')].map(e => e.getBoundingClientRect());
    const btns = [...document.querySelectorAll('#quest button')].filter(e => e.offsetParent).map(e => ({ n: e.textContent.trim().slice(0, 8), r: e.getBoundingClientRect() }));
    return { nt: ts.length, nb: btns.length, over: btns.filter(x => ts.some(t => x.r.left < t.right && x.r.right > t.left && x.r.top < t.bottom && x.r.bottom > t.top)).map(x => x.n) };
  });
  ok(hit.nt >= 2 && hit.nb >= 1, `应有 toast 与任务条按钮（toast ${hit.nt}，按钮 ${hit.nb}）`);
  ok(hit.over.length === 0, `toast 不应遮挡任务条按钮：${hit.over.join('、')}`);
  await ctx.close();
}
// Q84 XP 合并边界：XP → 存档失败 → XP 交替（普通档与长辈档）
for (const [label, st] of [['普通档', { age: 'adult' }], ['长辈档', { age: 'senior', depth: 'senior' }]]) {
  const { ctx, p } = await page(st);
  await p.evaluate(() => window.__game.progress.addXP(10, 't')); await p.waitForTimeout(100);
  await fire(p); await p.waitForTimeout(100);
  await p.evaluate(() => window.__game.progress.addXP(10, 't')); await p.waitForTimeout(200);
  const r = await p.evaluate(() => { const ts = [...document.querySelectorAll('#toasts .toast')]; return { all: ts.map(e => ({ c: e.className, t: e.textContent })) }; });
  const xps = r.all.filter(x => /\bxp\b/.test(x.c)), others = r.all.filter(x => !/\bxp\b/.test(x.c));
  ok(others.length === 1 && /无法保存/.test(others[0].t), `${label}：XP→存档失败→XP 时错误提示不应被删除（${JSON.stringify(r.all.map(x => x.t))}）`);
  ok(xps.length === 1 && xps[0].t === '+20 XP ×2', `${label}：XP 应合并为单条"+20 XP ×2"（实际 ${JSON.stringify(xps.map(x => x.t))}）`);
  ok(!others.some(x => /XP/.test(x.t)), `${label}：XP 数字不应并入非 XP 提示`);
  await ctx.close();
}
// Q84 1 秒外不合并：两次 XP 间隔 > 1 秒应为两条独立提示（先后各一条，第二条不带 ×）
{
  const { ctx, p } = await page({ age: 'adult' });
  await p.evaluate(() => window.__game.progress.addXP(10, 't')); await p.waitForTimeout(1200);
  await p.evaluate(() => window.__game.progress.addXP(15, 't')); await p.waitForTimeout(200);
  const xp = await p.evaluate(() => [...document.querySelectorAll('#toasts .toast.xp')].map(e => e.textContent));
  ok(xp.length === 2 && xp[0] === '+10 XP' && xp[1] === '+15 XP', `1 秒外的 XP 不应合并（实际 ${JSON.stringify(xp)}）`);
  await ctx.close();
}
await b.close();
console.log(bad ? `失败 ${bad} / ${n} 项` : `toast 检查通过（${n} 项）`); process.exit(bad ? 1 : 0);
