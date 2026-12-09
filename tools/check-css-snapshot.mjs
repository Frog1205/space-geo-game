// Q40 CSS 计算样式快照：7 个尺寸 × 普通 / 长辈档，记录关键元素的 display / position / top / left / width / height / flex-wrap。
// 用法：node tools/check-css-snapshot.mjs --update 写基线（tools/css-snapshot.json）；不带参数则对比基线，有差异则失败。先起静态服务器（8000）。
import { chromium } from 'playwright';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
const exe = ['/opt/pw-browsers/chromium', chromium.executablePath()].find(p => existsSync(p));
const FILE = new URL('./css-snapshot.json', import.meta.url);
const update = process.argv.includes('--update');
const SIZES = [[320, 568], [390, 664], [480, 800], [844, 390], [800, 1000], [1024, 768], [1400, 860]];
const SEL = ['#hud', '.hud-right', '#chat', '#card', '.quest', '.onboard', '.guide', '#toasts'];
const PROPS = ['display', 'position', 'top', 'left', 'width', 'height', 'flexWrap'];
const b = await chromium.launch({ ...(exe ? { executablePath: exe } : {}), args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const snap = {};
const grab = (p) => p.evaluate(([SEL, PROPS]) => Object.fromEntries(SEL.map(sel => { const e = document.querySelector(sel); if (!e) return [sel, null]; const cs = getComputedStyle(e); return [sel, Object.fromEntries(PROPS.map(k => [k, cs[k]]))]; })), [SEL, PROPS]);
for (const senior of [false, true]) for (const [w, h] of SIZES) {
  const mobile = w <= 900;
  const ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: mobile, isMobile: mobile, serviceWorkers: 'block' });
  await ctx.addInitScript(() => { try { localStorage.setItem('xingtu-progress-v1', JSON.stringify({ xp: 100000, ageAsked: true, onboarded: true })); } catch {} });
  const p = await ctx.newPage();
  await p.goto('http://localhost:8000/'); await p.waitForSelector('#btn-start'); await p.waitForFunction(() => window.__game?.hub, null, { timeout: 90000 });
  await p.click('#btn-start'); await p.waitForTimeout(800);
  if (senior) await p.evaluate(() => { window.__game.progress.setting?.('age', 'senior'); document.body.classList.add('age-senior'); });
  const key = `${w}x${h}${senior ? '-senior' : ''}`;
  const out = {};
  // 为了让所有元素都有样式可记，统一在"全部打开"状态记一次，再在"全部隐藏"状态记一次（.hidden 规则也被覆盖）
  out.base = await grab(p);
  // 小星对话打开时会关闭卡片，所以分两个状态：card（只开卡片）、chat（只开小星）
  await p.evaluate(() => { const it = window.__game.earth.items?.find?.(i => i.kind === 'city'); window.__game.openCard(it || { kind: 'city', id: 'beijing', name: '北京', lon: 116.4, lat: 39.9 }); });
  await p.waitForTimeout(700);
  out.card = await grab(p);
  await p.evaluate(() => document.querySelector('#guide-chat')?.click());
  await p.waitForTimeout(700);
  out.chat = await grab(p);
  await p.evaluate(() => { document.querySelectorAll('.quest, .onboard').forEach(e => e.classList.remove('hidden')); });
  out.forced = await grab(p);
  snap[key] = out;
  await ctx.close();
}
await b.close();
if (update) { writeFileSync(FILE, JSON.stringify(snap, null, 1)); console.log('已写入基线', Object.keys(snap).length, '组'); process.exit(0); }
const base = JSON.parse(readFileSync(FILE, 'utf8')); let diff = 0;
for (const k of new Set([...Object.keys(base), ...Object.keys(snap)])) for (const st of ['base', 'card', 'chat', 'forced']) for (const sel of SEL) for (const pr of PROPS) {
  const x = base[k]?.[st]?.[sel]?.[pr], y = snap[k]?.[st]?.[sel]?.[pr];
  if (x !== y) { diff++; if (diff <= 30) console.log(`  ✗ ${k} [${st}] ${sel}.${pr}: ${x} → ${y}`); }
}
console.log(`${diff} 处差异`); process.exit(diff ? 1 : 0);
