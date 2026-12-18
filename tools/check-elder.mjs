// Q70：长辈模式触控与字号回归。先起静态服务器（8000）。
// 年龄档设为"长辈"后，在 iPhone 13 与 PC 1400×860 遍历 标题页 / 地球 / 信息卡片 / 小星面板 / 设置面板：
// 可见 button、[role=button]、a 触控目标 ≥ 44×44 CSS px，可见正文字号 ≥ 16px，无横向滚动，无控制台错误。
// 触控 / 字号已有的 check-touch、check-a11y 只测单一状态，这里专测长辈档（body.age-senior）。
import { chromium, devices } from '../tests/lib/pw.mjs';
import { existsSync } from 'node:fs';
const url = process.argv.find(a => a.startsWith('http')) || 'http://localhost:8000/';
const exe = ['/opt/pw-browsers/chromium', chromium.executablePath()].find(p => existsSync(p));
const b = await chromium.launch({ ...(exe ? { executablePath: exe } : {}), args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let bad = 0, n = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log('  ✗', m); } };
// 例外：#xptext（经验条内的数字）在窄屏刻意缩到 8–9px（条高 14px），等级与 XP 在别处也有展示
// Q75：AGE=kid|adult|senior（默认 senior）。长辈档 ≥16px / ≥44px；儿童 / 成人档手机 ≥12px / ≥44px，PC ≥12px / ≥36px
const AGE = process.argv.find(a => a.startsWith('--age='))?.slice(6) || process.env.AGE || 'senior';
const MIN_FONT = AGE === 'senior' ? 16 : 12;
let MIN_TOUCH = 44;
const sel = (el) => { const id = el.id ? '#' + el.id : ''; const cls = typeof el.className === 'string' ? el.className.trim().split(/\s+/).filter(Boolean).slice(0, 2).map(c => '.' + c).join('') : ''; return el.tagName.toLowerCase() + id + cls; };

// 在页面里扫描 root 下可见的控件与文字
const scan = (root, opts) => document.querySelector(root) && (() => {
  const R = document.querySelector(root), out = { touch: [], font: [], hscroll: document.documentElement.scrollWidth > innerWidth + 1 };
  const vis = (el) => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && +cs.opacity > 0 && r.bottom > 0 && r.right > 0 && r.top < innerHeight && r.left < innerWidth; };
  const s = (el) => { const id = el.id ? '#' + el.id : ''; const cls = typeof el.className === 'string' ? el.className.trim().split(/\s+/).filter(Boolean).slice(0, 2).map(c => '.' + c).join('') : ''; return el.tagName.toLowerCase() + id + cls; };
  for (const el of R.querySelectorAll('button, [role=button], a[href], input:not([type=hidden]), select, textarea')) {
    if (!vis(el) || el.closest('.hidden') || el.disabled) continue;
    const r = el.getBoundingClientRect();
    if (r.width < opts.touch - 0.5 || r.height < opts.touch - 0.5) out.touch.push(`${s(el)} ${Math.round(r.width)}×${Math.round(r.height)} "${(el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 12)}"`);
  }
  const w = document.createTreeWalker(R, NodeFilter.SHOW_TEXT);
  const seen = new Set();
  for (let t; (t = w.nextNode());) {
    if (!t.textContent.trim()) continue; const el = t.parentElement;
    if (!el || seen.has(el) || el.closest('.hidden, script, style, canvas, svg')) continue; seen.add(el);
    if (!vis(el)) continue; const fs = parseFloat(getComputedStyle(el).fontSize);
    if (fs < opts.font - 0.01 && el.id !== 'xptext') out.font.push(`${s(el)} ${fs}px "${t.textContent.trim().slice(0, 14)}"`);
  }
  return out;
})();

