// Q74：toast 可见性回归。先起静态服务器（8000）。
// ① #toasts 是 role=status 的礼貌播报区；② 减少动画模式下 toast 必须可见（opacity 1）；③ 普通档约 2.7 秒后消失；④ 长辈档 5 秒后仍可见、约 5.4 秒后消失。
import { chromium, devices } from '../tests/lib/pw.mjs';
import { existsSync } from 'node:fs';
const url = process.argv.find(a => a.startsWith('http')) || 'http://localhost:8000/';
const exe = ['/opt/pw-browsers/chromium', chromium.executablePath()].find(p => existsSync(p));
const b = await chromium.launch({ ...(exe ? { executablePath: exe } : {}), args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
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
await b.close();
console.log(bad ? `失败 ${bad} / ${n} 项` : `toast 检查通过（${n} 项）`); process.exit(bad ? 1 : 0);
