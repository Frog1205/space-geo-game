// Q59：每日上限的前端体验。先起静态服务器（8000）。node tools/check-chat-limit.mjs
import { chromium, devices } from '../tests/lib/pw.mjs';
import { existsSync } from 'node:fs';
const exe = ['/opt/pw-browsers/chromium', chromium.executablePath()].find(p => existsSync(p));
const args = ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('✗', m); } };
const LIMIT_TOTAL = LIMIT_T();
function LIMIT_T() { return 'event: token\ndata: {"text":"今天来找小星的小伙伴太多啦，小星累坏了，明天再来吧！\\n【来源 无】"}\n\nevent: done\ndata: {"provider":"limit","reason":"daily","scope":"total"}\n\n'; }
const LIMIT = 'event: token\ndata: {"text":"今天问太多啦，小星要休息了，明天再来找我玩吧！\\n【来源 无】"}\n\nevent: done\ndata: {"provider":"limit","reason":"daily"}\n\n';
async function enter(p) {
  await p.goto('http://localhost:8000/'); await p.waitForFunction(() => window.__game?.earth, null, { timeout: 120000 }); await p.click('#btn-start');
  await p.waitForFunction(() => window.__game?.earth && document.querySelector('#title').classList.contains('hidden'), null, { timeout: 60000 }); await p.waitForTimeout(600);
  await p.evaluate(() => window.__game.progress.flag('onboarded', true));
}
for (const [name, opts] of [['PC', { viewport: { width: 1400, height: 860 } }], ['iPhone 13', devices['iPhone 13']]]) {
  const b = await chromium.launch({ executablePath: exe, args }); const ctx = await b.newContext({ ...opts, serviceWorkers: 'block' }); const p = await ctx.newPage();
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await enter(p);
  const openChat = async () => { await p.evaluate(() => document.querySelector('#guide-chat').click()); await p.waitForTimeout(300); };
  await p.route('**/api/xiaoxing/chat', r => r.fulfill({ status: 200, headers: { 'content-type': 'text/event-stream' }, body: LIMIT }));
  await openChat();
  ok(!(await p.$eval('.chat-form input', i => i.disabled)), `${name} 初始输入框可用`);
  await p.fill('.chat-form input', '珠峰有多高？'); await p.click('.chat-form button');
  await p.waitForSelector('.chat-log .msg.bot .tts-btn', { state: 'attached', timeout: 15000 });
  ok((await p.textContent('.chat-log')).includes('明天再来'), `${name} 应显示服务端的限额文案`);
  ok(await p.$eval('.chat-form input', i => i.disabled && i.placeholder.includes('明天再来')), `${name} 输入框禁用且提示明天再来`);
  ok(await p.$eval('.chat-form button', x => x.disabled), `${name} 发送按钮禁用`);
  // 预设问题仍可点：走离线作答（不再请求服务端）
  let hits = 0; await p.unroute('**/api/xiaoxing/chat'); await p.route('**/api/xiaoxing/chat', r => { hits++; r.abort(); });
  const before = (await p.$$('.chat-log .msg.bot')).length;
  await p.click('.chat-presets .qchip');
  await p.waitForFunction(n => document.querySelectorAll('.chat-log .msg.bot .src').length >= 1 && document.querySelectorAll('.chat-log .msg.bot').length > n, before, { timeout: 15000 });
  ok(hits === 0, `${name} 锁定后预设问题不应再请求服务端（${hits}）`);
  // 刷新后保持
  await p.reload(); await enter(p); await openChat();
  ok(await p.$eval('.chat-form input', i => i.disabled), `${name} 刷新后仍禁用`);
  ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${name} 无横向滚动`);
  // 模拟次日：把存储的日期改成昨天
  await p.evaluate(() => localStorage.setItem('xingtu-daily-lock', '2000-01-01')); await p.reload(); await enter(p); await openChat();
  ok(await p.$eval('.chat-form input', i => !i.disabled && i.placeholder.includes('问问小星')), `${name} 次日自动解除`);
  ok(errs.length === 0, `${name} 控制台无报错：${errs.join(' | ')}`);
  // ③ 全站上限（scope=total）与单人上限提示不同
  await p.evaluate(() => localStorage.removeItem('xingtu-daily-lock')); await p.reload(); await enter(p); await openChat();
  await p.route('**/api/xiaoxing/chat', r => r.fulfill({ status: 200, headers: { 'content-type': 'text/event-stream' }, body: LIMIT_TOTAL }));
  await p.fill('.chat-form input', '珠峰有多高？'); await p.click('.chat-form button');
  await p.waitForFunction(() => document.querySelector('.chat-form input').disabled, null, { timeout: 15000 });
  const phTotal = await p.$eval('.chat-form input', i => i.placeholder);
  ok(phTotal.includes('太多') && !phTotal.includes('问完'), `${name} 全站上限的占位文案应不同于单人上限：${phTotal}`);
  await p.reload(); await enter(p); await openChat();
  ok((await p.$eval('.chat-form input', i => i.placeholder)).includes('太多'), `${name} 刷新后仍显示全站上限文案`);
  // ② 锁定后从地点卡片"问小星"进入：不请求服务端、走离线作答
  let hits2 = 0; await p.unroute('**/api/xiaoxing/chat'); await p.route('**/api/xiaoxing/chat', r => { hits2++; r.abort(); });
  await p.evaluate(() => window.__game.enterEarth()); await p.waitForFunction(() => window.__game.earth.controls?.enabled, null, { timeout: 120000 });
  await p.evaluate(() => { const it = [...window.__game.earth.items.values()].find(e => e.item?.kind === 'city' || e.kind === 'city'); const c = it.item || it; window.__game.openCard(c); });
  const hasAsk = await p.evaluate(() => !document.querySelector('#card-ask').classList.contains('hidden'));
  if (hasAsk) {
    const before2 = (await p.$$('.chat-log .msg.bot')).length;
    await p.evaluate(() => document.querySelector('#card-ask').click());
    await p.waitForFunction(n => document.querySelectorAll('.chat-log .msg.bot .src, .chat-log .msg.bot').length > n, before2, { timeout: 15000 }).catch(() => {});
    await p.waitForTimeout(800);
    ok(hits2 === 0, `${name} 锁定后卡片「问小星」不应请求服务端（${hits2}）`);
    ok(await p.$eval('.chat-form input', i => i.disabled), `${name} 卡片入口后输入框仍保持禁用`);
  } else ok(false, `${name} 找不到卡片「问小星」按钮`);
  await p.close(); await ctx.close();
  // ① localStorage 不可用：内存锁按日期，跨 UTC 日期自动解除
  const ctx2 = await b.newContext({ ...opts, serviceWorkers: 'block' }); await ctx2.addInitScript(() => {
    Storage.prototype.getItem = () => { throw new DOMException('x', 'SecurityError'); };
    Storage.prototype.setItem = () => { throw new DOMException('x', 'SecurityError'); };
    window.__dayShift = 0; const o = Date.prototype.toISOString;
    Date.prototype.toISOString = function () { return o.call(new Date(this.getTime() + window.__dayShift * 864e5)); };   // 模拟日期偏移
  });
  const p2 = await ctx2.newPage(); const errs2 = []; p2.on('pageerror', e => errs2.push(String(e)));
  await p2.goto('http://localhost:8000/'); await p2.waitForFunction(() => window.__game?.earth, null, { timeout: 120000 }); await p2.click('#btn-start');
  await p2.waitForFunction(() => document.querySelector('#title').classList.contains('hidden'), null, { timeout: 60000 }); await p2.waitForTimeout(600);
  await p2.route('**/api/xiaoxing/chat', r => r.fulfill({ status: 200, headers: { 'content-type': 'text/event-stream' }, body: LIMIT }));
  await p2.evaluate(() => document.querySelector('#guide-chat').click()); await p2.waitForTimeout(300);
  await p2.fill('.chat-form input', '珠峰有多高？'); await p2.click('.chat-form button');
  await p2.waitForFunction(() => document.querySelector('.chat-form input').disabled, null, { timeout: 15000 });
  ok(true, `${name} 无存储时锁定`);
  await p2.evaluate(() => { window.__dayShift = 1; document.querySelector('[data-chat-close]').click(); });
  await p2.waitForTimeout(200); await p2.evaluate(() => document.querySelector('#guide-chat').click()); await p2.waitForTimeout(300);
  ok(await p2.$eval('.chat-form input', i => !i.disabled), `${name} 无存储时跨日应自动解除`);
  ok(errs2.length === 0, `${name} 无存储时控制台无报错：${errs2.join(' | ')}`);
  await b.close();
}
console.log(bad ? `check-chat-limit 失败 ${bad} 项` : 'check-chat-limit 通过'); process.exit(bad ? 1 : 0);
