// Q27 浮层滚动锁定与手机地址栏高度：iPhone 13。先起静态服务器（8000）。
import { chromium, devices } from '../tests/lib/pw.mjs';
import { existsSync } from 'node:fs';
const exe = ['/opt/pw-browsers/chromium', chromium.executablePath()].find(p => existsSync(p));
const b = await chromium.launch({ executablePath: exe, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let bad = 0, n = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log('  ✗', m); } };
const ctx = await b.newContext({ ...devices['iPhone 13'], serviceWorkers: 'block' });
const p = await ctx.newPage(); const errs = [];
p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && !/501/.test(m.text()) && errs.push(m.text()));
await p.goto('http://localhost:8000/'); await p.waitForSelector('#btn-start'); await p.waitForFunction(() => window.__game?.hub);
// ① 浮层相关元素 overscroll-behavior-y 为 contain（这些元素在 DOM 中常驻，隐藏时也能读到计算样式）
const ov = await p.evaluate(() => ['#card', '#chat', '#chat .chat-log', '#passport', '#passport .modal-box', '#settings .modal-box'].map(s => { const e = document.querySelector(s); return [s, e ? getComputedStyle(e).overscrollBehaviorY : '缺失']; }));
for (const [s, v] of ov) ok(v === 'contain', `${s} 的 overscroll-behavior-y 应为 contain（实际 ${v}）`);
// ② 页面根容器高度 = 视口高度；视口缩放（模拟地址栏伸缩）后跟随变化，无横向滚动
const dims = () => p.evaluate(() => ({ h: document.documentElement.getBoundingClientRect().height, stage: document.querySelector('#stage').getBoundingClientRect().height, ih: innerHeight, sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
let d = await dims();
ok(Math.abs(d.h - d.ih) <= 1 && Math.abs(d.stage - d.ih) <= 1, `根容器高度应等于视口高度（${d.h}/${d.stage} vs ${d.ih}）`);
ok(d.sw <= d.cw, `不应有横向滚动（${d.sw} > ${d.cw}）`);
const supportsDvh = await p.evaluate(() => CSS.supports('height', '100dvh'));
ok(await p.evaluate(() => getComputedStyle(document.documentElement).height) === `${d.ih}px` || !supportsDvh, '手机视口下根容器应使用 dvh 高度');
await p.setViewportSize({ width: 390, height: 700 }); await p.waitForTimeout(400);
d = await dims();
ok(Math.abs(d.h - 700) <= 1 && Math.abs(d.stage - 700) <= 1 && d.sw <= d.cw, `视口变矮后根容器应跟随（${d.h}/${d.stage}，应为 700）`);
// ②b 手机（≤700px）小星面板是全屏，不能被 701–900px 的浮窗高度覆盖（12-09 Opus 审查回归）；800px 宽仍是浮窗
const chatRect = () => p.evaluate(() => { const c = document.querySelector('#chat'); c.classList.remove('hidden'); const r = c.getBoundingClientRect(); c.classList.add('hidden'); return { top: r.top, h: r.height, ih: innerHeight }; });
let cr = await chatRect(); ok(cr.top <= 1 && Math.abs(cr.h - cr.ih) <= 1, `手机上小星面板应全屏（top ${cr.top}，高 ${cr.h} / 视口 ${cr.ih}）`);
await p.setViewportSize({ width: 800, height: 1000 }); await p.waitForTimeout(300);
cr = await chatRect(); ok(cr.h <= 520 && cr.top > 0, `800px 宽小星应为浮窗（top ${cr.top}，高 ${cr.h}）`);
// ③ PC 不受影响
await p.setViewportSize({ width: 1400, height: 860 }); await p.waitForTimeout(400);
d = await dims(); ok(Math.abs(d.h - 860) <= 1 && d.sw <= d.cw, `PC 视口根容器高度应为 860（${d.h}）`);
ok(!errs.length, '控制台错误：' + errs.slice(0, 3).join(' | '));
console.log(`${n - bad}/${n} 项通过`); await b.close(); process.exit(bad ? 1 : 0);
