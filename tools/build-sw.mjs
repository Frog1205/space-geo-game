// 生成 sw.js 的预缓存清单与版本号（文件内容哈希）。改了任何前端文件后、部署前运行：node tools/build-sw.mjs
import { writeFileSync } from 'node:fs';
import { expectedSw } from './lib/sw-expected.mjs';
const { version, count, src } = expectedSw();
writeFileSync('sw.js', src);
console.log(`sw.js 版本 ${version}，预缓存 ${count} 个文件`);
