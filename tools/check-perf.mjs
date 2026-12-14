// 中端手机性能自检：4x CPU 降速 + iPhone 13，记录进入地球耗时与帧率。先起静态服务器（8000）。
// 注意：无头 + 软件渲染（swiftshader）下 GPU 部分偏慢，数值只用于相对比较。
import { chromium, devices } from '../tests/lib/pw.mjs';
import { existsSync } from 'node:fs';
const url = process.argv[2] || 'http://localhost:8000/';
const rate = +(process.argv[3] || 4);
const exe = ['/opt/pw-browsers/chromium', chromium.executablePath()].find(p => existsSync(p));
const b = await chromium.launch({ executablePath: exe, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await b.newContext(devices['iPhone 13']); const p = await ctx.newPage();
const cdp = await ctx.newCDPSession(p); await cdp.send('Emulation.setCPUThrottlingRate', { rate });
await p.goto(url); await p.waitForSelector('#btn-start');
const t0 = Date.now(); await p.click('#btn-start');
await p.waitForFunction(() => window.__game?.earth && document.querySelector('#title')?.classList.contains('hidden'), null, { timeout: 90000 }).catch(() => {});
const enter = Date.now() - t0;
await p.waitForTimeout(+(process.argv[4] || 10000));   // 留时间给自适应降质
const fps = await p.evaluate(() => new Promise(res => { const ts = []; const f = (t) => { ts.push(t); if (ts.length < 90) requestAnimationFrame(f); else { const d = ts.slice(1).map((x, i) => x - ts[i]); d.sort((a, c) => a - c); res({ avg: d.reduce((a, c) => a + c, 0) / d.length, p95: d[Math.floor(d.length * .95)] }); } }; requestAnimationFrame(f); }));
console.log(JSON.stringify({ cpuRate: rate, enterMs: enter, avgFrameMs: +fps.avg.toFixed(1), fps: +(1000 / fps.avg).toFixed(1), p95FrameMs: +fps.p95.toFixed(1), qualitySteps: await p.evaluate(() => window.__game.quality.steps), pixelRatio: await p.evaluate(() => window.__game.quality.ratio) }));
await b.close();
