// 图标层检查：界面里不应残留已登记的功能性 emoji；每个 <use> 都能找到 symbol；替换后页面不空转；用户自己输入的 emoji 不改。先起静态服务器（8000）。
import { devices, launchBrowser } from '../tests/lib/browser.mjs';
import { readFileSync } from 'node:fs';
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('✗', m); } };
const keys = [...readFileSync('js/icons.js', 'utf8').match(/const MAP = \{([^}]*)\}/)[1].matchAll(/'([^']+)': '/g)].map(m => m[1]);
const b = await launchBrowser();
for (const [name, opts] of [['PC', { viewport: { width: 1400, height: 860 } }], ['iPhone 13', devices['iPhone 13']]]) {
  const ctx = await b.newContext({ ...opts, serviceWorkers: 'block' }); const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.addInitScript(() => { if (!localStorage.getItem('xingtu-progress-v1')) localStorage.setItem('xingtu-progress-v1', JSON.stringify({ xp: 900, found: { 'cont-AS': Date.parse('2026-12-03T12:00:00'), 'land-0': Date.now(), 'city-0': 1 }, flags: { ageAsked: true, onboarded: true }, onboarded: true })); });
  await p.goto('http://localhost:8000/'); await p.waitForFunction(() => window.__game?.earth, null, { timeout: 120000 }); await p.click('#btn-start'); await p.waitForTimeout(1500);
  const scan = (tag) => p.evaluate((keys) => {
    const left = [], w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (w.nextNode()) { const n = w.currentNode, h = n.parentElement; if (h.closest('script,style,textarea,input,select,svg,.msg.user,[data-emoji]')) continue; for (const k of keys) if (n.data.includes(k)) { left.push(k + ' ' + n.data.trim().slice(0, 20)); break; } }
    const miss = [...document.querySelectorAll('use')].map(u => u.getAttribute('href')).filter(h => h.startsWith('#') && !document.querySelector(h)); return { left, miss };
  }, keys).then(r => { ok(!r.left.length, `${name} ${tag} 残留 emoji：${r.left.slice(0, 5).join(' / ')}`); ok(!r.miss.length, `${name} ${tag} 图标缺失：${[...new Set(r.miss)].join(' ')}`); });
  await scan('枢纽');
  for (const [k, sel] of [['炼成', '#btn-craft'], ['每日', '#btn-daily'], ['设置', '#btn-settings'], ['图鉴', '#btn-passport']]) { await p.evaluate(s => document.querySelector(s).click(), sel); await p.waitForTimeout(900); await scan(k); if (k !== '图鉴') await p.keyboard.press('Escape'); await p.waitForTimeout(200); }
  // 护照：已发现的盖章带日期；未发现的为空位
  const s = await p.evaluate(() => { const c = (id) => document.querySelector(`#pp-grid [data-id="${id}"]`); return { as: c('cont-AS').className + c('cont-AS').textContent, eu: c('cont-EU').className + c('cont-EU').textContent }; });
  ok(/\byes\b/.test(s.as) && /2026\.12\.0[34]/.test(s.as), `${name} 已发现的大洲应盖章并显示日期（${s.as}）`); ok(/\bno\b/.test(s.eu) && /待盖章/.test(s.eu), `${name} 未发现的大洲应为空位（${s.eu}）`);
  for (const t of ['land', 'city', 'routes', 'overview', 'mastery']) {
    await p.evaluate(t => document.querySelector(`#pp-tabs [data-tab="${t}"]`).click(), t); await p.waitForTimeout(250); await scan('图鉴 ' + t);
    const clip = await p.evaluate(() => [...document.querySelectorAll('#pp-grid .stampcell')].filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.textContent).slice(0, 3)); ok(!clip.length, `${name} 图鉴 ${t} 印章文字溢出：${clip}`);
  }
  // 不空转：静置 1 秒，图标层不应持续改动 DOM
  const n = await p.evaluate(() => new Promise(r => { let n = 0; const o = new MutationObserver(m => { n += m.length; }); o.observe(document.body, { childList: true, subtree: true }); setTimeout(() => { o.disconnect(); r(n); }, 1000); })); ok(n < 20, `${name} 静置时 DOM 仍在持续变化（${n} 次 / 秒）`);
  const keep = await p.evaluate(() => { const d = document.createElement('div'); d.className = 'msg user'; d.textContent = '我喜欢🌍'; document.querySelector('.chat-log').append(d); return new Promise(r => setTimeout(() => r(d.textContent), 50)); }); ok(keep === '我喜欢🌍', `${name} 用户输入的 emoji 不应被替换`);
  ok(!errs.length, `${name} 控制台错误：${errs[0]}`); await ctx.close();
}
await b.close(); console.log(bad ? `失败 ${bad} 项` : `图标与护照检查通过（登记 ${keys.length} 个）`); process.exit(bad ? 1 : 0);
