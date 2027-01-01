// build-sw.mjs 与 check-sw-fresh.mjs 共用：按内容算出 sw.js 应有的版本与预缓存清单
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
const RUNTIME_UNUSED = new Set(['data/audit-new-facts.json', 'data/audit-quizbank.json', 'data/general-facts.json', 'data/sources.json', 'data/reviews.json']);
const list = (d) => readdirSync(d).filter(f => statSync(`${d}/${f}`).isFile()).map(f => `${d}/${f}`);
export function expectedSw() {
  const files = ['index.html', 'manifest.webmanifest', 'assets/icon.svg', 'assets/icon-192.png', 'assets/icon-512.png', 'css/style.css', ...list('assets').filter(f => f.includes('cover-')),
    ...list('js'), ...list('lib'), ...list('data').filter(f => (f.endsWith('.js') || f.endsWith('.json')) && !RUNTIME_UNUSED.has(f)), 'assets/earth-continent-2048.webp'];
  // 文本文件按 LF 计算哈希：Windows 上检出成 CRLF 时版本号与 Linux 一致（12-16 审查）
  const TEXT = /\.(js|mjs|json|html|css|svg|webmanifest)$/;
  const h = createHash('sha256');
  for (const f of files) { const b = readFileSync(f); h.update(f).update(TEXT.test(f) ? b.toString('utf8').replace(/\r\n/g, '\n') : b); }
  const version = h.digest('hex').slice(0, 10);
  const src = readFileSync('sw.js', 'utf8').replace(/\r\n/g, '\n')
    .replace(/const VERSION = '[^']*';/, `const VERSION = '${version}';`)
    .replace(/const PRECACHE = \[[\s\S]*?\];/, `const PRECACHE = ${JSON.stringify(files.map(f => f === 'index.html' ? './' : f), null, 2)};`);
  return { version, count: files.length, src };
}
