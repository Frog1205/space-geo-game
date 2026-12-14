// Q38 小星面板各尺寸布局：手机全屏、宽屏浮窗、软键盘缩高后输入框可见、预设问题后最新消息可见。先起静态服务器（8000）。SENIOR=1 时只跑长辈档；默认普通档+长辈档各一遍。
import { chromium } from '../tests/lib/pw.mjs';
import { existsSync } from 'node:fs';
const exe = ['/opt/pw-browsers/chromium', chromium.executablePath()].find(p => existsSync(p));
const b = await chromium.launch({ ...(exe ? { executablePath: exe } : {}), args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let bad = 0, n = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log('  ✗', m); } };
const SIZES = [[320, 568], [390, 664], [844, 390], [800, 1000], [1400, 860]];
const MODES = process.env.SENIOR ? [true] : [false, true];
for (const senior of MODES) for (const [w, h] of SIZES) {
  const tag = `${w}×${h}${senior ? ' 长辈' : ''}`;
  const mobile = w <= 900;
  const ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: mobile, isMobile: mobile, serviceWorkers: 'block' });
  await ctx.addInitScript(() => { try { localStorage.setItem('xingtu-progress-v1', JSON.stringify({ xp: 100000, ageAsked: true, onboarded: true })); } catch {} });
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://localhost:8000/'); await p.waitForSelector('#btn-start'); await p.waitForFunction(() => window.__game?.hub, null, { timeout: 90000 });
  await p.click('#btn-start'); await p.waitForTimeout(800);
  if (senior) await p.evaluate(() => { window.__game.progress.setting?.('age', 'senior'); document.body.classList.add('age-senior'); });
  await p.evaluate(() => (document.querySelector('#guide-chat') || document.querySelector('[data-chat-open]'))?.click());
  await p.waitForSelector('#chat:not(.hidden)', { timeout: 10000 }).catch(() => {}); await p.waitForTimeout(500);
  const m = () => p.evaluate(() => {
    const r = q => { const e = document.querySelector(q); if (!e) return null; const x = e.getBoundingClientRect(); return { t: x.top, l: x.left, b: x.bottom, r: x.right, w: x.width, h: x.height }; };
    return { vw: innerWidth, vh: innerHeight, chat: r('#chat'), input: r('#chat .chat-form input'), send: r('#chat .chat-form button'), log: r('#chat .chat-log') };
  });
  let s = await m();
  if (!s.chat || s.chat.w === 0) { ok(false, `${tag} 聊天面板未打开`); await ctx.close(); continue; }
  if (w <= 700) {
    ok(Math.abs(s.chat.t) <= 1, `${tag} #chat top=${Math.round(s.chat.t)} 应为 0`);
    ok(Math.abs(s.chat.h - s.vh) <= 1, `${tag} #chat 高 ${Math.round(s.chat.h)} ≠ innerHeight ${s.vh}`);
    ok(Math.abs(s.chat.w - s.vw) <= 1, `${tag} #chat 宽 ${Math.round(s.chat.w)} ≠ ${s.vw}`);
  } else {
    ok(s.chat.h <= 520.5, `${tag} 浮窗高 ${Math.round(s.chat.h)} > 520`);
    ok(s.chat.t >= -1 && s.chat.l >= -1 && s.chat.b <= s.vh + 1 && s.chat.r <= s.vw + 1, `${tag} 浮窗未完整在视口内`);
  }
  // 软键盘：视口高缩到 55%
  await p.setViewportSize({ width: w, height: Math.round(h * 0.55) }); await p.waitForTimeout(400);
  s = await m();
  const inView = e => e && e.t >= -1 && e.b <= s.vh + 1 && e.l >= -1 && e.r <= s.vw + 1 && e.w > 0 && e.h > 0;
  ok(inView(s.input), `${tag} 软键盘缩高后输入框不可见 ${JSON.stringify(s.input)}`);
  ok(inView(s.send), `${tag} 软键盘缩高后发送按钮不可见`);
  await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(300);
  // 预设问题
  const before = await p.evaluate(() => document.querySelectorAll('#chat .chat-log > *').length);
  await p.evaluate(() => document.querySelector('#chat .chat-presets button')?.click());
  await p.waitForTimeout(2500);
  const lm = await p.evaluate(() => {
    const log = document.querySelector('#chat .chat-log'), last = log.lastElementChild; if (!last) return null;
    const a = log.getBoundingClientRect(), c = last.getBoundingClientRect();
    return { n: log.children.length, top: c.top - a.top, bottom: a.bottom - c.bottom, lh: a.height };
  });
  ok(lm && lm.n > before, `${tag} 点预设问题后没有新消息`);
  ok(lm && lm.bottom >= -1.5 && lm.top < lm.lh, `${tag} 最后一条消息不在 .chat-log 可见区（底部差 ${lm && Math.round(lm.bottom)}）`);
  ok(errs.length === 0, `${tag} 控制台错误 ${errs[0]}`);
  await ctx.close();
}
console.log(`${n - bad}/${n} 项通过`); await b.close(); process.exit(bad ? 1 : 0);
