// Q77：减少动画模式全局审计。先起静态服务器（8000）。
// 背景：`.reduce-motion *` 把 animation-duration 设为 .01ms、次数 1，带 `forwards` 的动画会瞬间停在最后一帧（Q74：toast 最后一帧 opacity 0，整个提示消失）。
// css/style.css 动画审计（12-19，逐个说明减少动画模式下的最终状态）：
//   spin(46/47/201 标题轨道、加载转圈)  无 fill-mode，播完回到静态样式 → 可见，仅不再转
//   bump / shake / pop / stamp / up      keyframes 只有 from（或中间帧），无 forwards，结束帧 = 元素自身样式 → 可见
//   float(65 hub-tip) / hover(148 小星)  infinite → 1 次，无 forwards → 回到静态位置，可见
//   toast(197)                          forwards 且最后一帧 opacity 0 → 已由 `.reduce-motion .toast { animation:none }` 修复（Q74）
//   dotb(430 小星"思考中"三个点)         infinite 变 1 次，无 forwards，结束回到静态 opacity 1；由脚本实测（见小星面板用例）
// js 侧：js/motion.js 注明功能不依赖 animationend / transitionend；本脚本同时断言主流程（进地球、开关各面板）在减少动画下能走完。
// 断言：每个面板内带 animation 的可见元素，有效不透明度（含祖先）≥ 0.9，且 visibility 可见（静态样式里有意的半透明不算）。
import { chromium, devices } from '../tests/lib/pw.mjs';
import { existsSync } from 'node:fs';
const url = process.argv.find(a => a.startsWith('http')) || 'http://localhost:8000/';
const exe = ['/opt/pw-browsers/chromium', chromium.executablePath()].find(p => existsSync(p));
const b = await chromium.launch({ ...(exe ? { executablePath: exe } : {}), args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let bad = 0, n = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log('  ✗', m); } };

