// 静态发布包：把纯静态托管（GitHub Pages / Cloudflare Pages）需要的文件复制到 dist/。
// 用法：node tools/build-static.mjs（npm run build:static）。不含 server/、tests/、eval/、docs/、tools/、.env*、node_modules/。
// 小星在静态托管下没有 /api，前端自动走离线知识库。
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';

const RUNTIME_UNUSED = new Set(['audit-new-facts.json', 'audit-quizbank.json', 'general-facts.json', 'sources.json', 'reviews.json']);
const OUT = 'dist';
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
for (const f of ['index.html', 'manifest.webmanifest', 'sw.js']) cpSync(f, join(OUT, f));
for (const d of ['css', 'js', 'lib', 'assets']) cpSync(d, join(OUT, d), { recursive: true });
mkdirSync(join(OUT, 'data'));
for (const f of readdirSync('data')) if (!RUNTIME_UNUSED.has(f) && statSync(join('data', f)).isFile()) cpSync(join('data', f), join(OUT, 'data', f));
// GitHub Pages：避免 Jekyll 处理
cpSync('index.html', join(OUT, '404.html'));
import { writeFileSync } from 'node:fs';
writeFileSync(join(OUT, '.nojekyll'), '');

// 断言：不得包含服务端 / 开发 / 密钥文件
const FORBIDDEN = ['server', '.env', 'tests', 'eval', 'docs', 'tools', 'node_modules', 'Dockerfile'];
const walk = (d, rel = '') => readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? [rel + e.name, ...walk(join(d, e.name), rel + e.name + '/')] : [rel + e.name]);
const all = walk(OUT);
const bad = all.filter(p => FORBIDDEN.some(f => p === f || p.startsWith(f + '/') || p.split('/').pop().startsWith('.env')));
if (bad.length) { console.error('dist 含禁止文件：', bad.slice(0, 10)); process.exit(1); }
for (const must of ['index.html', 'sw.js', 'data/knowledge.json', 'js/main.js']) if (!existsSync(join(OUT, must))) { console.error('缺少文件：', must); process.exit(1); }
console.log(`dist 已生成：${all.filter(p => !p.endsWith('/') && statSync(join(OUT, p)).isFile()).length} 个文件`);
