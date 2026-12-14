// 启动体积与首屏检查：统计标题页与首次进入地球时的请求数、传输体积、进入地球耗时
// 用法：先启动静态服务器（python3 -m http.server 8000 或 node server/index.mjs），再运行
//   node tools/measure-startup.mjs [http://localhost:8787/] [--json]
import { chromium, devices } from '../tests/lib/pw.mjs';
import { existsSync } from 'node:fs';

const url = process.argv.slice(2).find(a => a.startsWith('http')) || 'http://localhost:8787/';
const exe = ['/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', '/opt/pw-browsers/chromium'].find(p => existsSync(p));
const launchOpts = { ...(exe ? { executablePath: exe } : {}), args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] };
const kb = (n) => (n / 1024).toFixed(0) + 'KB';

async function measure(label, ctxOpt) {
  let browser;
  try { browser = await chromium.launch(launchOpts); } catch { browser = await chromium.launch({ args: launchOpts.args }); }
  const page = await (await browser.newContext(ctxOpt)).newPage();
  const sizes = new Map();
  page.on('response', async (r) => { try { const b = await r.body(); sizes.set(r.url().replace(url, '/'), b.length); } catch { /* ignore */ } });
  const t0 = Date.now();
  await page.goto(url); await page.waitForSelector('#btn-start');
  await page.waitForTimeout(800);
  const title = [...sizes.entries()];
  await page.click('#btn-start'); await page.waitForTimeout(1200);
  await page.evaluate(() => window.__game.enterEarth());
  const t1 = Date.now();
  await page.waitForFunction(() => !document.getElementById('btn-home').classList.contains('hidden'), null, { timeout: 60000 });
  const earthMs = Date.now() - t1;
  await page.waitForTimeout(1000);
  const after = [...sizes.entries()];
  await browser.close();
  const sum = (a) => a.reduce((s, [, n]) => s + n, 0);
  const big = (a) => a.sort((x, y) => y[1] - x[1]).slice(0, 6).map(([u, n]) => `${u} ${kb(n)}`);
  return { label, titleRequests: title.length, titleBytes: sum(title), totalRequests: after.length, totalBytes: sum(after), earthMs, titleTop: big(title), totalTop: big(after), pageMs: Date.now() - t0 };
}
const res = [await measure('PC 1400×860', { viewport: { width: 1400, height: 860 } }), await measure('iPhone 13', devices['iPhone 13'])];
if (process.argv.includes('--json')) console.log(JSON.stringify(res, null, 1));
else for (const r of res) {
  console.log(`\n【${r.label}】标题页：${r.titleRequests} 个请求 / ${kb(r.titleBytes)}；进入地球后累计：${r.totalRequests} 个请求 / ${kb(r.totalBytes)}；点击进入地球到可操作：${r.earthMs} ms（无头浏览器 + 软件渲染，仅供对比）`);
  console.log('  标题页最大：' + r.titleTop.join('；'));
}
