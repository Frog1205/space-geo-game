// Q8 body 类随界面开关切换：card-open / chat-open / qline-open。先起静态服务器（8000）。
import { chromium } from '../tests/lib/pw.mjs';
import { existsSync } from 'node:fs';
const exe = ['/opt/pw-browsers/chromium', chromium.executablePath()].find(p => existsSync(p));
const args = ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('✗', m); } };
const b = await chromium.launch({ executablePath: exe, args });
for (const [name, opt] of [['PC', { viewport: { width: 1400, height: 860 } }], ['手机', { viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true }]]) {
  const ctx = await b.newContext({ ...opt, serviceWorkers: 'block' });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.goto('http://localhost:8000/'); await p.waitForFunction(() => window.__game?.earth, null, { timeout: 120000 });
  await p.click('#btn-start'); await p.waitForFunction(() => document.querySelector('#title').classList.contains('hidden'), null, { timeout: 60000 });
  await p.evaluate(() => { const g = window.__game; g.progress.flag('onboarded', true); g.hub.refresh(); g.enterEarth(); });
  await p.waitForFunction(() => window.__game.earth.controls?.enabled, null, { timeout: 120000 });
  const cls = () => p.evaluate(() => ['card-open', 'chat-open', 'qline-open'].filter(c => document.body.classList.contains(c)).join(','));
  const guideShown = () => p.evaluate(() => getComputedStyle(document.querySelector('.guide')).display !== 'none');
  ok(await cls() === '', `${name} 初始不应有任何浮层类，实际 ${await cls()}`);
  await p.evaluate(() => window.__game.openCard([...window.__game.earth.items.values()].find(e => e.item.kind === 'city').item));
  await p.waitForTimeout(100);
  ok((await cls()).includes('card-open'), `${name} 打开卡片应有 card-open`);
  ok(!(await guideShown()), `${name} 卡片打开时向导应收起`);
  await p.evaluate(() => document.querySelector('#qline').classList.remove('hidden'));
  await p.waitForTimeout(50);
  ok((await cls()).includes('qline-open'), `${name} 任务线打开应有 qline-open`);
  await p.evaluate(() => document.querySelector('#qline').classList.add('hidden'));
  await p.keyboard.press('Escape'); await p.waitForTimeout(100);
  ok(await cls() === '', `${name} Esc 关闭后应清空，实际 ${await cls()}`);
  ok(await guideShown(), `${name} 关闭后向导应恢复`);
  await p.evaluate(() => document.querySelector('#guide-chat').click()); await p.waitForTimeout(100);
  ok((await cls()).includes('chat-open'), `${name} 打开聊天应有 chat-open`);
  ok(!(await guideShown()), `${name} 聊天打开时向导应收起`);
  await p.keyboard.press('Escape'); await p.waitForTimeout(100);
  ok(await cls() === '', `${name} 聊天关闭后应清空，实际 ${await cls()}`);
  ok(errs.length === 0, `${name} 控制台报错：${errs.join(' | ')}`);
  await ctx.close();
}
await b.close();
if (bad) { console.log('✗ check-overlay-classes 失败', bad); process.exit(1); } else console.log('✓ check-overlay-classes 通过');
