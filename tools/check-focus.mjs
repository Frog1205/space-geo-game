// Q16 键盘与焦点回归：PC 1400×860。先起静态服务器（8000）。
// ① 各浮层打开后 Tab 循环不跑到背后；② Esc 关闭，焦点还回；③ 聚焦的按钮有可见轮廓；④ 可见 button / input 有可读名称。
import { chromium } from '../tests/lib/pw.mjs';
import { existsSync } from 'node:fs';
const url = process.argv.find(a => a.startsWith('http')) || 'http://localhost:8000/';
const exe = ['/opt/pw-browsers/chromium', chromium.executablePath()].find(p => existsSync(p));
const b = await chromium.launch({ ...(exe ? { executablePath: exe } : {}), args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let bad = 0, n = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log('  ✗', m); } };
const ctx = await b.newContext({ viewport: { width: 1400, height: 860 }, serviceWorkers: 'block' });
await ctx.addInitScript(() => { try { if (!localStorage.getItem('xingtu-progress-v1')) localStorage.setItem('xingtu-progress-v1', JSON.stringify({ xp: 100000, ageAsked: true })); } catch {} });
const p = await ctx.newPage();
const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && !/501/.test(m.text()) && errs.push(m.text()));
const wait = (ms) => p.waitForTimeout(ms);
await p.goto(url); await p.waitForSelector('#btn-start');
await p.waitForFunction(() => window.__game?.hub);

// 可见按钮 / 输入框的可读名称
async function names(tag) {
  const bad_ = await p.evaluate(() => [...document.querySelectorAll('button, input, select, textarea, [role=button]')].filter(e => {
    const s = getComputedStyle(e), q = e.getBoundingClientRect();
    if (s.display === 'none' || s.visibility === 'hidden' || q.width < 1 || e.type === 'hidden') return false;
    for (let a = e; a; a = a.parentElement) if (a.classList?.contains('hidden') || getComputedStyle(a).display === 'none') return false;
    return true;
  }).filter(e => !((e.getAttribute('aria-label') || '').trim() || (e.textContent || '').trim() || (e.title || '').trim() || (e.placeholder || '').trim() || (e.id && document.querySelector(`label[for="${e.id}"]`)) || e.closest('label') || e.getAttribute('aria-labelledby'))).map(e => e.id || e.className || e.tagName));
  ok(!bad_.length, `${tag} 无可读名称的控件：${bad_.slice(0, 5).join('；')}`);
}
// 焦点在 root 内循环
async function trap(root, tag, steps = 40, minSeen = 2) {
  let outside = null, seen = new Set(), noOutline = null;
  for (let i = 0; i < steps; i++) {
    await p.keyboard.press('Tab');
    const r = await p.evaluate((sel) => { const a = document.activeElement, m = document.querySelector(sel); const s = a && getComputedStyle(a); return { inside: !!(m && a && m.contains(a)), id: a ? (a.id || a.className || a.tagName) + ':' + (a.textContent || '').trim().slice(0, 6) : 'null', tag: a?.tagName, outline: s ? (parseFloat(s.outlineWidth) > 0 && s.outlineStyle !== 'none') || (s.boxShadow && s.boxShadow !== 'none') : false }; }, root);
    seen.add(r.id);
    if (!r.inside && !outside) outside = r.id;
    if (r.inside && /BUTTON|INPUT/.test(r.tag) && !r.outline && !noOutline) noOutline = r.id;
  }
  ok(!outside, `${tag}：Tab 焦点跑到浮层背后（${outside}）`);
  ok(!noOutline, `${tag}：聚焦的控件没有可见轮廓（${noOutline}）`);
  ok(seen.size >= minSeen, `${tag}：Tab 无法在浮层内移动`);
}
async function closed(sel, tag) {
  await p.keyboard.press('Escape'); await wait(400);
  ok(await p.evaluate((s) => { const e = document.querySelector(s); return !e || e.classList.contains('hidden') || getComputedStyle(e).display === 'none'; }, sel), `${tag}：Esc 未能关闭`);
}

