// 庆祝动画检查：发现地点时盖章（不挡点击、会自行消失、连续发现不叠加）；升级弹窗等盖完再出；减少动态时无动画；模块加载失败不影响流程。先起静态服务器（8000）。
import { devices, launchBrowser } from '../tests/lib/browser.mjs';
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('✗', m); } };
const b = await launchBrowser();
async function open(opts, save = {}, before) {
  const ctx = await b.newContext({ ...opts, serviceWorkers: 'block' }); const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e))); if (before) await before(p);
  await p.addInitScript((s) => localStorage.setItem('xingtu-progress-v1', JSON.stringify({ xp: 610, found: { 'cont-AS': Date.now() }, flags: { ageAsked: true, onboarded: true, tipsSeen: true }, onboarded: true, ...s })), save);
  await p.goto('http://localhost:8000/'); await p.waitForFunction(() => window.__game?.earth, null, { timeout: 120000 }); await p.click('#btn-start'); await p.waitForTimeout(600);
  await p.evaluate(() => window.__game.enterEarth()); await p.waitForFunction(() => window.__game.earth.active && !document.querySelector('#loading:not(.hidden)'), null, { timeout: 120000 }); await p.waitForTimeout(800);
  return { ctx, p, errs, go: (id) => p.evaluate((id) => window.__game.openCard(window.__game.earth.items.get(id).item), id) };
}
for (const [name, opts] of [['PC', { viewport: { width: 1400, height: 860 } }], ['iPhone 13', devices['iPhone 13']]]) {
  const { ctx, p, errs, go } = await open(opts);
  await go('city-0'); await p.waitForSelector('.stp', { state: 'attached', timeout: 8000 });
  const s = await p.evaluate(() => { const e = document.querySelector('.stp'), r = e.querySelector('.stp-page').getBoundingClientRect(); return { text: e.textContent, pe: getComputedStyle(e).pointerEvents, out: r.left < 0 || r.right > innerWidth }; });
  ok(/上海/.test(s.text) && /城市 1\/91/.test(s.text) && /\+\d+ XP/.test(s.text), `${name} 印章应含地名、进度、经验（${s.text}）`); ok(s.pe === 'none', `${name} 盖章层不应拦截点击`); ok(!s.out, `${name} 盖章页超出屏幕`);
  await go('city-1'); await p.waitForTimeout(150); await go('city-2'); await p.waitForTimeout(150);
  ok(await p.evaluate(() => document.querySelectorAll('.stp').length) <= 1, `${name} 连续发现时同屏最多一张`);
  await p.waitForFunction(() => !document.querySelector('.stp'), null, { timeout: 9000 }).catch(() => ok(false, `${name} 盖章层没有自行消失`));
  await go('city-0'); await p.waitForTimeout(400); ok(!(await p.$('.stp')), `${name} 已发现过的地点不应再盖章`);
  ok(!errs.length, `${name} 控制台错误：${errs[0]}`); await ctx.close();
}
{ // 升级：弹窗在盖章之后
  const { ctx, p, errs, go } = await open({ viewport: { width: 1200, height: 800 } }, { xp: 35 });
  await p.evaluate(() => { window.__both = false; new MutationObserver(() => { if (document.querySelector('.stp') && !document.querySelector('#celebrate').classList.contains('hidden')) window.__both = true; }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] }); });
  await go('city-0'); await p.waitForFunction(() => !document.querySelector('#celebrate').classList.contains('hidden') && document.querySelector('.cel-lv'), null, { timeout: 12000 }).catch(() => ok(false, '升级弹窗没有出现或没有等级章'));
  ok(!(await p.evaluate(() => window.__both)), '升级弹窗不应与盖章重叠'); ok(/Lv2/.test(await p.textContent('#cel-icon')), '等级章应显示 Lv2');
  await p.click('#celebrate [data-close]'); await p.waitForTimeout(400); ok(!(await p.isVisible('#celebrate')), '点按钮后应关闭庆祝弹窗'); ok(!errs.length, `升级：控制台错误 ${errs[0]}`); await ctx.close();
}
{ // 减少动态
  const { ctx, p, go } = await open({ viewport: { width: 1200, height: 800 }, reducedMotion: 'reduce' });
  await go('city-0'); await p.waitForSelector('.stp', { state: 'attached', timeout: 8000 });
  ok(await p.evaluate(() => [...document.querySelectorAll('.stp, .stp *')].every(e => !e.getAnimations().length)), '减少动态：盖章层不应有动画'); ok(!(await p.isVisible('.stp-tool')), '减少动态：不显示木章');
  await p.waitForFunction(() => !document.querySelector('.stp'), null, { timeout: 8000 }).catch(() => ok(false, '减少动态：盖章层没有消失')); await ctx.close();
}
{ // 模块加载失败
  const { ctx, p, errs, go } = await open({ viewport: { width: 1200, height: 800 } }, { xp: 35 }, (p) => p.route('**/js/ceremony.js', r => r.abort()));
  await go('city-0'); await p.waitForFunction(() => !document.querySelector('#celebrate').classList.contains('hidden'), null, { timeout: 8000 }).catch(() => ok(false, '动画模块加载失败时，升级弹窗仍应出现'));
  ok(await p.evaluate(() => window.__game.progress.isFound('city-0')), '动画模块加载失败时，发现仍应记录'); ok(!errs.length, `加载失败：不应有未处理错误 ${errs[0]}`); await ctx.close();
}
await b.close(); console.log(bad ? `失败 ${bad} 项` : '庆祝动画检查通过'); process.exit(bad ? 1 : 0);
