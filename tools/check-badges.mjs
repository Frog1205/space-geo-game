// 徽章检查（F15）：用构造的存档逐个验证新徽章的获得条件（含边界）、补发只发一次；再用浏览器确认图鉴徽章页显示正常。先起静态服务器（8000）。
import { chromium, devices } from '../tests/lib/pw.mjs';
import { existsSync } from 'node:fs';
import { progress, BADGES } from '../js/progress.js';
import { MOON } from '../data/moon.js';
import { MARS } from '../data/mars.js';
import { GALAXY } from '../data/galaxy.js';
import { ROUTES } from '../data/routes.js';
import { XP } from '../data/world.js';
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('✗', m); } };
ok(BADGES.length === 15 && new Set(BADGES.map(b => b.id)).size === 15, `应有 15 枚互不相同的徽章（实际 ${BADGES.length}）`);
const got = []; progress.onChange(e => { if (e.type === 'badge') got.push(e.badge.id); });
const fresh = (over = {}) => { got.length = 0; progress.importState({ xp: 0, found: {}, badges: {}, settings: {}, streak: { n: 0, last: '', best: 0 }, ...over }); };
const foundOf = (list) => Object.fromEntries(list.map(x => [x.id, 1]));
// 新徽章：N-1 不发、N 发
for (const [id, list] of [['moonAll', MOON], ['marsAll', MARS], ['galaxyAll', GALAXY]]) {
  fresh({ found: foundOf(list.slice(1)) }); progress.checkBadges();
  ok(!got.includes(id), `${id}：只差 1 个时不应发`);
  fresh({ found: foundOf(list) }); progress.checkBadges();
  ok(got.includes(id), `${id}：全部发现应发`);
}
const rf = (n) => Object.fromEntries(ROUTES.slice(0, n).map(r => ['route-' + r.id, true]));
fresh(rf(2)); progress.checkBadges(); ok(!got.includes('routes3'), 'routes3：完成 2 条不应发');
fresh(rf(3)); progress.checkBadges(); ok(got.includes('routes3'), 'routes3：完成 3 条应发');
fresh({ streak: { n: 6, last: '2026-12-01', best: 6 } }); progress.checkBadges(); ok(!got.includes('streak7'), 'streak7：连续 6 天不应发');
fresh({ streak: { n: 7, last: '2026-12-01', best: 7 } }); progress.checkBadges(); ok(got.includes('streak7'), 'streak7：连续 7 天应发');
fresh({ streak: { n: 1, last: '2026-12-02', best: 9 } }); progress.checkBadges(); ok(got.includes('streak7'), 'streak7：最长 9 天（当前已中断）也应发');
// 老徽章不受影响
fresh({ found: Object.fromEntries(['AS', 'EU', 'AF', 'NA', 'SA', 'OC', 'AN'].map(k => ['cont-' + k, 1])) }); progress.checkBadges();
ok(got.includes('continents') && !got.includes('moonAll'), '七大洲徽章仍应正常发放');
// 老玩家补发：条件都满足、徽章为空 → 一次补发，XP 只加一次，再检查不重复
fresh({ found: { ...foundOf(MOON), ...foundOf(MARS), ...foundOf(GALAXY) }, ...rf(3), streak: { n: 7, last: '2026-12-01', best: 7 } });
progress.checkBadges();
const first = [...got].sort();
ok(['moonAll', 'marsAll', 'galaxyAll', 'routes3', 'streak7'].every(id => first.includes(id)), `补发应包含 5 枚新徽章（实际 ${first}）`);
const xp1 = progress.state.xp; progress.checkBadges();
ok(got.length === first.length && progress.state.xp === xp1, '再次检查不应重复发放 / 加 XP');
ok(xp1 >= first.length * XP.badge, `每枚徽章应加 ${XP.badge} XP（${first.length} 枚共 ${xp1}）`);
// 浏览器：图鉴徽章页显示 15 枚，控制台无报错
const exe = ['/opt/pw-browsers/chromium', chromium.executablePath()].find(p => existsSync(p));
const args = ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
for (const [name, opts] of [['PC', { viewport: { width: 1400, height: 860 } }], ['iPhone 13', devices['iPhone 13']]]) {
  const b = await chromium.launch({ executablePath: exe, args });
  const p = await (await b.newContext({ ...opts, serviceWorkers: 'block' })).newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.goto('http://localhost:8000/'); await p.waitForFunction(() => window.__game?.earth, null, { timeout: 120000 });
  await p.click('#btn-start'); await p.waitForTimeout(600);
  await p.evaluate(() => window.__game.progress.flag('onboarded', true));
  await p.evaluate(() => document.querySelector('#btn-passport').click()); await p.waitForTimeout(400);
  const n = await p.evaluate(() => document.querySelectorAll('#pp-grid .badge').length);
  ok(n === 15, `${name} 图鉴徽章页应显示 15 枚（${n}）`);
  ok((await p.textContent('#pp-summary')).includes('/15'), `${name} 图鉴摘要应显示 x/15`);
  ok(errs.length === 0, `${name} 控制台错误 ${errs[0]}`);
  await b.close();
}
console.log(bad ? `失败 ${bad} 项` : '徽章检查通过'); process.exit(bad ? 1 : 0);
