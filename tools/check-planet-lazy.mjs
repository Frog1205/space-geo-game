// Q7 星球场景按需加载回归：首页不下载月球/火星/银河脚本；加载失败留在枢纽并提示；知识来源能跳到月球地标。先起静态服务器（8000）。
import { chromium } from '../tests/lib/pw.mjs';
import { existsSync } from 'node:fs';
const exe = ['/opt/pw-browsers/chromium', chromium.executablePath()].find(p => existsSync(p));
const args = ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('✗', m); } };
const b = await chromium.launch({ executablePath: exe, args });
const ctx = await b.newContext({ viewport: { width: 1400, height: 860 }, serviceWorkers: 'block' });
const p = await ctx.newPage(); const errs = []; const urls = [];
p.on('pageerror', e => errs.push(String(e))); p.on('request', r => urls.push(r.url()));
let block = true;
await p.route('**/js/planet-scenes.js', r => block ? r.abort() : r.continue());
await p.goto('http://localhost:8000/'); await p.waitForFunction(() => window.__game?.earth, null, { timeout: 120000 });
await p.click('#btn-start'); await p.waitForFunction(() => document.querySelector('#title').classList.contains('hidden'), null, { timeout: 60000 });
await p.evaluate(() => { const g = window.__game; g.progress.flag('onboarded', true); g.progress.state.xp = 999999; g.hub.refresh(); });
ok(!urls.some(u => /\/(moon|mars|galaxy|planet|planet-scenes)\.js/.test(u) || /data\/(moon|mars|galaxy)\.js/.test(u)), '首页不应下载月球 / 火星 / 银河脚本和数据');
// 失败路径：留在枢纽并提示
await p.evaluate(() => window.__game.enterMoon());
await p.waitForTimeout(2500);
ok(await p.evaluate(() => [...document.querySelectorAll('#toasts .toast')].some(t => t.textContent.includes('起飞失败'))), '加载失败应提示');
ok(await p.evaluate(() => document.querySelector('#loading').classList.contains('hidden')), '失败后加载层应收起');
ok(await p.evaluate(() => window.__game.planets.moon === undefined), '失败后不应留下半成品场景');
// 成功路径
block = false;
await p.evaluate(() => window.__game.enterMoon());
await p.waitForFunction(() => window.__game.planets.moon?.active, null, { timeout: 60000 }).catch(() => {});
ok(await p.evaluate(() => !!window.__game.planets.moon?.active), '解除阻塞后应能进入月球');
// 知识来源：从月球回枢纽后，点来源标签应重新飞到月球地标并打开卡片
await p.evaluate(() => document.querySelector('#btn-home').click());
await p.waitForTimeout(1200);
await p.evaluate(() => { const l = document.querySelector('#chat .chat-log'); l.insertAdjacentHTML('beforeend', '<div class="msg bot"><button type="button" class="src-chip" id="t-chip" data-ent="moon-0">测试来源</button></div>'); });
await p.evaluate(() => document.querySelector('#t-chip').click());
await p.waitForFunction(() => !document.querySelector('#card').classList.contains('hidden'), null, { timeout: 20000 }).catch(() => {});
ok(await p.evaluate(() => !document.querySelector('#card').classList.contains('hidden') && document.querySelector('#card-title, #card h2, #card h3')?.textContent.includes('阿波罗')), '知识来源应打开月球地标卡片');
// 慢网：星球脚本 9 秒才下载完，知识来源仍应打开月球地标卡片（原先 8 秒总超时会放弃）
{
  const p2 = await ctx.newPage(); p2.on('pageerror', e => errs.push(String(e)));
  await p2.route('**/js/planet-scenes.js', async r => { await new Promise(res => setTimeout(res, 9000)); r.continue(); });
  await p2.goto('http://localhost:8000/'); await p2.waitForFunction(() => window.__game?.earth, null, { timeout: 120000 });
  await p2.click('#btn-start'); await p2.waitForFunction(() => document.querySelector('#title').classList.contains('hidden'), null, { timeout: 60000 });
  await p2.evaluate(() => { const g = window.__game; g.progress.flag('onboarded', true); g.progress.state.xp = 999999; g.hub.refresh(); });
  await p2.evaluate(() => { const l = document.querySelector('#chat .chat-log'); l.insertAdjacentHTML('beforeend', '<div class="msg bot"><button type="button" class="src-chip" id="t-chip" data-ent="moon-0">测试来源</button></div>'); });
  await p2.evaluate(() => document.querySelector('#t-chip').click());
  await p2.waitForFunction(() => !document.querySelector('#card').classList.contains('hidden'), null, { timeout: 40000 }).catch(() => {});
  ok(await p2.evaluate(() => !document.querySelector('#card').classList.contains('hidden')), '慢网（9 秒）下知识来源也应打开月球地标卡片');
  await p2.close();
}
ok(errs.length === 0, '控制台报错：' + errs.join(' | '));
await b.close();
if (bad) { console.log('✗ check-planet-lazy 失败', bad); process.exit(1); } else console.log('✓ check-planet-lazy 通过');
