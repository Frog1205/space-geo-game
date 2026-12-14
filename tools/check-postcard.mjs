// 明信片回归检查：打开 / 非空白 / 视口内 / 关闭 / 保存下载 / 分享按钮 / iOS 长按提示。先起静态服务器（8000）。
import { chromium, devices } from '../tests/lib/pw.mjs';
import { existsSync } from 'node:fs';
const exe = ['/opt/pw-browsers/chromium', chromium.executablePath()].find(p => existsSync(p));
const args = ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('✗', m); } };
const b = await chromium.launch({ executablePath: exe, args });
const IOS_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.0 Mobile/15E148 Safari/604.1';
// 场景：stub = 无 / 'share'（有 canShare+share） / 'ios'（iOS UA，无 canShare）
const cases = [
  ['PC', { viewport: { width: 1400, height: 860 } }, 'none'],
  ['iPhone 13', devices['iPhone 13'], 'share'],
  ['iPhone 13 无 canShare', devices['iPhone 13'], 'none'],
  ['iOS UA 无 canShare', { ...devices['iPhone 13'], userAgent: IOS_UA }, 'none'],
  ['PC 有 canShare', { viewport: { width: 1400, height: 860 } }, 'share'],
];
for (const [name, opts, stub] of cases) {
  const ctx = await b.newContext({ ...opts, serviceWorkers: 'block', acceptDownloads: true });
  await ctx.addInitScript((stub) => {
    window.__shared = [];
    if (stub === 'share') {
      navigator.canShare = (d) => !!(d && d.files && d.files.length);
      navigator.share = async (d) => { window.__shared.push(d.files.map(f => f.type)); };
    } else { try { Object.defineProperty(navigator, 'canShare', { value: undefined, configurable: true }); } catch {} }
  }, stub);
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.goto('http://localhost:8000/'); await p.waitForFunction(() => window.__game?.earth, null, { timeout: 120000 });
  await p.click('#btn-start'); await p.waitForTimeout(600);
  await p.evaluate(() => window.__game.progress.flag('onboarded', true));
  // 探索至少 1 处：用进度接口直接记录一个发现
  await p.evaluate(() => { const g = window.__game.progress; if (!Object.keys(g.state.found).length) g.state.found['city-paris'] = Date.now(); });
  await p.click('#btn-passport'); await p.waitForTimeout(300);
  await p.click('#btn-postcard'); await p.waitForFunction(() => !document.querySelector('#postcard').classList.contains('hidden') && document.querySelector('#pc-img').complete && document.querySelector('#pc-img').naturalWidth > 0, null, { timeout: 10000 });
  const vp = p.viewportSize();
  const box = await p.$eval('.modal-box', () => { const r = document.querySelector('#postcard .modal-box').getBoundingClientRect(); return { t: r.top, b: r.bottom, l: r.left, r: r.right }; });
  ok(box.t >= -0.5 && box.l >= -0.5 && box.b <= vp.height + 0.5 && box.r <= vp.width + 0.5, `${name} 面板未完整在视口内 ${JSON.stringify(box)}`);
  const cb = await p.$eval('#postcard .card-close', e => { const r = e.getBoundingClientRect(); const h = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return { w: r.width, h: r.height, hit: h === e || e.contains(h) }; });
  ok(cb.hit, `${name} 关闭按钮被遮挡`); 
  // 画布非空白：把预览图绘到 canvas 统计像素方差
  const info = await p.evaluate(async () => {
    const img = document.querySelector('#pc-img'); const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
    const x = c.getContext('2d'); x.drawImage(img, 0, 0); const d = x.getImageData(0, 0, c.width, c.height).data; let s = 0, s2 = 0, n = 0;
    for (let i = 0; i < d.length; i += 40) { const v = d[i] + d[i + 1] + d[i + 2]; s += v; s2 += v * v; n++; }
    return { w: c.width, h: c.height, variance: s2 / n - (s / n) ** 2 };
  });
  ok(info.variance > 500, `${name} 明信片疑似空白（方差 ${info.variance.toFixed(0)}）`);
  // 保存
  const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 5000 }), p.click('#pc-save')]);
  ok(/^xingtu-postcard-\d{4}-\d\d-\d\d\.png$/.test(dl.suggestedFilename()), `${name} 文件名 ${dl.suggestedFilename()}`);
  const path = await dl.path(); const { readFileSync } = await import('node:fs'); const buf = readFileSync(path);
  ok(buf.readUInt32BE(16) === info.w && buf.readUInt32BE(20) === info.h, `${name} PNG 尺寸 ${buf.readUInt32BE(16)}x${buf.readUInt32BE(20)} 与画布 ${info.w}x${info.h} 不一致`);
  // 分享按钮
  const shareVisible = await p.$eval('#pc-share', e => !e.classList.contains('hidden'));
  ok(shareVisible === (stub === 'share'), `${name} 分享按钮可见性 ${shareVisible}`);
  if (stub === 'share') { await p.click('#pc-share'); await p.waitForTimeout(200); const sh = await p.evaluate(() => window.__shared); ok(sh.length === 1 && sh[0].length === 1 && sh[0][0] === 'image/png', `${name} share 调用 ${JSON.stringify(sh)}`); }
  // 长按提示：每个场景可见的"长按"提示 ≤ 1 条；PC 为 0 条；iOS 无文件分享用"添加到照片"文案；其他触屏用简短文案
  const holds = await p.$$eval('#postcard p', es => es.filter(e => !e.classList.contains('hidden') && e.offsetParent !== null && /长按/.test(e.innerText)).map(e => e.innerText));
  ok(holds.length <= 1, `${name} 长按提示 ${holds.length} 条：${holds.join('|')}`);
  const isPC = name.startsWith('PC'), isIosNoShare = /^iPhone 13 无|^iOS/.test(name);
  if (isPC) ok(holds.length === 0, `${name} PC 不应显示长按提示：${holds}`);
  else ok(holds.length === 1 && (isIosNoShare ? /添加到照片/.test(holds[0]) : /长按图片可保存/.test(holds[0])), `${name} 长按提示文案 ${holds}`);
  // 虚构 / 国界：明信片只含称号等级，页面文字不应含"国界"
  const txt = await p.$eval('#postcard', e => e.innerText); ok(!/国界/.test(txt), `${name} 出现"国界"`);
  // Esc 关闭，再打开后点关闭按钮
  await p.keyboard.press('Escape'); await p.waitForTimeout(200);
  ok(await p.$eval('#postcard', e => e.classList.contains('hidden')), `${name} Esc 未关闭`);
  if (!await p.$eval('#postcard', e => e.classList.contains('hidden'))) {} else {
    await p.click('#btn-postcard'); await p.waitForTimeout(400); await p.click('#postcard .card-close'); await p.waitForTimeout(200);
    ok(await p.$eval('#postcard', e => e.classList.contains('hidden')), `${name} 关闭按钮未关闭`);
  }
  ok(errs.length === 0, `${name} 控制台错误 ${errs[0]}`);
  await ctx.close();
}
await b.close();
console.log(bad ? `失败 ${bad} 项` : '明信片检查通过'); process.exit(bad ? 1 : 0);
