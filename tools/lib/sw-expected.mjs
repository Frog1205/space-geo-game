// build-sw.mjs 与 check-sw-fresh.mjs 共用：按内容算出 sw.js 应有的版本与预缓存清单
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
const RUNTIME_UNUSED = new Set(['data/audit-new-facts.json', 'data/audit-quizbank.json', 'data/general-facts.json', 'data/sources.json', 'data/reviews.json']);
const list = (d) => readdirSync(d).filter(f => statSync(`${d}/${f}`).isFile()).map(f => `${d}/${f}`);
export function expectedSw() {
  const files = ['index.html', 'manifest.webmanifest', 'assets/icon.svg', 'assets/icon-192.png', 'assets/icon-512.png', 'css/style.css',
    ...list('js'), ...list('lib'), ...list('data').filter(f => (f.endsWith('.js') || f.endsWith('.json')) && !RUNTIME_UNUSED.has(f)), 'assets/earth-continent-2048.webp'];
  const h = createHash('sha256'); for (const f of files) h.update(f).update(readFileSync(f));
  const version = h.digest('hex').slice(0, 10);
  const src = readFileSync('sw.js', 'utf8')
    .replace(/const VERSION = '[^']*';/, `const VERSION = '${version}';`)
    .replace(/const PRECACHE = \[[\s\S]*?\];/, `const PRECACHE = ${JSON.stringify(files.map(f => f === 'index.html' ? './' : f), null, 2)};`);
  return { version, count: files.length, src };
}
