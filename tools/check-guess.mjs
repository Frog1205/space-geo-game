// 猜地点 Lite 检查（F18）：遮名 / 距离 / 星级的纯函数校验 + 浏览器走完一局。先起静态服务器（8000）。
import { chromium, devices } from '../tests/lib/pw.mjs';
import { existsSync } from 'node:fs';
import { allItems } from '../js/progress.js';
import { buildClues, nameVariants, maskName, haversineKm, starsFor, xpFor, pickTargets, ROUNDS } from '../js/guess.js';
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('✗', m); } };
// 1. 纯函数
const targets = allItems().filter(i => i.kind === 'city' || i.kind === 'landform');
ok(targets.length === 144, `目标应有 144 个（实际 ${targets.length}）`);
for (const t of targets) {
  const clues = buildClues(t);
  ok(clues.length === 3 && clues.every(c => c && c.length > 4), `${t.name} 应有 3 条非空线索`);
  for (const c of clues.slice(1)) for (const v of nameVariants(t)) ok(!c.includes(v), `${t.name} 的线索泄露了名称片段「${v}」：${c}`);
  ok(!/undefined|NaN/.test(clues.join('')), `${t.name} 线索里有 undefined / NaN`);
}
ok(maskName('珠穆朗玛峰就是珠峰', { name: '珠穆朗玛峰' }) === '这里就是珠峰'.replace('珠峰', '珠峰') || !maskName('珠穆朗玛峰', { name: '珠穆朗玛峰' }).includes('珠穆朗'), 'maskName 应遮掉全名');
ok(Math.abs(haversineKm(0, 0, 0, 1) - 111.19) < 0.5, `1 度纬线约 111km（${haversineKm(0, 0, 0, 1)}）`);
ok(haversineKm(10, 20, 10, 20) === 0, '同一点距离为 0');
for (const [km, used, want] of [[0, 1, 3], [300, 1, 3], [301, 1, 2], [1000, 1, 2], [1001, 1, 1], [3000, 1, 1], [3001, 1, 0], [100, 2, 2], [100, 3, 1], [1500, 3, 0], [100, 9, 0]]) ok(starsFor(km, used) === want, `starsFor(${km}km, ${used}条线索) 应为 ${want}（${starsFor(km, used)}）`);
ok(xpFor(15) === 30 && xpFor(3) === 6 && xpFor(99) === 30 && xpFor(0) === 0, 'xpFor 应为每星 2、封顶 30');
const pick = pickTargets(allItems()); ok(pick.length === ROUNDS && new Set(pick.map(p => p.id)).size === ROUNDS, '每局应抽 5 个不重复目标');
// 2. 浏览器
const exe = ['/opt/pw-browsers/chromium', chromium.executablePath()].find(p => existsSync(p));
const args = ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
for (const [name, opts] of [['PC', { viewport: { width: 1400, height: 860 } }], ['iPhone 13', devices['iPhone 13']]]) {
  const b = await chromium.launch({ executablePath: exe, args });
  const p = await (await b.newContext({ ...opts, serviceWorkers: 'block' })).newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.goto('http://localhost:8000/'); await p.waitForFunction(() => window.__game?.earth, null, { timeout: 120000 });
  await p.click('#btn-start'); await p.waitForTimeout(600);
  await p.evaluate(() => window.__game.progress.flag('onboarded', true));
  ok(await p.evaluate(() => document.querySelector('#btn-guess').classList.contains('hidden')), `${name} 枢纽里不应显示猜地点按钮`);
  await p.evaluate(() => window.__game.enterEarth());
  await p.waitForFunction(() => window.__game.earth.controls?.enabled, null, { timeout: 120000 });
  ok(await p.evaluate(() => !document.querySelector('#btn-guess').classList.contains('hidden') && !!document.querySelector('#btn-guess').getAttribute('aria-label')), `${name} 地球里应有带 aria-label 的猜地点按钮`);
  await p.evaluate(() => document.querySelector('#btn-guess').click()); await p.waitForFunction(() => window.__game.guessState(), null, { timeout: 15000 }); await p.waitForTimeout(400);
  ok(await p.evaluate(() => !document.querySelector('#guess').classList.contains('hidden') && document.querySelectorAll('#g-clues li').length === 1), `${name} 开始后应显示面板和第 1 条线索`);
  ok(await p.evaluate(() => window.__game.earth.markers.every(m => !m.obj.visible)), `${name} 猜地点时应隐藏地标小旗`);
  const xp0 = await p.evaluate(() => window.__game.progress.state.xp);
  const stars = [];
  // 走完一局：先让相机正对答案，再用 earth.tap 点画面中心（需要大洲轮廓已加载）；第 4 题用"在画面中心作答"，第 5 题多看两条线索
  await p.waitForFunction(() => import('/js/texture.js').then(m => m.shapesReady()), null, { timeout: 60000 });
  const cur = () => p.evaluate(() => { const g = window.__game.guessState(); const t = g.qs[g.i]; return { id: t.id, name: t.name, lon: t.lon, lat: t.lat, used: g.used, i: g.i }; });
  const aim = (t) => p.evaluate(async (t) => { const m = await import('/js/earth.js'); const e = window.__game.earth; e.fly = null; e.camera.position.copy(m.lonLatToVec(t.lon, t.lat).normalize().multiplyScalar(2.2)); e.camera.lookAt(0, 0, 0); e.controls.update(); }, t);
  for (let i = 0; i < ROUNDS; i++) {
    const t = await cur();
    ok(t.i === i && t.used === 1, `${name} 第 ${i + 1} 题应从 1 条线索开始`);
    const clue1 = await p.textContent('#g-clues');
    ok(!clue1.includes(t.name), `${name} 第 1 条线索不应包含地名`);
    if (i === 4) { await p.evaluate(() => { document.querySelector('#g-more').click(); document.querySelector('#g-more').click(); }); ok(await p.evaluate(() => document.querySelectorAll('#g-clues li').length === 3 && document.querySelector('#g-more').classList.contains('hidden')), `${name} 看完 3 条线索后"再给一条"应隐藏`); }
    await aim(t); await p.waitForTimeout(200);
    if (i === 3) await p.evaluate(() => document.querySelector('#g-center').click());
    else await p.evaluate(() => { const e = window.__game.earth; e.tap(e.w / 2, e.h / 2, 'mouse'); });
    await p.waitForTimeout(200);
    const res = await p.textContent('#g-result');
    const n = (res.match(/⭐/g) || []).length; stars.push(n);
    ok(res.includes(t.name) && res.includes('公里'), `${name} 第 ${i + 1} 题结果应显示答案与距离（${res}）`);
    ok(n === (i === 4 ? 1 : 3), `${name} 第 ${i + 1} 题星数应为 ${i === 4 ? 1 : 3}（实际 ${n}，${res.replace(/\n/g, ' ')}）`);
    ok(await p.evaluate(() => !document.querySelector('#g-next').classList.contains('hidden')), `${name} 答题后应出现下一题按钮`);
    // 答完再点不应重复计分
    await p.evaluate(() => { const e = window.__game.earth; e.tap(e.w / 2, e.h / 2, 'mouse'); }); await p.waitForTimeout(100);
    ok((await p.evaluate(() => window.__game.guessState().stars.length)) === i + 1, `${name} 答完后再点不应重复计分`);
    await p.evaluate(() => document.querySelector('#g-next').click()); await p.waitForTimeout(200);
  }
  const total = stars.reduce((a, b) => a + b, 0);
  const summary = await p.textContent('#guess');
  ok(summary.includes(`${total} / 15`) && summary.includes('再来一局'), `${name} 应显示本局总结（${total} 颗星）：${summary.replace(/\s+/g, ' ').slice(0, 120)}`);
  ok(await p.evaluate(([x, tot]) => window.__game.progress.state.xp - x >= Math.min(30, tot * 2), [xp0, total]), `${name} 结算应加 XP（每星 2）`);
  ok(await p.evaluate(() => Object.keys(window.__game.progress.state.knowledge || {}).length > 0), `${name} 答题应记入知识点掌握度`);
  await p.evaluate(() => document.querySelector('#g-quit').click());
  ok(await p.evaluate(() => document.querySelector('#guess').classList.contains('hidden') && window.__game.earth.markers.some(m => m.obj.visible) && !document.body.classList.contains('questing')), `${name} 退出后应恢复地标小旗并关闭面板`);
  // Esc 退出
  await p.evaluate(() => document.querySelector('#btn-guess').click()); await p.waitForTimeout(300);
  await p.keyboard.press('Escape'); await p.waitForTimeout(200);
  ok(await p.evaluate(() => document.querySelector('#guess').classList.contains('hidden')), `${name} Esc 应退出猜地点`);
  ok(errs.length === 0, `${name} 控制台错误 ${errs[0]}`);
  await b.close();
}
console.log(bad ? `失败 ${bad} 项` : '猜地点检查通过'); process.exit(bad ? 1 : 0);
