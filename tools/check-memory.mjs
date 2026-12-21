// 长时间游玩稳定性（Q11）：iPhone 13 下循环 N 轮（默认 12，Q90 前为 20；泄漏在第 2 轮后就会线性增长，12 轮足以发现）「枢纽→地球(开3张卡片、问小星1次)→枢纽→月球→火星→银河→枢纽」，
// 比较第 2 轮与最后一轮的 geometries / textures / programs / DOM 节点 / JS 堆。先起静态服务器（8000）。
// 用法：node tools/check-memory.mjs [url] [轮数=12]    不纳入 npm test；Q90 提速：固定等待改为按条件等待，默认轮数 20→12（断言不变，见看板 Q90）
import { chromium, devices } from '../tests/lib/pw.mjs';
import { existsSync } from 'node:fs';
const url = process.argv.find(a => a.startsWith('http')) || 'http://localhost:8000/';
const ROUNDS = +(process.argv.find(a => /^\d+$/.test(a)) || 12);
const exe = ['/opt/pw-browsers/chromium', chromium.executablePath()].find(p => existsSync(p));
const b = await chromium.launch({ ...(exe ? { executablePath: exe } : {}), args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--js-flags=--expose-gc'] });
const ctx = await b.newContext({ ...devices['iPhone 13'], serviceWorkers: 'block' });
await ctx.addInitScript(() => { try { if (!localStorage.getItem('xingtu-progress-v1')) localStorage.setItem('xingtu-progress-v1', JSON.stringify({ xp: 100000 })); } catch {} });   // 解锁全部星球
const p = await ctx.newPage();
const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && !/501/.test(m.text()) && errs.push(m.text()));   // 静态服务器下小星 POST 501 属预期
await p.goto(url); await p.waitForSelector('#btn-start'); await p.click('#btn-start');
if (await p.locator('#age-skip').isVisible().catch(() => false)) await p.click('#age-skip');
const inHub = () => p.waitForFunction(() => document.querySelector('#btn-home').classList.contains('hidden') && window.__game.hub, null, { timeout: 60000 });
const inScene = () => p.waitForFunction(() => !document.querySelector('#btn-home').classList.contains('hidden'), null, { timeout: 90000 });
const home = async () => { await p.click('#btn-home'); await inHub(); await p.waitForTimeout(120); };
await inHub();
async function snap() {
  await p.evaluate(() => window.gc && window.gc());
  return p.evaluate(() => { const r = window.__game.renderer.info; return {  geometries: r.memory.geometries, textures: r.memory.textures, programs: r.programs.length, dom: document.querySelectorAll('*').length - document.querySelectorAll('.chat-log *').length,   // 对话记录是预期增长，单独由 60 条上限约束
      chatMsgs: document.querySelector('.chat-log').children.length, heapMB: +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) }; });
}
const rows = [];
for (let i = 1; i <= ROUNDS; i++) {
  await p.evaluate(() => window.__game.enterEarth()); await inScene(); await p.waitForTimeout(250);
  for (let k = 0; k < 3; k++) {   // 开 3 张卡片（直接用 openCard，数据取自枢纽之外的城市表）
    await p.evaluate(async (k) => { const m = await import('/data/cities.js'); window.__game.openCard(m.CITIES[k * 7]); }, k);
    await p.waitForTimeout(100);
    await p.evaluate(() => document.querySelector('#card-close')?.click());
  }
  await p.evaluate(() => { document.querySelector('#guide-chat')?.click(); });
  await p.waitForTimeout(150);
  await p.locator('.chat-presets .qchip').first().click().catch(() => {});
  await p.waitForSelector('.chat-log .msg.bot .src', { timeout: 4000 }).catch(() => {});   // Q90：按回答出现为准，不再固定等 1.5 秒
  await p.waitForTimeout(100);
  await p.evaluate(() => document.querySelector('[data-chat-close]')?.click());
  await home();
  for (const k of ['enterMoon', 'enterMars', 'enterGalaxy']) { await p.evaluate((k) => window.__game[k](), k); await inScene(); await p.waitForTimeout(150); await home(); }
  rows.push({ round: i, ...(await snap()) });
}
const a = rows[1], z = rows[rows.length - 1];
console.table(rows.filter((_, i) => i < 3 || i === rows.length - 1 || i % 5 === 4));
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('✗', m); } };
ok(z.geometries - a.geometries <= 2, `geometries 增长 ${a.geometries}→${z.geometries}`);
ok(z.textures - a.textures <= 2, `textures 增长 ${a.textures}→${z.textures}`);
ok(z.programs - a.programs <= 2, `programs 增长 ${a.programs}→${z.programs}`);
ok(z.chatMsgs <= 60, `聊天记录 ${z.chatMsgs} 条超过 60 条上限`);
ok(z.dom < a.dom * 1.05, `DOM 节点增长 ${a.dom}→${z.dom}`);
ok(z.heapMB - a.heapMB < 15, `JS 堆增长 ${a.heapMB}→${z.heapMB}MB`);
ok(errs.length === 0, `控制台错误：${errs[0]}`);
console.log(bad ? `❌ 稳定性检查 ${bad} 项未通过` : '稳定性检查通过');
await b.close(); process.exit(bad ? 1 : 0);
