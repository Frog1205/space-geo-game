// Q19 虚构内容标注回归。先起静态服务器（8000）。
// 质量关卡"虚构内容 100% 标注"：城市小故事 / 吉祥物 / 任务线 / 小星回答的虚构资料，界面上都必须带"虚构剧情"；
// 非虚构的地貌卡片与小星事实回答不应出现该标记。PC + iPhone 13。
import { chromium, devices } from '../tests/lib/pw.mjs';
import { existsSync } from 'node:fs';
const url = process.argv.find(a => a.startsWith('http')) || 'http://localhost:8000/';
const exe = ['/opt/pw-browsers/chromium', chromium.executablePath()].find(p => existsSync(p));
const b = await chromium.launch({ ...(exe ? { executablePath: exe } : {}), args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let bad = 0, n = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log('  ✗', m); } };
const TAG = /虚构/;

async function run(label, opts) {
  console.log('【' + label + '】');
  const ctx = await b.newContext({ ...opts, serviceWorkers: 'block' });
  await ctx.addInitScript(() => { try { if (!localStorage.getItem('xingtu-progress-v1')) localStorage.setItem('xingtu-progress-v1', JSON.stringify({ xp: 100000, ageAsked: true, onboarded: true })); } catch {} });
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && !/501/.test(m.text()) && errs.push(m.text()));
  await p.goto(url); await p.waitForSelector('#btn-start'); await p.waitForFunction(() => window.__game?.hub);
  await p.click('#btn-start'); await p.waitForTimeout(800);
  await p.evaluate(() => window.__game.enterEarth());
  await p.waitForFunction(() => window.__game.earth.active && !window.__game.earth.fly, null, { timeout: 90000 }); await p.waitForTimeout(500);
  const questCity = await p.evaluate(async () => (await (await fetch('data/quests.json')).json()).quests[0]?.city);

  // ① 每座城市的卡片：小故事 / 吉祥物 / 任务都带标注
  const cards = await p.evaluate(async () => {
    const g = window.__game, out = [], items = [...g.earth.items.values()].map(x => x.item);
    for (const it of items.filter(x => x.kind === 'city')) {
      g.openCard(it); await new Promise(r => setTimeout(r, 15));
      const boxes = [...document.querySelectorAll('#card .story, #card .mascot-box, #card .quest-box')].map(e => e.textContent);
      out.push({ id: it.id, story: !!it.story, boxes });
    }
    const lf = items.filter(x => x.kind !== 'city').slice(0, 12), non = [];
    for (const it of lf) { g.openCard(it); await new Promise(r => setTimeout(r, 15)); non.push(document.querySelector('#card')?.textContent || ''); }
    return { cities: out, non };
  });
  const noTag = cards.cities.filter(c => c.boxes.some(t => !TAG.test(t)));
  ok(cards.cities.length > 80, `城市卡片数量 ${cards.cities.length} 偏少`);
  ok(cards.cities.every(c => !c.story || c.boxes.length), '有 story 的城市卡片应显示故事框');
  ok(!noTag.length, `${noTag.length} 张城市卡片的虚构框缺"虚构"标注：${noTag.slice(0, 3).map(c => c.id)}`);
  ok(cards.non.every(t => !TAG.test(t)), '非城市（地貌 / 大洲）卡片不应出现"虚构"标记');

  // ② 任务线浮条
  const q = await p.evaluate(async (cc) => {
    const g = window.__game; if (!cc) return null;
    const it = g.earth.items.get(cc).item; g.openCard(it); await new Promise(r => setTimeout(r, 100));
    document.querySelector('[data-quest-start]')?.click(); await new Promise(r => setTimeout(r, 300));
    const bar = document.querySelector('#qline');
    return { shown: !bar.classList.contains('hidden'), text: bar.textContent };
  }, questCity);
  ok(q && q.shown, '开始任务后应显示任务浮条'); ok(q && TAG.test(q.text), '任务浮条应带"虚构剧情"标注');
  await p.evaluate(() => document.querySelector('#ql-close, #qline .card-close')?.click());

  // ③ 小星：问故事 → 回答带"虚构"；问事实 → 不带
  async function ask(text) {
    await p.evaluate(() => { if (document.querySelector('#chat').classList.contains('hidden')) document.querySelector('#guide-chat')?.click(); }); await p.waitForTimeout(300);
    const before = await p.locator('#chat .msg.bot').count();
    await p.fill('#chat input', text); await p.press('#chat input', 'Enter');
    await p.waitForFunction((c) => document.querySelectorAll('#chat .msg.bot').length > c && !document.querySelector('#chat .msg.bot:last-child.loading, #chat .msg.bot:last-child .typing'), before, { timeout: 15000 });
    await p.waitForTimeout(600);
    return p.evaluate(() => document.querySelector('#chat .msg.bot:last-child').textContent);
  }
  for (const city of ['上海', '东京', '巴黎']) {
    const t = await ask(`讲讲${city}的城市故事`);
    if (label.startsWith('PC')) console.log('   样例：', t.slice(0, 50).replace(/\n/g, ' '));
    ok(TAG.test(t), `问"${city}的故事"，回答含虚构资料却没标注：${t.slice(0, 40)}`);
  }
  const fact = await ask('珠穆朗玛峰有多高？');
  ok(!TAG.test(fact), '事实回答不应带"虚构"标记：' + fact.slice(0, 40));
  ok(!errs.length, `${label}：控制台错误 ${errs.slice(0, 2).join(' | ')}`);
  await ctx.close();
}
await run('PC 1400×860', { viewport: { width: 1400, height: 860 } });
await run('iPhone 13', { ...devices['iPhone 13'] });
console.log(`${n - bad}/${n} 项通过`);
await b.close(); process.exit(bad ? 1 : 0);
