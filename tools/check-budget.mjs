// Q41 首屏体积预算守卫（无需浏览器）：index.html + css + 首屏 JS 闭包（modulepreload 依赖）的原始 / gzip 字节，分 html / js / data / css / lib 统计，对比 tools/budget.json。
// 用法：node tools/check-budget.mjs；node tools/check-budget.mjs --update 把当前值 +5% 写成预算。
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { parseIndex, closure } from './check-preload.mjs';

const root = new URL('../', import.meta.url).pathname;
const BUDGET = root + 'tools/budget.json';
const html = readFileSync(root + 'index.html', 'utf8');
const { preload, imports } = parseIndex(html);
const deps = closure('js/main.js', imports);
const files = new Set(['index.html', ...deps, ...preload]);
for (const m of html.matchAll(/<link[^>]*rel="stylesheet"[^>]*href="([^"]+)"/g)) files.add(m[1]);
const cat = (f) => f === 'index.html' ? 'html' : f.endsWith('.css') ? 'css' : f.startsWith('lib/') ? 'lib' : f.startsWith('data/') ? 'data' : 'js';
const rows = [...files].filter(f => existsSync(root + f)).map(f => { const b = readFileSync(root + f); return { f, c: cat(f), raw: b.length, gz: gzipSync(b).length }; });
const total = {}; for (const c of ['html', 'js', 'data', 'css', 'lib']) { const r = rows.filter(x => x.c === c); total[c] = { files: r.length, raw: r.reduce((a, x) => a + x.raw, 0), gz: r.reduce((a, x) => a + x.gz, 0) }; }
total.all = { files: rows.length, raw: rows.reduce((a, x) => a + x.raw, 0), gz: rows.reduce((a, x) => a + x.gz, 0) };
const kb = (n) => (n / 1024).toFixed(1) + 'KB';
for (const [c, t] of Object.entries(total)) console.log(`${c.padEnd(5)} ${String(t.files).padStart(3)} 个  原始 ${kb(t.raw).padStart(9)}  gzip ${kb(t.gz).padStart(8)}`);

if (process.argv.includes('--update')) {
  const out = {}; for (const [c, t] of Object.entries(total)) out[c] = { raw: Math.ceil(t.raw * 1.05), gz: Math.ceil(t.gz * 1.05) };
  writeFileSync(BUDGET, JSON.stringify(out, null, 2) + '\n'); console.log('已写入预算 tools/budget.json（当前值 +5%）'); process.exit(0);
}
let bad = 0, n = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log('  ✗', m); } };
const budget = JSON.parse(readFileSync(BUDGET, 'utf8'));
for (const [c, t] of Object.entries(total)) {
  ok(t.raw <= budget[c].raw, `${c} 原始 ${kb(t.raw)} 超出预算 ${kb(budget[c].raw)}`);
  ok(t.gz <= budget[c].gz, `${c} gzip ${kb(t.gz)} 超出预算 ${kb(budget[c].gz)}`);
}
// 按需文件不能进首屏清单
const lazy = ['js/ui-guess.js', 'js/ui-passport.js', 'js/ui-search.js', 'js/ui-postcard.js', 'js/planet-scenes.js', 'js/moon.js', 'js/mars.js', 'js/galaxy.js', 'js/craft.js', 'js/knowledge.js', 'js/xiaoxing-core.js', 'data/knowledge.json', 'data/continent-shapes.js', 'data/quests.json', 'data/mascots.json', 'data/quizbank.json'].filter(f => existsSync(root + f));
ok(lazy.length >= 8, `按需文件清单过短（${lazy.length}）`);
for (const f of lazy) ok(!files.has(f), `按需文件 ${f} 出现在首屏清单里`);
console.log(`continent-shapes.js（${kb(readFileSync(root + 'data/continent-shapes.js').length)}）${files.has('data/continent-shapes.js') ? '⚠ 在首屏闭包里' : '不在首屏闭包里（已改为动态加载）'}`);
if (bad) { console.log('最大的 5 个首屏文件：'); for (const r of [...rows].sort((a, b) => b.raw - a.raw).slice(0, 5)) console.log(`  ${r.f}  ${kb(r.raw)}（gzip ${kb(r.gz)}）`); }
console.log(`${n - bad}/${n} 项通过`); process.exit(bad ? 1 : 0);
