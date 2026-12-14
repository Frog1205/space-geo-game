// 慢网首屏检查（Q10）：Fast 3G（1.6Mbps/150ms）+ 4× CPU 降速 + iPhone 13 + 屏蔽 SW。
// 自带静态服务器（端口随机），默认模拟线上 gzip；加 --raw 测未压缩（最坏情况）。
// 指标：① 标题页可点"开始"的时间  ② 点开始到地球可交互  ③ 最大 5 个请求。预算：①+② ≤ 5 秒。
import { chromium, devices } from '../tests/lib/pw.mjs';
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { existsSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const raw = process.argv.includes('--raw');
const TARGET = 5000, GUARD = 6500;   // 目标 5 秒；防回退阈值 6.5 秒（three 未压缩，见看板等待你决定）
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
const server = createServer(async (req, res) => {
  try {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname); if (p.endsWith('/')) p += 'index.html';
    const f = normalize(join(root, p)); if (!f.startsWith(root)) { res.writeHead(403).end(); return; }
    await stat(f); let body = await readFile(f); const ext = extname(f);
    const h = { 'content-type': mime[ext] || 'application/octet-stream' };
    if (!raw && ['.html', '.js', '.json', '.css', '.svg'].includes(ext)) { body = gzipSync(body); h['content-encoding'] = 'gzip'; }
    res.writeHead(200, h).end(body);
  } catch { res.writeHead(404).end(); }
});
await new Promise(r => server.listen(0, r));
const url = `http://localhost:${server.address().port}/`;
const exe = ['/opt/pw-browsers/chromium', chromium.executablePath()].find(p => existsSync(p));
const b = await chromium.launch({ ...(exe ? { executablePath: exe } : {}), args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await b.newContext({ ...devices['iPhone 13'], serviceWorkers: 'block' });
const page = await ctx.newPage();
const errors = []; page.on('pageerror', e => errors.push(e.message)); page.on('console', m => m.type() === 'error' && errors.push(m.text()));
const cdp = await ctx.newCDPSession(page);
await cdp.send('Network.enable'); await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 1.6e6 / 8, uploadThroughput: 750e3 / 8 });
await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
const sizes = new Map(); const reqs = new Map();
cdp.on('Network.requestWillBeSent', e => reqs.set(e.requestId, e.request.url));
cdp.on('Network.loadingFinished', e => { const u = reqs.get(e.requestId); if (u) sizes.set(u.replace(url, '/'), e.encodedDataLength); });
const t0 = Date.now();
await page.goto(url, { waitUntil: 'commit' });
await page.waitForFunction(() => { const b = document.querySelector('#btn-start'); return b && window.__game && !document.querySelector('#title')?.classList.contains('hidden'); }, null, { timeout: 120000 });
const titleMs = Date.now() - t0;
const t1 = Date.now(); await page.click('#btn-start');
if (await page.locator('#age-skip').isVisible().catch(() => false)) await page.click('#age-skip');   // 新玩家会先问年龄
await page.waitForFunction(() => window.__game?.earth && document.querySelector('#title')?.classList.contains('hidden'), null, { timeout: 120000 });
const earthMs = Date.now() - t1;
await page.waitForTimeout(500);
const top = [...sizes.entries()].sort((a, c) => c[1] - a[1]).slice(0, 5).map(([u, n]) => `${u} ${(n / 1024).toFixed(0)}KB`);
const total = [...sizes.values()].reduce((a, c) => a + c, 0);
console.log(JSON.stringify({ mode: raw ? 'raw' : 'gzip', titleMs, earthMs, sumMs: titleMs + earthMs, requests: sizes.size, totalKB: Math.round(total / 1024), top5: top, all: process.argv.includes("--all") ? [...sizes.keys()] : undefined, errors }, null, 1));
await b.close(); server.close();
const sum = titleMs + earthMs, ok = sum <= GUARD && !errors.length;
if (sum > TARGET) console.log(`⚠️ 超过 ${TARGET}ms 目标（${sum}ms）`);
console.log(ok ? '✅ 慢网首屏未回退' : `❌ 慢网首屏回退（${sum}ms > ${GUARD}ms）或有报错`);
process.exit(ok ? 0 : 1);
