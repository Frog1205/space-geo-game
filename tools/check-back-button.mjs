// Q26 手机返回键先关浮层：iPhone 13 视口。先起静态服务器（8000）。
import { chromium, devices } from '../tests/lib/pw.mjs';
import { existsSync } from 'node:fs';
const exe = ['/opt/pw-browsers/chromium', chromium.executablePath()].find(p => existsSync(p));
const b = await chromium.launch({ executablePath: exe, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let bad = 0, n = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log('  ✗', m); } };
const ctx = await b.newContext({ ...devices['iPhone 13'], serviceWorkers: 'block' });
await ctx.addInitScript(() => { try { if (!localStorage.getItem('xingtu-progress-v1')) localStorage.setItem('xingtu-progress-v1', JSON.stringify({ xp: 100000, ageAsked: true })); } catch {} });
const p = await ctx.newPage(); const errs = [];
p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && !/501/.test(m.text()) && errs.push(m.text()));
const wait = (ms) => p.waitForTimeout(ms);
const vis = (sel) => p.evaluate((q) => { const e = document.querySelector(q); return !!e && !e.classList.contains('hidden') && getComputedStyle(e).display !== 'none'; }, sel);
const back = async () => { await p.evaluate(() => history.back()); await wait(600); };
await p.goto('http://localhost:8000/'); await p.waitForSelector('#btn-start'); await p.waitForFunction(() => window.__game?.hub);
await p.click('#btn-start'); await wait(800);
await p.evaluate(() => window.__game.enterEarth());
await p.waitForFunction(() => window.__game.earth.active && !window.__game.earth.fly, null, { timeout: 90000 }); await wait(600);
const openCard = async () => { await p.evaluate(() => { const e = window.__game.earth; window.__game.openCard([...e.items.values()].find(x => x.item.kind === 'city').item); }); await wait(600); };
const base = await p.evaluate(() => history.length), url0 = p.url();
// ① 开卡片 → back：卡片关，仍在游戏页
await openCard(); ok(await vis('#card'), '卡片应打开');
ok(await p.evaluate(() => history.length) === base + 1, `开卡片应只多 1 条历史记录（${base}→${await p.evaluate(() => history.length)}）`);
await back(); ok(!(await vis('#card')), 'back 应关闭卡片'); ok(p.url() === url0 && await p.evaluate(() => !!window.__game?.earth.active), 'back 后仍应在游戏页');
// ② 卡片 + 搜索：两次 back 依次关
await openCard(); await p.evaluate(() => document.querySelector('#btn-search').click()); await wait(800);
ok(await vis('#search') && await vis('#card'), '卡片 + 搜索应同时打开');
await back(); ok(!(await vis('#search')) && await vis('#card'), '第 1 次 back 只关搜索');
await back(); ok(!(await vis('#card')), '第 2 次 back 关卡片');
// ③ 用界面关闭：历史记录不增长
await openCard(); await p.evaluate(() => document.querySelector('#card .card-close').click()); await wait(800);
ok(!(await vis('#card')), '关闭按钮应关闭卡片');
for (let i = 0; i < 3; i++) { await openCard(); await p.evaluate(() => document.querySelector('#card .card-close').click()); await wait(700); }
ok(await p.evaluate(() => history.length) <= base + 1, `反复开关后历史记录不应增长（${await p.evaluate(() => history.length)} > ${base + 1}）`);
// ④ 卡片上方的庆祝弹窗：back 不关它，也不关卡片
await openCard(); await p.evaluate(() => document.querySelector('#celebrate').classList.remove('hidden')); await wait(500);
await back(); ok(await vis('#celebrate') && await vis('#card'), '庆祝弹窗上 back 不应关闭任何浮层');
await p.evaluate(() => document.querySelector('#celebrate').classList.add('hidden')); await wait(500);
await back(); ok(!(await vis('#card')), '庆祝弹窗关掉后 back 应关卡片');
// ⑤ 猜地点：back 退出猜地点
await p.evaluate(() => document.querySelector('#btn-guess').click()); await p.waitForFunction(() => window.__game.guessState(), null, { timeout: 15000 }); await wait(500);
await back(); ok(!(await p.evaluate(() => window.__game.guessState())), 'back 应退出猜地点');
// ⑥ 刷新后残留（Q43）：开卡片 + 小星 → 刷新 → 返回 1 次即离开游戏页
await p.goto('about:blank'); await p.goto('http://localhost:8000/'); await p.waitForSelector('#btn-start'); await p.waitForFunction(() => window.__game?.hub);
await p.click('#btn-start'); await wait(800); await p.evaluate(() => window.__game.enterEarth());
await p.waitForFunction(() => window.__game.earth.active && !window.__game.earth.fly, null, { timeout: 90000 }); await wait(600);
await openCard(); await p.evaluate(() => document.querySelector('#guide-chat')?.click()); await wait(600);
ok(await p.evaluate(() => history.state?.xtLayer) >= 1, '刷新前历史里应有浮层记录');
await p.reload(); await p.waitForSelector('#btn-start'); await p.waitForFunction(() => window.__game?.hub); await wait(1500);
ok(!(await p.evaluate(() => history.state?.xtLayer)), '刷新后应已回退到无浮层记录');
await p.evaluate(() => history.back()).catch(() => {}); await wait(1200);
ok(p.url() === 'about:blank', `刷新后返回 1 次应离开游戏页（当前 ${p.url()}）`);
await p.goto('http://localhost:8000/'); await p.waitForSelector('#btn-start'); await p.waitForFunction(() => window.__game?.hub);
await p.click('#btn-start'); await wait(800); await p.evaluate(() => window.__game.enterEarth());
await p.waitForFunction(() => window.__game.earth.active && !window.__game.earth.fly, null, { timeout: 90000 }); await wait(600);
// ⑦ 没有浮层时 back 离开页面（不卡住）
await p.evaluate(() => history.back()).catch(() => {}); await wait(1000);
ok(p.url() !== url0, '没有浮层时 back 应按浏览器默认行为离开本页');
ok(!errs.length, '控制台错误：' + errs.slice(0, 3).join(' | '));
console.log(`${n - bad}/${n} 项通过`); await b.close(); process.exit(bad ? 1 : 0);
