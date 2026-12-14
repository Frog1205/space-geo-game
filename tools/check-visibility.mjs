// Q25 页面切后台：停止朗读、暂停音频、切回后帧间隔限幅。PC + iPhone 13。先起静态服务器（8000）。
import { chromium, devices } from '../tests/lib/pw.mjs';
import { existsSync } from 'node:fs';
const exe = ['/opt/pw-browsers/chromium', chromium.executablePath()].find(p => existsSync(p));
const args = ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
let bad = 0, n = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log('  ✗', m); } };
const FAKE = () => {
  const log = { cancels: 0, speaks: 0, suspends: 0, resumes: 0 }; window.__vis = log;
  window.speechSynthesis = undefined;
  Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: { getVoices: () => [{ lang: 'zh-CN', name: 'Fake' }], addEventListener() {}, speak() { log.speaks++; }, cancel() { log.cancels++; } } });
  window.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; } };
  window.AudioContext = class { constructor() { this.state = 'running'; this.currentTime = 0; this.destination = {}; } suspend() { log.suspends++; this.state = 'suspended'; return Promise.resolve(); } resume() { log.resumes++; this.state = 'running'; return Promise.resolve(); } createOscillator() { return { type: '', frequency: { setValueAtTime() {} }, connect: () => ({ connect() {} }), start() {}, stop() {} }; } createGain() { return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect: () => ({ connect() {} }) }; } };
};
for (const [name, opts] of [['PC', { viewport: { width: 1400, height: 860 } }], ['iPhone 13', devices['iPhone 13']]]) {
  const b = await chromium.launch({ executablePath: exe, args });
  const ctx = await b.newContext({ ...opts, serviceWorkers: 'block' });
  await ctx.addInitScript(FAKE);
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && !/501/.test(m.text()) && errs.push(m.text()));
  await p.goto('http://localhost:8000/'); await p.waitForSelector('#btn-start'); await p.waitForFunction(() => window.__game?.hub);
  await p.click('#btn-start'); await p.waitForTimeout(800);   // 点击 → unlockAudio 创建（假）AudioContext
  const setHidden = (h) => p.evaluate((h) => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => h }); document.dispatchEvent(new Event('visibilitychange')); }, h);
  // ① 朗读中切后台 → 取消朗读
  await p.evaluate(async () => { const m = await import('/js/tts.js'); await new Promise(r => setTimeout(r, 400)); m.speak('地球是太阳系里唯一已知有生命的行星。'); });
  const c0 = await p.evaluate(() => window.__vis.cancels);
  await setHidden(true); await p.waitForTimeout(200);
  const v = await p.evaluate(() => window.__vis);
  ok(v.cancels > c0, `${name}：切后台应取消朗读（cancel ${c0}→${v.cancels}）`);
  ok(v.suspends >= 1, `${name}：切后台应暂停音频（suspend ${v.suspends} 次）`);
  // ② 切回：恢复音频，不自动恢复朗读
  const s0 = v.speaks;
  await setHidden(false); await p.waitForTimeout(600);
  const w = await p.evaluate(() => window.__vis);
  ok(w.resumes >= 1, `${name}：切回应恢复音频`);
  ok(w.speaks === s0, `${name}：切回后不应自动恢复朗读`);
  // ③ 帧间隔限幅：主线程卡住 1.5 秒后的第一帧 dt ≤ 0.1
  await p.evaluate(() => { const t = performance.now(); while (performance.now() - t < 1500); });
  await p.waitForTimeout(300);
  const dt = await p.evaluate(() => window.__game.lastDt);
  ok(dt > 0 && dt <= 0.1 + 1e-9, `${name}：帧间隔应 ≤ 0.1 秒（实际 ${dt}）`);
  ok(!errs.length, `${name}：控制台错误 ${errs.slice(0, 2).join(' | ')}`);
  console.log('  ·', name); await b.close();
}
console.log(`${n - bad}/${n} 项通过`); process.exit(bad ? 1 : 0);