// 在页面里扫描 root 下占位的元素（有尺寸且非 display:none），返回有效不透明度 < 0.9 的
const scan = (root) => {
  const R = document.querySelector(root); if (!R) return null;
  const out = [];
  const name = (el) => el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (typeof el.className === 'string' && el.className.trim() ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.') : '');
  for (const el of [R, ...R.querySelectorAll('*')]) {
    if (el.closest('.hidden, canvas, svg, script, style')) continue;
    const r = el.getBoundingClientRect(), cs = getComputedStyle(el);
    if (!r.width || !r.height || cs.display === 'none') continue;
    // 只看带动画的元素及其祖先链上的动画：静态样式里有意设计的半透明（提示文字 .7、禁用按钮 .4、未解锁徽章）不算
    // 有效不透明度只乘"带动画的祖先 / 自身"，静态祖先的半透明忽略
    if (!(el === R || [...el.childNodes].some(c => c.nodeType === 3 && c.textContent.trim()) || /^(BUTTON|INPUT|IMG)$/.test(el.tagName))) continue;
    let op = 1, animated = false;
    for (let e = el; e && e !== document.documentElement; e = e.parentElement) { const c = getComputedStyle(e); if (c.animationName !== 'none') { animated = true; op *= +c.opacity; } }
    if (!animated) continue;
    if (op < 0.9 || cs.visibility === 'hidden') out.push(`${name(el)} 不透明度 ${op.toFixed(2)} "${(el.textContent || '').trim().slice(0, 10)}"`);
  }
  return out;
};

async function run(name, opts) {
  console.log('【减少动画 · ' + name + '】');
  const ctx = await b.newContext({ ...opts, serviceWorkers: 'block' });
  await ctx.addInitScript(() => { try { localStorage.setItem('xingtu-progress-v1', JSON.stringify({ xp: 100000, flags: { ageAsked: true, onboarded: true }, settings: { age: 'adult', motion: 'reduce' } })); } catch {} });
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && !/501|Failed to load resource/.test(m.text()) && errs.push(m.text()));
  const check = async (label, root) => {
    await p.waitForTimeout(600);
    // 无头软件渲染下 .01ms 的动画可能还停在第 0 帧：先等全部动画结束再量（最多 3 秒），量的是"结束后的最终状态"
    await p.evaluate(() => Promise.race([Promise.allSettled(document.getAnimations().map(a => a.finished)), new Promise(r => setTimeout(r, 3000))]));
    const r = await p.evaluate(`(${scan.toString()})(${JSON.stringify(root)})`);
    if (!r) { ok(false, `${label}：找不到 ${root}`); return; }
    r.forEach(t => ok(false, `${label} 减少动画下应完全可见：${t}`));
    ok(true, label);
  };
  await p.goto(url);
  await p.waitForSelector('#btn-start', { timeout: 60000 });
  ok(await p.evaluate(() => document.documentElement.classList.contains('reduce-motion')), '应处于 reduce-motion 模式');
  await check('标题页', '#title');
  await p.click('#btn-start');
  await p.waitForFunction(() => window.__game?.hub, null, { timeout: 120000 }).catch(() => {});
  await p.evaluate(() => window.__game.enterEarth()); await p.waitForFunction(() => window.__game?.earth, null, { timeout: 120000 }); await p.waitForTimeout(1500);
  await check('地球主界面', '#hud');
  await p.evaluate(() => import('/data/cities.js').then(m => window.__game.openCard((m.CITIES || m.cities || Object.values(m)[0])[0])));
  await p.waitForTimeout(800);
  if (await p.evaluate(() => !document.querySelector('#card').classList.contains('hidden'))) await check('信息卡片', '#card'); else ok(false, '卡片未能打开');
  await p.evaluate(() => document.querySelector('#card-close')?.click()); await p.waitForTimeout(300);
  await p.evaluate(() => document.querySelector('#guide-chat, #btn-chat')?.click()); await p.waitForTimeout(800);
  // 小星"思考中"三个点（dotb 动画）
  await p.evaluate(() => { const l = document.querySelector('#chat'); const s = document.createElement('div'); s.id = 'rm-dots'; s.innerHTML = '<span class="dots"><i>●</i><i>●</i><i>●</i></span>'; (l.querySelector('.chat-log, #chat-log') || l).appendChild(s); });
  await check('小星面板', '#chat');
  await p.evaluate(() => document.querySelector('#rm-dots')?.remove());
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  const closeAll = async () => { for (let i = 0; i < 3; i++) { await p.keyboard.press('Escape'); await p.waitForTimeout(150); } await p.evaluate(() => document.querySelectorAll('.panel:not(.hidden) .close, .overlay:not(.hidden) .close, [id$="-close"]').forEach(e => e.click())); await p.waitForTimeout(300); };
  const open = async (label, btn, root) => {
    await closeAll();
    const has = await p.evaluate((x) => { const e = document.querySelector(x); if (!e || e.classList.contains('hidden')) return false; e.click(); return true; }, btn);
    if (!has) { ok(false, `${label}：找不到入口 ${btn}`); return; }
    await check(label, root);
  };
  await open('设置', '#btn-settings', '#settings');
  await open('图鉴', '#btn-passport', '#passport');
  await p.evaluate(() => document.querySelector('#btn-postcard')?.click()); await p.waitForFunction(() => !document.querySelector('#postcard')?.classList.contains('hidden'), null, { timeout: 8000 }).catch(() => {});
  if (await p.evaluate(() => document.querySelector('#postcard') && !document.querySelector('#postcard').classList.contains('hidden'))) await check('明信片', '#postcard'); else ok(false, '明信片未能打开');
  await open('炼成', '#btn-craft', '#craft');
  await open('每日挑战', '#btn-daily', '#daily');
  await open('猜地点', '#btn-guess', '#guess');
  await open('侦探模式', '#btn-detective', '#quest');
  await closeAll();
  // 流程走完：关闭后面板都应收起（不依赖 animationend）
  ok(await p.evaluate(() => !document.querySelector('.panel:not(.hidden), .overlay:not(.hidden)')), '关闭全部面板后不应有残留浮层');
  await p.evaluate(() => window.dispatchEvent(new Event('xt-save-fail'))); await p.waitForTimeout(1000);
  await check('toast', '#toasts');
  ok(errs.length === 0, `${name} 控制台错误：${errs[0]}`);
  await ctx.close();
}
await run('PC 1400×860', { viewport: { width: 1400, height: 860 } });
await run('iPhone 13', devices['iPhone 13']);
await b.close();
console.log(bad ? `失败 ${bad} / ${n} 项` : `减少动画检查通过（${n} 项）`); process.exit(bad ? 1 : 0);
