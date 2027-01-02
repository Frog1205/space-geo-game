// Q78：隐形点击层审计。先起静态服务器（8000）。
// ① 每个可见按钮 / 链接 / 输入框的中心点 elementFromPoint 必须命中自己或其后代（被浮层合理覆盖的写进 COVER_OK）
// ② opacity<0.05 或 visibility:hidden、面积>100px² 且 pointer-events≠none 的元素（隐形可点击层）数量为 0（写进 INVISIBLE_OK）
// ③ 关闭面板 / 进出地球后 1 秒内再测一次，防止过渡动画残留遮挡
import { chromium, devices, launchBrowser, settled } from '../tests/lib/browser.mjs';
import { existsSync } from 'node:fs';
const url = process.argv.find(a => a.startsWith('http')) || 'http://localhost:8000/';
const b = await launchBrowser();
let bad = 0, n = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log('  ✗', m); } };
// 白名单（选择器 → 原因）
const COVER_OK = {
  '.lbl': '3D 地图标签（div.lbl）是场景上的叠层，被小星气泡 / HUD 盖住是正常的',
  '.hub-label': '枢纽天体标签：手机上可能被小星气泡短暂盖住（气泡会自动收起）',
};
const INVISIBLE_OK = {};

const scan = ([coverOk, invOk]) => {
  const name = (el) => el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (typeof el.className === 'string' && el.className.trim() ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.') : '');
  const inList = (el, list) => Object.keys(list).some(sel => el.closest(sel));
  const covered = [], inv = [];
  const animEls = new Set(document.getAnimations().map(a => a.effect?.target).filter(Boolean));
  // 有模态弹窗打开时，弹窗外的按钮被合理盖住，只测弹窗内
  const OPEN = '.modal:not(.hidden), #chat:not(.hidden), #card:not(.hidden), #quest:not(.hidden), #title:not(.hidden)';
  for (const el of document.querySelectorAll('*')) {
    const r = el.getBoundingClientRect(), cs = getComputedStyle(el);
    if (!r.width || !r.height || cs.display === 'none') continue;
    // 隐形可点击层：自身或祖先有效不透明度 <0.05 或 visibility:hidden，却能接收点击
    let op = 1; for (let e = el; e; e = e.parentElement) op *= +getComputedStyle(e).opacity;
    // 正在淡入 / 淡出（过渡中，例如地球标签随转动显隐）的元素属瞬态，跳过；稳定后会被下一次检查覆盖
    // Q85：任意祖先在动画中也算（弹窗 .modal-box 的 pop 入场动画会让深层子元素短暂 opacity 0，之前只看自身与父级）
    let animating = false; for (let e = el; e; e = e.parentElement) if (animEls.has(e)) { animating = true; break; }
    if (animating) continue;
    const hiddenish = op < 0.05 || cs.visibility === 'hidden';
    if (hiddenish && cs.pointerEvents !== 'none' && r.width * r.height > 100 && !inList(el, invOk)) {
      // 只统计"自己是点击目标"的元素：祖先已经是 pointer-events:none 时它也点不到
      let blocked = false; for (let e = el.parentElement; e; e = e.parentElement) if (getComputedStyle(e).pointerEvents === 'none' && cs.pointerEvents === 'auto' && false) blocked = true;
      const cx = Math.min(innerWidth - 1, Math.max(0, r.left + r.width / 2)), cy = Math.min(innerHeight - 1, Math.max(0, r.top + r.height / 2));
      const hit = document.elementFromPoint(cx, cy);
      if (hit && (hit === el || el.contains(hit)) && !blocked && !/^(HTML|BODY)$/.test(el.tagName)) inv.push(`${name(el)} ${Math.round(r.width)}×${Math.round(r.height)}（opacity ${op.toFixed(2)}，${cs.visibility}）`);
    }
    if (!/^(BUTTON|A|INPUT|SELECT|TEXTAREA)$/.test(el.tagName) && el.getAttribute('role') !== 'button') continue;
    if (hiddenish || el.disabled || el.closest('.hidden')) continue;
    if (cs.pointerEvents === 'none') continue;
    if (r.bottom <= 0 || r.right <= 0 || r.top >= innerHeight || r.left >= innerWidth) continue; // 屏幕外 / 滚动区域外不测
    // 取按钮在屏幕内的部分中心；被滚动容器裁掉的元素跳过
    const x = Math.min(innerWidth - 1, Math.max(0, r.left + r.width / 2)), y = Math.min(innerHeight - 1, Math.max(0, r.top + r.height / 2));
    let clipped = false; for (let e = el.parentElement; e; e = e.parentElement) { const c = getComputedStyle(e); if (/(auto|scroll|hidden)/.test(c.overflowY + c.overflowX)) { const pr = e.getBoundingClientRect(); if (x < pr.left || x > pr.right || y < pr.top || y > pr.bottom) clipped = true; } }
    if (clipped) continue;
    const hit = document.elementFromPoint(x, y);
    if (!hit || hit === el || el.contains(hit) || (hit.closest && hit.closest('label') === el.closest('label') && el.closest('label'))) continue;
    if (inList(el, coverOk)) continue;
    // 被已打开的弹窗 / 面板 / 标题页盖住是合理的：命中元素在其中而目标不在
    const op2 = hit.closest(OPEN); if (op2 && !op2.contains(el)) continue;
    covered.push(`${name(el)} "${(el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 10)}" 被 ${name(hit)} 盖住`);
  }
  return { covered, inv };
};

async function run(name, opts, settings) {
  const tag = `${name} · ${settings.age}`;
  console.log('【' + tag + '】');
  const ctx = await b.newContext({ ...opts, serviceWorkers: 'block' });
  await ctx.addInitScript((st) => { try { localStorage.setItem('xingtu-progress-v1', JSON.stringify({ xp: 100000, flags: { ageAsked: true, onboarded: true }, settings: st })); } catch {} }, settings);
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  const check = async (label, wait = 900) => {
    await p.waitForTimeout(wait);
    const r = await p.evaluate(`(${scan.toString()})(${JSON.stringify([COVER_OK, INVISIBLE_OK])})`);
    r.covered.forEach(t => ok(false, `${tag} ${label}：${t}`));
    r.inv.forEach(t => ok(false, `${tag} ${label} 隐形点击层：${t}`));
    ok(true, label);
  };
  await p.goto(url); await p.waitForSelector('#btn-start', { timeout: 60000 });
  await check('标题页', 300);
  await p.click('#btn-start');
  await p.waitForFunction(() => window.__game?.hub, null, { timeout: 120000 }).catch(() => {});
  await check('枢纽', 500);
  await p.evaluate(() => window.__game.enterEarth()); await p.waitForFunction(() => window.__game?.earth?.active, null, { timeout: 120000 }); await settled(p);
  await check('地球主界面', 1200);
  await p.evaluate(() => import('/data/cities.js').then(m => window.__game.openCard((m.CITIES || m.cities || Object.values(m)[0])[0])));
  await check('信息卡片');
  await p.evaluate(() => document.querySelector('#card-close')?.click()); await check('关闭卡片后 1 秒', 1000);
  await p.evaluate(() => document.querySelector('#guide-chat, #btn-chat')?.click()); await check('小星面板');
  await p.keyboard.press('Escape'); await check('关闭小星后 1 秒', 1000);
  const closeAll = async () => { for (let i = 0; i < 3; i++) { await p.keyboard.press('Escape'); await p.waitForTimeout(150); } await p.evaluate(() => document.querySelectorAll('.panel:not(.hidden) .close, .overlay:not(.hidden) .close, [id$="-close"]').forEach(e => e.click())); };
  const open = async (label, btn) => {
    await closeAll(); await p.waitForTimeout(300);
    const has = await p.evaluate((x) => { const e = document.querySelector(x); if (!e || e.classList.contains('hidden')) return false; e.click(); return true; }, btn);
    if (!has) { ok(false, `${tag} ${label}：找不到入口 ${btn}`); return; }
    await check(label);
  };
  await open('设置', '#btn-settings');
  await open('图鉴', '#btn-passport');
  await p.evaluate(() => document.querySelector('#btn-postcard')?.click()); await p.waitForFunction(() => !document.querySelector('#postcard')?.classList.contains('hidden'), null, { timeout: 8000 }).catch(() => {});
  await check('明信片');
  await open('猜地点', '#btn-guess');
  await closeAll(); await check('关闭全部面板后 1 秒', 1000);
  await p.evaluate(() => window.dispatchEvent(new Event('xt-save-fail'))); await check('toast（含重试按钮）', 1200);
  await p.waitForTimeout(8500); await check('toast 全部淡出后', 500);
  await p.evaluate(() => document.querySelector('#btn-home')?.click()); await check('返回枢纽后 1 秒', 1000);
  // 自检：注入一个隐形可点击按钮与一个被盖住的按钮，扫描必须能发现（防止检查本身失效）
  await p.evaluate(() => { document.body.insertAdjacentHTML('beforeend', '<button id="st-inv" style="position:fixed;left:20px;top:200px;width:60px;height:60px;opacity:0;z-index:9999">x</button><button id="st-cov" style="position:fixed;left:200px;top:300px;width:60px;height:60px;z-index:100">y</button><div id="st-cover" style="position:fixed;left:190px;top:290px;width:100px;height:100px;z-index:9998;background:#0001"></div>'); });
  const st = await p.evaluate(`(${scan.toString()})(${JSON.stringify([{}, {}])})`);
  ok(st.inv.some(t => t.includes('button#st-inv')), `${tag} 自检：应发现隐形可点击按钮`);
  ok(st.covered.some(t => t.includes('st-cov')), `${tag} 自检：应发现被盖住的按钮`);
  await p.evaluate(() => document.querySelectorAll('#st-inv, #st-cov, #st-cover').forEach(e => e.remove()));
  ok(errs.length === 0, `${tag} 页面错误：${errs[0]}`);
  await ctx.close();
}
for (const age of ['kid', 'senior']) {
  const st = age === 'senior' ? { age: 'senior', depth: 'senior' } : { age };
  await run('PC 1400×860', { viewport: { width: 1400, height: 860 } }, st);
  await run('iPhone 13', devices['iPhone 13'], st);
}
await b.close();
console.log(bad ? `失败 ${bad} / ${n} 项` : `点击命中检查通过（${n} 项）`); process.exit(bad ? 1 : 0);
