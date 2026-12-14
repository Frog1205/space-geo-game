// Q42 预烘焙区域图检查：随机 5000 点 + 全部城市 / 地貌坐标，预烘焙图与现场绘制（轮廓数据）的 regionAt 一致率；体积 ≤ 80KB。需先起静态服务器（8000）。
import { chromium } from '../tests/lib/pw.mjs';
import { existsSync, statSync } from 'node:fs';
const exe = ['/opt/pw-browsers/chromium', chromium.executablePath()].find(p => existsSync(p));
const URL_ = process.argv[2] || 'http://localhost:8000/';
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('✗', m); } };
const size = statSync(new URL('../data/region-grid.js', import.meta.url)).size;
ok(size <= 80 * 1024, `region-grid.js 应 ≤ 80KB（当前 ${(size / 1024).toFixed(1)}KB）`);
const b = await chromium.launch({ executablePath: exe, args: ['--no-sandbox'] });
const p = await b.newPage({ serviceWorkers: 'block' });
const errs = []; p.on('pageerror', e => errs.push(String(e)));
const reqs = []; p.on('request', r => reqs.push(r.url()));
await p.goto(URL_);
const res = await p.evaluate(async () => {
  const t = await import('/js/texture.js');
  const { CITIES } = await import('/data/cities.js');
  const { LANDFORMS } = await import('/data/landforms.js');
  await t.loadRegions();
  const pts = [];
  let s = 12345; const r = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
  for (let i = 0; i < 5000; i++) pts.push([r() * 360 - 180, Math.asin(r() * 2 - 1) * 180 / Math.PI]);   // 球面均匀
  const named = [...CITIES, ...LANDFORMS].map(x => [x.lon, x.lat]);
  const key = (g) => g.kind + (g.key || '');
  const A = [...pts, ...named].map(([lo, la]) => key(t.regionAt(lo, la)));   // 预烘焙图
  await t.loadShapes(); t.buildIdMap();                                         // 覆盖为现场绘制
  const B = [...pts, ...named].map(([lo, la]) => key(t.regionAt(lo, la)));
  const diff = (a, b, lo, hi) => { let d = 0; for (let i = lo; i < hi; i++) if (a[i] !== b[i]) d++; return d; };
  return { n: pts.length, m: named.length, dr: diff(A, B, 0, pts.length), dn: diff(A, B, pts.length, A.length) };
});
console.log(`随机 ${res.n} 点不一致 ${res.dr}；城市 / 地貌 ${res.m} 点不一致 ${res.dn}`);
ok(1 - res.dr / res.n >= 0.99, '随机点一致率应 ≥ 99%');
ok(res.dn === 0, '城市 / 地貌坐标应 100% 一致');
// 加载预烘焙图时不应请求轮廓数据
const p2 = await b.newPage({ serviceWorkers: 'block' });
const r2 = []; p2.on('request', r => r2.push(r.url()));
await p2.goto(URL_);
await p2.evaluate(async () => { const t = await import('/js/texture.js'); await t.loadRegions(); });
ok(r2.some(u => u.includes('region-grid.js')), '应加载 region-grid.js');
ok(!r2.some(u => u.includes('continent-shapes.js')), 'loadRegions 不应下载 continent-shapes.js');
ok(!errs.length, '无页面错误：' + errs.join(';'));
await b.close();
console.log(bad ? `✗ ${bad} 项失败` : '✓ check-region-grid 通过'); process.exit(bad ? 1 : 0);
