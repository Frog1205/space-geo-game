// 下一站推荐检查（F14）：小星提示会推荐相机附近、还没发现的地点。先起静态服务器（8000）。
import { chromium, devices } from '../tests/lib/pw.mjs';
import { existsSync } from 'node:fs';
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('✗', m); } };
const exe = ['/opt/pw-browsers/chromium', chromium.executablePath()].find(p => existsSync(p));
const args = ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
for (const [name, opts] of [['PC', { viewport: { width: 1400, height: 860 } }], ['iPhone 13', devices['iPhone 13']]]) {
  const b = await chromium.launch({ executablePath: exe, args });
  const p = await (await b.newContext({ ...opts, serviceWorkers: 'block' })).newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.goto('http://localhost:8000/'); await p.waitForFunction(() => window.__game?.earth, null, { timeout: 120000 });
  await p.click('#btn-start'); await p.waitForTimeout(600);
  await p.evaluate(() => { const g = window.__game.progress; g.flag('onboarded', true); g.flag('tipsSeen', true); });
  await p.evaluate(() => window.__game.enterEarth());
  await p.waitForFunction(() => window.__game.earth.controls?.enabled, null, { timeout: 120000 });
  // 除了珠峰和阿尔卑斯山脉，其余全部标记为已发现（直接写存档，不触发奖励）
  await p.evaluate(async () => {
    const { allItems } = await import('/js/progress.js'); const g = window.__game.progress;
    for (const i of allItems()) if (!i.hidden && i.id !== 'land-0' && i.id !== 'land-3') g.state.found[i.id] = 1;
  });
  const aim = (lon, lat) => p.evaluate(async ([lon, lat]) => { const m = await import('/js/earth.js'); const e = window.__game.earth; e.fly = null; e.camera.position.copy(m.lonLatToVec(lon, lat).normalize().multiplyScalar(2.5)); e.camera.lookAt(0, 0, 0); }, [lon, lat]);
  const hint = async () => {   // 小星提示是"推荐"和"小知识"轮流出现：最多点两次，找到推荐那一次
    for (let i = 0; i < 3; i++) { await p.evaluate(() => document.querySelector('#guide-bot').click()); const t = await p.textContent('#guide-bubble'); if (/离你不远|都发现啦/.test(t)) return t; }
    return await p.textContent('#guide-bubble');
  };
  await aim(85, 28);
  let t = await hint();
  ok(t.includes('珠穆朗玛峰'), `${name} 相机在喜马拉雅附近应推荐珠穆朗玛峰（${t}）`);
  const xp0 = await p.evaluate(() => window.__game.progress.state.xp);
  await p.evaluate(() => document.querySelector('#guide-bubble .hint-go').click());
  await p.waitForFunction(() => !window.__game.earth.fly, null, { timeout: 20000 }).catch(() => {}); await p.waitForTimeout(300);
  ok(await p.evaluate((x) => window.__game.progress.state.xp === x && !window.__game.progress.isFound('land-0'), xp0), `${name} 点推荐飞过去不应自动发现 / 给 XP`);
  await aim(8, 46);
  t = await hint();
  ok(t.includes('阿尔卑斯山脉'), `${name} 相机在阿尔卑斯附近应推荐阿尔卑斯山脉（${t}）`);
  // 不重复上一个：再来一次，最近的应换成另一个（珠峰仍未发现，不是上一个阿尔卑斯）
  t = await hint();
  ok(t.includes('珠穆朗玛峰'), `${name} 不应连续推荐同一个地点（${t}）`);
  // 全部发现 → 改为提示图鉴 / 每日挑战
  await p.evaluate(() => { const g = window.__game.progress; g.state.found['land-0'] = 1; g.state.found['land-3'] = 1; });
  t = await hint();
  ok(t.includes('都发现啦') && t.includes('图鉴'), `${name} 全部发现后应提示图鉴 / 每日挑战（${t}）`);
  ok(errs.length === 0, `${name} 控制台错误 ${errs[0]}`);
  await b.close();
}
console.log(bad ? `失败 ${bad} 项` : '下一站推荐检查通过'); process.exit(bad ? 1 : 0);
