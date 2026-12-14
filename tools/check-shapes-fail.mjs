// 大洲轮廓加载失败检查：拦截 data/continent-shapes.js 与 data/region-grid.js，验证点击地球、切换自然风貌的兜底与重试。先起静态服务器（8000）。
import { chromium, devices } from '../tests/lib/pw.mjs';
import { existsSync } from 'node:fs';
const exe = ['/opt/pw-browsers/chromium', chromium.executablePath()].find(p => existsSync(p));
const args = ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('✗', m); } };
const toasts = (p) => p.evaluate(() => [...document.querySelectorAll('#toasts .toast')].map(e => e.textContent));
for (const [name, opts] of [['PC', { viewport: { width: 1400, height: 860 } }], ['iPhone 13', devices['iPhone 13']]]) {
  const b = await chromium.launch({ executablePath: exe, args });
  const ctx = await b.newContext({ ...opts, serviceWorkers: 'block' });
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  let block = true;
  await p.route(/data\/(continent-shapes|region-grid)\.js/, (r) => block ? r.abort() : r.continue());
  await p.goto('http://localhost:8000/');
  await p.waitForFunction(() => window.__game?.earth, null, { timeout: 120000 });   // 等主程序挂好点击监听
  await p.click('#btn-start');
  await p.waitForFunction(() => window.__game?.earth && document.querySelector('#title').classList.contains('hidden'), null, { timeout: 120000 });
  await p.evaluate(() => window.__game.progress.flag('onboarded', true));
  await p.evaluate(() => window.__game.enterEarth());
  await p.waitForFunction(() => window.__game.earth.controls?.enabled, null, { timeout: 120000 });
  await p.evaluate(() => { window.__game.earth.controls.autoRotate = false; window.__game.earth.fly = null; });
  await p.waitForTimeout(1500);
  // 1. 点击地球中心（轮廓未加载）：应提示加载中，且不报错
  const box = await p.evaluate(() => { const r = document.querySelector('#stage').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
  await p.evaluate(() => { document.querySelector('#toasts').innerHTML = ''; });
  await p.evaluate(({ x, y }) => window.__game.earth.tap(x, y, 'mouse'), box);
  ok((await toasts(p)).some(t => t.includes('还在加载')), `${name} 点击地球应提示"大洲地图还在加载"`);
  // 2. 切换自然风貌：失败时隐藏加载层、不提示已切换、风格保持
  await p.evaluate(() => { document.querySelector('#toasts').innerHTML = ''; });
  await p.click('#layers button[data-layer="style"]');
  await p.waitForFunction(() => document.querySelector('#loading').classList.contains('hidden'), null, { timeout: 30000 });
  const t2 = await toasts(p);
  ok(!t2.some(t => t.includes('自然风貌模式')), `${name} 失败时不应提示已切换`);
  ok(t2.some(t => t.includes('还在加载')), `${name} 失败时应提示稍后再试`);
  ok(await p.evaluate(() => window.__game.earth.layers.style === 'continent'), `${name} 失败后风格应保持不变`);
  // 3. 放行后重试：切换成功
  block = false;
  await p.evaluate(() => { document.querySelector('#toasts').innerHTML = ''; });
  await p.click('#layers button[data-layer="style"]');
  await p.waitForFunction(() => window.__game.earth.layers.style === 'natural', null, { timeout: 60000 });
  await p.waitForFunction(() => document.querySelector('#loading').classList.contains('hidden'), null, { timeout: 30000 });
  ok((await toasts(p)).some(t => t.includes('自然风貌模式')), `${name} 重试后应提示已切换`);
  ok(errs.length === 0, `${name} 控制台未捕获错误：${errs[0]}`);
  await b.close();
}
console.log(bad ? `失败 ${bad} 项` : '大洲轮廓加载失败检查通过'); process.exit(bad ? 1 : 0);
