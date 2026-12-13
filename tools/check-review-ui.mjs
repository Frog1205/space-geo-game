// 审核工作台界面检查（Q53）：390×844 无横向滚动、按钮 ≥40px、导入合并与冲突标记
import { createRequire } from 'module';
import { spawn } from 'child_process';
import { writeFileSync, mkdtempSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require('/node-tools/node_modules/playwright'); }
const port = 8700 + Math.floor(Math.random() * 200);
const srv = spawn('python3', ['-m', 'http.server', String(port)], { stdio: 'ignore' });
await new Promise(r => setTimeout(r, 800));
let fail = 0; const ok = (c, m) => { if (!c) { fail++; console.log('✗ ' + m); } };
const b = await pw.chromium.launch({ args: ['--no-sandbox'] });
try {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', acceptDownloads: true });
  const pg = await ctx.newPage(); const errs = [];
  pg.on('pageerror', e => errs.push(e.message));
  await pg.goto(`http://localhost:${port}/tools/review.html`);
  await pg.waitForSelector('.f');
  ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth), '手机宽度不应横向滚动');
  const small = await pg.evaluate(() => [...document.querySelectorAll('.bar button,.btns button,.bar select,.bar input:not([hidden])')].filter(e => e.offsetParent && e.getBoundingClientRect().height < 39.5).length);
  ok(small === 0, `${small} 个控件高度 < 40px`);
  const id = await pg.evaluate(() => document.querySelector('.f .meta').textContent.split(' · ')[0]);
  await pg.evaluate(id => window.__review.absorb({ [id]: { verdict: 'pass', note: '', reviewer: 'a', date: '2026-12-01' } }), id);
  const tmp = join(mkdtempSync(join(tmpdir(), 'rv-')), 'import.json');
  writeFileSync(tmp, JSON.stringify({ [id]: { verdict: 'wrong', note: '改', reviewer: 'b', date: '2026-12-10' } }));
  pg.on('dialog', d => d.accept());
  await pg.setInputFiles('#file', tmp);
  await pg.waitForFunction(() => window.__review.conflicts.length > 0);
  const r = await pg.evaluate(() => ({ c: window.__review.conflicts, s: document.getElementById('sum').textContent }));
  ok(r.c.length === 1 && /⚠冲突 1/.test(r.s), '导入应产生 1 处冲突并显示在统计里：' + r.s);
  ok(/通过 \d+ · 有误 \d+ · 存疑 \d+ · 未审 \d+/.test(r.s), '统计应分开显示四类');
  ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth), '导入后仍无横向滚动');
  ok(errs.length === 0, '控制台报错：' + errs.join(';'));
} finally { await b.close(); srv.kill(); }
console.log(fail ? `check-review-ui 失败 ${fail} 项` : 'check-review-ui 通过');
process.exit(fail ? 1 : 0);
