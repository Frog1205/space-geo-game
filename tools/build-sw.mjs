// 生成 sw.js 的预缓存清单与版本号（文件内容哈希）。改了任何前端文件后、部署前运行：node tools/build-sw.mjs
import { readdirSync, readFileSync, writeFileSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
// 只供构建 / 审核脚本使用、前端运行时不会请求的数据文件，不预缓存（手机首次安装少下约 490KB）
const RUNTIME_UNUSED = new Set(['data/audit-new-facts.json', 'data/audit-quizbank.json', 'data/general-facts.json', 'data/sources.json', 'data/reviews.json']);
const list = (d) => readdirSync(d).filter(f => statSync(`${d}/${f}`).isFile()).map(f => `${d}/${f}`);
const files = ['index.html', 'manifest.webmanifest', 'assets/icon.svg', 'assets/icon-192.png', 'assets/icon-512.png', 'css/style.css',
  ...list('js'), ...list('lib'), ...list('data').filter(f => (f.endsWith('.js') || f.endsWith('.json')) && !RUNTIME_UNUSED.has(f)), 'assets/earth-continent-2048.webp'];
const h = createHash('sha256'); for (const f of files) h.update(f).update(readFileSync(f));
const version = h.digest('hex').slice(0, 10);
const src = readFileSync('sw.js', 'utf8')
  .replace(/const VERSION = '[^']*';/, `const VERSION = '${version}';`)
  .replace(/const PRECACHE = \[[\s\S]*?\];/, `const PRECACHE = ${JSON.stringify(files.map(f => f === 'index.html' ? './' : f), null, 2)};`);
writeFileSync('sw.js', src);
console.log(`sw.js 版本 ${version}，预缓存 ${files.length} 个文件`);
