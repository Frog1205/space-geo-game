// 首次启动选择年龄档检查（F10）。自动化浏览器默认不弹，所以用 ?agepick=1 强制开启。先起静态服务器（8000）。
import { chromium, devices } from '../tests/lib/pw.mjs';
import { existsSync } from 'node:fs';
const exe = ['/opt/pw-browsers/chromium', chromium.executablePath()].find(p => existsSync(p));
const args = ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('✗', m); } };
const OLD_SAVE = JSON.stringify({ xp: 120, found: { 'cont-AS': 1 }, deep: {}, badges: {}, settings: { depth: 'detail', sound: true }, weak: {}, streak: { n: 0, last: '', best: 0 } });   // 旧存档：没有 age / onboarded 字段
for (const [name, opts] of [['PC', { viewport: { width: 1400, height: 860 } }], ['iPhone 13', devices['iPhone 13']]]) {
  const b = await chromium.launch({ executablePath: exe, args });
  const page = async (seed, url = '/?agepick=1') => {
    const ctx = await b.newContext({ ...opts, serviceWorkers: 'block' });
    if (seed) await ctx.addInitScript((s) => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('xingtu-progress-v1', s); sessionStorage.setItem('seeded', '1'); } }, seed);
    const p = await ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(String(e)));
    await p.goto('http://localhost:8000' + url); await p.waitForFunction(() => window.__game?.earth, null, { timeout: 120000 });
    return p;
  };
  const pickerShown = (p) => p.evaluate(() => !document.querySelector('#age-pick').classList.contains('hidden'));
  const titleHidden = (p) => p.evaluate(() => document.querySelector('#title').classList.contains('hidden'));
  // 1. 全新存档：弹出；字号 / 按钮尺寸；Esc 和点背景不会关闭；选"长辈"后生效
  let p = await page(null);
  await p.click('#btn-start'); await p.waitForTimeout(400);
  ok(await pickerShown(p), `${name} 全新存档点开始后应弹出年龄选择`);
  const m = await p.evaluate(() => [...document.querySelectorAll('#age-pick [data-age]')].map(b => { const r = b.getBoundingClientRect(), f = parseFloat(getComputedStyle(b).fontSize); return { h: r.height, f }; }));
  ok(m.length === 3 && m.every(x => x.h >= 56 && x.f >= 20), `${name} 选项字号应 ≥20px、高 ≥56px ${JSON.stringify(m)}`);
  await p.keyboard.press('Escape'); await p.evaluate(() => document.querySelector('#age-pick').click());
  ok(await pickerShown(p), `${name} Esc / 点背景不应关闭选择层`);
  await p.evaluate(() => document.querySelector('#age-pick [data-age="senior"]').click()); await p.waitForTimeout(500);
  ok(await p.evaluate(() => window.__game.progress.ageType() === 'senior' && document.body.classList.contains('age-senior') && window.__game.progress.setting('depth') === 'detail'), `${name} 选"长辈"后应为 senior / age-senior / 详细内容`);
  ok(!(await pickerShown(p)) && await titleHidden(p), `${name} 选择后应关闭选择层并进入游戏`);
  ok(await p.evaluate(() => window.__game.progress.setting('ttsRate') === 'slow'), `${name} 选"长辈"后朗读速度默认应为慢`);
  ok(p.errs.length === 0, `${name} 控制台错误 ${p.errs[0]}`);
  // 2. 小朋友 → 简明内容；先跳过 → 大朋友
  p = await page(null); await p.click('#btn-start'); await p.waitForTimeout(300);
  await p.evaluate(() => document.querySelector('#age-pick [data-age="kid"]').click()); await p.waitForTimeout(300);
  ok(await p.evaluate(() => window.__game.progress.ageType() === 'kid' && window.__game.progress.setting('depth') === 'short' && window.__game.progress.setting('ttsRate') === undefined), `${name} 选"小朋友"应为 kid / 简明内容，朗读速度保持默认`);
  p = await page(null); await p.click('#btn-start'); await p.waitForTimeout(300);
  await p.evaluate(() => document.querySelector('#age-skip').click()); await p.waitForTimeout(300);
  ok(await p.evaluate(() => window.__game.progress.ageType() === 'adult' && window.__game.progress.flag('ageAsked') === true), `${name} "先跳过"应按大朋友处理并记下已问过`);
  // 3. 老存档不弹；已问过不再弹；自动化默认不弹
  p = await page(OLD_SAVE); await p.click('#btn-start'); await p.waitForTimeout(400);
  ok(!(await pickerShown(p)) && await titleHidden(p), `${name} 老存档不应弹出选择层`);
  p = await page(null, '/'); await p.click('#btn-start'); await p.waitForTimeout(400);
  ok(!(await pickerShown(p)) && await titleHidden(p), `${name} 自动化浏览器默认不应弹出（没有 ?agepick=1）`);
  // 4. 导入存档后不再弹出
  p = await page(null); await p.evaluate(() => window.__game.progress.importState({ xp: 10, onboarded: false, settings: {} }));
  await p.reload(); await p.waitForFunction(() => window.__game?.earth, null, { timeout: 120000 }); await p.click('#btn-start'); await p.waitForTimeout(400);
  ok(!(await pickerShown(p)), `${name} 导入存档后不应再弹出选择层`);
  await b.close();
}
console.log(bad ? `失败 ${bad} 项` : '年龄档选择检查通过'); process.exit(bad ? 1 : 0);
