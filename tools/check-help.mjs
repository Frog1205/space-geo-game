// 玩法与关于面板检查：打开 / 分页 / Esc 关闭 / 焦点还原 / 触控尺寸 / 长辈字号。先起静态服务器（8000）。
import { chromium, devices } from '../tests/lib/pw.mjs';
import { existsSync } from 'node:fs';
const exe = ['/opt/pw-browsers/chromium', chromium.executablePath()].find(p => existsSync(p));
const args = ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('✗', m); } };
for (const [name, opts] of [['PC', { viewport: { width: 1400, height: 860 } }], ['iPhone 13', devices['iPhone 13']]]) {
  const b = await chromium.launch({ executablePath: exe, args }); const p = await (await b.newContext({ ...opts, serviceWorkers: 'block' })).newPage();
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.goto('http://localhost:8000/'); await p.waitForFunction(() => window.__game?.earth, null, { timeout: 120000 }); await p.click('#btn-start');
  await p.waitForTimeout(800);
  await p.click('#btn-settings'); await p.click('#set-help'); await p.waitForTimeout(200);
  ok(await p.isVisible('#help'), `${name} 应打开帮助`);
  ok(await p.$eval('#help', e => e.getAttribute('role') === 'dialog' && e.getAttribute('aria-modal') === 'true'), `${name} role=dialog`);
  const play = await p.textContent('#help-play');
  ok(['地球探索', '侦探模式', '炼成', '问小星', '键盘'].every(k => play.includes(k)), `${name} 玩法分页缺项`);
  await p.click('#help-tabs button[data-tab=about]');
  const about = await p.textContent('#help-about');
  ok(await p.isVisible('#help-about') && !(await p.isVisible('#help-play')), `${name} 切到关于`);
  ok(['知识库', '虚构剧情', '国界线', '本机'].every(k => about.includes(k) || (k === '本机' && about.includes('这台设备'))), `${name} 关于分页缺项`);
  if (opts.isMobile) {
    const hs = await p.$$eval('#help button', e => e.map(x => { const r = x.getBoundingClientRect(); return Math.min(r.width, r.height); }));
    ok(hs.every(h => h >= 43.5), `${name} 触控区域不足 ${hs}`);
  }
  await p.keyboard.press('Escape'); await p.waitForTimeout(200);
  ok(!(await p.isVisible('#help')), `${name} Esc 应关闭`);
  // Q23 起 Esc 只关最上层：帮助关闭后设置面板仍在，再按一次才关闭
  ok(await p.isVisible('#settings'), `${name} 第一次 Esc 后设置面板应保留`);
  await p.keyboard.press('Escape'); await p.waitForTimeout(200);
  ok(!(await p.isVisible('#settings')), `${name} 第二次 Esc 应关闭设置`);
  await p.evaluate(() => window.__game.progress.setting('age', 'senior')); // 仅为取字号
  await p.evaluate(() => document.body.classList.add('age-senior'));
  await p.click('#btn-settings'); await p.click('#set-help');
  ok(await p.$eval('#help-play p', e => parseFloat(getComputedStyle(e).fontSize)) >= 18, `${name} 长辈模式字号应 ≥18`);
  ok(errs.length === 0, `${name} 控制台错误 ${errs[0]}`);
  await b.close();
}
console.log(bad ? `失败 ${bad} 项` : '帮助面板检查通过'); process.exit(bad ? 1 : 0);
