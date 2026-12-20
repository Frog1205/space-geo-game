// Q88：校验 dist/ 与源码一致：sw.js 版本号相同、必需文件存在、不含禁止目录。先运行 node tools/build-static.mjs。
import { existsSync, readFileSync, readdirSync } from 'node:fs';
const ver = (f) => /const VERSION = '([^']*)'/.exec(readFileSync(f, 'utf8'))?.[1];
let bad = 0; const no = (m) => { bad++; console.log('✗', m); };
for (const f of ['index.html', 'sw.js', 'manifest.webmanifest', 'js/main.js', 'data/knowledge.json', 'css/style.css']) if (!existsSync(`dist/${f}`)) no(`dist 缺少 ${f}`);
if (existsSync('dist/sw.js') && ver('dist/sw.js') !== ver('sw.js')) no(`dist/sw.js 版本 ${ver('dist/sw.js')} 与根目录 ${ver('sw.js')} 不一致`);
if (existsSync('dist')) for (const d of ['server', 'tests', 'eval', 'docs', 'tools', 'node_modules']) if (readdirSync('dist').includes(d)) no(`dist 含禁止目录 ${d}`);
console.log(bad ? `dist 检查失败 ${bad} 项` : 'dist 检查通过'); process.exit(bad ? 1 : 0);
