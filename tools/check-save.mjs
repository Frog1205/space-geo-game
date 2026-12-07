// Q17 存档损坏与版本兼容回归。先起静态服务器（8000）。
// 对 localStorage 的 9 种异常存档：能进枢纽和地球、无未捕获错误、合法字段保留；存储不可写时仍可玩。
import { chromium } from 'playwright';
import { existsSync } from 'node:fs';
const url = process.argv.find(a => a.startsWith('http')) || 'http://localhost:8000/';
const exe = ['/opt/pw-browsers/chromium', chromium.executablePath()].find(p => existsSync(p));
const b = await chromium.launch({ ...(exe ? { executablePath: exe } : {}), args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let bad = 0, n = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log('  ✗', m); } };
const KEY = 'xingtu-progress-v1';
const good = { xp: 321, found: { 'city-x': 1 }, settings: { age: 'kid', sound: false }, badges: {} };
const cases = [
  ['空存档', null, null],
  ['非 JSON', '{not json', null],
  ['JSON 数组', '[1,2,3]', null],
  ['缺字段', JSON.stringify({ xp: 321 }), 321],
  ['字段类型错', JSON.stringify({ xp: 321, found: [1], deep: 'x', badges: 5, settings: 'oops', streak: 'bad', quests: null, weak: [] }), 321],
  ['xp 为负 / 字符串', JSON.stringify({ xp: '999', found: {} }), null],
  ['未来版本号', JSON.stringify({ ...good, version: 99, future: { a: 1 } }), 321],
  ['超大值', JSON.stringify({ xp: 321, found: Object.fromEntries(Array.from({ length: 20000 }, (_, i) => ['k' + i, 1])) }), 321],
  ['合法存档', JSON.stringify(good), 321],
];
async function play(p, errs, tag) {
  await p.goto(url); await p.waitForSelector('#btn-start'); await p.waitForFunction(() => window.__game?.hub);
  await p.click('#btn-start'); await p.waitForTimeout(700);
  await p.evaluate(() => window.__game.enterEarth());
  await p.waitForFunction(() => window.__game.earth.active && !window.__game.earth.fly, null, { timeout: 90000 }).catch(() => ok(false, `${tag}：进不了地球`));
  await p.evaluate(() => { const e = window.__game.earth; window.__game.openCard([...e.items.values()].find(x => x.item.kind === 'city').item); });
  await p.waitForTimeout(500);
  ok(await p.evaluate(() => !document.querySelector('#card').classList.contains('hidden')), `${tag}：卡片没打开`);
  ok(!errs.length, `${tag}：控制台错误 ${errs.slice(0, 2).join(' | ')}`);
}
for (const [name, raw, xp] of cases) {
  const ctx = await b.newContext({ viewport: { width: 1200, height: 800 }, serviceWorkers: 'block' });
  if (raw !== null) await ctx.addInitScript(([k, v]) => { try { if (!sessionStorage.getItem('seeded')) { localStorage.setItem(k, v); sessionStorage.setItem('seeded', '1'); } } catch {} }, [KEY, raw]);
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && !/501/.test(m.text()) && errs.push(m.text()));
  await play(p, errs, name);
  if (xp != null) ok(await p.evaluate(() => window.__game.progress.state?.xp ?? window.__game.progress.xp) >= xp, `${name}：合法字段 xp 丢失`);
  await ctx.close(); console.log('  ·', name);
}
// 存储不可写（配额满 / 禁用）：setItem 抛异常、getItem 抛异常
for (const [name, script] of [['setItem 抛配额异常', () => { Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); }; }], ['存储完全不可用', () => { Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('denied', 'SecurityError'); } }); }]]) {
  const ctx = await b.newContext({ viewport: { width: 1200, height: 800 }, serviceWorkers: 'block' });
  await ctx.addInitScript(script);
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && !/501/.test(m.text()) && errs.push(m.text()));
  await play(p, errs, name); await ctx.close(); console.log('  ·', name);
}
console.log(`${n - bad}/${n} 项通过`);
await b.close(); process.exit(bad ? 1 : 0);
