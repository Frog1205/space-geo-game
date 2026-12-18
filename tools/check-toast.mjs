// Q74：toast 可见性回归。先起静态服务器（8000）。
// ① #toasts 是 role=status 的礼貌播报区；② 减少动画模式下 toast 必须可见（opacity 1）；③ 普通档约 2.7 秒后消失；④ 长辈档 5 秒后仍可见、约 5.4 秒后消失。
import { chromium } from '../tests/lib/pw.mjs';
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
  await ctx.close();
}
await b.close();
console.log(bad ? `失败 ${bad} / ${n} 项` : `toast 检查通过（${n} 项）`); process.exit(bad ? 1 : 0);
