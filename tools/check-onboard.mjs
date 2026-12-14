// 新手引导与小状态检查（F4）：引导只在地球场景推进；重置进度后每日挑战徽章刷新。先起静态服务器（8000）。
import { chromium, devices } from '../tests/lib/pw.mjs';
import { existsSync } from 'node:fs';
const exe = ['/opt/pw-browsers/chromium', chromium.executablePath()].find(p => existsSync(p));
const args = ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('✗', m); } };
for (const [name, opts] of [['PC', { viewport: { width: 1400, height: 860 } }], ['iPhone 13', devices['iPhone 13']]]) {
  const b = await chromium.launch({ executablePath: exe, args });
  const p = await (await b.newContext({ ...opts, serviceWorkers: 'block' })).newPage();
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.goto('http://localhost:8000/');
  await p.waitForFunction(() => window.__game?.earth, null, { timeout: 120000 });
  await p.click('#btn-start');
  await p.waitForTimeout(800);
  const step = () => p.evaluate(() => document.querySelector('#ob-step').textContent);
  // 1. 枢纽里：引导横幅即使可见，滚轮 / 聊天也不推进
  await p.evaluate(() => { window.__game.progress.flag('onboarded', false); window.__game.startOnboarding(); });
  const s0 = await step();
  await p.evaluate(() => document.querySelector('#stage').dispatchEvent(new WheelEvent('wheel', { deltaY: 100 })));
  await p.waitForTimeout(200);
  ok((await step()) === s0, `${name} 在枢纽滚轮不应推进引导（${s0} → ${await step()}）`);
  // 2. 进入地球后滚轮可以推进
  await p.evaluate(() => window.__game.enterEarth());
  await p.waitForFunction(() => window.__game.earth.controls?.enabled, null, { timeout: 120000 });
  await p.evaluate(() => document.querySelector('#stage').dispatchEvent(new WheelEvent('wheel', { deltaY: 100 })));
  await p.waitForTimeout(300);
  ok((await step()) !== s0, `${name} 在地球滚轮应推进引导`);
  // 2b. 点大洲卡片 → 第 3 步；卡片上的"问小星"按钮也能完成"问小星"这一步（F9）
  await p.evaluate(() => { const it = [...window.__game.earth.items.values()].find(e => e.item.kind === 'continent').item; window.__game.openCard(it); });
  await p.waitForTimeout(300);
  ok((await step()).includes('3/3'), `${name} 点开大洲卡片后应到第 3 步（${await step()}）`);
  await p.evaluate(() => document.querySelector('#card-ask').click());
  await p.waitForTimeout(400);
  ok(await p.evaluate(() => window.__game.progress.flag('onboarded') === true), `${name} 通过卡片"问小星"应完成新手引导`);
  // 3. 每日挑战徽章：今天已完成显示 ✓；重置进度后应刷新为 !
  await p.evaluate(() => {
    const g = window.__game, d = new Date(), k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    g.progress.state.daily = { date: k, qs: [], ans: {}, done: true };
    document.querySelector('#daily-badge').textContent = '✓';
    document.querySelector('#set-confirm-ok').click();
  });
  await p.waitForTimeout(300);
  ok((await p.textContent('#daily-badge')) === '!', `${name} 重置进度后每日徽章应为 "!"`);
  ok(errs.length === 0, `${name} 控制台错误 ${errs[0]}`);
  await b.close();
}
console.log(bad ? `失败 ${bad} 项` : '新手引导与小状态检查通过'); process.exit(bad ? 1 : 0);
