// 键盘操作检查：方向键旋转、+/- 缩放、Tab 聚焦标签、Enter 打开卡片、输入框内不抢键。先起静态服务器（8000）。
import { chromium, devices } from 'playwright';
import { existsSync } from 'node:fs';
const exe = ['/opt/pw-browsers/chromium', chromium.executablePath()].find(p => existsSync(p));
const args = ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('✗', m); } };
for (const [name, opts] of [['PC', { viewport: { width: 1400, height: 860 } }], ['iPhone 13', devices['iPhone 13']]]) {
  const b = await chromium.launch({ executablePath: exe, args }); const p = await (await b.newContext(opts)).newPage();
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.goto('http://localhost:8000/');
  await p.waitForFunction(() => window.__game?.earth, null, { timeout: 120000 });   // 等主程序挂好点击监听
  await p.click('#btn-start');
  await p.waitForFunction(() => window.__game?.earth && document.querySelector('#title').classList.contains('hidden'), null, { timeout: 60000 }); await p.waitForTimeout(800);
  await p.evaluate(() => window.__game.progress.flag('onboarded', true));
  ok(!!(await p.getAttribute('#stage', 'aria-label')), `${name} 画布应有 aria-label`);
  await p.evaluate(() => window.__game.enterEarth());
  const state = () => p.evaluate(() => { const g = window.__game, c = g.earth.camera; return { az: +Math.atan2(c.position.x, c.position.z).toFixed(3), el: +c.position.y.toFixed(3), d: +c.position.length().toFixed(3), card: !document.querySelector('#card').classList.contains('hidden') }; });
  await p.waitForFunction(() => window.__game.earth.controls && window.__game.earth.controls.enabled, null, { timeout: 30000 }); await p.waitForTimeout(1500);   // 等飞入动画结束
  await p.evaluate(() => { window.__game.earth.controls.autoRotate = false; window.__game.earth.fly = null; });
  for (let i = 0, last = -1; i < 20; i++) { const d = (await state()).d; if (d === last) break; last = d; await p.waitForTimeout(400); }   // 等入场镜头稳定
  const s0 = await state();
  await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowRight'); await p.waitForTimeout(600);
  const s1 = await state(); ok(s1.az !== s0.az, `${name} 左右方向键应旋转地球 ${JSON.stringify([s0, s1])}`);
  await p.keyboard.press('ArrowUp'); await p.waitForTimeout(600);
  const s2 = await state(); ok(s2.el !== s1.el, `${name} 上下方向键应改变俯仰`);
  await p.keyboard.press('-'); await p.waitForTimeout(600);
  const s3 = await state(); ok(s3.d > s2.d, `${name} 减号应拉远 ${s2.d}→${s3.d}`);
  await p.keyboard.press('+'); await p.keyboard.press('+'); await p.waitForTimeout(600);
  const s4 = await state(); ok(s4.d < s3.d, `${name} 加号应拉近`);
  // Tab 聚焦第一个可见标签 → Enter 打开卡片
  await p.focus('#stage');
  let label = null;
  for (let i = 0; i < 12 && !label; i++) { await p.keyboard.press('Tab'); label = await p.evaluate(() => { const a = document.activeElement; return a && a.classList.contains('lbl') ? a.textContent.trim() : null; }); }
  ok(!!label, `${name} Tab 应能聚焦到地点标签`);
  if (label) { await p.keyboard.press('Enter'); await p.waitForTimeout(600); ok((await state()).card, `${name} Enter 应打开卡片（${label}）`); }
  // 聊天输入框内按方向键 / 加减号不应旋转
  await p.evaluate(() => document.querySelector('#guide-chat')?.click()); await p.waitForTimeout(300);
  await p.focus('.chat-form input'); const before = await state(); await p.keyboard.type('-+'); await p.keyboard.press('ArrowLeft'); await p.waitForTimeout(500);
  const after = await state(); ok(before.d === after.d, `${name} 输入框内不应触发缩放`);
  ok((await p.inputValue('.chat-form input')) === '-+', `${name} 输入框应能正常输入`);
  ok(errs.length === 0, `${name} 控制台错误 ${errs[0]}`);
  await b.close();
}
console.log(bad ? `失败 ${bad} 项` : '键盘操作检查通过'); process.exit(bad ? 1 : 0);
