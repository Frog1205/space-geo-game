// 小星对话体验检查：思考动画 / 停止 / 重试 / 刷新后保留历史 / 重置清除。先起静态服务器（8000）。
import { chromium, devices, launchBrowser } from '../tests/lib/browser.mjs';
import { existsSync } from 'node:fs';
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('✗', m); } };
async function enter(p) {
  await p.goto('http://localhost:8000/'); await p.waitForFunction(() => window.__game?.earth, null, { timeout: 120000 }); await p.click('#btn-start');
  await p.waitForFunction(() => window.__game?.earth && document.querySelector('#title').classList.contains('hidden'), null, { timeout: 60000 }); await p.waitForTimeout(600);
  await p.evaluate(() => window.__game.progress.flag('onboarded', true));
}
for (const [name, opts] of [['PC', { viewport: { width: 1400, height: 860 } }], ['iPhone 13', devices['iPhone 13']]]) {
  const b = await launchBrowser(); const ctx = await b.newContext({ ...opts, serviceWorkers: 'block' }); const p = await ctx.newPage();   // 屏蔽 SW：否则缓存里的知识库让"失败重试"场景无法复现
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await enter(p);
  const openChat = async () => { await p.evaluate(() => document.querySelector('#guide-chat').click()); await p.waitForTimeout(300); };
  // 1. 正常回答（静态服务器 POST 501 → 离线）
  await openChat();
  await p.click('.chat-presets .qchip'); 
  await p.waitForSelector('.chat-log .msg.bot .src', { timeout: 15000 });
  ok(!!(await p.$('.chat-log .msg.bot .tts-btn')), `${name} 回答后应有朗读按钮`);
  // 2. 刷新后保留
  await p.reload(); await enter(p);
  await p.route('**/data/knowledge.json', r => r.abort());   // 打开面板会预取知识库（Q21），所以要在打开前就让它失败，才能测到第 4 步的失败路径
  await openChat();
  ok((await p.$$('.chat-log .msg.user')).length === 1, `${name} 刷新后应保留 1 条历史`);
  // 3. 停止：服务端挂起
  await p.route('**/api/xiaoxing/chat', () => { /* 永不响应 */ });
  await p.fill('.chat-form input', '珠峰有多高？'); await p.click('.chat-form button');
  await p.waitForSelector('.dots', { timeout: 3000 });
  ok((await p.textContent('.chat-form button')) === '停止', `${name} 回答中按钮应变为停止`);
  await p.click('.chat-form button'); await p.waitForTimeout(400);
  ok((await p.textContent('.chat-log')).includes('已停止'), `${name} 停止后应显示已停止`);
  ok((await p.textContent('.chat-form button')) === '发送', `${name} 停止后按钮应恢复`);
  ok((await p.$$('.chat-log .msg.user')).length === 2, `${name} 停止后问题仍保留在对话中`);
  await p.unroute('**/api/xiaoxing/chat');
  // 4. 失败 + 重试：POST 与知识库都失败
  await p.route('**/api/xiaoxing/chat', r => r.abort());
  await p.fill('.chat-form input', '南极洲有人住吗？'); await p.click('.chat-form button');
  await p.waitForSelector('.retry-btn', { timeout: 8000 });
  await p.unroute('**/data/knowledge.json'); await p.unroute('**/api/xiaoxing/chat');
  await p.evaluate(() => document.querySelector('.retry-btn').click());
  await p.waitForFunction(() => document.querySelectorAll('.chat-log .msg.bot .src').length >= 2, null, { timeout: 15000 }).catch(() => {});
  ok(!(await p.$('.retry-btn')), `${name} 重试成功后重试按钮应消失`);
  // 5. 保存上限与重置清除
  const n = await p.evaluate(() => JSON.parse(localStorage.getItem('xingtu-chat-v1') || '[]').length);
  ok(n >= 2 && n <= 10, `${name} 已保存问答数异常：${n}`);
  await p.evaluate(() => window.__game.progress.reset());
  ok(await p.evaluate(() => localStorage.getItem('xingtu-chat-v1') === null), `${name} 重置进度后应清除对话历史`);
  // 6. 知识来源可点击（F6）：地点来源 → 进入地球并打开对应知识卡；知识点来源 → 弹出知识点；旧存档的纯文字来源 → 灰色不可点
  await p.evaluate(() => { document.querySelector('#chat .chat-log').innerHTML = ''; });
  await p.reload(); await enter(p);
  await p.evaluate(() => document.querySelector('#guide-chat').click()); await p.waitForTimeout(300);
  await p.fill('.chat-form input', '珠峰有多高？'); await p.click('.chat-form button');
  await p.waitForSelector('.src-chip[data-ent="land-0"]', { timeout: 20000 });
  ok(await p.evaluate(() => { const c = document.querySelector('.src-chip[data-ent="land-0"]'); return c.tagName === 'BUTTON'; }), `${name} 来源应是可聚焦的按钮`);
  await p.focus('.src-chip[data-ent="land-0"]'); await p.keyboard.press('Enter');
  await p.waitForFunction(() => window.__game && !document.querySelector('#card').classList.contains('hidden') && document.querySelector('#card-title')?.textContent.includes('珠穆朗玛'), null, { timeout: 90000 }).catch(() => {});
  ok(await p.evaluate(() => document.querySelector('#card-title')?.textContent.includes('珠穆朗玛') && !document.querySelector('#card').classList.contains('hidden')), `${name} 点击来源应打开「珠穆朗玛峰」知识卡`);
  if (name === 'iPhone 13') ok(await p.evaluate(() => document.querySelector('#chat').classList.contains('hidden')), `${name} 手机上点击来源后应收起聊天抽屉`);
  await p.evaluate(() => window.__game.progress.flag('onboarded', true));
  await p.evaluate(() => { document.querySelector('#chat').classList.remove('hidden'); });
  await p.fill('.chat-form input', '为什么会有四季？'); await p.click('.chat-form button');
  await p.waitForSelector('.src-chip[data-ent^="gen-"]', { timeout: 20000 }).catch(() => {});
  if (await p.$('.src-chip[data-ent^="gen-"]')) {
    await p.evaluate(() => document.querySelector('.src-chip[data-ent^="gen-"]').click()); await p.waitForTimeout(800);
    ok(await p.evaluate(() => !document.querySelector('#know').classList.contains('hidden') && document.querySelector('#know-body').textContent.length > 20), `${name} 点击知识点来源应弹出知识点`);
    ok(await p.evaluate(() => !document.querySelector('#know-body').innerHTML.includes('<script')), `${name} 知识点内容应转义`);
  } else ok(false, `${name} 「为什么会有四季」应出现通用知识点来源`);
  // Q95："不知道"时推荐的地点是可点击按钮（点击后走与来源标签相同的跳转）；库里找不到该名称时不出现按钮
  await p.keyboard.press('Escape'); await p.waitForTimeout(300); await p.evaluate(() => { document.querySelector('#know')?.classList.add('hidden'); document.querySelector('#chat').classList.remove('hidden'); });
  await p.fill('.chat-form input', '月球上有外星人吗？'); await p.click('.chat-form button');
  await p.waitForFunction(() => document.querySelectorAll('.chat-log .msg.bot').length >= 3 && !document.querySelector('.chat-log .dots'), null, { timeout: 20000 });
  const tip = await p.evaluate(() => { const m = [...document.querySelectorAll('.chat-log .msg.bot')].at(-1); const c = m.querySelector('.src-chip[data-ent]'); return { has: !!c, tag: c?.tagName, ent: c?.dataset.ent, txt: c?.textContent, body: m.textContent.slice(0, 40) }; });
  ok(tip.has && tip.tag === 'BUTTON' && tip.txt === '月球', `${name} 兜底话术里的推荐地点应是按钮：${JSON.stringify(tip)}`);
  if (tip.has) {
    await p.evaluate(() => [...document.querySelectorAll('.chat-log .msg.bot')].at(-1).querySelector('.src-chip[data-ent]').click());
    await p.waitForFunction(() => !document.querySelector('#btn-home').classList.contains('hidden') || !document.querySelector('#card').classList.contains('hidden'), null, { timeout: 30000 }).catch(() => {});
    ok(await p.evaluate(() => !document.querySelector('#btn-home').classList.contains('hidden') || !document.querySelector('#card').classList.contains('hidden')), `${name} 点击推荐地点后应进入该星球或打开卡片`);
    await p.evaluate(() => document.querySelector('#btn-home')?.click()); await p.waitForTimeout(800);
    await p.evaluate(() => { document.querySelector('#chat').classList.remove('hidden'); });
  }
  await p.evaluate(() => localStorage.setItem('xingtu-chat-v1', JSON.stringify([{ q: '旧问题', body: '旧回答', labels: ['某地 · 旧主题'], provider: 'offline' }])));
  await p.reload(); await enter(p);
  await p.evaluate(() => document.querySelector('#guide-chat').click()); await p.waitForTimeout(400);
  ok(await p.evaluate(() => { const c = document.querySelector('.src-chip.off'); return !!c && c.tagName === 'SPAN'; }), `${name} 旧存档的纯文字来源应显示为灰色不可点击标签`);
  // 7. 地点卡片"💬 问小星"（F9）：城市 / 地貌 / 月球地标各点一次，聊天里出现该地点的回答并带知识来源；湖泊卡片不显示按钮
  await p.evaluate(() => localStorage.removeItem('xingtu-chat-v1'));
  await p.reload(); await enter(p);
  await p.evaluate(() => window.__game.loadPlanets());   // 星球场景按需加载（Q7）
  await p.evaluate(() => window.__game.enterEarth());
  await p.waitForFunction(() => window.__game.earth.controls?.enabled, null, { timeout: 120000 });
  await p.evaluate(() => { const c = document.querySelector('#chat'); c.classList.add('hidden'); });
  const picks = [
    ['城市', () => [...window.__game.earth.items.values()].find(e => e.item.kind === 'city').item],
    ['地貌', () => [...window.__game.earth.items.values()].find(e => e.item.kind === 'landform').item],
    ['月球', () => ({ ...window.__game.moon.data[0], kind: 'moon', icon: '🌙' })],
  ];
  for (const [label, pick] of picks) {
    await p.evaluate(() => { document.querySelector('#chat .chat-log').innerHTML = ''; });
    const nm = await p.evaluate((src) => { const it = (new Function(`return (${src})()`))(); window.__game.openCard(it); return it.name; }, pick.toString());
    ok(await p.evaluate(() => !document.querySelector('#card-ask').classList.contains('hidden')), `${name} ${label}卡片应有"问小星"按钮`);
    await p.evaluate(() => document.querySelector('#card-ask').click());
    await p.waitForSelector('.chat-log .msg.bot .src-chip', { timeout: 20000 }).catch(() => {});
    const userMsg = await p.evaluate(() => [...document.querySelectorAll('.chat-log .msg.user')].pop()?.textContent || '');
    ok(userMsg.includes(nm), `${name} ${label}：自动发送的问题应包含地点名（${userMsg}）`);
    ok(await p.evaluate(() => !!document.querySelector('.chat-log .msg.bot .src-chip')), `${name} ${label}：回答应带知识来源`);
    ok(await p.evaluate(() => document.querySelector('#card').classList.contains('hidden')), `${name} ${label}：点击后应关闭卡片`);
    await p.waitForFunction(() => document.querySelector('.chat-form button')?.textContent === '发送', null, { timeout: 15000 }).catch(() => {});
  }
  await p.evaluate(() => window.__game.openCard({ id: 'lake', kind: 'lake', name: '内陆湖泊' }));
  ok(await p.evaluate(() => document.querySelector('#card-ask').classList.contains('hidden')), `${name} 湖泊卡片不应显示"问小星"`);
  // 8. 清空对话记录（F17）：空对话时按钮置灰；取消保留；确认后屏幕 / 本机存档 / 记忆都清掉并重新打招呼
  await p.evaluate(() => localStorage.removeItem('xingtu-chat-v1'));
  await p.reload(); await enter(p);
  await p.evaluate(() => document.querySelector('#guide-chat').click()); await p.waitForTimeout(400);
  ok(await p.evaluate(() => document.querySelector('[data-chat-clear]').disabled), `${name} 空对话时"清空"应置灰`);
  ok(!!(await p.getAttribute('[data-chat-clear]', 'aria-label')), `${name} 清空按钮应有 aria-label`);
  await p.click('.chat-presets .qchip');
  await p.waitForSelector('.chat-log .msg.bot .src', { timeout: 20000 });
  await p.waitForFunction(() => document.querySelector('.chat-form button')?.textContent === '发送', null, { timeout: 15000 }).catch(() => {});
  ok(await p.evaluate(() => !document.querySelector('[data-chat-clear]').disabled), `${name} 有对话后"清空"应可用`);
  await p.evaluate(() => document.querySelector('[data-chat-clear]').click());
  ok(await p.evaluate(() => !document.querySelector('.chat-confirm').classList.contains('hidden')), `${name} 点清空应出现确认条`);
  await p.evaluate(() => document.querySelector('[data-chat-clear-no]').click());
  ok(await p.evaluate(() => document.querySelector('.chat-confirm').classList.contains('hidden') && document.querySelectorAll('.chat-log .msg.user').length === 1 && localStorage.getItem('xingtu-chat-v1') !== null), `${name} 取消后对话与存档应保留`);
  await p.evaluate(() => document.querySelector('[data-chat-clear]').click());
  await p.evaluate(() => document.querySelector('[data-chat-clear-yes]').click());
  await p.waitForTimeout(300);
  ok(await p.evaluate(() => document.querySelectorAll('.chat-log .msg.user').length === 0 && document.querySelectorAll('.chat-log .msg.bot').length === 1 && document.querySelector('.chat-log .msg.bot').textContent.includes('你好')), `${name} 确认后应只剩小星的打招呼`);
  ok(await p.evaluate(() => localStorage.getItem('xingtu-chat-v1') === null), `${name} 确认后本机存档应被清掉`);
  ok(await p.evaluate(() => document.querySelectorAll('.chat-presets .qchip').length > 0 && document.querySelector('[data-chat-clear]').disabled), `${name} 预设问题应恢复、清空按钮应再次置灰`);
  // 清空后再提问，历史里不应带着旧对话（重新问一次能正常回答）
  await p.click('.chat-presets .qchip'); await p.waitForSelector('.chat-log .msg.bot .src', { timeout: 20000 });
  ok(await p.evaluate(() => document.querySelectorAll('.chat-log .msg.user').length === 1), `${name} 清空后重新提问应只有 1 条用户消息`);
  ok(errs.length === 0, `${name} 控制台错误 ${errs[0]}`);
  await b.close();
}
console.log(bad ? `失败 ${bad} 项` : '小星对话检查通过'); process.exit(bad ? 1 : 0);
