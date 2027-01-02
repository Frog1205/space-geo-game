// D5 AI 试玩员 v0：按 9 岁 / 30 岁 / 65 岁三种人设各跑一条脚本，输出 docs/试玩报告/<日期>.md。
// 用法：`npm run playtest [-- http://localhost:8000/]`；8000 没有服务时自动起静态服务器，要走服务端请先运行 node server/index.mjs。
// 每个人设：点击探索 3 个地点 → 侦探模式答错 1 次、答对 1 次 → 问小星 2 个问题；记录步骤耗时、控制台错误、至多 2 张截图。不纳入 npm test。
import { launchBrowser, devices, enterEarth } from './lib/browser.mjs';
import { ensureServer } from '../tools/lib/run-checks.mjs';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'node:http';
import { createReadStream, statSync } from 'node:fs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// Q92：--base=dist 在内置静态服务器上托管该目录（GET/HEAD 之外一律 405，模拟 GitHub Pages），验证静态发布包；报告文件名加 -static
const baseArg = process.argv.find(a => a.startsWith('--base='));
const STATIC = !!baseArg;
let staticServer = null;
let url = process.argv.find(a => a.startsWith('http')) || 'http://localhost:8000/';
if (STATIC) {
  const base = path.resolve(baseArg.slice(7));
  if (!existsSync(path.join(base, 'index.html'))) { console.error(`${base} 里没有 index.html，请先运行 npm run build:static`); process.exit(1); }
  const MIME = { '.css': 'text/css', '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
  staticServer = createServer((req, res) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405, { Allow: 'GET, HEAD' }); return res.end(); }
    let rel; try { rel = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { res.writeHead(400); return res.end(); }
    const f = path.resolve(base, rel === '/' ? 'index.html' : rel.slice(1));
    let st; try { if (!f.startsWith(base + path.sep)) throw 0; st = statSync(f); if (!st.isFile()) throw 0; } catch { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, { 'Content-Length': st.size, 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    req.method === 'HEAD' ? res.end() : createReadStream(f).pipe(res);
  });
  await new Promise(r => staticServer.listen(0, '127.0.0.1', r));
  url = `http://127.0.0.1:${staticServer.address().port}/`;
} else if (/^http:\/\/localhost:8000\/?$/.test(url)) {
  await ensureServer(); // 与 check:fast / check:all 一致：8000 没有服务时自动起，结束时关闭
}
const date = new Date().toISOString().slice(0, 10);
const outDir = path.join(root, 'docs', '试玩报告');
const imgDir = path.join(outDir, 'img');
mkdirSync(imgDir, { recursive: true });

const PERSONAS = [
  { name: '9 岁小朋友', key: 'kid9', settings: { age: 'kid' }, ctx: devices['iPhone 13'], questions: ['月球上有水吗？', '世界上最高的山是哪座？'] },
  { name: '30 岁上班族', key: 'adult30', settings: { age: 'adult' }, ctx: { viewport: { width: 1400, height: 860 } }, questions: ['东京和上海哪个城市人口更多？', '撒哈拉沙漠有多大？'] },
  { name: '65 岁长辈', key: 'senior65', settings: { age: 'senior', depth: 'senior' }, ctx: { viewport: { width: 1280, height: 800 } }, questions: ['太阳系有几颗行星？', '尼罗河流经哪些地方？'] },
];

const b = await launchBrowser();
const answers = [];   // 每个问题的完整回答与观察数据（报告末尾的人工观察用）
const t00 = Date.now();
const report = [`# 试玩报告 ${date}`, '', `> 由 \`tests/playtest.mjs\`（AI 试玩员 v0）生成。服务地址：${url}。AI 试玩员只能发现流程性问题，不能替代真人试玩。`, ''];
let anyFail = false;

for (const P of PERSONAS) {
  const steps = [], errs = [], shots = [];
  const t0 = Date.now();
  const ctx = await b.newContext({ ...P.ctx });
  await ctx.addInitScript((st) => { try { localStorage.setItem('xingtu-progress-v1', JSON.stringify({ xp: 100000, flags: { ageAsked: true, onboarded: true }, settings: st })); } catch {} }, P.settings);
  const p = await ctx.newPage();
  p.on('pageerror', e => errs.push('pageerror: ' + e.message));
  p.on('console', m => m.type() === 'error' && !/status of (404|405|501)|Failed to load resource/.test(m.text()) && errs.push('console: ' + m.text()));
  const step = async (name, fn) => {
    const t = Date.now();
    try { const note = await fn(); steps.push({ name, ok: true, ms: Date.now() - t, note: note || '' }); }
    catch (e) { steps.push({ name, ok: false, ms: Date.now() - t, note: String(e.message).split('\n')[0].slice(0, 120) }); anyFail = true; }
  };
  const shot = async (label) => { if (shots.length >= 2) return; const f = `${date}-${P.key}-${label}.jpg`; await p.screenshot({ path: path.join(imgDir, f), type: 'jpeg', quality: 35 }).then(() => shots.push(f)).catch(() => {}); };

  await step('打开游戏并进入地球', async () => { await p.goto(url); await enterEarth(p, { url }); await p.waitForTimeout(800); });
  await step('点击探索 3 个地点（打开信息卡片）', async () => {
    const names = [];
    for (let i = 0; i < 3; i++) {
      const name = await p.evaluate((i) => { const e = [...window.__game.earth.items.values()].filter(x => x.item.kind === 'city' || x.item.kind === 'landform')[i * 7]; if (!e) return null; window.__game.earth.pickItem(e); return e.item.name; }, i);
      if (!name) throw new Error('找不到可点击的地点');
      await p.locator('#card:not(.hidden)').waitFor({ state: 'visible', timeout: 5000 });
      if (!(await p.textContent('#card-title'))?.trim()) throw new Error('卡片标题为空');
      names.push(name); await p.waitForTimeout(300);
    }
    await p.evaluate(() => document.querySelector('#card-close')?.click());
    return names.join('、');
  });
  await step('侦探模式：答错 1 次', async () => {
    await p.evaluate(() => document.querySelector('#btn-detective').click());
    await p.waitForFunction(() => document.body.classList.contains('questing') && document.querySelector('#q-text b'), null, { timeout: 8000 });
    const target = await p.textContent('#q-text b');
    const n = await p.evaluate((target) => { const e = [...window.__game.earth.items.values()].find(x => x.item.kind === 'city' && x.item.name !== target); window.__game.earth.pickItem(e); return e.item.name; }, target);
    await p.waitForTimeout(500);
    return `目标「${target}」，点了「${n}」`;
  });
  await step('侦探模式：答对 1 次', async () => {
    const target = await p.textContent('#q-text b');
    const found = await p.evaluate((target) => { const e = [...window.__game.earth.items.values()].find(x => x.item.name === target); if (!e) return false; window.__game.earth.pickItem(e); return true; }, target);
    if (!found) throw new Error(`找不到目标「${target}」的标签`);
    await p.waitForTimeout(600);
    if (!/找到了/.test(await p.textContent('#q-text'))) throw new Error('答对后没有出现"找到了"提示');
    await p.evaluate(() => document.querySelector('#q-exit')?.click()); await p.waitForTimeout(300);
    return `答对「${target}」`;
  });
  for (const [i, q] of P.questions.entries()) {
    await step(`问小星 ${i + 1}：${q}`, async () => {
      if (i === 0) { await p.evaluate(() => document.querySelector('#card-close')?.click()); await p.evaluate(() => document.querySelector('#guide-chat, #btn-chat')?.click()); await p.locator('#chat:not(.hidden)').waitFor({ state: 'visible', timeout: 5000 }); }
      const before = await p.evaluate(() => document.querySelectorAll('#chat .msg').length);
      await p.fill('#chat input', q); await p.press('#chat input', 'Enter');
      await p.waitForFunction((n) => { const m = document.querySelectorAll('#chat .msg'); return m.length >= n + 2 && !document.querySelector('#chat .dots'); }, before, { timeout: 25000 });
      const full = await p.evaluate(() => { const m = [...document.querySelectorAll('#chat .msg:not(.user)')].pop(); return m ? { text: m.textContent.trim().replace(/\s+/g, ' '), font: getComputedStyle(m).fontSize } : null; });
      if (!full?.text) throw new Error('没有收到回答');
      answers.push({ who: P.name, q, text: full.text, font: full.font, source: /知识来源/.test(full.text) });
      if (STATIC && !/知识来源/.test(full.text)) throw new Error('静态包回答缺少"知识来源"');
      return `回答：${full.text.slice(0, 60)}…`;
    });
  }
  await shot('chat');
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  await shot('earth');
  const total = Math.round((Date.now() - t0) / 1000);
  await ctx.close();

  report.push(`## ${P.name}（${P.settings.age}${P.settings.depth ? ' / 长辈深度' : ''}，${P.ctx.viewport ? `${P.ctx.viewport.width}×${P.ctx.viewport.height}` : 'iPhone 13'}）`, '', `总耗时 ${total} 秒，控制台错误 ${errs.length} 条。`, '', '| 步骤 | 结果 | 耗时 | 备注 |', '|---|---|---|---|');
  steps.forEach(s => report.push(`| ${s.name} | ${s.ok ? '✅' : '❌'} | ${(s.ms / 1000).toFixed(1)}s | ${s.note.replace(/\|/g, '/')} |`));
  if (errs.length) report.push('', '控制台错误：', ...errs.slice(0, 5).map(e => `- ${e.slice(0, 200)}`));
  if (shots.length) report.push('', ...shots.map(f => `![${f}](img/${f})`));
  report.push('');
  if (errs.length) anyFail = true;
}
await b.close();
const sec = Math.round((Date.now() - t00) / 1000);
report.push(`---`, `三个人设合计 ${sec} 秒${sec > 180 ? '（⚠️ 超过 3 分钟目标）' : ''}。`);
if (answers.length) {
  report.push('', '## 回答原文（供人工读措辞）', '', '| 人设 | 问题 | 字数 | 字号 | 带来源 | 回答 |', '|---|---|---|---|---|---|');
  answers.forEach(a => report.push(`| ${a.who} | ${a.q} | ${a.text.length} | ${a.font} | ${a.source ? '✅' : '❌'} | ${a.text.replace(/\|/g, '/')} |`));
}
const file = path.join(outDir, `${date}${STATIC ? '-static' : ''}.md`);
writeFileSync(file, report.join('\n') + '\n');
console.log(`试玩报告：${path.relative(root, file)}（${sec} 秒，${anyFail ? '有失败 / 错误' : '全部通过'}）`);
staticServer?.close();
process.exit(anyFail ? 1 : 0);
