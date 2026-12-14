// 主题探险路线检查（F11）：数据校验 + 图鉴「路线」页签进度 + 完成奖励只发一次。先起静态服务器（8000）。
import { chromium, devices } from '../tests/lib/pw.mjs';
import { existsSync } from 'node:fs';
import { ROUTES } from '../data/routes.js';
import { allItems } from '../js/progress.js';
import { XP } from '../data/world.js';
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('✗', m); } };
// 1. 数据
const ids = new Set(allItems().map(i => i.id));
ok(ROUTES.length === 5, `应有 5 条路线（实际 ${ROUTES.length}）`);
ok(new Set(ROUTES.map(r => r.id)).size === ROUTES.length, '路线 id 不能重复');
for (const r of ROUTES) {
  ok(r.stops.length === 5, `${r.id} 应有 5 站（实际 ${r.stops.length}）`);
  ok(new Set(r.stops).size === r.stops.length, `${r.id} 站点不能重复`);
  for (const s of r.stops) ok(ids.has(s), `${r.id} 的站点 ${s} 不存在于 allItems()`);
  ok(r.desc && r.desc.length <= 40, `${r.id} 简介应 ≤ 40 字（${r.desc?.length}）`);
  ok(!/\d/.test(r.desc), `${r.id} 简介里不应写数字（事实性内容来自知识卡）`);
  ok(r.name && r.icon, `${r.id} 缺少名称或图标`);
}
// 2. 界面
const exe = ['/opt/pw-browsers/chromium', chromium.executablePath()].find(p => existsSync(p));
const args = ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
for (const [name, opts] of [['PC', { viewport: { width: 1400, height: 860 } }], ['iPhone 13', devices['iPhone 13']]]) {
  const b = await chromium.launch({ executablePath: exe, args });
  const p = await (await b.newContext({ ...opts, serviceWorkers: 'block' })).newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.goto('http://localhost:8000/'); await p.waitForFunction(() => window.__game?.earth, null, { timeout: 120000 });
  await p.click('#btn-start'); await p.waitForTimeout(600);
  await p.evaluate(() => window.__game.progress.flag('onboarded', true));
  const roof = ROUTES[0];
  const openRoutes = async () => { await p.evaluate(() => document.querySelector('#btn-passport').click()); await p.waitForTimeout(300); await p.evaluate(() => document.querySelector('#pp-tabs [data-tab="routes"]').click()); await p.waitForTimeout(200); };
  await openRoutes();
  const t0 = await p.textContent('#pp-grid');
  ok(ROUTES.every(r => t0.includes(r.name)) && t0.includes('0/5'), `${name} 路线页签应列出 5 条路线、进度 0/5`);
  await p.evaluate(() => document.querySelector('#passport [data-close]').click());
  // 发现前 4 站 → 4/5，没有奖励
  await p.evaluate((stops) => { for (const id of stops.slice(0, 4)) window.__game.progress.discover(id, 'landform'); }, roof.stops);
  const xp4 = await p.evaluate(() => window.__game.progress.state.xp);
  await openRoutes();
  ok((await p.textContent('#pp-grid')).includes(`${roof.name} · 4/5`), `${name} 发现 4 站后应显示 4/5`);
  ok(await p.evaluate(() => !window.__game.progress.flag('route-roof')), `${name} 没走完不应记完成`);
  await p.evaluate(() => document.querySelector('#passport [data-close]').click());
  // 最后一站 → 奖励一次
  await p.evaluate((stops) => window.__game.progress.discover(stops[4], 'landform'), roof.stops);
  const xp5 = await p.evaluate(() => window.__game.progress.state.xp);
  ok(xp5 - xp4 === XP.landform + XP.route, `${name} 最后一站应得 ${XP.landform} + ${XP.route} XP（实际 +${xp5 - xp4}）`);
  ok(await p.evaluate(() => window.__game.progress.flag('route-roof') === true), `${name} 走完应记 route-roof`);
  await p.waitForTimeout(400);
  // 庆祝弹窗是排队的（可能先弹升级 / 徽章），逐个关掉直到看到"完成路线"
  let seen = false;
  for (let i = 0; i < 8 && !seen; i++) {
    seen = await p.evaluate(() => !document.querySelector('#celebrate').classList.contains('hidden') && document.querySelector('#celebrate').textContent.includes('完成路线'));
    if (!seen) { await p.evaluate(() => document.querySelector('#celebrate [data-close]').click()); await p.waitForTimeout(350); }
  }
  ok(seen, `${name} 完成路线应弹出庆祝`);
  await p.evaluate(() => { window.__game.progress.checkRoutes(); window.__game.progress.discover('land-0', 'landform'); });
  ok(await p.evaluate((x) => window.__game.progress.state.xp === x, xp5), `${name} 奖励只应发一次`);
  await p.evaluate(() => document.querySelector('#celebrate [data-close]').click());
  await openRoutes();
  ok((await p.textContent('#pp-grid')).includes('已完成'), `${name} 路线页签应显示已完成`);
  ok(errs.length === 0, `${name} 控制台错误 ${errs[0]}`);
  await b.close();
}
console.log(bad ? `失败 ${bad} 项` : '主题路线检查通过'); process.exit(bad ? 1 : 0);
