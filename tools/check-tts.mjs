// 朗读稳定性检查（F5）：注入假的 speechSynthesis，验证分句排队、看门狗、cancel 后延迟 speak、打断时复位。先起静态服务器（8000）。
import { chromium, devices } from '../tests/lib/pw.mjs';
import { existsSync } from 'node:fs';
const exe = ['/opt/pw-browsers/chromium', chromium.executablePath()].find(p => existsSync(p));
const args = ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('✗', m); } };
// 假实现：mode = 'normal'（10ms 后触发 onend）或 'stall'（第一句永不结束）；记录每次 speak / cancel 的时间与并发数
const FAKE = () => {
  const log = { speaks: [], cancels: [], maxConcurrent: 0, mode: 'normal' };
  window.__tts = log;
  let current = null;
  const synth = {
    getVoices: () => [{ lang: 'zh-CN', name: 'Fake Chinese' }],
    addEventListener() {},
    speak(u) {
      if (current) log.maxConcurrent = Math.max(log.maxConcurrent, 2);
      current = u; log.speaks.push({ t: performance.now(), text: u.text, rate: u.rate });
      if (log.mode === 'stall' && log.speaks.length === 1) return;   // 永不结束
      setTimeout(() => { if (current === u) { current = null; u.onend && u.onend({}); } }, 10);
    },
    cancel() { log.cancels.push(performance.now()); const u = current; current = null; if (u) setTimeout(() => u.onerror && u.onerror({ error: 'canceled' }), 0); },
  };
  Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true });
  window.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; } };
};
const LONG = '地球是太阳系里唯一已知有生命的行星。它表面大约七成被海洋覆盖！你知道为什么叫蓝色星球吗？因为从太空看，海洋让它显得蔚蓝。大气层像一层薄薄的毯子保护着我们，还让白天不会太热，夜晚不会太冷；地球自转一圈大约是二十四小时，所以才有昼夜交替。'.repeat(3);
for (const [name, opts] of [['PC', { viewport: { width: 1400, height: 860 } }], ['iPhone 13', devices['iPhone 13']]]) {
  const b = await chromium.launch({ executablePath: exe, args });
  const ctx = await b.newContext({ ...opts, serviceWorkers: 'block' });
  await ctx.addInitScript(FAKE);
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.goto('http://localhost:8000/');
  await p.waitForFunction(() => window.__game?.earth, null, { timeout: 120000 });
  const run = (fn, arg) => p.evaluate(async ([src, arg]) => { const m = await import('/js/tts.js'); return await (new Function('m', 'arg', `return (${src})(m, arg)`))(m, arg); }, [fn.toString(), arg]);
  // 1. 分句：每句 ≤ 80 字，逐句排队（同一时刻只有 1 句），全部读完后 onend 恰好触发一次
  const r1 = await run(async (m, text) => {
    await new Promise(r => setTimeout(r, 400));   // 等语音列表就绪
    let ends = 0; window.__tts.speaks.length = 0; window.__tts.maxConcurrent = 0;
    const started = m.speak(text, { onend: () => ends++ });
    await new Promise(r => setTimeout(r, 3000));
    return { started, ends, n: window.__tts.speaks.length, max: Math.max(...window.__tts.speaks.map(s => s.text.length)), conc: window.__tts.maxConcurrent, text: window.__tts.speaks.map(s => s.text).join('') };
  }, LONG);
  ok(r1.started && r1.n > 5, `${name} 长文本应拆成多句排队（实际 ${r1.n} 句）`);
  ok(r1.max <= 80, `${name} 单句不应超过 80 字（最长 ${r1.max}）`);
  ok(r1.conc === 0, `${name} 同一时刻只应有 1 句在读`);
  ok(r1.ends === 1, `${name} 全部读完后 onend 应触发 1 次（实际 ${r1.ends}）`);
  ok(r1.text.replace(/\s/g, '') === LONG.replace(/\s/g, ''), `${name} 分句后不应丢字`);
  // 2. cancel 后延迟再 speak：speak() 返回时还没有调用 synth.speak，且 cancel 早于 speak
  const r2 = await run(async (m) => {
    window.__tts.speaks.length = 0; window.__tts.cancels.length = 0;
    m.speak('第一句话。第二句话。', {}); m.speak('新的一句。', {});
    const immediate = window.__tts.speaks.length;
    await new Promise(r => setTimeout(r, 300));
    return { immediate, texts: window.__tts.speaks.map(s => s.text), cancelBefore: window.__tts.cancels.length > 0 && window.__tts.cancels[0] < window.__tts.speaks[0]?.t };
  });
  ok(r2.immediate === 0, `${name} cancel 后不应在同一帧立即 speak（实际立即调用 ${r2.immediate} 次）`);
  ok(r2.texts.length === 1 && r2.texts[0].includes('新的一句'), `${name} 被打断的旧朗读不应继续（${JSON.stringify(r2.texts)}）`);
  ok(r2.cancelBefore, `${name} cancel 应早于 speak`);
  // 3. 打断时复位：stop() 触发被打断那次的 onend（恰好一次）
  const r3 = await run(async (m) => {
    let ends = 0; m.speak('很长的一句话。还有一句。再来一句。', { onend: () => ends++ });
    await new Promise(r => setTimeout(r, 100)); m.stop(); await new Promise(r => setTimeout(r, 200));
    return ends;
  });
  ok(r3 === 1, `${name} stop() 应让 onend 恰好触发 1 次（实际 ${r3}）`);
  // 4. 卡片朗读按钮：读完后复位
  await p.click('#btn-start'); await p.waitForTimeout(800);
  await p.evaluate(() => window.__game.progress.flag('onboarded', true));
  await p.evaluate(() => window.__game.enterEarth());
  await p.waitForFunction(() => window.__game.earth.controls?.enabled, null, { timeout: 120000 });
  await p.evaluate(() => { const it = [...window.__game.earth.items.values()].find(e => e.item.kind === 'continent')?.item; window.__game.openCard(it); });
  await p.waitForTimeout(500);
  await p.evaluate(() => { window.__tts.mode = 'normal'; window.__tts.speaks.length = 0; });
  await p.evaluate(() => document.querySelector('#card-speak').click());
  ok(await p.evaluate(() => document.querySelector('#card-speak').classList.contains('playing')), `${name} 点击朗读后按钮应为播放中`);
  await p.waitForFunction(() => !document.querySelector('#card-speak').classList.contains('playing'), null, { timeout: 15000 }).catch(() => {});
  ok(await p.evaluate(() => !document.querySelector('#card-speak').classList.contains('playing')), `${name} 卡片朗读结束后按钮应复位`);
  // 5. 看门狗：第一句永不结束（模拟 Chrome 截断），20 秒后强制结束并复位按钮
  if (name === 'PC') {
    await p.evaluate(() => { window.__tts.mode = 'stall'; window.__tts.speaks.length = 0; document.querySelector('#card-speak').click(); });
    await p.waitForTimeout(1000);
    ok(await p.evaluate(() => document.querySelector('#card-speak').classList.contains('playing')), `${name} 卡住时 1 秒内按钮仍为播放中`);
    await p.waitForFunction(() => !document.querySelector('#card-speak').classList.contains('playing'), null, { timeout: 25000 }).catch(() => {});
    ok(await p.evaluate(() => !document.querySelector('#card-speak').classList.contains('playing')), `${name} 看门狗应在 20 秒后复位按钮`);
  }
  // 6. 朗读速度（F16）：三档对应 0.75 / 0.95 / 1.15；试听按钮用当前速度；设置会保存
  await p.evaluate(() => { window.__tts.mode = 'normal'; document.querySelector('#btn-settings').click(); });
  await p.waitForTimeout(400);
  for (const [v, want] of [['slow', 0.75], ['normal', 0.95], ['fast', 1.15]]) {
    await p.evaluate((v) => document.querySelector(`#set-rate button[data-v="${v}"]`).click(), v);
    ok(await p.evaluate((v) => document.querySelector(`#set-rate button[data-v="${v}"]`).classList.contains('on') && window.__game.progress.setting('ttsRate') === v, v), `${name} 选"${v}"后应高亮并保存`);
    ok(await p.evaluate(() => !document.querySelector('#set-rate-test').disabled), `${name} 有语音时试听按钮应可用`);
    await p.evaluate(() => { window.__tts.speaks.length = 0; document.querySelector('#set-rate-test').click(); });
    await p.waitForTimeout(400);
    const r = await p.evaluate(() => window.__tts.speaks.map(s => s.rate));
    ok(r.length >= 1 && r.every(x => x === want), `${name} "${v}"档试听的 rate 应为 ${want}（实际 ${JSON.stringify(r)}）`);
  }
  await p.evaluate(() => document.querySelector('#set-tts button[data-v="off"]').click());
  ok(await p.evaluate(() => document.querySelector('#set-rate-test').disabled), `${name} 朗读关闭时试听按钮应置灰`);
  await p.evaluate(() => document.querySelector('#set-tts button[data-v="on"]').click());
  ok(errs.length === 0, `${name} 控制台错误 ${errs[0]}`);
  await b.close();
}
console.log(bad ? `失败 ${bad} 项` : '朗读稳定性检查通过'); process.exit(bad ? 1 : 0);
