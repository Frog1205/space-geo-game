// 加载失败与弱网兜底回归（Q15）：用 Playwright route 让关键请求失败，断言页面不白屏、有友好提示、其余功能可用、无未捕获异常。
// 先起静态服务器（8000）。静态服务器下 /api/ 本来就 501，这里统一改成连接失败。
import { chromium, devices } from '../tests/lib/pw.mjs';
import { existsSync } from 'node:fs';
const url = process.argv.find(a => a.startsWith('http')) || 'http://localhost:8000/';
const exe = ['/opt/pw-browsers/chromium', chromium.executablePath()].find(p => existsSync(p));
const b = await chromium.launch({ ...(exe ? { executablePath: exe } : {}), args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let bad = 0, n = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log('  ✗', m); } };

async function scenario(name, block, body) {
  console.log('【' + name + '】');
  const ctx = await b.newContext({ ...devices['iPhone 13'], serviceWorkers: 'block' });
  await ctx.addInitScript(() => { try { if (!localStorage.getItem('xingtu-progress-v1')) localStorage.setItem('xingtu-progress-v1', JSON.stringify({ xp: 100000, ageAsked: true })); } catch {} });
  for (const pat of block) await ctx.route(pat, r => r.abort('failed'));
  const p = await ctx.newPage();
  const pageErrs = []; p.on('pageerror', e => pageErrs.push(e.message));
  const wait = (ms) => p.waitForTimeout(ms);
  await p.goto(url); await p.waitForSelector('#btn-start'); await p.click('#btn-start');
  await p.waitForFunction(() => window.__game?.hub, null, { timeout: 60000 });
  const t = {
    toasts: () => p.evaluate(() => [...document.querySelectorAll('#toasts .toast')].map(e => e.textContent).join('|')),
    fallbackShown: () => p.evaluate(() => !document.querySelector('#fallback').classList.contains('hidden')),
    mode: () => p.evaluate(() => (document.querySelector('#btn-home').classList.contains('hidden') ? 'hub' : 'scene')),
    earth: async () => { await p.evaluate(() => window.__game.enterEarth()); await p.waitForFunction(() => window.__game.earth.active && !window.__game.earth.fly, null, { timeout: 90000 }); await wait(500); },
    card: async () => { await p.evaluate(() => window.__game.openCard([...window.__game.earth.items.values()].find(x => x.item.kind === 'city').item)); await wait(500); return p.evaluate(() => !document.querySelector('#card').classList.contains('hidden')); },
  };
  await body({ p, t, wait });
  ok(pageErrs.length === 0, `${name}：未捕获异常 ${pageErrs[0]}`);
  ok(!(await t.fallbackShown()), `${name}：不应出现整页兜底`);
  await ctx.close();
}

await scenario('贴图 earth-continent-2048.webp 加载失败', ['**/assets/earth-continent-*.webp'], async ({ t }) => {
  await t.earth(); ok(await t.card(), '仍应能进地球并开卡片（贴图应改为现场绘制）');
});
await scenario('知识库 knowledge.json 加载失败', ['**/data/knowledge.json'], async ({ p, t, wait }) => {
  await t.earth();
  await p.evaluate(() => document.querySelector('#guide-chat').click()); await wait(400);
  await p.locator('.chat-presets .qchip').first().click(); await wait(4000);
  const txt = await p.evaluate(() => document.querySelector('.chat-log').innerText);
  ok(/走神|重试|暂时|稍后|离线/.test(txt), `聊天应给出友好的失败提示（实际：${txt.slice(-60).replace(/\n/g, ' ')}）`);
  ok(await p.evaluate(() => !!document.querySelector('.chat-log .retry-btn')), '应提供"重试"按钮');
  await p.evaluate(() => document.querySelector('[data-chat-close]').click()); await wait(300);
  ok(await t.card(), '聊天失败后仍应能开卡片');
});
await scenario('星球模块 planet-scenes.js 加载失败', ['**/js/planet-scenes.js'], async ({ p, t, wait }) => {
  let seen = '';
  await p.evaluate(() => window.__game.enterMoon());
  for (let i = 0; i < 40 && !/失败|网络/.test(seen); i++) { await wait(250); seen += await t.toasts(); }   // toast 几秒后会消失，边等边收集
  ok(/失败|网络/.test(seen), `应提示起飞失败（toast：${seen}）`);
  ok((await t.mode()) === 'hub', '应回到枢纽');
  await t.earth(); ok(await t.card(), '之后仍应能进地球并开卡片');
});
await scenario('猜地点模块 ui-guess.js 加载失败', ['**/js/ui-guess.js'], async ({ p, t, wait }) => {
  await t.earth();
  await p.evaluate(() => document.querySelector('#btn-guess').click()); await wait(1500);
  ok(/打不开|网络/.test(await t.toasts()), `应提示功能暂时打不开（toast：${await t.toasts()}）`);
  ok(await t.card(), '之后仍应能开卡片');
});
await scenario('/api/ 全部失败', ['**/api/**'], async ({ p, t, wait }) => {
  await t.earth();
  await p.evaluate(() => document.querySelector('#guide-chat').click()); await wait(400);
  await p.locator('.chat-presets .qchip').first().click(); await wait(5000);
  ok(await p.evaluate(() => !!document.querySelector('.chat-log .msg.bot .src-chip, .chat-log .msg.bot .src')), '服务端不可用时应走离线作答并带来源');
  ok(await p.evaluate(() => !document.querySelector('.chat-log .retry-btn')), '离线作答成功时不应出现"走神"重试');
});
console.log(`共 ${n} 项断言`);
console.log(bad ? `❌ 失败兜底检查 ${bad} 项未通过` : '失败兜底检查通过');
await b.close(); process.exit(bad ? 1 : 0);
