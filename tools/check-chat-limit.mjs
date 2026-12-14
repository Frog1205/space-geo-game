// Q59：每日上限的前端体验。先起静态服务器（8000）。node tools/check-chat-limit.mjs
import { chromium, devices } from '../tests/lib/pw.mjs';
import { existsSync } from 'node:fs';
const exe = ['/opt/pw-browsers/chromium', chromium.executablePath()].find(p => existsSync(p));
const args = ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('✗', m); } };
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
  await b.close();
}
console.log(bad ? `check-chat-limit 失败 ${bad} 项` : 'check-chat-limit 通过'); process.exit(bad ? 1 : 0);
