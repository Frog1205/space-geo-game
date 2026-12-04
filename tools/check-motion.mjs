// 减少动态效果检查（F8）：系统偏好 reduce → 自动旋转关闭、转场 ≤120ms、飞行镜头 ≤0.4 秒；设置开关可覆盖系统偏好。先起静态服务器（8000）。
import { chromium, devices } from 'playwright';
import { existsSync } from 'node:fs';
const exe = ['/opt/pw-browsers/chromium', chromium.executablePath()].find(p => existsSync(p));
const args = ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('✗', m); } };
const fadeSec = (p) => p.evaluate(() => parseFloat(getComputedStyle(document.querySelector('#fade')).transitionDuration));
for (const [name, opts] of [['PC', { viewport: { width: 1400, height: 860 } }], ['iPhone 13', devices['iPhone 13']]]) {
  for (const pref of ['reduce', 'no-preference']) {
    const b = await chromium.launch({ executablePath: exe, args });
    const p = await (await b.newContext({ ...opts, serviceWorkers: 'block', reducedMotion: pref })).newPage();
    const errs = []; p.on('pageerror', e => errs.push(String(e)));
    const tag = `${name}/${pref}`;
    await p.goto('http://localhost:8000/'); await p.waitForFunction(() => window.__game?.earth, null, { timeout: 120000 });
    ok(await p.evaluate(() => document.documentElement.classList.contains('reduce-motion')) === (pref === 'reduce'), `${tag} 默认应${pref === 'reduce' ? '跟随系统开启' : '保持正常'}`);
    await p.click('#btn-start'); await p.waitForTimeout(600);
    await p.evaluate(() => window.__game.progress.flag('onboarded', true));
    ok((await fadeSec(p)) <= (pref === 'reduce' ? 0.12 : 0.4) && (pref === 'reduce' || (await fadeSec(p)) > 0.2), `${tag} #fade 过渡时长 ${await fadeSec(p)}s`);
    await p.evaluate(() => window.__game.enterEarth());
    await p.waitForFunction(() => window.__game.earth.controls?.enabled, null, { timeout: 120000 });
    // 自动旋转：把空闲计时拉满再等一帧
    await p.evaluate(() => { const e = window.__game.earth; e.fly = null; e.selected = null; e.idleTimer = 99; });
    await p.waitForTimeout(800);
    const auto = await p.evaluate(() => window.__game.earth.controls.autoRotate);
    ok(auto === (pref !== 'reduce'), `${tag} autoRotate 应为 ${pref !== 'reduce'}（实际 ${auto}）`);
    // 飞行镜头时长
    const dur = await p.evaluate(() => { const e = window.__game.earth; e.flyTo(10, 20, 1.7); return e.fly.dur; });
    ok(pref === 'reduce' ? dur <= 0.4 : dur > 1, `${tag} flyTo 时长 ${dur}`);
    // 设置开关覆盖系统偏好：reduce 的环境选"正常"→ 恢复动画；正常的环境选"减少"→ 关闭
    await p.evaluate(() => document.querySelector('#btn-settings').click()); await p.waitForTimeout(300);
    const flip = pref === 'reduce' ? 'normal' : 'reduce';
    await p.evaluate((v) => document.querySelector(`#set-motion button[data-v="${v}"]`).click(), flip);
    await p.waitForTimeout(200);
    ok(await p.evaluate(() => document.documentElement.classList.contains('reduce-motion')) === (flip === 'reduce'), `${tag} 选"${flip}"后应覆盖系统偏好`);
    ok(await p.evaluate((v) => document.querySelector(`#set-motion button[data-v="${v}"]`).classList.contains('on'), flip), `${tag} 开关应高亮"${flip}"`);
    ok(await p.evaluate(() => window.__game.progress.setting('motion')) === flip, `${tag} 选择应被保存`);
    const dur2 = await p.evaluate(() => { const e = window.__game.earth; e.flyTo(30, 10, 1.7); return e.fly.dur; });
    ok(flip === 'reduce' ? dur2 <= 0.4 : dur2 > 1, `${tag} 切换后 flyTo 时长 ${dur2}`);
    // 关闭后功能仍然可用：飞行结束、可打开卡片
    await p.evaluate(() => document.querySelector('#settings [data-close]').click());
    await p.evaluate(() => { const it = [...window.__game.earth.items.values()].find(e => e.item.kind === 'continent').item; window.__game.openCard(it); });
    ok(await p.evaluate(() => !document.querySelector('#card').classList.contains('hidden')), `${tag} 卡片应能正常打开`);
    ok(errs.length === 0, `${tag} 控制台错误 ${errs[0]}`);
    await b.close();
  }
}
console.log(bad ? `失败 ${bad} 项` : '减少动态效果检查通过'); process.exit(bad ? 1 : 0);