await names('标题页');
await p.click('#btn-start'); await wait(800);
await names('枢纽');
// 设置 / 图鉴 / 帮助 / 搜索 / 炼成 / 每日
for (const [btn, modal, tag] of [['#btn-settings', '#settings', '设置'], ['#btn-passport', '#passport', '图鉴'], ['#btn-daily', '#daily', '每日']]) {
  if (!(await p.locator(btn).isVisible().catch(() => false)) || !(await p.$(modal))) { console.log('  · 跳过', tag); continue; }
  await p.focus(btn); await p.keyboard.press('Enter'); await wait(900);   // 用键盘打开，焦点才在触发按钮上
  const shown = await p.evaluate((s) => { const e = document.querySelector(s); return !!e && !e.classList.contains('hidden'); }, modal);
  ok(shown, `${tag}：未能打开`); if (!shown) continue;
  await names(tag); await trap(modal, tag);
  const f = await p.evaluate((s) => document.activeElement && document.querySelector(s).contains(document.activeElement), modal);
  await closed(modal, tag);
  const back = await p.evaluate((s) => document.activeElement?.id === s.slice(1), btn);
  ok(back, `${tag}：关闭后焦点没有还给 ${btn}`);
}
// 地球 + 卡片 + 小星
await p.evaluate(() => window.__game.enterEarth());
await p.waitForFunction(() => window.__game.earth.active && !window.__game.earth.fly, null, { timeout: 90000 }); await wait(600);
await names('地球');
await p.evaluate(() => { const e = window.__game.earth; window.__game.openCard([...e.items.values()].find(x => x.item.kind === 'city').item); }); await wait(700);
await names('卡片'); await trap('#card', '卡片');
// 卡片打开时弹出升级庆祝（弹窗 z40 盖在卡片 z25 上）：Tab 必须留在庆祝弹窗内，不能跑进背后的卡片（12-08 审查回归）
await p.evaluate(() => document.querySelector('#celebrate').classList.remove('hidden')); await wait(300);
await trap('#celebrate', '卡片上方的庆祝弹窗', 8, 1);   // 庆祝弹窗只有一个按钮
await p.evaluate(() => document.querySelector('#celebrate').classList.add('hidden')); await wait(200);
await closed('#card', '卡片');
if (await p.locator('#btn-search').isVisible()) { await p.focus('#btn-search'); await p.keyboard.press('Enter'); await wait(800); await names('搜索'); await trap('#search', '搜索'); await closed('#search', '搜索'); }
await p.evaluate(() => document.querySelector('#guide-chat').click()); await wait(600);
await names('小星聊天'); await trap('#chat', '小星聊天');
await closed('#chat', '小星聊天');
// Q23 Esc 只关最上层浮层
const vis = (sel) => p.evaluate((q) => { const e = document.querySelector(q); return !!e && !e.classList.contains('hidden') && getComputedStyle(e).display !== 'none'; }, sel);
const openCardAgain = async () => { await p.evaluate(() => { const e = window.__game.earth; window.__game.openCard([...e.items.values()].find(x => x.item.kind === 'city').item); }); await wait(600); };
const inside = (sel) => p.evaluate((q) => !!document.querySelector(q)?.contains(document.activeElement), sel);
// ① 卡片 + 搜索：Esc 只关搜索，卡片仍开，焦点回到卡片内
await openCardAgain();
if (await p.locator('#btn-search').isVisible()) {
  await p.evaluate(() => document.querySelector('#btn-search').click()); await wait(800);
  ok(await vis('#search') && await vis('#card'), 'Q23：卡片 + 搜索 应同时打开');
  await p.keyboard.press('Escape'); await wait(400);
  ok(!(await vis('#search')), 'Q23：Esc 没关掉搜索'); ok(await vis('#card'), 'Q23：Esc 把背后的卡片一起关了（搜索）');
  ok(await inside('#card'), 'Q23：关闭搜索后焦点没有回到卡片内');
}
// ② 卡片 + 图鉴
await p.evaluate(() => document.querySelector('#btn-passport').click()); await wait(900);
ok(await vis('#passport') && await vis('#card'), 'Q23：卡片 + 图鉴 应同时打开');
await p.keyboard.press('Escape'); await wait(400);
ok(!(await vis('#passport')) && await vis('#card'), 'Q23：卡片 + 图鉴：Esc 只应关图鉴');
// ③ 卡片 + 小星（强制叠加，小星 z30 盖在卡片 z25 上）：Esc 只关小星
await p.evaluate(() => document.querySelector('#chat').classList.remove('hidden')); await wait(300);
await p.keyboard.press('Escape'); await wait(400);
ok(!(await vis('#chat')) && await vis('#card'), 'Q23：卡片 + 小星：Esc 只应关小星');
// ④ 庆祝弹窗不响应 Esc，也不连带关掉背后的卡片
await p.evaluate(() => document.querySelector('#celebrate').classList.remove('hidden')); await wait(300);
await p.keyboard.press('Escape'); await wait(300);
ok(await vis('#celebrate') && await vis('#card'), 'Q23：庆祝弹窗不应响应 Esc，卡片也不应被关');
await p.evaluate(() => document.querySelector('#celebrate').classList.add('hidden')); await wait(200);
await p.keyboard.press('Escape'); await wait(300);
ok(!(await vis('#card')), 'Q23：无其他浮层时 Esc 应关闭卡片');
// ⑤ 猜地点中打开小星：Esc 只关小星，猜地点仍在进行；再按 Esc 才退出猜地点
await p.evaluate(() => document.querySelector('#btn-guess').click()); await p.waitForFunction(() => window.__game.guessState(), null, { timeout: 15000 }); await wait(400);
await p.evaluate(() => document.querySelector('#guide-chat').click()); await wait(600);
ok(await vis('#chat'), 'Q23：猜地点中应能打开小星');
await p.keyboard.press('Escape'); await wait(300);
ok(!(await vis('#chat')) && !!(await p.evaluate(() => window.__game.guessState())), 'Q23：小星开着时 Esc 不应退出猜地点');
await p.keyboard.press('Escape'); await wait(300);
ok(!(await p.evaluate(() => window.__game.guessState())), 'Q23：没有浮层时 Esc 应退出猜地点');
ok(!errs.length, '控制台错误：' + errs.slice(0, 3).join(' | '));
console.log(`${n - bad}/${n} 项通过`);
await b.close(); process.exit(bad ? 1 : 0);
