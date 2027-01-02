// Q24 modulepreload 清单防漂移（无需浏览器）：
// 从 js/main.js 出发解析静态 import（不含 import()），得到首屏依赖闭包，与 index.html 的 modulepreload 列表比对。
// 缺少 → 慢网首屏回退；多出 → 按需加载（Q4 / Q7）失效、首页多下载。
import { readFileSync, existsSync } from 'node:fs';
import { dirname, posix } from 'node:path';

const root = new URL('../', import.meta.url).pathname;
const read = (rel) => readFileSync(root + rel, 'utf8');

// 解析 index.html：modulepreload 列表 + importmap
export function parseIndex(html) {
  const preload = [...html.matchAll(/<link[^>]*rel="modulepreload"[^>]*href="([^"]+)"/g)].map(m => m[1]);
  const im = html.match(/<script type="importmap">([\s\S]*?)<\/script>/);
  const imports = im ? JSON.parse(im[1]).imports || {} : {};
  return { preload, imports };
}

// 静态依赖：import ... from 'x' / export ... from 'x' / import 'x'；去掉注释与字符串外的 import()
export function staticImports(src) {
  const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1');
  const out = [];
  const re = /(?:^|[\n;])\s*(?:import|export)\s[^'"`;()]*?\bfrom\s*['"]([^'"]+)['"]|(?:^|[\n;])\s*import\s*['"]([^'"]+)['"]/g;
  for (const m of code.matchAll(re)) out.push(m[1] || m[2]);
  return out;
}

export function closure(entry, imports) {
  const seen = new Set(), stack = [entry];
  while (stack.length) {
    const f = stack.pop();
    if (seen.has(f)) continue;
    seen.add(f);
    if (!existsSync(root + f)) throw new Error(`找不到模块 ${f}`);
    for (const spec of staticImports(read(f))) {
      let target;
      if (spec.startsWith('.')) target = posix.normalize(posix.join(dirname(f), spec));
      else if (imports[spec]) target = posix.normalize(imports[spec].replace(/^\.\//, ''));
      else throw new Error(`${f} 里的 "${spec}" 不在 importmap 里`);
      stack.push(target);
    }
  }
  return seen;
}

export function compare(expected, listed) {
  const e = new Set(expected), l = new Set(listed);
  const dup = listed.filter((x, i) => listed.indexOf(x) !== i);
  return { missing: [...e].filter(x => !l.has(x)).sort(), extra: [...l].filter(x => !e.has(x)).sort(), dup };
}

if (process.argv[1] && process.argv[1].endsWith('check-preload.mjs')) {
  const { preload, imports } = parseIndex(read('index.html'));
  const deps = closure('js/main.js', imports);
  const r = compare(deps, preload);
  let bad = 0, n = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log('  ✗', m); } };
  ok(r.missing.length === 0, `index.html 缺少 modulepreload：${r.missing.join('、')}（首屏静态依赖，慢网会逐层加载）`);
  ok(r.extra.length === 0, `index.html 多出 modulepreload：${r.extra.join('、')}（不在 main.js 静态依赖里，会让按需加载失效）`);
  ok(r.dup.length === 0, `modulepreload 重复：${r.dup.join('、')}`);
  // 按需模块必须不在预取列表，且不在首屏静态闭包里
  const lazy = ['ui-guess', 'ui-passport', 'ui-search', 'ui-postcard', 'planet-scenes', 'moon', 'mars', 'galaxy', 'craft'].map(x => `js/${x}.js`).filter(f => existsSync(root + f));
  ok(lazy.length >= 6, `按需模块清单过短（${lazy.length}），文件改名了？`);
  for (const f of lazy) {
    ok(!preload.includes(f), `按需模块 ${f} 出现在 modulepreload 里`);
    ok(!deps.has(f), `按需模块 ${f} 被首屏静态 import（应改为 import()）`);
  }
  console.log(`首屏依赖 ${deps.size} 个，modulepreload ${preload.length} 个`);
  console.log(`${n - bad}/${n} 项通过`);
  process.exit(bad ? 1 : 0);
}
