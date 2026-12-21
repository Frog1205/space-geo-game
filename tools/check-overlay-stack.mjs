// Q29 浮层层级汇总回归：固定种子随机打开 3 层（卡片 / 搜索 / 图鉴 / 小星 / 每日），
// PC 用 Esc、手机用 history.back 逐层关闭：每次恰好少一层、焦点在剩余最上层内、无控制台错误。先起静态服务器（8000）。
import { chromium, devices, launchBrowser } from '../tests/lib/browser.mjs';
import { existsSync } from 'node:fs';
const url = process.argv.find(a => a.startsWith('http')) || 'http://localhost:8000/';
const b = await launchBrowser();
let bad = 0, n = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log('  ✗', m); } };
let seed = 20261208; const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32;
const LAYERS = ['card', 'search', 'passport', 'chat', 'daily'];
// 5 选 3 的有序排列共 60 种，固定种子洗牌取 20 种
const perms = []; for (const a of LAYERS) for (const b2 of LAYERS) for (const c of LAYERS) if (a !== b2 && b2 !== c && a !== c) perms.push([a, b2, c]);
for (let i = perms.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [perms[i], perms[j]] = [perms[j], perms[i]]; }
const combos = perms.slice(0, 20);
const SEL = { card: '#card', search: '#search', passport: '#passport', chat: '#chat', daily: '#daily' };

for (const mode of ['pc', 'mobile']) {
  const ctx = await b.newContext(mode === 'pc' ? { viewport: { width: 1400, height: 860 }, serviceWorkers: 'block' } : { ...devices['iPhone 13'], serviceWorkers: 'block' });
  await ctx.addInitScript(() => { try { if (!localStorage.getItem('xingtu-progress-v1')) localStorage.setItem('xingtu-progress-v1', JSON.stringify({ xp: 100000, ageAsked: true })); } catch {} });
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && !/501/.test(m.text()) && errs.push(m.text()));
  const wait = (ms) => p.waitForTimeout(ms);
  await p.goto(url); await p.waitForSelector('#btn-start'); await p.waitForFunction(() => window.__game?.hub);
  await p.click('#btn-start'); await wait(800);
  await p.evaluate(() => window.__game.enterEarth());
  await p.waitForFunction(() => window.__game.earth.active && !window.__game.earth.fly, null, { timeout: 90000 }); await wait(600);
  const openSet = () => p.evaluate((m) => Object.entries(m).filter(([, s]) => { const e = document.querySelector(s); return e && !e.classList.contains('hidden') && getComputedStyle(e).display !== 'none'; }).map(([k]) => k), SEL);
  const open = async (k) => {
    await p.evaluate((k) => {
      if (k === 'card') { const e = window.__game.earth; window.__game.openCard([...e.items.values()].find(x => x.item.kind === 'city').item); }
      else if (k === 'chat') document.querySelector('#guide-chat').click();
      else document.querySelector('#btn-' + k).click();
    }, k);
    await p.waitForFunction(([m, k]) => { const e = document.querySelector(m[k]); return e && !e.classList.contains('hidden'); }, [SEL, k], { timeout: 4000 }).catch(() => {});   // Q90：按条件等待，不再固定 700–900ms
    await wait(k === 'chat' ? 250 : 100);
  };
  const focusInside = (k) => p.evaluate((s) => { const r = document.querySelector(s), a = document.activeElement; return !!(r && a && r.contains(a)); }, SEL[k]);
  for (const combo of combos) {
    const tag = `${mode} ${combo.join('>')}`;
    // 起点：没有浮层
    let guard = 0; while ((await openSet()).length && guard++ < 5) { await p.keyboard.press('Escape'); await wait(200); }
    const opened = [];
    for (const k of combo) { await open(k); const s = await openSet(); if (!s.includes(k)) { ok(false, `${tag}：${k} 未能打开（当前：${s.join(',')}）`); break; } opened.push(k); }
    if (opened.length < combo.length) continue;
    // 层级由 z-index 决定（卡片 < 小星 < 弹窗，弹窗按 DOM 顺序），与打开顺序无关；打开小星会收起卡片，所以以实际打开的集合为准
    const rank = await p.evaluate((m) => { const order = [document.getElementById('card'), document.getElementById('chat'), ...document.querySelectorAll('.modal')].map(e => e?.id); const inv = Object.fromEntries(Object.entries(m).map(([k, s]) => [s.slice(1), k])); return order.map(id => inv[id]).filter(Boolean); }, SEL);
    let stack = rank.filter(k => opened.includes(k) && true); const now = await openSet(); stack = stack.filter(k => now.includes(k));
    ok(stack.length >= 2, `${tag}：至少应有 2 层同时打开（实际 ${stack.join(',')}）`);
    for (let i = stack.length - 1; i >= 0; i--) {
      const before = (await openSet()).length;
      if (mode === 'pc') await p.keyboard.press('Escape'); else await p.evaluate(() => history.back());
      await p.waitForFunction((n) => document.querySelectorAll('#card:not(.hidden), #chat:not(.hidden), .modal:not(.hidden)').length < n, before, { timeout: 4000 }).catch(() => {});
      await wait(150);
      const after = await openSet();
      ok(after.length === before - 1, `${tag}：关闭 ${stack[i]} 后应少一层（${before}→${after.length}）`);
      ok(!after.includes(stack[i]), `${tag}：应先关最上层 ${stack[i]}，剩余 ${after.join(',')}`);
      if (i > 0) ok(await focusInside(stack[i - 1]), `${tag}：关闭 ${stack[i]} 后焦点应在 ${stack[i - 1]} 内`);
    }
    ok((await openSet()).length === 0, `${tag}：全部关闭后不应有浮层`);
    ok(await p.evaluate(() => !!window.__game?.earth.active), `${tag}：返回键不应离开游戏页`);
  }
  ok(!errs.length, `${mode} 控制台错误：` + errs.slice(0, 3).join(' | '));
  await ctx.close();
}
console.log(`${n - bad}/${n} 项通过`); await b.close(); process.exit(bad ? 1 : 0);
