// 存档导出 / 导入检查（F7）：导出 → 重置 → 导入后进度一致；恶意 / 损坏文件被拒绝或净化，且不改动现有进度。先起静态服务器（8000）。
import { chromium, devices } from 'playwright';
import { existsSync, readFileSync } from 'node:fs';
const exe = ['/opt/pw-browsers/chromium', chromium.executablePath()].find(p => existsSync(p));
const args = ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('✗', m); } };
for (const [name, opts] of [['PC', { viewport: { width: 1400, height: 860 } }], ['iPhone 13', devices['iPhone 13']]]) {
  const b = await chromium.launch({ executablePath: exe, args });
  const ctx = await b.newContext({ ...opts, serviceWorkers: 'block', acceptDownloads: true });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e)));
  const boot = async () => { await p.goto('http://localhost:8000/'); await p.waitForFunction(() => window.__game?.earth, null, { timeout: 120000 }); await p.click('#btn-start'); await p.waitForTimeout(600); await p.evaluate(() => window.__game.progress.flag('onboarded', true)); };
  await boot();
  await p.evaluate(() => { const g = window.__game.progress; g.discover('cont-AS', 'continent'); g.discover('land-0', 'landform'); g.setting('age', 'senior'); g.miss('land-3', '阿尔卑斯山脉'); });
  const before = await p.evaluate(() => { const s = window.__game.progress.state; return { xp: s.xp, found: Object.keys(s.found).sort().join(), age: s.settings.age, badges: Object.keys(s.badges).sort().join() }; });
  const openSettings = async () => { await p.evaluate(() => document.querySelector('#btn-settings').click()); await p.waitForTimeout(300); };
  await openSettings();
  // 1. 导出
  const [dl] = await Promise.all([p.waitForEvent('download'), p.evaluate(() => document.querySelector('#set-export').click())]);
  ok(/^xingtu-save-\d{4}-\d{2}-\d{2}\.json$/.test(dl.suggestedFilename()), `${name} 导出文件名应为 xingtu-save-日期.json（${dl.suggestedFilename()}）`);
  const path = await dl.path(); const text = readFileSync(path, 'utf8'); const j = JSON.parse(text);
  ok(j.app === 'xingtu' && j.version === 1 && j.progress.xp === before.xp && !('daily' in j.progress), `${name} 导出内容应包含 app / version / xp，且不含 daily`);
  // 2. 重置后导入
  await p.evaluate(() => window.__game.progress.reset());
  ok(await p.evaluate(() => window.__game.progress.state.xp === 0), `${name} 重置后 XP 应为 0`);
  await p.setInputFiles('#set-file', path);
  await p.waitForFunction(() => !document.querySelector('#set-confirm').classList.contains('hidden'), null, { timeout: 5000 }).catch(() => {});
  const msg = await p.textContent('#set-confirm-msg');
  ok(msg.includes('覆盖') && msg.includes(`${before.xp} XP`), `${name} 导入前应显示覆盖摘要：${msg.slice(0, 80)}`);
  ok((await p.textContent('#set-confirm-ok')) === '确认导入', `${name} 确认按钮应为"确认导入"`);
  ok(await p.evaluate(() => window.__game.progress.state.xp === 0), `${name} 二次确认前不应改动进度`);
  await Promise.all([p.waitForNavigation({ timeout: 20000 }).catch(() => {}), p.evaluate(() => document.querySelector('#set-confirm-ok').click())]);
  await p.waitForFunction(() => window.__game?.earth, null, { timeout: 120000 });
  const after = await p.evaluate(() => { const s = window.__game.progress.state; return { xp: s.xp, found: Object.keys(s.found).sort().join(), age: s.settings.age, badges: Object.keys(s.badges).sort().join() }; });
  ok(JSON.stringify(after) === JSON.stringify(before), `${name} 导入后进度应一致 ${JSON.stringify(before)} vs ${JSON.stringify(after)}`);
  // 3. 坏文件：超大 / 非 JSON / 缺少 app —— 提示明确、进度不变
  await boot(); await openSettings();
  const xp0 = await p.evaluate(() => window.__game.progress.state.xp);
  for (const [label, buf, expect] of [['超大文件', Buffer.alloc(1.5 * 1024 * 1024, 'x'), '太大'], ['非 JSON', Buffer.from('hello world'), '不是有效'], ['缺少 app 字段', Buffer.from(JSON.stringify({ progress: { xp: 99999 } })), '不是星图旅人']]) {
    await p.setInputFiles('#set-file', { name: 'bad.json', mimeType: 'application/json', buffer: buf });
    await p.waitForFunction((e) => document.querySelector('#set-save-msg').textContent.includes(e), expect, { timeout: 5000 }).catch(() => {});
    ok((await p.textContent('#set-save-msg')).includes(expect), `${name} ${label}应提示"${expect}"（${await p.textContent('#set-save-msg')}）`);
    ok(await p.evaluate(() => document.querySelector('#set-confirm').classList.contains('hidden')), `${name} ${label}不应出现确认框`);
    ok(await p.evaluate((x) => window.__game.progress.state.xp === x, xp0), `${name} ${label}不应改动进度`);
  }
  // 4. 净化：__proto__ / 恶意键 / 脚本字符串 / 越界数值（直接调用校验函数）
  const evil = JSON.stringify({ app: 'xingtu', version: 1, progress: JSON.parse('{"xp":1e99,"found":{"__proto__":123,"cont-AS":1700000000000,"<script>":1,"land-0":"x"},"weak":{"land-3":{"name":"<script>alert(1)</script>阿尔卑斯","n":99999,"t":1}},"badges":{"nope":1,"continents":5},"settings":{"age":"hacker","depth":"short","__proto__":{"x":1}},"quests":{"city-1":{"step":99,"done":1},"../x":{"step":1}},"__proto__":{"polluted":1},"constructor":{"prototype":{"polluted":1}},"streak":{"n":-5,"last":"<b>","best":3}}') });
  const r = await p.evaluate(async (s) => { const m = await import('/js/save.js'); const r = m.sanitizeSave(s); return { ok: r.ok, state: r.state, polluted: ({}).polluted, protoKeys: r.state ? Object.keys(r.state).filter(k => k === '__proto__' || k === 'constructor') : [] }; }, evil);
  ok(r.ok && r.polluted === undefined, `${name} 恶意存档不应污染原型`);
  ok(r.state.xp === 1e7, `${name} 越界 XP 应被限制（${r.state.xp}）`);
  ok(Object.keys(r.state.found).join() === 'cont-AS', `${name} found 只应保留合法项（${Object.keys(r.state.found)}）`);
  ok(!/[<>]/.test(r.state.weak['land-3'].name) && r.state.weak['land-3'].n === 999, `${name} 字符串应去掉尖括号、数值应限幅`);
  ok(Object.keys(r.state.badges).join() === 'continents', `${name} 未知徽章应被丢弃`);
  ok(r.state.settings.age === undefined && r.state.settings.depth === 'short', `${name} 非法设置值应被丢弃`);
  ok(r.state.quests['city-1'].step === 3 && !('../x' in r.state.quests), `${name} 任务步数应限幅、非法键丢弃`);
  ok(r.state.streak.n === 0 && r.state.streak.last === '' && r.state.streak.best === 3, `${name} 连续天数应净化`);
  ok(r.protoKeys.length === 0, `${name} 结果里不应有 __proto__ / constructor 键`);
  ok(errs.length === 0, `${name} 控制台错误 ${errs[0]}`);
  await b.close();
}
console.log(bad ? `失败 ${bad} 项` : '存档导出导入检查通过'); process.exit(bad ? 1 : 0);
