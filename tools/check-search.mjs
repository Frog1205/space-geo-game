// 搜索地点检查（F12）。先起静态服务器（8000）。
import { chromium, devices } from '../tests/lib/pw.mjs';
import { existsSync } from 'node:fs';
import { LANDFORMS } from '../data/landforms.js';
import { LANDFORM_EN } from '../data/landform-en.js';
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('✗', m); } };
for (const l of LANDFORMS) ok(!!LANDFORM_EN[l.id], `地貌 ${l.id} ${l.name} 缺少英文名`);
const exe = ['/opt/pw-browsers/chromium', chromium.executablePath()].find(p => existsSync(p));
const args = ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
for (const [name, opts] of [['PC', { viewport: { width: 1400, height: 860 } }], ['iPhone 13', devices['iPhone 13']]]) {
  const b = await chromium.launch({ executablePath: exe, args });
  const p = await (await b.newContext({ ...opts, serviceWorkers: 'block' })).newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.goto('http://localhost:8000/'); await p.waitForFunction(() => window.__game?.earth, null, { timeout: 120000 });
  await p.click('#btn-start'); await p.waitForTimeout(600);
  await p.evaluate(() => window.__game.progress.flag('onboarded', true));
  const modalOpen = () => p.evaluate(() => !document.querySelector('#search').classList.contains('hidden'));
  // 非地球场景：提示先进入地球
  await p.evaluate(() => document.querySelector('#btn-search').click()); await p.waitForTimeout(2500);
  ok(!(await modalOpen()), `${name} 枢纽里不应打开搜索`);
  ok((await p.textContent('#toasts')).includes('先进入地球'), `${name} 枢纽里应提示先进入地球`);
  ok(!!(await p.getAttribute('#btn-search', 'aria-label')), `${name} 搜索按钮应有 aria-label`);
  await p.evaluate(() => window.__game.enterEarth());
  await p.waitForFunction(() => window.__game.earth.controls?.enabled, null, { timeout: 120000 });
  const search = async (q) => { await p.fill('#search-q', q); await p.waitForTimeout(150); return p.textContent('#search-results'); };
  await p.evaluate(() => document.querySelector('#btn-search').click()); await p.waitForTimeout(400);
  ok(await modalOpen(), `${name} 地球里应能打开搜索`);
  ok(await p.evaluate(() => document.activeElement?.id === 'search-q'), `${name} 打开后焦点应在输入框`);
  ok((await search('珠')).includes('珠穆朗玛峰'), `${name} 搜"珠"应出现珠穆朗玛峰`);
  ok((await search('everest')).includes('珠穆朗玛峰'), `${name} 搜 everest（大小写不敏感）应出现珠穆朗玛峰`);
  ok((await search('Tokyo')).includes('东京'), `${name} 搜 Tokyo 应出现东京`);
  ok((await search('不存在的词xyz')).includes('没有找到'), `${name} 搜不到时应提示没有找到`);
  const many = await search('山'); const n = await p.evaluate(() => document.querySelectorAll('#search-results .sr').length);
  ok(n >= 2 && n <= 8, `${name} 搜"山"应有 2–8 条结果（${n}）`);
  // 键盘：Down 进入列表、再 Down 到第二项、Up 回到第一项 / 输入框；Esc 关闭
  await p.focus('#search-q'); await p.keyboard.press('ArrowDown');
  const idx = () => p.evaluate(() => [...document.querySelectorAll('#search-results .sr')].indexOf(document.activeElement));
  ok((await idx()) === 0, `${name} Down 应聚焦第一条`);
  await p.keyboard.press('ArrowDown'); ok((await idx()) === 1, `${name} 再 Down 应聚焦第二条`);
  await p.keyboard.press('ArrowUp'); await p.keyboard.press('ArrowUp');
  ok(await p.evaluate(() => document.activeElement?.id === 'search-q'), `${name} Up 回到输入框`);
  await p.keyboard.press('Escape'); await p.waitForTimeout(200);
  ok(!(await modalOpen()), `${name} Esc 应关闭搜索`);
  // 选择：未发现 → 飞过去并高亮，XP 不变、不出卡片
  const xp0 = await p.evaluate(() => window.__game.progress.state.xp);
  await p.evaluate(() => document.querySelector('#btn-search').click()); await p.waitForTimeout(300);
  await p.fill('#search-q', '珠穆'); await p.keyboard.press('Enter');
  await p.waitForFunction(() => !window.__game.earth.fly, null, { timeout: 20000 }).catch(() => {});
  await p.waitForTimeout(300);
  const info = await p.evaluate(async () => { const m = await import('/js/earth.js'); const e = window.__game.earth, it = e.items.get('land-0').item; return { ang: m.lonLatToVec(it.lon, it.lat).normalize().angleTo(e.camera.position.clone().normalize()), selected: e.selected?.item?.id || e.selected?.id || null, card: !document.querySelector('#card').classList.contains('hidden'), xp: window.__game.progress.state.xp, found: window.__game.progress.isFound('land-0') }; });
  ok(info.ang < 0.08, `${name} 相机应朝向珠峰（夹角 ${info.ang.toFixed(3)} rad）`);
  ok(!info.card && !info.found && info.xp === xp0, `${name} 未发现时不应自动发现 / 给 XP / 开卡片`);
  ok(!(await modalOpen()), `${name} 选择后应关闭搜索`);
  // 已发现 → 直接开卡片
  await p.evaluate(() => window.__game.progress.discover('land-0', 'landform'));
  await p.evaluate(() => document.querySelector('#btn-search').click()); await p.waitForTimeout(300);
  await p.fill('#search-q', 'Mount Everest'); await p.evaluate(() => document.querySelector('#search-results .sr').click()); await p.waitForTimeout(500);
  ok(await p.evaluate(() => !document.querySelector('#card').classList.contains('hidden') && document.querySelector('#card-title').textContent.includes('珠穆朗玛')), `${name} 已发现的地点应直接打开卡片`);
  ok(errs.length === 0, `${name} 控制台错误 ${errs[0]}`);
  await b.close();
}
console.log(bad ? `失败 ${bad} 项` : '搜索地点检查通过'); process.exit(bad ? 1 : 0);
