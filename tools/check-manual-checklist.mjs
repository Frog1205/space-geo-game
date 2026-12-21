// Q9：真机测试清单里提到的每个 `#id` 都必须能在 index.html 里找到（避免清单与界面脱节）
import { readFileSync } from 'node:fs';
const doc = readFileSync(new URL('../docs/真机测试清单.md', import.meta.url), 'utf8');
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const ids = [...new Set([...doc.matchAll(/`#([\w-]+)`/g)].map(m => m[1]))];
const missing = ids.filter(id => !html.includes(`id="${id}"`));
if (missing.length) { console.log('✗ 清单里的入口在 index.html 找不到：' + missing.join('、')); process.exit(1); }
const steps = [...doc.matchAll(/^\| (\d+) \|/gm)].length;
console.log(`✓ 真机清单入口核对通过（${ids.length} 个入口，${steps} 个步骤）`);
