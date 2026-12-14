// Q30 按需模块加载失败兜底：逐个中断 ui-guess / ui-passport / ui-search / ui-postcard / craft，
// 点击入口后出现带"重试"按钮的提示、其余功能可用；解除中断后点重试能打开；无未捕获异常。先起静态服务器（8000）。
import { chromium, devices } from '../tests/lib/pw.mjs';
import { existsSync } from 'node:fs';
const url = process.argv.find(a => a.startsWith('http')) || 'http://localhost:8000/';
const exe = ['/opt/pw-browsers/chromium', chromium.executablePath()].find(p => existsSync(p));
const b = await chromium.launch({ ...(exe ? { executablePath: exe } : {}), args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let bad = 0, n = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log('  ✗', m); } };
const CASES = [
  { name: '猜地点', file: '**/js/ui-guess.js', btn: '#btn-guess', opened: () => !!window.__game.guessState() },
  { name: '图鉴', file: '**/js/ui-passport.js', btn: '#btn-passport', opened: () => !document.querySelector('#passport').classList.contains('hidden') },
  { name: '搜索', file: '**/js/ui-search.js', btn: '#btn-search', opened: () => !document.querySelector('#search').classList.contains('hidden') },
  { name: '炼成', file: '**/js/craft.js', btn: '#btn-craft', opened: () => !document.querySelector('#craft').classList.contains('hidden') },
  { name: '明信片', file: '**/js/ui-postcard.js', btn: '#btn-postcard', pre: '#btn-passport', opened: () => !document.querySelector('#postcard').classList.contains('hidden') },
];
for (const mode of ['pc', 'mobile']) for (const c of CASES) {
  const tag = `${mode} ${c.name}`;
  const ctx = await b.newContext(mode === 'pc' ? { viewport: { width: 1400, height: 860 }, serviceWorkers: 'block' } : { ...devices['iPhone 13'], serviceWorkers: 'block' });
  await ctx.addInitScript(() => { try { if (!localStorage.getItem('xingtu-progress-v1')) localStorage.setItem('xingtu-progress-v1', JSON.stringify({ xp: 100000, ageAsked: true })); } catch {} });
  const handler = r => r.abort('failed'); await ctx.route(c.file, handler);
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  const wait = (ms) => p.waitForTimeout(ms);
  await p.goto(url); await p.waitForSelector('#btn-start'); await p.waitForFunction(() => window.__game?.hub);
  await p.click('#btn-start'); await wait(600);
  await p.evaluate(() => window.__game.enterEarth());
  await p.waitForFunction(() => window.__game.earth.active && !window.__game.earth.fly, null, { timeout: 90000 }); await wait(500);
  const click = (s) => p.evaluate((q) => document.querySelector(q).click(), s);
  if (c.pre) { await click(c.pre); await wait(800); }   // 明信片入口在图鉴里
  await click(c.btn); await wait(900);
  ok(!(await p.evaluate(c.opened)), `${tag}：加载失败时不应打开`);
  const retry = p.locator('#toasts .toast button', { hasText: '重试' });
  ok(await retry.count() === 1, `${tag}：应出现带"重试"按钮的提示`);
  const info = await p.evaluate(() => { const e = document.querySelector('#toasts .toast button'); if (!e) return null; const r = e.getBoundingClientRect(); return { h: r.height, pe: getComputedStyle(e).pointerEvents }; });
  ok(!info || (info.h >= 32 && info.pe !== 'none'), `${tag}：重试按钮应可点击（${JSON.stringify(info)}）`);
  // 其余功能可用：打开设置再关闭
  await click('#btn-settings'); await wait(500);
  ok(await p.evaluate(() => !document.querySelector('#settings').classList.contains('hidden')), `${tag}：失败后设置面板仍应可用`);
  await p.keyboard.press('Escape'); await wait(300);
  // 解除中断后重试
  await ctx.unroute(c.file, handler);
  if (await retry.count()) await retry.first().evaluate(e => e.click()); else { await click(c.btn); }
  await p.waitForFunction(c.opened, null, { timeout: 8000 }).catch(() => {});
  ok(await p.evaluate(c.opened), `${tag}：解除中断后点重试应能打开`);
  ok(!errs.length, `${tag}：未捕获异常 ${errs[0]}`);
  await ctx.close();
}
console.log(`${n - bad}/${n} 项通过`); await b.close(); process.exit(bad ? 1 : 0);
