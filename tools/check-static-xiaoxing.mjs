// Q83：纯静态托管（/api/ 返回 404 / 405 / 501）时小星的表现。先起静态服务器（8000，python http.server 的 POST 即 501）。
// PC + iPhone 13 × 儿童 / 长辈档：3 个预设问题 + 1 个知识库外问题；回答来自知识库并带"知识来源"，库外问题友好兜底；无错误 toast / 未处理错误。
import { chromium, devices, launchBrowser } from '../tests/lib/browser.mjs';
const url = process.argv.find(a => a.startsWith('http')) || 'http://localhost:8000/';
let bad = 0, n = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log('  ✗', m); } };
const b = await launchBrowser();
for (const [dev, opts] of [['PC', { viewport: { width: 1400, height: 860 } }], ['iPhone 13', devices['iPhone 13']]]) {
  for (const [age, settings] of [['儿童', { age: 'kid', depth: 'kid' }], ['长辈', { age: 'senior', depth: 'senior' }]]) {
    const tag = `${dev}/${age}`;
    const ctx = await b.newContext({ ...opts, serviceWorkers: 'block' });
    await ctx.addInitScript((st) => { try { localStorage.setItem('xingtu-progress-v1', JSON.stringify({ xp: 100000, flags: { ageAsked: true, onboarded: true }, settings: st })); } catch {} }, settings);
    const p = await ctx.newPage(); const errs = [], apiStatus = [];
    p.on('pageerror', e => errs.push(String(e)));
    p.on('console', m => m.type() === 'error' && !/status of (404|405|501)|Failed to load resource/.test(m.text()) && errs.push(m.text()));
    let posts = 0;
    p.on('request', r => { if (r.method() === 'POST' && r.url().includes('/api/')) posts++; });
    p.on('response', r => { if (r.url().includes('/api/')) apiStatus.push(r.status()); });
    await p.goto(url); await p.waitForFunction(() => window.__game?.earth, null, { timeout: 120000 }); await p.click('#btn-start');
    await p.waitForFunction(() => document.querySelector('#title').classList.contains('hidden'), null, { timeout: 60000 }); await p.waitForTimeout(500);
    await p.evaluate(() => document.querySelector('#guide-chat').click()); await p.waitForSelector('.chat-presets .qchip', { timeout: 10000 });
    const ask = async (fn) => { const before = (await p.$$('.chat-log .msg.bot')).length; await fn(); await p.waitForFunction((k) => document.querySelectorAll('.chat-log .msg.bot').length > k && !document.querySelector('.chat-log .dots'), before, { timeout: 20000 }); await p.waitForTimeout(300); return p.evaluate(() => [...document.querySelectorAll('.chat-log .msg.bot')].at(-1).innerText); };
    const chips = await p.$$('.chat-presets .qchip');
    for (let i = 0; i < Math.min(3, chips.length); i++) {
      const t = await ask(async () => { await (await p.$$('.chat-presets .qchip'))[i].click(); });
      const mw = await p.evaluate(() => [...document.querySelectorAll('.chat-log .msg.bot')].at(-1).offsetWidth); ok(mw > 180, `${tag} 小星回答气泡过窄（${mw}px，曾与头像 .bot 样式冲突）`);
      ok(/知识来源/.test(t) && t.length > 15, `${tag} 预设问题 ${i + 1} 应有回答与"知识来源"（实际 ${JSON.stringify(t.slice(0, 40))}）`);
    }
    // Q96：儿童档回答 ≥16px 且隐藏离线标记；长辈档 18px 且保留离线标记；手机无横向溢出
    const fs = await p.evaluate(() => { const m = [...document.querySelectorAll('.chat-log .msg.bot')].at(-1); const n = m.querySelector('.offline-note'); return { size: parseFloat(getComputedStyle(m).fontSize), note: n ? getComputedStyle(n).display : 'none-el', ovf: document.documentElement.scrollWidth > innerWidth + 1 }; });
    if (age === '儿童') { ok(fs.size >= 16, `${tag} 儿童档回答字号应 ≥16px（实际 ${fs.size}）`); ok(fs.note === 'none', `${tag} 儿童档应隐藏离线标记（${fs.note}）`); }
    else { ok(fs.size >= 18, `${tag} 长辈档回答字号应 ≥18px（实际 ${fs.size}）`); ok(fs.note !== 'none', `${tag} 长辈档应保留离线标记（${fs.note}）`); }
    ok(!fs.ovf, `${tag} 不应横向溢出`);
    const out = await ask(async () => { await p.fill('.chat-form input', '明天北京会下雨吗？'); await p.click('.chat-form button'); });
    ok(out.length > 0 && !/error|失败|undefined|NaN|\[object/i.test(out), `${tag} 库外问题不应出现报错字样（实际 ${JSON.stringify(out.slice(0, 60))}）`);
    ok(/不能|不知道|还不|没有|无法|资料/.test(out), `${tag} 库外问题应有友好的"不知道/不能回答"措辞（实际 ${JSON.stringify(out.slice(0, 60))}）`);
    ok(!(await p.$('.retry-btn')), `${tag} 不应出现重试按钮（离线作答不是错误）`);
    const st = await p.evaluate(() => ({ toasts: [...document.querySelectorAll('#toasts .toast')].map(e => e.className + ':' + e.textContent), errs: window.__game.errors || [] }));
    ok(!st.toasts.some(t => /warn|迷路|失败/.test(t)), `${tag} 不应出现错误 toast（${JSON.stringify(st.toasts)}）`);
    ok(st.errs.length === 0, `${tag} window.__game.errors 应为空（${JSON.stringify(st.errs)}）`);
    ok(errs.length === 0, `${tag} 控制台无未处理错误（${errs[0]}）`);
    ok(apiStatus.every(s => [404, 405, 501].includes(s)) && apiStatus.length > 0, `${tag} /api/ 请求应得到 404/405/501（${JSON.stringify(apiStatus)}）`);
    ok(posts <= 1, `${tag} 静态托管下 POST /api/ 应 ≤ 1 次（Q91，实际 ${posts}）`);
    await ctx.close();
  }
}
await b.close();
console.log(bad ? `失败 ${bad} / ${n} 项` : `静态托管小星检查通过（${n} 项）`); process.exit(bad ? 1 : 0);
