// 无障碍检查：触控区域 ≥44px、图标按钮有 aria-label、弹窗焦点与 Esc、长辈模式对比度
// 用法：先启动 `python3 -m http.server 8000`，再 `node tools/check-a11y.mjs [url]`
import { settled } from '../tests/lib/browser.mjs';
import { chromium, devices } from '../tests/lib/pw.mjs';
import { existsSync } from 'node:fs';
const URL_ = process.argv[2] || 'http://localhost:8000/';
const exe = ['/opt/pw-browsers/chromium', chromium.executablePath()].find(p => { try { return existsSync(p); } catch { return false; } });
const args = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'];
const problems = [];
const note = (m) => problems.push(m);

function lum([r, g, b]) { const f = c => { c /= 255; return c <= .03928 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; }; return .2126 * f(r) + .7152 * f(g) + .0722 * f(b); }

async function run(name, ctxOpts) {
  const browser = await chromium.launch({ executablePath: exe, args });
  const ctx = await browser.newContext(ctxOpts);
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push(String(e)));
  page.on('console', m => { if (m.type() === 'error' && !/501|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  await page.goto(URL_);
  await page.waitForFunction(() => window.__game?.earth, null, { timeout: 120000 }).catch(() => {});   // 等主程序挂好点击监听
  await page.click('#btn-start');
  await page.waitForFunction(() => window.__game && window.__game.earth, null, { timeout: 60000 }).catch(() => {});
  await page.waitForTimeout(1500);
  const isMobile = !!ctxOpts.isMobile;
  const MIN = 44;
  // 1+2：可见按钮尺寸与 aria-label
  const res = await page.evaluate((MIN) => {
    const small = [], noLabel = [];
    for (const el of document.querySelectorAll('button, [role=button], a[href], input, select')) {
      const r = el.getBoundingClientRect(); const cs = getComputedStyle(el);
      if (!r.width || !r.height || cs.visibility === 'hidden' || cs.display === 'none' || el.closest('.hidden')) continue;
      const id = el.id || el.className || el.tagName;
      if (r.width < MIN || r.height < MIN) small.push(`${el.tagName}#${id} ${Math.round(r.width)}x${Math.round(r.height)} "${(el.textContent || '').trim().slice(0, 12)}"`);
      if (el.tagName === 'BUTTON') {
        const txt = (el.textContent || '').replace(/[\p{Extended_Pictographic}\s✕×]/gu, '');
        if (!txt && !el.getAttribute('aria-label')) noLabel.push(`#${id}`);
      }
    }
    return { small, noLabel };
  }, MIN);
  if (isMobile) res.small.forEach(s => note(`[${name}] 触控区域不足 44px：${s}`));
  res.noLabel.forEach(s => note(`[${name}] 图标按钮缺 aria-label：${s}`));
  // 3：弹窗 Tab / Esc / 焦点
  for (const [btn, sel] of [['#btn-settings', '#settings'], ['#btn-craft', '#craft'], ['#btn-passport', '#passport']]) {
    if (!(await page.$(btn))) continue;
    await page.click(btn).catch(() => {});
    await page.waitForTimeout(300); await settled(page, sel);
    const st = await page.evaluate((sel) => { const m = document.querySelector(sel); return m ? { shown: !m.classList.contains('hidden'), inside: m.contains(document.activeElement) } : null; }, sel);
    if (isMobile) {
      const sm = await page.evaluate((sel) => [...document.querySelectorAll(sel + ' button')].filter(b => { const r = b.getBoundingClientRect(); return r.width && r.height && (r.width < 44 || r.height < 44); }).map(b => `#${b.id || b.className} ${Math.round(b.getBoundingClientRect().width)}x${Math.round(b.getBoundingClientRect().height)}`), sel);
      sm.forEach(x => note(`[${name}] ${sel} 内触控区域不足：${x}`));
    }
    if (st && st.shown && !st.inside) note(`[${name}] ${sel} 打开后焦点不在弹窗内`);
    await page.keyboard.press('Escape'); await page.waitForTimeout(300);
    const after = await page.evaluate((sel) => { const m = document.querySelector(sel); return m ? !m.classList.contains('hidden') : null; }, sel);
    if (st && st.shown && after) note(`[${name}] ${sel} 按 Esc 无法关闭`);
  }
  // 4：长辈模式对比度
  await page.evaluate(() => { try { window.__game.progress.settings.age = 'senior'; window.__game.progress.save?.(); } catch {} });
  const cols = await page.evaluate(() => {
    const out = [];
    for (const sel of ['.modal-box', '.card', '.chat', '.btn']) {
      const el = document.querySelector(sel); if (!el) continue;
      let bg = null, e = el; while (e && !bg) { const c = getComputedStyle(e).backgroundColor; const m = c.match(/[\d.]+/g); if (m && (m[3] === undefined || +m[3] > .5)) bg = m.slice(0, 3).map(Number); e = e.parentElement; }
      const fg = getComputedStyle(el).color.match(/[\d.]+/g).slice(0, 3).map(Number);
      out.push({ sel, fg, bg: bg || [255, 255, 255] });
    }
    return out;
  });
  for (const c of cols) { const a = lum(c.fg) + .05, b = lum(c.bg) + .05; const ratio = Math.max(a, b) / Math.min(a, b); if (ratio < 4.5) note(`[${name}] 对比度 ${ratio.toFixed(2)} < 4.5：${c.sel}`); }
  // 5：高对比模式文字对比度 ≥ 7:1（hidden 元素的计算颜色同样有效）
  await page.evaluate(() => document.body.classList.add('hc'));
  const hc = await page.evaluate(() => {
    const SELS = ['.fineprint', '.card-en', '.card-body td:first-child', '.mini-quest', '.pp-note', '.btn', '.btn-danger', '.btn-ghost', '.seg button', '.seg button.on', '.pill', '.lbl-city', '.lbl-land', '.lbl .s', '.lbl.found .s', '.msg.bot', '.msg.user', '.tabs button', '.help-pane p', '.craft-book small', '.mastery-row .ms', '.box.story h4 small', '.stamp'];
    const parse = (c) => c.match(/[\d.]+/g).map(Number);
    const out = [];
    for (const sel of SELS) {
      const el = document.querySelector(sel); if (!el) continue;
      let bg = null, e = el, op = +getComputedStyle(el).opacity; while (e) { const cs = getComputedStyle(e); if (!bg) { const m = parse(cs.backgroundColor); if (m.length < 4 || m[3] > .5) bg = m.slice(0, 3); } e = e.parentElement; }
      const f = parse(getComputedStyle(el).color); out.push({ sel, fg: f.slice(0, 3), bg: bg || [255, 255, 255], op });
    }
    return out;
  });
  for (const c of hc) { const bgl = lum(c.bg), fgl = lum(c.fg.map((v, i) => v * c.op + c.bg[i] * (1 - c.op))); const ratio = (Math.max(bgl, fgl) + .05) / (Math.min(bgl, fgl) + .05); if (ratio < 7) note(`[${name}] 高对比 ${ratio.toFixed(2)} < 7：${c.sel}`); }
  if (errs.length) note(`[${name}] 控制台错误 ${errs.length} 条：${errs[0].slice(0, 120)}`);
  await browser.close();
}
await run('PC 1400x860', { viewport: { width: 1400, height: 860 } });
await run('iPhone 13', { ...devices['iPhone 13'] });
if (problems.length) { console.log(problems.join('\n')); console.log(`\n不达标 ${problems.length} 项`); process.exit(1); }
console.log('无障碍检查全部通过');
