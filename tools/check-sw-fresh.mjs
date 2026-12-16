// sw.js 新鲜度：按 build-sw 的规则在内存里重算，与仓库里的 sw.js 比对（不需要浏览器）。
// 改了 js / css / data / index.html 却没运行 `node tools/build-sw.mjs` 时失败。
import { readFileSync } from 'node:fs';
import { expectedSw } from './lib/sw-expected.mjs';
const { version, count, src } = expectedSw();
const cur = readFileSync('sw.js', 'utf8').replace(/\r\n/g, '\n');   // 忽略 CRLF 差异
if (cur !== src) {
  const have = /const VERSION = '([^']*)'/.exec(cur)?.[1];
  console.error(`sw.js 已过期（现有版本 ${have}，应为 ${version}）。请运行：node tools/build-sw.mjs`);
  process.exit(1);
}
console.log(`sw.js 新鲜（版本 ${version}，预缓存 ${count} 个文件）`);
