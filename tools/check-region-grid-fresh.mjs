// 区域图防过期（不需要浏览器，<1 秒）：region-grid.js 的 src 必须等于当前 continent-shapes.js + buildIdMap 的指纹
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const regionSrc = createRequire(import.meta.url)('./lib/region-src.cjs');
const m = readFileSync(new URL('../data/region-grid.js', import.meta.url), 'utf8').match(/src: '([^']+)'/);
const now = regionSrc();
if (!m || m[1] !== now) {
  console.error(`区域图已过期：region-grid.js 的 src=${m ? m[1] : '缺失'}，当前应为 ${now}\n请先启动服务器（python3 -m http.server 8000），再运行：node tools/bake-region-grid.cjs`);
  process.exit(1);
}
console.log(`区域图指纹一致（${now}）`);
