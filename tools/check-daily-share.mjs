// 每日挑战分享检查：答完后"复制成绩"写入剪贴板；无剪贴板权限时回退为选中文本。先起静态服务器（8000）。
import { chromium, devices } from '../tests/lib/pw.mjs';
import { existsSync } from 'node:fs';
const exe = ['/opt/pw-browsers/chromium', chromium.executablePath()].find(p => existsSync(p));
const args = ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('✗', m); } };
const b = await chromium.launch({ executablePath: exe, args });
for (const [name, opts] of [['PC', { viewport: { width: 1400, height: 860 } }], ['iPhone 13', devices['iPhone 13']]]) {
  for (const perm of [true, false]) {
    const ctx = await b.newContext({ ...opts, serviceWorkers: 'block', permissions: perm && !opts.isMobile ? ['clipboard-read', 'clipboard-write'] : [] });
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e)));
    await p.goto('http://localhost:8000/'); await p.waitForFunction(() => window.__game?.earth, null, { timeout: 120000 }); await p.click('#btn-start'); await p.waitForTimeout(600);
    await p.evaluate(() => window.__game.progress.flag('onboarded', true));
    await p.click('#btn-daily'); await p.waitForSelector('.daily-opt', { timeout: 20000 });
    for (let i = 0; i < 3; i++) { await p.click('.daily-opt'); await p.waitForTimeout(150); if (i < 2) await p.click('#daily-next'); else await p.evaluate(() => document.querySelector('#daily-next')?.click()); await p.waitForTimeout(150); }
    await p.waitForSelector('#daily-share', { timeout: 5000 });
    const tag = `${name} ${perm ? '有权限' : '无权限'}`;
    await p.click('#daily-share'); await p.waitForTimeout(300);
    const msg = await p.textContent('#daily-share-msg');
    if (perm && !opts.isMobile) {
      const clip = await p.evaluate(() => navigator.clipboard.readText());
      ok(/^星图旅人 \d\d-\d\d 每日挑战 \d\/3/.test(clip), `${tag} 剪贴板内容不对：${clip}`);
      ok(msg.includes('已复制'), `${tag} 应提示已复制：${msg}`);
    } else {
      const ta = await p.$eval('#daily-share-text', e => ({ v: e.value, hidden: e.classList.contains('hidden') }));
      ok(msg.length > 0 && (msg.includes('已复制') || (!ta.hidden && /^星图旅人/.test(ta.v))), `${tag} 应复制或回退选中：${msg}`);
    }
    const w = await p.$eval('#daily-share', e => Math.min(e.getBoundingClientRect().width, e.getBoundingClientRect().height));
    if (opts.isMobile) ok(w >= 43.5, `${tag} 按钮触控区域 ${w}`);
    ok(errs.length === 0, `${tag} 控制台错误 ${errs[0]}`);
    await ctx.close();
  }
}
await b.close();
console.log(bad ? `失败 ${bad} 项` : '每日分享检查通过'); process.exit(bad ? 1 : 0);
