// Q31 本地存储不可用 / 写满：localStorage 一律抛 SecurityError 或 QuotaExceededError 时仍可玩，进度留在内存，最多提示一次。先起静态服务器（8000）。
import { chromium, devices } from '../tests/lib/pw.mjs';
import { existsSync } from 'node:fs';
const url = process.argv.find(a => a.startsWith('http')) || 'http://localhost:8000/';
const exe = ['/opt/pw-browsers/chromium', chromium.executablePath()].find(p => existsSync(p));
const b = await chromium.launch({ ...(exe ? { executablePath: exe } : {}), args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let bad = 0, n = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log('  ✗', m); } };
for (const err of ['SecurityError', 'QuotaExceededError']) for (const mode of ['pc', 'mobile']) {
  const tag = `${err} ${mode}`;
  const ctx = await b.newContext(mode === 'pc' ? { viewport: { width: 1400, height: 860 }, serviceWorkers: 'block' } : { ...devices['iPhone 13'], serviceWorkers: 'block' });
  await ctx.addInitScript((err) => {
    const boom = () => { throw new DOMException('blocked', err); };
    if (err === 'SecurityError') { Object.defineProperty(window, 'localStorage', { get: boom, configurable: true }); }
    else { const g = Storage.prototype.getItem; Storage.prototype.setItem = boom; Storage.prototype.getItem = function (k) { return k === 'xingtu-progress-v1' ? JSON.stringify({ xp: 100000, ageAsked: true, onboarded: true }) : g.call(this, k); }; }
  }, err);
  await ctx.addInitScript(() => { window.__sf = 0; addEventListener('xt-save-fail', () => window.__sf++); });
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && !/501/.test(m.text()) && errs.push(m.text()));
  const wait = (ms) => p.waitForTimeout(ms);
  await p.goto(url); await p.waitForSelector('#btn-start'); await p.waitForFunction(() => window.__game?.hub, null, { timeout: 60000 });
  await p.click('#btn-start'); await wait(600);
  await p.evaluate(() => window.__game.enterEarth());
  await p.waitForFunction(() => window.__game.earth.active && !window.__game.earth.fly, null, { timeout: 90000 }); await wait(500);
  const xp0 = await p.evaluate(() => window.__game.progress.state.xp);
  await p.evaluate(() => window.__game.openCard([...window.__game.earth.items.values()].find(x => x.item.kind === 'city').item)); await wait(600);
  ok(await p.evaluate(() => !document.querySelector('#card').classList.contains('hidden')), `${tag}：应能打开卡片`);
  ok(await p.evaluate((x) => window.__game.progress.state.xp > x, xp0), `${tag}：发现新地点后 XP 应在内存里增加`);
  // 每日挑战答一题
  await p.keyboard.press('Escape'); await wait(300);
  await p.evaluate(() => document.querySelector('#btn-daily').click()); await wait(800);
  await p.evaluate(() => document.querySelector('.daily-opt')?.click()); await wait(500);
  ok(await p.evaluate(() => !!document.querySelector('#daily-fb')?.textContent.trim()), `${tag}：每日挑战应能作答并显示反馈`);
  await p.keyboard.press('Escape'); await wait(300);
  // 问一次小星（静态服务器下离线作答）
  await p.evaluate(() => document.querySelector('#guide-chat').click()); await wait(800);
  await p.fill('#chat .chat-form input', '地球有几个大洲？'); await p.keyboard.press('Enter');
  await p.waitForFunction(() => document.querySelectorAll('#chat .chat-log > *').length >= 2 && !document.querySelector('#chat .chat-form button')?.textContent.includes('停止'), null, { timeout: 20000 }).catch(() => {});
  ok(await p.evaluate(() => document.querySelectorAll('#chat .chat-log > *').length >= 2), `${tag}：小星应能回答`);
  await wait(300);
  ok(await p.evaluate(() => window.__sf) === 1, `${tag}：保存失败应只通知 1 次（实际 ${await p.evaluate(() => window.__sf)}）`);
  ok(errs.length === 0, `${tag}：未捕获异常 / 控制台错误 ${errs[0]}`);
  await ctx.close();
}
console.log(`${n - bad}/${n} 项通过`); await b.close(); process.exit(bad ? 1 : 0);
