// PWA 离线检查：首次访问后断网刷新仍能进入地球；/api/ 不被缓存。先起静态服务器（8000）。
import { chromium } from 'playwright';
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
await b.close();
console.log(bad ? `失败 ${bad} 项` : 'PWA 离线检查通过'); process.exit(bad ? 1 : 0);
