// 设置面板检查：开关、重置二次确认、手机不溢出。先起静态服务器（8000）。
import { chromium, devices } from '../tests/lib/pw.mjs';
import { existsSync } from 'node:fs';
const exe = ['/opt/pw-browsers/chromium', chromium.executablePath()].find(p => existsSync(p));
const args = ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('✗', m); } };
for (const [name, opts] of [['PC', { viewport: { width: 1400, height: 860 } }], ['iPhone 13', devices['iPhone 13']], ['小屏横向', { viewport: { width: 667, height: 320 }, hasTouch: true, isMobile: true }]]) {
  const b = await chromium.launch({ executablePath: exe, args }); const p = await (await b.newContext(opts)).newPage();
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.goto('http://localhost:8000/'); await p.waitForFunction(() => window.__game?.earth, null, { timeout: 120000 }); await p.click('#btn-start');
  await p.waitForTimeout(800);
  await p.click('#btn-settings'); await p.waitForTimeout(300);
  const rows = await p.$$eval('#settings .set-row > span', e => e.map(x => x.textContent));
  ok(['我是', '内容深度', '音效', '朗读（🔊 读给我听）', '进度'].every(r => rows.includes(r)), `${name} 设置项不全：${rows}`);
  await p.click('#set-tts button[data-v=off]');
  ok(await p.evaluate(() => window.__game.progress.setting('tts') === false && window.__game.progress.setting('sound') === true), `${name} 朗读开关应独立于音效`);
  await p.evaluate(() => window.__game.progress.addXp?.(5));
  await p.click('#set-reset');
  ok(await p.isVisible('#set-confirm'), `${name} 点重置应出现确认`);
  ok((await p.textContent('#set-confirm-msg')).includes('清空'), `${name} 确认文案`);
  await p.click('#set-cancel'); ok(!(await p.isVisible('#set-confirm')), `${name} 取消应收起`);
  const box = await p.$eval('#settings .modal-box', e => { const r = e.getBoundingClientRect(); return { b: r.bottom, t: r.top, w: r.right, sh: e.scrollHeight, ch: e.clientHeight }; });
  const vp = p.viewportSize();
  ok(box.b <= vp.height + 1 && box.t >= -1 && box.w <= vp.width + 1, `${name} 设置面板超出屏幕 ${JSON.stringify(box)}`);
  await p.click('#set-reset'); await p.click('#set-confirm-ok'); await p.waitForTimeout(300);
  ok(await p.evaluate(() => window.__game.progress.state.xp === 0), `${name} 确认后进度应清零`);
  ok(errs.length === 0, `${name} 控制台错误 ${errs[0]}`);
  await b.close();
}
console.log(bad ? `失败 ${bad} 项` : '设置面板检查通过'); process.exit(bad ? 1 : 0);
