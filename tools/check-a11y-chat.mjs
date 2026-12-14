// Q61 小星面板可访问性：键盘可操作、aria-live、按钮名称、触控目标 ≥ 40px（390×844）。先起静态服务器（8000）。
import { chromium, devices } from '../tests/lib/pw.mjs';
import { existsSync } from 'node:fs';
const url = process.argv.find(a => a.startsWith('http')) || 'http://localhost:8000/';
const exe = ['/opt/pw-browsers/chromium', chromium.executablePath()].find(p => existsSync(p));
const b = await chromium.launch({ ...(exe ? { executablePath: exe } : {}), args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let bad = 0, n = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log('  ✗', m); } };
const errs = [];
async function open(opts) {
  const ctx = await b.newContext({ ...opts, serviceWorkers: 'block' });
  await ctx.addInitScript(() => { try { localStorage.setItem('xingtu-progress-v1', JSON.stringify({ xp: 100000, ageAsked: true })); } catch {} });
  const p = await ctx.newPage();
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && !/501|Failed to load resource/.test(m.text()) && errs.push(m.text()));
  await p.goto(url); await p.waitForSelector('#btn-start'); await p.waitForFunction(() => window.__game?.hub);
  await p.click('#btn-start'); if (await p.locator('#age-skip').isVisible().catch(() => false)) await p.click('#age-skip');
  await p.waitForFunction(() => window.__game?.earth && document.querySelector('#title')?.classList.contains('hidden'), null, { timeout: 120000 });
  return p;
}
const activeInfo = (p) => p.evaluate(() => { const a = document.activeElement; return { id: a?.id || '', cls: a?.className || '', inChat: !!a?.closest?.('#chat'), tag: a?.tagName }; });

// ---- PC：键盘流程 ----
const p = await open({ viewport: { width: 1400, height: 860 } });
await p.focus('#guide-chat'); await p.keyboard.press('Enter');
await p.waitForSelector('#chat:not(.hidden)');
ok((await p.getAttribute('#chat', 'role')) === 'dialog', '#chat 缺少 role=dialog');
const live = await p.evaluate(() => { const l = document.querySelector('#chat .chat-log'); return l.getAttribute('aria-live') || l.closest('[aria-live]')?.getAttribute('aria-live') || l.getAttribute('role'); });
ok(live === 'polite' || live === 'log', `回答区域应有 aria-live=polite，当前 ${live}`);
const inLabel = await p.evaluate(() => { const i = document.querySelector('#chat .chat-form input'); return (i.getAttribute('aria-label') || i.getAttribute('aria-labelledby') || '').trim(); });
ok(!!inLabel, '输入框缺少 aria-label（placeholder 不能替代）');
const sendLabel = await p.getAttribute('#chat .chat-form button', 'aria-label');
ok(!!sendLabel, '发送按钮缺少 aria-label');
// Tab 顺序：从输入框连续 Tab 12 次，焦点必须始终留在 #chat 内（循环）
await p.focus('#chat .chat-form input');
let leaked = 0; for (let i = 0; i < 14; i++) { await p.keyboard.press('Tab'); if (!(await activeInfo(p)).inChat) leaked++; }
ok(leaked === 0, `Tab 焦点 ${leaked} 次跑到面板外`);
// 仅用键盘问一个预设问题
await p.focus('#chat .chat-presets .qchip'); await p.keyboard.press('Enter');
await p.waitForSelector('#chat .msg.bot .src, #chat .msg.bot', { timeout: 20000 });
await p.waitForFunction(() => !document.querySelector('#chat .chat-form button')?.getAttribute('aria-label')?.includes('停止'), null, { timeout: 30000 });
ok((await p.locator('#chat .msg.user').count()) >= 1, '键盘触发预设问题后没有出现提问气泡');
// Esc 关闭并还焦点
await p.keyboard.press('Escape');
await p.waitForTimeout(300);
ok(await p.evaluate(() => document.querySelector('#chat').classList.contains('hidden')), 'Esc 没有关闭小星面板');
const back = await activeInfo(p);
ok(back.id === 'guide-chat' || (!back.inChat && back.tag !== 'BODY'), `关闭后焦点没有回到触发按钮（现在是 ${back.tag}#${back.id}）`);

// ---- 手机 390×844：触控目标 ----
const m = await open({ ...devices['iPhone 13'] });
await m.click('#guide-chat'); await m.waitForSelector('#chat:not(.hidden)');
await m.waitForTimeout(300);
const small = await m.evaluate(() => [...document.querySelectorAll('#chat button, #chat input')].filter(e => { const q = e.getBoundingClientRect(), s = getComputedStyle(e); return q.width > 0 && s.visibility !== 'hidden' && !e.closest('.hidden') && (q.height < 40 || q.width < 40); }).map(e => `${e.tagName}.${(e.className || '').toString().split(' ')[0]}[${Math.round(e.getBoundingClientRect().width)}×${Math.round(e.getBoundingClientRect().height)}]`));
ok(!small.length, `触控目标 < 40px：${small.join('；')}`);
ok(!errs.length, '控制台报错：' + errs.slice(0, 3).join(' | '));
await b.close();
console.log(bad ? `❌ ${bad}/${n} 项失败` : `✅ 小星面板可访问性 ${n} 项通过`);
process.exit(bad ? 1 : 0);
