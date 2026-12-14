// H7 全局错误兜底：注入一个抛错和一个未处理 Promise 拒绝，断言只出现 1 个 toast、errors 记录正确。先起静态服务器（8000）。
import { chromium } from '../tests/lib/pw.mjs';
import { existsSync } from 'node:fs';
const exe = ['/opt/pw-browsers/chromium', chromium.executablePath()].find(p => existsSync(p));
const args = ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('✗', m); } };
for (const [name, w, h, mobile] of [['PC', 1400, 860, false], ['iPhone13', 390, 844, true]]) {
  const b = await chromium.launch({ executablePath: exe, args });
  const ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: mobile, isMobile: mobile, serviceWorkers: 'block' });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e.message || e)));
  await p.goto('http://localhost:8000/'); await p.waitForFunction(() => window.__game?.earth, null, { timeout: 120000 });
  // 良性报错（ResizeObserver 循环、跨域 Script error）不应弹提示、也不记录
  await p.evaluate(() => { window.dispatchEvent(new ErrorEvent('error', { message: 'ResizeObserver loop completed with undelivered notifications.' })); window.dispatchEvent(new ErrorEvent('error', { message: 'Script error.' })); window.dispatchEvent(new ErrorEvent('error', { message: 'ext', filename: 'chrome-extension://abc/x.js' })); });
  await p.waitForTimeout(200);
  ok((await p.evaluate(() => document.querySelectorAll('#toasts .toast').length === 0 || ![...document.querySelectorAll('#toasts .toast')].some(t => t.textContent.includes('小星迷路了')))), `${name} 良性报错不应弹提示`);
  ok((await p.evaluate(() => window.__game.errors.length)) === 0, `${name} 良性报错不应记录`);
  await p.evaluate(() => { setTimeout(() => { throw new Error('inject-1'); }, 0); Promise.reject(new Error('inject-2')); setTimeout(() => { throw new Error('inject-3'); }, 50); });
  await p.waitForTimeout(500);
  const toasts = await p.evaluate(() => [...document.querySelectorAll('#toasts .toast')].filter(t => t.textContent.includes('小星迷路了')).length);
  const log = await p.evaluate(() => window.__game.errors.slice());
  ok(toasts === 1, `${name} toast 数量应为 1，实际 ${toasts}`);
  ok(log.length === 3 && log.some(x => x.includes('inject-2')), `${name} errors 记录异常：${JSON.stringify(log)}`);
  await p.evaluate(() => { for (let i = 0; i < 8; i++) setTimeout(() => { throw new Error('more-' + i); }, 0); });
  await p.waitForTimeout(300);
  ok((await p.evaluate(() => window.__game.errors.length)) === 5, `${name} errors 应只保留最近 5 条`);
  const other = errs.filter(e => !/inject-|more-/.test(e));
  ok(other.length === 0, `${name} 出现其他报错：${other[0]}`);
  await b.close();
}
console.log(bad ? `✗ ${bad} 项失败` : '✓ check-error-guard 通过'); process.exit(bad ? 1 : 0);