async function run(name, opts) {
  console.log('【' + AGE + ' · ' + name + '】');
  MIN_TOUCH = AGE === 'senior' || opts.isMobile ? 44 : 36;
  const ctx = await b.newContext({ ...opts, serviceWorkers: 'block' });
  await ctx.addInitScript((st) => { try { localStorage.setItem('xingtu-progress-v1', JSON.stringify({ xp: 100000, flags: { ageAsked: true, onboarded: true }, settings: st })); } catch {} }, AGE === 'senior' ? { age: 'senior', depth: 'senior' } : { age: AGE });
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && !/501|Failed to load resource/.test(m.text()) && errs.push(m.text()));
  const check = async (label, root) => {
    await p.waitForTimeout(1000);
    const r = await p.evaluate(`(${scan.toString()})(${JSON.stringify(root)}, ${JSON.stringify({ touch: MIN_TOUCH, font: MIN_FONT })})`);
    if (!r) { ok(false, `${label}：找不到 ${root}`); return; }
    ok(await p.evaluate(() => document.body.classList.contains('age-senior')) === (AGE === 'senior'), `${label}：年龄档应为 ${AGE}`);
    ok(!r.hscroll, `${label}：不应横向滚动`);
    r.touch.forEach(t => ok(false, `${label} 触控目标不足 ${MIN_TOUCH}px：${t}`));
    r.font.forEach(t => ok(false, `${label} 字号不足 ${MIN_FONT}px：${t}`));
  };
  await p.goto(url);
  await check('标题页', '#title');
  await p.waitForSelector('#btn-start', { timeout: 60000 }); await p.click('#btn-start');
  await p.waitForFunction(() => window.__game?.hub, null, { timeout: 120000 }).catch(() => {});
  await p.evaluate(() => window.__game.enterEarth()); await p.waitForFunction(() => window.__game?.earth, null, { timeout: 120000 }); await p.waitForTimeout(1500);
  await check('地球主界面', '#hud');
  await p.evaluate(() => import('/data/cities.js').then(m => window.__game.openCard((m.CITIES || m.cities || Object.values(m)[0])[0])));
  await p.waitForTimeout(800);
  if (await p.evaluate(() => !document.querySelector('#card').classList.contains('hidden'))) await check('信息卡片', '#card'); else ok(false, '卡片未能打开');
  await p.evaluate(() => document.querySelector('#card-close')?.click()); await p.waitForTimeout(300);
  await p.evaluate(() => document.querySelector('#guide-chat, #btn-chat')?.click()); await p.waitForTimeout(800);
  await check('小星面板', '#chat');
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  await p.evaluate(() => document.querySelector('#btn-settings').click()); await p.waitForTimeout(600);
  await check('设置面板', '#settings');
  // Q72：操作后才出现的面板（试玩反馈文本框、图鉴、明信片、炼成、炼成书、每日挑战、猜地点、侦探模式、toast）
  const closeAll = async () => { for (let i = 0; i < 3; i++) { await p.keyboard.press('Escape'); await p.waitForTimeout(150); } await p.evaluate(() => document.querySelectorAll('.panel:not(.hidden) .close, .overlay:not(.hidden) .close, [id$="-close"]').forEach(b => b.offsetParent && b.click())); await p.waitForTimeout(250); };
  const open = async (label, btn, root, pre) => {
    await closeAll();
    const has = await p.evaluate((b) => { const e = document.querySelector(b); if (!e || e.classList.contains('hidden')) return false; e.click(); return true; }, btn);
    if (!has) { ok(false, `${label}：找不到入口 ${btn}`); return; }
    if (pre) { await p.waitForTimeout(500); await pre(); }
    await check(label, root);
  };
  await open('设置·试玩反馈', '#btn-settings', '#settings', async () => { await p.evaluate(() => document.querySelector('#set-feedback').click()); });
  await open('图鉴', '#btn-passport', '#passport');
  await p.evaluate(() => document.querySelector('#btn-postcard')?.click()); await p.waitForFunction(() => !document.querySelector('#postcard')?.classList.contains('hidden'), null, { timeout: 8000 }).catch(() => {}); await p.waitForTimeout(300);
  if (await p.evaluate(() => document.querySelector('#postcard') && !document.querySelector('#postcard').classList.contains('hidden'))) await check('明信片', '#postcard'); else ok(false, '明信片未能打开');
  await open('炼成', '#btn-craft', '#craft');
  await p.evaluate(() => document.querySelector('#craft-book-btn')?.click()); await p.waitForTimeout(500); await check('炼成书', '#craft-book');
  await open('每日挑战', '#btn-daily', '#daily');
  await open('猜地点', '#btn-guess', '#guess');
  await open('侦探模式', '#btn-detective', '#quest');
  await closeAll();
  await p.evaluate(() => { const t = document.createElement('div'); t.className = 'toast xp'; t.textContent = '+10 经验 · 发现新地点'; document.querySelector('#toasts').appendChild(t); });
  await check('toast', '#toasts');
  ok(errs.length === 0, `${name} 控制台错误：${errs[0]}`);
  await ctx.close();
}
await run('PC 1400×860', { viewport: { width: 1400, height: 860 } });
await run('iPhone 13', devices['iPhone 13']);
await b.close();
console.log(bad ? `失败 ${bad} / ${n} 项` : `${AGE} 档面板检查通过（${n} 项）`); process.exit(bad ? 1 : 0);
