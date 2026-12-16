// PWA 离线检查：首次访问后断网刷新仍能进入地球；/api/ 不被缓存。先起静态服务器（8000）。
import { chromium } from '../tests/lib/pw.mjs';
import { existsSync } from 'node:fs';
const exe = ['/opt/pw-browsers/chromium', chromium.executablePath()].find(p => existsSync(p));
const b = await chromium.launch({ executablePath: exe, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await b.newContext({ viewport: { width: 1200, height: 800 } }); const p = await ctx.newPage();
const errs = []; p.on('pageerror', e => errs.push(String(e)));
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('✗', m); } };
await p.goto('http://localhost:8000/');
await p.waitForFunction(() => navigator.serviceWorker.ready.then(() => true), null, { timeout: 20000 });
await p.waitForTimeout(3000);   // 等预缓存完成
await p.reload(); await p.waitForTimeout(1500);   // 让 SW 接管并缓存运行时请求
await p.click('#btn-start'); await p.waitForFunction(() => window.__game?.earth, null, { timeout: 60000 }); await p.waitForTimeout(1500);
const keys = await p.evaluate(async () => { const c = (await caches.keys()).filter(k => k.startsWith('xingtu-')); const n = c.length ? (await (await caches.open(c[0])).keys()).length : 0; return { caches: c, n }; });
ok(keys.caches.length === 1 && keys.n > 30, `预缓存应有 1 个缓存且 >30 个条目：${JSON.stringify(keys)}`);
await ctx.setOffline(true);
await p.reload(); await p.waitForSelector('#btn-start', { timeout: 15000 });
await p.click('#btn-start');
await p.waitForFunction(() => window.__game?.earth && document.querySelector('#title').classList.contains('hidden'), null, { timeout: 60000 }).catch(() => {});
ok(await p.evaluate(() => !!window.__game?.earth && document.querySelector('#title').classList.contains('hidden')), '断网后刷新应能进入地球');
ok(await p.evaluate(() => document.querySelector('#fallback').classList.contains('hidden')), '断网时不应出现兜底页');
const apiCached = await p.evaluate(async () => { const c = await caches.open((await caches.keys()).find(k => k.startsWith('xingtu-'))); return (await c.keys()).some(r => r.url.includes('/api/')); });
ok(!apiCached, '/api/ 不应被缓存');
ok(errs.length === 0, `控制台错误 ${errs[0]}`);
// ---- F13：设置里"检查更新" ----
// 起一个临时静态服务器（可以随时把 sw.js 的版本号换成"新版本"），Playwright 的路由拦不到 Service Worker 脚本的更新检查
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join } from 'node:path';
const ROOT = new URL('../', import.meta.url).pathname;
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.webmanifest': 'application/manifest+json' };
const curVersion = /const VERSION = '([^']*)'/.exec(readFileSync(join(ROOT, 'sw.js'), 'utf8'))[1];
let override = null, failSw = false;
const srv = createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname); const f = join(ROOT, path === '/' ? 'index.html' : path);
  if (!f.startsWith(ROOT) || !existsSync(f)) { res.writeHead(404); return res.end(); }
  if (path === '/sw.js' && failSw) return req.socket.destroy();   // 模拟网络故障
  let body = readFileSync(f);
  if (path === '/sw.js' && override) body = Buffer.from(body.toString().replace(/const VERSION = '[^']*';/, `const VERSION = '${override}';`));
  res.writeHead(200, { 'content-type': MIME[extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); res.end(body);
}).listen(0);
const port = srv.address().port, base = `http://localhost:${port}/`;
const ctx2 = await b.newContext({ viewport: { width: 1200, height: 800 } }); const p2 = await ctx2.newPage(); const errs2 = []; p2.on('pageerror', e => errs2.push(String(e)));
await p2.goto(base); await p2.waitForFunction(() => navigator.serviceWorker.ready.then(() => true), null, { timeout: 20000 }); await p2.waitForTimeout(3000);
await p2.reload(); await p2.waitForFunction(() => window.__game?.earth, null, { timeout: 60000 });
await p2.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 15000 }).catch(() => {});
await p2.evaluate(() => { window.requestAnimationFrame = () => 0; });   // 停掉渲染循环：软件渲染下主线程被占满，reg.update() 会被拖到一分钟以上
await p2.evaluate(() => document.querySelector('#btn-settings').click()); await p2.waitForTimeout(800);
ok((await p2.textContent('#set-ver')).includes(curVersion), `设置里应显示当前版本 ${curVersion}（${await p2.textContent('#set-ver')}）`);
const msg = () => p2.textContent('#set-update-msg');
await p2.evaluate(() => document.querySelector('#set-update').click());
await p2.waitForFunction(() => /最新|发现|暂时/.test(document.querySelector('#set-update-msg').textContent), null, { timeout: 30000 }).catch(() => {});
ok((await msg()).includes('已经是最新版本'), `没有新版本时应提示已经是最新版本（${await msg()}）`);
// 模拟新版本：临时服务器把 sw.js 的版本号换成新的
override = 'newversion1';
const xp0 = await p2.evaluate(() => window.__game.progress.state.xp);
const nav = p2.waitForNavigation({ timeout: 40000 }).catch(() => null);
await p2.evaluate(() => document.querySelector('#set-update').click());
await p2.waitForFunction(() => /发现新版本/.test(document.querySelector('#set-update-msg').textContent), null, { timeout: 30000 }).catch(() => {});
ok(!!(await nav), '有新版本时应提示发现新版本并刷新页面');
await p2.waitForFunction(() => window.__game?.earth, null, { timeout: 60000 }).catch(() => {});
ok(await p2.evaluate((x) => window.__game.progress.state.xp === x, xp0), '更新不应影响进度');
await p2.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 15000 }).catch(() => {});
await p2.evaluate(() => { window.requestAnimationFrame = () => 0; });
await p2.evaluate(() => document.querySelector('#btn-settings').click()); await p2.waitForTimeout(800);
ok((await p2.textContent('#set-ver')).includes('newversion1'), `更新后应显示新版本（${await p2.textContent('#set-ver')}）`);
// 网络故障（Playwright 的断网模拟管不到 SW 更新检查，所以让临时服务器直接断开 sw.js 请求）：提示暂时检查不了
failSw = true;
await p2.evaluate(() => document.querySelector('#set-update').click());
await p2.waitForFunction(() => /最新|发现|暂时/.test(document.querySelector('#set-update-msg').textContent), null, { timeout: 30000 }).catch(() => {});
ok(/暂时检查不了/.test(await msg()), `断网时应提示暂时检查不了更新（${await msg()}）`);
ok(errs2.length === 0, `控制台错误 ${errs2[0]}`);
// ---- Q66：断网首开小星 ----（SW 装好后断网刷新，打开小星面板问第一个预设问题；知识库 / knowledge.js 须来自 SW 缓存）
import { devices } from '../tests/lib/pw.mjs';
for (const [name, opts] of [['PC', { viewport: { width: 1400, height: 860 } }], ['iPhone 13', devices['iPhone 13']]]) {
  const c3 = await b.newContext(opts); const p3 = await c3.newPage(); const e3 = []; p3.on('pageerror', e => e3.push(String(e))); p3.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) e3.push(m.text()); });
  await p3.goto('http://localhost:8000/'); await p3.waitForFunction(() => navigator.serviceWorker.ready.then(() => true), null, { timeout: 20000 }); await p3.waitForTimeout(3000);
  await p3.reload(); await p3.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 15000 }).catch(() => {}); await p3.waitForTimeout(1500);
  await c3.setOffline(true);
  const sw = {}; p3.on('response', r => { const u = new URL(r.url()).pathname; if (/\/js\/knowledge\.js$|\/data\/knowledge\.json$/.test(u)) sw[u] = r.fromServiceWorker(); });
  await p3.reload(); await p3.waitForFunction(() => window.__game?.earth, null, { timeout: 120000 }); await p3.click('#btn-start');
  await p3.waitForFunction(() => document.querySelector('#title').classList.contains('hidden'), null, { timeout: 60000 }); await p3.waitForTimeout(600);
  await p3.evaluate(() => window.__game.progress.flag('onboarded', true));
  await p3.evaluate(() => document.querySelector('#guide-chat').click());
  await p3.waitForSelector('.chat-presets .qchip', { timeout: 15000 }); await p3.click('.chat-presets .qchip');
  await p3.waitForSelector('.chat-log .msg.bot .src', { timeout: 15000 }).catch(() => {});
  ok(await p3.evaluate(() => !!document.querySelector('.chat-log .msg.bot .src')), `${name} 断网时小星应在 15 秒内给出带知识来源的回答`);
  ok(sw['/js/knowledge.js'] === true && sw['/data/knowledge.json'] === true, `${name} knowledge.js 与 knowledge.json 应来自 SW 缓存：${JSON.stringify(sw)}`);
  ok(e3.length === 0, `${name} 控制台错误 ${e3[0]}`);
  await c3.close();
}
srv.close();
await b.close();
console.log(bad ? `失败 ${bad} 项` : 'PWA 离线检查通过'); process.exit(bad ? 1 : 0);
