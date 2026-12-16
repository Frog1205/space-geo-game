// Q67：试玩反馈包检查：抛错后点"复制试玩反馈"，剪贴板含版本号与该错误，不含昵称。先起静态服务器（8000）。
import { chromium, devices } from '../tests/lib/pw.mjs';
import { existsSync, readFileSync } from 'node:fs';
const exe = ['/opt/pw-browsers/chromium', chromium.executablePath()].find(p => existsSync(p));
const args = ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
const ver = /const VERSION = '([^']*)'/.exec(readFileSync(new URL('../sw.js', import.meta.url), 'utf8'))[1];
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('✗', m); } };
for (const [name, opts] of [['PC', { viewport: { width: 1400, height: 860 } }], ['iPhone 13', devices['iPhone 13']]]) {
  const b = await chromium.launch({ executablePath: exe, args }); const ctx = await b.newContext({ ...opts, permissions: ['clipboard-read', 'clipboard-write'] }); const p = await ctx.newPage();
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.goto('http://localhost:8000/'); await p.waitForFunction(() => navigator.serviceWorker.ready.then(() => true), null, { timeout: 20000 }); await p.waitForTimeout(3000); await p.reload();
  await p.waitForFunction(() => window.__game?.earth, null, { timeout: 120000 }); await p.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 15000 }).catch(() => {});
  await p.evaluate(() => { window.__game.progress.setting('nickname', '秘密昵称XYZ'); window.__game.progress.state.nickname = '秘密昵称XYZ'; setTimeout(() => { throw new Error('fb-inject-1'); }, 0); });
  await p.waitForTimeout(300);
  await p.evaluate(() => document.querySelector('#btn-settings').click()); await p.waitForTimeout(800);
  await p.evaluate(() => document.querySelector('#set-feedback').click()); await p.waitForTimeout(1500);
  const clip = await p.evaluate(() => navigator.clipboard.readText());
  ok(clip.includes(ver), `${name} 剪贴板应含版本号 ${ver}`);
  ok(clip.includes('fb-inject-1'), `${name} 剪贴板应含抛出的错误`);
  ok(!clip.includes('秘密昵称XYZ'), `${name} 不应含昵称`);
  ok(/视口：\d+x\d+/.test(clip) && /Lv\./.test(clip), `${name} 应含视口与等级`);
  // 剪贴板不可用 → 文本框兜底
  await p.evaluate(() => { Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('no')) }, configurable: true }); });
  await p.evaluate(() => document.querySelector('#set-feedback').click()); await p.waitForTimeout(500);
  ok(await p.evaluate(() => !document.querySelector('#set-fb-text').classList.contains('hidden') && document.querySelector('#set-fb-text').value.includes('fb-inject-1')), `${name} 剪贴板不可用时应弹出文本框`);
  ok(errs.filter(e => !/fb-inject/.test(e)).length === 0, `${name} 控制台错误 ${errs[0]}`);
  await b.close();
}
console.log(bad ? `失败 ${bad} 项` : '试玩反馈检查通过'); process.exit(bad ? 1 : 0);
