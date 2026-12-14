// Q21 小星首字响应耗时（目标 ≤ 2 秒）。自带服务端（模拟模式，随机端口，需先 `cd server && npm ci`），不需要另起服务器。
// 慢网 Fast 3G + 4×CPU + iPhone 13；从按下发送到气泡里出现第一个字（不算"小星在想"占位）。
// 场景：A 服务端模拟 SSE（首次 / 再次提问）；B 离线模式（API 501，首次要下载知识库 / 再次提问）。
import { chromium, devices } from '../tests/lib/pw.mjs';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const LIMIT = Number(process.env.LIMIT || 2000);
let bad = 0, n = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log('  ✗', m); } };
const root = fileURLToPath(new URL('..', import.meta.url));
if (!existsSync(root + 'server/node_modules')) { console.log('跳过：server 依赖未安装（cd server && npm ci）'); process.exit(0); }
const port = 20000 + Math.floor(Math.random() * 20000);
const srv = spawn('node', ['server/index.mjs'], { cwd: root, env: { ...process.env, PORT: String(port), DEEPSEEK_API_KEY: '', KIMI_API_KEY: '', MOONSHOT_API_KEY: '', ANTHROPIC_API_KEY: '', XAI_API_KEY: '' }, stdio: 'ignore' });
const url = `http://localhost:${port}/`;
const exe = ['/opt/pw-browsers/chromium', chromium.executablePath()].find(p => existsSync(p));
const b = await chromium.launch({ ...(exe ? { executablePath: exe } : {}), args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
try {
  for (let i = 0; i < 40; i++) { try { if ((await fetch(url + 'api/xiaoxing/providers')).ok) break; } catch {} await new Promise(r => setTimeout(r, 250)); }

  async function scenario(label, { offline }) {
    console.log('【' + label + '】');
    const ctx = await b.newContext({ ...devices['iPhone 13'], serviceWorkers: 'block' });
    await ctx.addInitScript(() => { try { localStorage.setItem('xingtu-progress-v1', JSON.stringify({ xp: 100000, ageAsked: true, onboarded: true })); } catch {} });
    const p = await ctx.newPage(); const errs = [];
    p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && !/501/.test(m.text()) && errs.push(m.text()));
    if (offline) await p.route('**/api/**', r => r.fulfill({ status: 501, body: '' }));
    await p.goto(url); await p.waitForSelector('#btn-start'); await p.waitForFunction(() => window.__game?.hub);
    await p.click('#btn-start'); await p.waitForTimeout(800);
    const cdp = await ctx.newCDPSession(p);   // 页面载入完成后才限速：测的是小星响应，不是首屏
    await cdp.send('Network.enable'); await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 1.6e6 / 8, uploadThroughput: 750e3 / 8 });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await p.evaluate(() => document.querySelector('#guide-chat')?.click()); await p.waitForSelector('#chat:not(.hidden)');
    await p.waitForTimeout(2500);   // 玩家看预设问题 / 打字的时间；打开面板时会预取知识库
    const times = [];
    for (const q of ['珠穆朗玛峰有多高？', '尼罗河有多长？']) {
      const cnt = await p.locator('#chat .msg.bot').count();
      await p.fill('#chat input', q);
      const t0 = Date.now(); await p.press('#chat input', 'Enter');
      await p.waitForFunction((c) => { const m = document.querySelectorAll('#chat .msg.bot'); if (m.length <= c) return false; const t = m[m.length - 1].textContent.replace(/\s/g, ''); return t.length > 0 && !t.startsWith('小星在想'); }, cnt, { timeout: 20000 });
      times.push(Date.now() - t0);
      await p.waitForFunction(() => !document.querySelector('#chat form button[type=submit]').classList.contains('btn-danger'), null, { timeout: 20000 });
    }
    console.log(`  首字耗时：首次 ${times[0]}ms · 再次 ${times[1]}ms（上限 ${LIMIT}ms）`);
    times.forEach((t, i) => ok(t <= LIMIT, `${label} 第 ${i + 1} 次提问首字 ${t}ms > ${LIMIT}ms`));
    ok(!errs.length, `${label}：控制台错误 ${errs.slice(0, 2).join(' | ')}`);
    await ctx.close();
  }
  await scenario('服务端 SSE（模拟模式）', { offline: false });
  await scenario('离线模式（API 501）', { offline: true });
} finally { srv.kill(); }
console.log(`${n - bad}/${n} 项通过`);
await b.close(); process.exit(bad ? 1 : 0);
