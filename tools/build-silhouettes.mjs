// 护照印章用的大洲剪影 → data/silhouettes.js。用法：node tools/build-silhouettes.mjs（改过 data/continent-shapes.js 后运行）
// 以各洲中心做等积方位投影，卡通示意，不表示国界。
import { writeFileSync } from 'node:fs';
import { CONTINENT_SHAPES as C } from '../data/continent-shapes.js';
const rad = Math.PI / 180, CENTER = { AS: [88, 40], EU: [18, 55], AF: [18, 3], NA: [-95, 50], SA: [-60, -18], OC: [140, -24], AN: [0, -90] }, out = {};
const dense = (r) => r.flatMap((q, i) => { if (!i) return [q]; const o = r[i - 1], k = Math.ceil(Math.hypot(q[0] - o[0], q[1] - o[1]) / 3) || 1; return Array.from({ length: k }, (_, j) => [o[0] + (q[0] - o[0]) * (j + 1) / k, o[1] + (q[1] - o[1]) * (j + 1) / k]); });
function dp(p, e) { if (p.length < 3) return p; const [a, b] = [p[0], p.at(-1)], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy); let m = 0, k = 0; for (let i = 1; i < p.length - 1; i++) { const d = L ? Math.abs(dy * (p[i][0] - a[0]) - dx * (p[i][1] - a[1])) / L : Math.hypot(p[i][0] - a[0], p[i][1] - a[1]); if (d > m) { m = d; k = i; } } return m > e ? [...dp(p.slice(0, k + 1), e).slice(0, -1), ...dp(p.slice(k), e)] : [a, b]; }
const area = (p) => Math.abs(p.reduce((s, [x, y], i) => { const q = p[(i + 1) % p.length]; return s + x * q[1] - q[0] * y; }, 0)) / 2;
for (const [k, [L0, B0]] of Object.entries(CENTER)) {
  const proj = ([L, B]) => { const l = (L - L0) * rad, b = B * rad, b0 = B0 * rad, q = Math.sqrt(2 / Math.max(.02, 1 + Math.sin(b0) * Math.sin(b) + Math.cos(b0) * Math.cos(b) * Math.cos(l))); return [q * Math.cos(b) * Math.sin(l), -q * (Math.cos(b0) * Math.sin(b) - Math.sin(b0) * Math.cos(b) * Math.cos(l))]; };
  const far = ([L, B]) => k === 'OC' ? (((L + 360) % 360) < 110 || ((L + 360) % 360) > 182 || B > 2) : k === 'NA' ? (L > -15 && L < 170) : false;
  let rs = C[k].map((poly) => poly[0]).filter((r) => !r.every(far)).map((r) => dense(r).map(proj));
  const big = Math.max(...rs.map(area)); rs = rs.filter((r) => area(r) > big * .0012);
  const xs = rs.flat().map((q) => q[0]), ys = rs.flat().map((q) => q[1]), x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0, h = Math.max(...ys) - y0, s = 96 / Math.max(w, h);
  out[k] = rs.map((r) => dp(r.map(([x, y]) => [(x - x0 - w / 2) * s + 50, (y - y0 - h / 2) * s + 50]), .45)).filter((r) => r.length > 3).map((r) => 'M' + r.map((q) => q.map((v) => +v.toFixed(1)).join(' ')).join('L') + 'Z').join('');
}
writeFileSync('data/silhouettes.js', '// 由 tools/build-silhouettes.mjs 生成，不要手改。大洲级剪影，卡通示意，不表示国界\nexport const SILHOUETTES = ' + JSON.stringify(out) + ';\n');
console.log(Object.entries(out).map(([k, v]) => `${k} ${v.length}`).join('  '));
