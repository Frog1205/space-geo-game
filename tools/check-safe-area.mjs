// 横屏刘海屏安全区：注入 --safe-l/--safe-r = 44px，检查固定界面元素不进入左右 inset 区。先起静态服务器（8000）。
import { chromium } from '../tests/lib/pw.mjs';
import { existsSync } from 'node:fs';
const exe = ['/opt/pw-browsers/chromium', chromium.executablePath()].find(p => existsSync(p));
const args = ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
const INS = 44, SIZES = [[667, 375], [844, 390], [1400, 860]];
const SEL = ['#hud > *', '#layers', '#guide', '#card', '.quest', '#chat', '#onboard', '#qline'];
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('✗', m); } };
for (const [w, h] of SIZES) {
  const mobile = w < 800;
  const b = await chromium.launch({ executablePath: exe, args });
  const ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: mobile, isMobile: mobile, deviceScaleFactor: 1, serviceWorkers: 'block' });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.goto('http://localhost:8000/'); await p.waitForFunction(() => window.__game?.earth, null, { timeout: 120000 }); await p.click('#btn-start');
  await p.waitForFunction(() => document.querySelector('#title').classList.contains('hidden'), null, { timeout: 60000 });
  await p.addStyleTag({ content: `:root{--safe-l:${INS}px;--safe-r:${INS}px}` });
  await p.evaluate(() => window.__game.progress.flag('onboarded', true)); await p.waitForTimeout(600);
  const check = async (label) => {
    const rs = await p.evaluate((sels) => sels.flatMap(sel => [...document.querySelectorAll(sel)].map(e => { const r = e.getBoundingClientRect(), cs = getComputedStyle(e); if (!r.width || !r.height || cs.display === 'none' || cs.visibility === 'hidden' || e.closest('.hidden')) return null; return { sel, l: r.left, r: r.right }; }).filter(Boolean)), SEL);
    for (const r of rs) {
      if (mobile && r.sel === '#chat') continue;   // 手机聊天是全屏抽屉
      ok(r.l >= INS - 1 && r.r <= w - INS + 1, `${w}x${h} [${label}] ${r.sel} 进入安全区 (${Math.round(r.l)}–${Math.round(r.r)})`);
    }
    return rs.length;
  };
  const n0 = await check('基础'); ok(n0 > 0, `${w}x${h} 基础状态没有可检查的元素`);
  await p.evaluate(() => window.__game.openCard({ id: 'beijing', kind: 'city' })).catch(() => {}); await p.waitForTimeout(500); await check('卡片');
  await p.evaluate(() => document.querySelector('#guide-chat')?.click()); await p.waitForTimeout(400); await check('聊天');
  ok(errs.length === 0, `${w}x${h} 页面异常 ${errs[0]}`);
  await b.close();
}
console.log(bad ? `✗ ${bad} 项不达标` : '✓ 安全区检查通过'); process.exit(bad ? 1 : 0);
