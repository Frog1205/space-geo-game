// 标题页检查：无存档"开始探索"、有存档"继续探险"+等级、关于入口、小屏不溢出。先起静态服务器（8000）。
import { chromium } from '../tests/lib/pw.mjs';
import { existsSync } from 'node:fs';
const exe = ['/opt/pw-browsers/chromium', chromium.executablePath()].find(p => existsSync(p));
const args = ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('✗', m); } };
const b = await chromium.launch({ executablePath: exe, args });
for (const [w, h] of [[1400, 860], [320, 568], [667, 375]]) {
  const mobile = w < 800;
  for (const saved of [false, true]) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: mobile, isMobile: mobile, serviceWorkers: 'block' });
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e)));
    await p.goto('http://localhost:8000/'); await p.waitForFunction(() => window.__game?.earth, null, { timeout: 120000 });
    if (saved) { await p.evaluate(() => { window.__game.progress.addXP(120, 't'); }); await p.reload(); await p.waitForFunction(() => window.__game?.earth, null, { timeout: 120000 }); }
    const tag = `${w}x${h} ${saved ? '有存档' : '无存档'}`;
    const btn = await p.textContent('#btn-start'), info = await p.textContent('#title-save'), vis = await p.isVisible('#title-save');
    if (saved) ok(btn.includes('继续探险') && vis && /Lv\.\d+/.test(info), `${tag} 应显示继续探险与等级：${btn} / ${info}`);
    else ok(btn.includes('开始探索') && !vis, `${tag} 应显示开始探索：${btn}`);
    const bad2 = await p.$$eval('#title button, #title-save, #title .title-card', es => es.filter(e => e.offsetParent).map(e => e.getBoundingClientRect()).filter(r => r.left < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1 || r.top < -1).length);
    ok(bad2 === 0, `${tag} 标题页元素超出视口`);
    if (!saved) {
      await p.click('#btn-about'); await p.waitForTimeout(200);
      ok(await p.isVisible('#help') && await p.isVisible('#help-about'), `${tag} 关于应打开关于分页`);
      await p.keyboard.press('Escape');
    }
    ok(errs.length === 0, `${tag} 控制台错误 ${errs[0]}`);
    await ctx.close();
  }
}
await b.close();
console.log(bad ? `失败 ${bad} 项` : '标题页检查通过'); process.exit(bad ? 1 : 0);
