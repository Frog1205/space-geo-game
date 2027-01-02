// Q40 CSS 计算样式快照：7 个尺寸 × 普通 / 长辈档，记录关键元素的 display / position / top / left / width / height / flex-wrap。
// 用法：node tools/check-css-snapshot.mjs --update 写基线（tools/css-snapshot.json）；不带参数则对比基线，有差异则失败。先起静态服务器（8000）。
import { chromium, launchBrowser } from '../tests/lib/browser.mjs';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
const FILE = new URL('./css-snapshot.json', import.meta.url);
const update = process.argv.includes('--update');
const SIZES = [[320, 568], [390, 664], [480, 800], [844, 390], [800, 1000], [1024, 768], [1400, 860]];
const SEL = ['#hud', '.hud-right', '#chat', '#card', '.quest', '.onboard', '.guide', '#toasts', '#qline', '#guess', '#passport .modal-box', '#postcard .modal-box', '#craft .modal-box', '#craft-book'];
// Q48 面板：逐个打开，断言完整在视口内、关闭按钮 ≥40×40px 且 elementFromPoint 命中自身；同时记录快照
const PANELS = [
  ['qline', { box: '#qline', close: '#ql-close', open: async (p) => { await p.evaluate(async () => { const q = (await (await fetch('data/quests.json')).json()).quests[0], st = q.steps[0]; document.querySelector('#ql-title').textContent = q.title; document.querySelector('#ql-prog').textContent = `第 1 / 3 步 · ${st.atName}`; document.querySelector('#ql-fact').innerHTML = `📚 <b>真实知识</b>：${st.factLine}`; document.querySelector('#ql-clue').innerHTML = `📖 ${st.clue}`; document.querySelector('#ql-go').textContent = `📍 飞去「${q.steps[1].atName}」`; document.querySelector('#ql-go').classList.remove('hidden'); document.querySelector('#qline').classList.remove('hidden'); }); } }],
  ['guess', { box: '#guess', open: async (p) => { await p.evaluate(() => document.querySelector('#guess').classList.remove('hidden')); } }],
  ['passport', { box: '#passport .modal-box', close: '#passport .card-close', open: async (p) => { await clk(p, '#btn-passport'); } }],
  ['postcard', { box: '#postcard .modal-box', close: '#postcard .card-close', open: async (p) => { await clk(p, '#btn-passport'); await p.waitForTimeout(300); await clk(p, '#btn-postcard'); await p.waitForFunction(() => !document.querySelector('#postcard').classList.contains('hidden') && document.querySelector('#pc-img').complete && document.querySelector('#pc-img').naturalWidth > 0, null, { timeout: 15000 }); } }],
  ['craft', { box: '#craft .modal-box', close: '#craft .card-close', open: async (p) => { await clk(p, '#btn-craft'); } }],
  ['craft-book', { box: '#craft-book', open: async (p) => { await clk(p, '#btn-craft'); await p.waitForTimeout(300); await clk(p, '#craft-book-btn'); } }],
];
const fitProblems = [];
// 用 DOM click 打开（面板被聊天 / 卡片遮挡时 Playwright 的可点击性检查会超时，这里只关心面板自身布局）
const clk = (p, sel) => p.evaluate((s) => document.querySelector(s).click(), sel);
const JOBS = Math.max(1, +((process.argv.find(a => a.startsWith('--jobs=')) || '--jobs=3').slice(7)) || 3); // 并行 context 数
const ONLY = (process.argv.find(a => a.startsWith('--sizes=')) || '').slice(8).split(',').filter(Boolean); // 调试用：--sizes=844x390,320x568（不可与 --update 同用）
const PROPS = ['display', 'position', 'top', 'left', 'width', 'height', 'flexWrap'];
const b = await launchBrowser();
const snap = {};
const getComputedStyleHidden = (r) => r.b - r.t < 1;
// 小星气泡会随计时器清空 / 随机换提示，导致 .guide 宽度随机器快慢变化；记录前固定为同一段文字
// Q73：先等 toast 队列清空（toast 2.7 秒后自行移除）并冻结动画，避免 #toasts 尺寸随计时抖动；#toasts 仍留在 SEL 里
const grab = async (p) => { await p.waitForFunction(() => !document.querySelector('#toasts')?.children.length, null, { timeout: 8000 }).catch(() => {}); return grab0(p); };
const grab0 = (p) => p.evaluate(([SEL, PROPS]) => { const gb = document.querySelector('#guide-bubble'); if (gb) gb.innerHTML = '固定气泡文字'; return Object.fromEntries(SEL.map(sel => { const e = document.querySelector(sel); if (!e) return [sel, null]; const cs = getComputedStyle(e); return [sel, Object.fromEntries(PROPS.map(k => [k, cs[k]]))]; })); }, [SEL, PROPS]);
const GROUPS = [false, true].flatMap(senior => SIZES.map(([w, h]) => ({ senior, w, h }))).filter(({ w, h }) => !ONLY.length || ONLY.includes(`${w}x${h}`));
const runGroup = async ({ senior, w, h }) => {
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
  // Q48：面板逐个打开
  for (const [name, cfg] of PANELS) {
    await p.evaluate(() => { document.querySelectorAll('.modal, #qline, #guess').forEach(e => e.classList.add('hidden')); document.querySelector('#card')?.classList.add('hidden'); document.querySelector('#chat')?.classList.add('hidden'); });
    await p.waitForTimeout(150);
    try { await cfg.open(p); } catch (e) { fitProblems.push(`${key} ${name} 打不开：${String(e).slice(0, 80)}`); continue; }
    await p.waitForTimeout(500);
    // 软件渲染负载高时入场动画（scale）可能还没播完，测到 36×36 之类的缩放中尺寸（12-21 Q93）：等有限次动画结束再量
    await p.evaluate(() => Promise.race([Promise.all(document.getAnimations().filter(a => a.effect?.getComputedTiming().iterations !== Infinity).map(a => a.finished.catch(() => {}))), new Promise(r => setTimeout(r, 3000))]));
    out['p-' + name] = await grab(p);
    const r = await p.evaluate(([box, close]) => {
      const e = document.querySelector(box); const b = e.getBoundingClientRect(); const o = { vis: e.offsetParent !== null || getComputedStyle(e).position === 'fixed', t: b.top, l: b.left, b: b.bottom, r: b.right, vw: innerWidth, vh: innerHeight };
      if (close) { const c = document.querySelector(close).getBoundingClientRect(); const h = document.elementFromPoint(c.x + c.width / 2, c.y + c.height / 2); o.cw = c.width; o.ch = c.height; o.hit = h === document.querySelector(close) || document.querySelector(close).contains(h); }
      return o;
    }, [cfg.box, cfg.close || null]);
    if (!r.vis || getComputedStyleHidden(r)) fitProblems.push(`${key} ${name} 未显示`);
    else {
      if (r.t < -0.5 || r.l < -0.5 || r.b > r.vh + 0.5 || r.r > r.vw + 0.5) fitProblems.push(`${key} ${name} 越界 t${r.t | 0} l${r.l | 0} b${r.b | 0}/${r.vh} r${r.r | 0}/${r.vw}`);
      if (cfg.close && (r.cw < 39.5 || r.ch < 39.5 || !r.hit)) fitProblems.push(`${key} ${name} 关闭按钮 ${r.cw | 0}×${r.ch | 0} 命中=${r.hit}`);
    }
  }
  snap[key] = out;
  await ctx.close();
};
// 简单工作池：JOBS 个 worker 从队列取分组；结果按 key 写入，输出前排序，所以顺序与并行度无关
const queue = [...GROUPS];
const t0 = Date.now();
await Promise.all(Array.from({ length: Math.min(JOBS, queue.length) }, async () => { for (let g; (g = queue.shift());) await runGroup(g); }));
await b.close();
console.log(`耗时 ${((Date.now() - t0) / 1000).toFixed(0)} 秒（jobs=${JOBS}，${GROUPS.length} 组）`);
fitProblems.sort();
for (const m of fitProblems) console.log('  ✗ 面板', m);
if (update) {
  if (fitProblems.length) { console.log(`${fitProblems.length} 处面板问题，修复后再 --update`); process.exit(1); } writeFileSync(FILE, JSON.stringify(Object.fromEntries(GROUPS.map(g => `${g.w}x${g.h}${g.senior ? '-senior' : ''}`).map(k => [k, snap[k]])), null, 1)); console.log('已写入基线', Object.keys(snap).length, '组'); process.exit(0); }
const base = JSON.parse(readFileSync(FILE, 'utf8')); let diff = 0;
for (const k of [...new Set([...Object.keys(base), ...Object.keys(snap)])].sort()) for (const st of ['base', 'card', 'chat', 'forced', ...PANELS.map(x => 'p-' + x[0])]) for (const sel of SEL) for (const pr of PROPS) {
  const x = base[k]?.[st]?.[sel]?.[pr], y = snap[k]?.[st]?.[sel]?.[pr];
  if (x !== y) { diff++; if (diff <= 30) console.log(`  ✗ ${k} [${st}] ${sel}.${pr}: ${x} → ${y}`); }
}
console.log(`${diff} 处差异，${fitProblems.length} 处面板问题`); process.exit(diff || fitProblems.length ? 1 : 0);
