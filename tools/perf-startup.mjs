// 首屏性能测量（Q60）：4× CPU + Slow 4G，PC 1400×860 / iPhone 13 各 N 次取中位数。
// 用法：node tools/perf-startup.mjs [--runs 3] [--out docs/性能报告.md]
import { chromium, devices } from '../tests/lib/pw.mjs';
import { createServer } from 'node:http';
import { readFile, stat, writeFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { existsSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
const root = new URL('..', import.meta.url).pathname;
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const RUNS = +arg('--runs', 3), OUT = arg('--out', '');
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
const server = createServer(async (req, res) => {
  try {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname); if (p.endsWith('/')) p += 'index.html';
    const f = normalize(join(root, p)); if (!f.startsWith(root)) { res.writeHead(403).end(); return; }
    await stat(f); let body = await readFile(f); const ext = extname(f);
    const h = { 'content-type': mime[ext] || 'application/octet-stream' };
    if (['.html', '.js', '.json', '.css', '.svg'].includes(ext)) { body = gzipSync(body); h['content-encoding'] = 'gzip'; }
    res.writeHead(200, h).end(body);
  } catch { res.writeHead(404).end(); }
});
await new Promise(r => server.listen(0, r));
const url = `http://localhost:${server.address().port}/`;
const exe = ['/opt/pw-browsers/chromium', chromium.executablePath()].find(p => existsSync(p));
const b = await chromium.launch({ ...(exe ? { executablePath: exe } : {}), args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const med = a => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
async function once(dev) {
  const ctx = await b.newContext({ ...(dev === 'iPhone 13' ? devices['iPhone 13'] : { viewport: { width: 1400, height: 860 } }), serviceWorkers: 'block' });
  const page = await ctx.newPage(); const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Network.enable'); await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 1.6e6 / 8, uploadThroughput: 750e3 / 8 });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const sizes = new Map(), reqs = new Map();
  cdp.on('Network.requestWillBeSent', e => reqs.set(e.requestId, e.request.url));
  cdp.on('Network.loadingFinished', e => { const u = reqs.get(e.requestId); if (u) sizes.set(u.replace(url, '/'), e.encodedDataLength); });
  const t0 = Date.now();
  await page.goto(url, { waitUntil: 'commit' });
  await page.waitForFunction(() => document.querySelector('#btn-start') && window.__game && !document.querySelector('#title')?.classList.contains('hidden'), null, { timeout: 180000 });
  const titleMs = Date.now() - t0;
  // 主线程长任务（标题页之前）
  const t1 = Date.now(); await page.click('#btn-start');
  if (await page.locator('#age-skip').isVisible().catch(() => false)) await page.click('#age-skip');
  await page.waitForFunction(() => window.__game?.earth && document.querySelector('#title')?.classList.contains('hidden'), null, { timeout: 180000 });
  const earthMs = Date.now() - t1;
  const top = [...sizes.entries()].sort((a, c) => c[1] - a[1]).slice(0, 3).map(([u, n]) => `${u} ${(n / 1024).toFixed(0)}KB`);
  const totalKB = Math.round([...sizes.values()].reduce((a, c) => a + c, 0) / 1024);
  await ctx.close();
  return { titleMs, earthMs, top, totalKB, requests: sizes.size, errors };
}
const rows = [];
for (const dev of ['PC 1400×860', 'iPhone 13']) {
  const rs = []; for (let i = 0; i < RUNS; i++) rs.push(await once(dev.startsWith('PC') ? 'pc' : dev));
  rows.push({ dev, title: med(rs.map(r => r.titleMs)), earth: med(rs.map(r => r.earthMs)), totalKB: rs[0].totalKB, requests: rs[0].requests, top: rs[0].top, errors: rs.flatMap(r => r.errors) });
}
await b.close(); server.close();
console.log(JSON.stringify(rows, null, 1));
if (OUT) {
  const md = `## 测量结果（${new Date().toISOString().slice(0, 10)}，Slow 4G 1.6Mbps/150ms + 4× CPU，gzip，中位数 of ${RUNS}）\n\n| 设备 | 标题页可交互 | 进入地球 | 合计 | 请求数 | 传输 KB |\n|---|---|---|---|---|---|\n` + rows.map(r => `| ${r.dev} | ${r.title}ms | ${r.earth}ms | ${r.title + r.earth}ms | ${r.requests} | ${r.totalKB} |`).join('\n') + '\n\n最大请求：' + rows[1].top.join('；') + '\n';
  await writeFile(OUT, md);
}
process.exit(rows.some(r => r.errors.length) ? 1 : 0);
