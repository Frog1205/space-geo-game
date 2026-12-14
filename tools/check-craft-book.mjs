// 配方册检查：42 条、未炼成显示 ？？？、炼成后显示解释、计数、手机触控与滚动。先起静态服务器（8000）。
import { chromium, devices } from '../tests/lib/pw.mjs';
import { existsSync } from 'node:fs';
const exe = ['/opt/pw-browsers/chromium', chromium.executablePath()].find(p => existsSync(p));
const args = ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('✗', m); } };
for (const [name, opts] of [['PC', { viewport: { width: 1400, height: 860 } }], ['iPhone 13', devices['iPhone 13']]]) {
  const b = await chromium.launch({ executablePath: exe, args }); const p = await (await b.newContext({ ...opts, serviceWorkers: 'block' })).newPage();
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.goto('http://localhost:8000/'); await p.waitForFunction(() => window.__game?.earth, null, { timeout: 120000 }); await p.click('#btn-start');
  await p.waitForTimeout(800);
  await p.click('#btn-craft'); await p.click('#craft-book-btn'); await p.waitForTimeout(200);
  ok(await p.isVisible('#craft-book'), `${name} 配方册应展开`);
  ok(await p.$$eval('#craft-book li', e => e.length) === 42, `${name} 应列出 42 条`);
  ok(await p.$$eval('#craft-book li.todo b', e => e.every(x => x.textContent === '？？？')), `${name} 未炼成应为 ？？？`);
  ok((await p.textContent('#craft-book .book-sum')).includes('0 / 42'), `${name} 初始计数`);
  ok(!(await p.textContent('#craft-book')).includes('undefined'), `${name} 不应出现 undefined`);
  // 炼成板块+板块
  await p.click('#craft-book-btn');
  await p.click('[data-el=plate]'); await p.click('[data-el=plate]'); await p.waitForTimeout(200);
  ok(await p.evaluate(() => Object.keys(window.__game.progress.state.crafted || {}).length) === 1, `${name} 应记录 1 个炼成`);
  await p.click('#craft-book-btn');
  ok((await p.textContent('#craft-book .book-sum')).includes('1 / 42'), `${name} 计数应为 1`);
  ok(await p.$$eval('#craft-book li.done small', e => e.length === 1 && e[0].textContent.includes('🔬')), `${name} 已炼成应显示解释`);
  ok(await p.$eval('#craft-book', e => e.scrollHeight > e.clientHeight && getComputedStyle(e).overflowY === 'auto'), `${name} 应可滚动`);
  if (opts.isMobile) {
    const hs = await p.$$eval('#craft button', e => e.filter(x => x.offsetParent).map(x => { const r = x.getBoundingClientRect(); return Math.min(r.width, r.height); }));
    ok(hs.every(h => h >= 43.5), `${name} 触控区域不足 ${hs}`);
  }
  ok(errs.length === 0, `${name} 控制台错误 ${errs[0]}`);
  await b.close();
}
console.log(bad ? `失败 ${bad} 项` : '配方册检查通过'); process.exit(bad ? 1 : 0);
