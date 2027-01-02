const fs = require('fs');
const topo = require('topojson-client');
const iso = require('i18n-iso-countries');
const { countries } = require('countries-list');
const pc = require('polygon-clipping');
const res = process.argv[2] || '50m';
const world = require(`world-atlas/countries-${res}.json`);
const fc = topo.feature(world, world.objects.countries);
const groups = { AS: [], EU: [], AF: [], NA: [], SA: [], OC: [], AN: [] };
const ice = [];
const box = (x0, y0, x1, y1) => [[[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]]];
function polys(g) { return g.type === 'Polygon' ? [g.coordinates] : g.coordinates; }
// 跨 180° 经线的环（俄罗斯楚科奇等）：相邻点经度跳变 > 180° 时展开成连续经度，再把超出部分切下来平移回 [-180, 180]。
// 不这样做，跳变会变成横穿整张地图的直边：西伯利亚北部缺失、"欧洲"横跨北大西洋。
function unwrap(g) {
  const ps = polys(g).map(poly => poly.map(ring => { let off = 0; return ring.map(([x, y], i) => { if (i) { const d = x - ring[i - 1][0]; if (d > 180) off -= 360; else if (d < -180) off += 360; } return [x + off, y]; }); }));
  const shift = (mp, d) => mp.map(poly => poly.map(ring => ring.map(([x, y]) => [x + d, y])));
  const parts = [pc.intersection(ps, box(-180, -90, 180, 90)), shift(pc.intersection(ps, box(180, -90, 540, 90)), -360), shift(pc.intersection(ps, box(-540, -90, -180, 90)), 360)].filter(p => p.length);
  return { type: 'MultiPolygon', coordinates: pc.union(...parts) };
}
// 南极大陆：源数据用"绕极点一圈"的环表示（经度累计转 360°），外环是贴着 -90° 的极点线，海岸线反而记成内环。
// 平面上两者都不闭合，直接求并会得到零面积、整块大陆丢失。这里取海岸线，从 180° 经线断开，沿南缘补到 -90° 再闭合。
function polar(g) {
  const turn = (r) => r.reduce((t, q, i) => { if (!i) return 0; const d = q[0] - r[i - 1][0]; return t + (d > 180 ? d - 360 : d < -180 ? d + 360 : d); }, 0);
  const maxLat = (r) => Math.max(...r.map(q => q[1]));
  return { type: 'MultiPolygon', coordinates: polys(g).map(poly => {
    const around = poly.filter(r => Math.abs(turn(r)) > 350);
    if (!around.length) return poly;
    const pts = around.sort((x, y) => maxLat(y) - maxLat(x))[0].slice(0, -1);
    let k = 0; for (let i = 1; i < pts.length; i++) if (Math.abs(pts[i][0] - pts[i - 1][0]) > 180) k = i;
    const run = [...pts.slice(k), ...pts.slice(0, k)]; if (run[0][0] > 0) run.reverse();
    const last = run[run.length - 1];
    return [[[-180, run[0][1]], ...run, [180, last[1]], [180, -90], [-180, -90], [-180, run[0][1]]], ...poly.filter(r => !around.includes(r))];
  }) };
}
function clip(g, b) { return pc.intersection(polys(g), b); }
let unknown = [];
for (const f of fc.features) {
  const id = f.id; let g = f.geometry;
  if (!g) continue;
  const a2 = id ? iso.numericToAlpha2(id) : null;
  if (a2 === 'AQ') g = polar(g);
  if (a2 === 'FJ') g = unwrap(g);   // 斐济同样跨 180° 经线
  let cont = a2 && countries[a2] ? countries[a2].continent : null;
  if (a2 === 'AQ') cont = 'AN';
  if (a2 === 'GL') ice.push(...polys(g));
  if (a2 === 'RU') { // split along Ural approx lon 60
    const ru = unwrap(g);
    groups.EU.push(...clip(ru, box(-30, -90, 60, 90)));
    groups.AS.push(...clip(ru, box(60, -90, 180, 90)), ...clip(ru, box(-180, -90, -160, 90)));   // 楚科奇东端在西经，仍属亚洲
    continue;
  }
  if (a2 === 'KZ') {
    groups.EU.push(...clip(g, box(-180, -90, 51.5, 90)));
    groups.AS.push(...clip(g, box(51.5, -90, 180, 90)));
    continue;
  }
  if (a2 === 'TR') {
    groups.EU.push(...clip(g, box(-180, 40.6, 29.1, 90)));
    groups.AS.push(...pc.difference(polys(g), box(-180, 40.6, 29.1, 90)));
    continue;
  }
  if (a2 === 'FR') {
    groups.SA.push(...clip(g, box(-180, -90, -30, 90)));
    groups.EU.push(...clip(g, box(-30, -90, 180, 90)));
    continue;
  }
  if (a2 === 'ID') {
    groups.OC.push(...clip(g, box(130.5, -90, 180, 90)));
    groups.AS.push(...clip(g, box(-180, -90, 130.5, 90)));
    continue;
  }
  if (a2 === 'US') {
    groups.OC.push(...clip(g, box(-162, 15, -154, 24)));
    groups.NA.push(...pc.difference(polys(g), box(-162, 15, -154, 24)));
    continue;
  }
  if (!cont) {
    // unnamed features (e.g. Kosovo, N. Cyprus, Somaliland): assign by centroid
    const pts = polys(g)[0][0];
    const lon = pts.reduce((s, p) => s + p[0], 0) / pts.length;
    const lat = pts.reduce((s, p) => s + p[1], 0) / pts.length;
    cont = lon > 40 && lat < 15 ? 'AF' : (lon > 30 ? 'AS' : (lat > 35 ? 'EU' : 'AF'));
    if (lon > 32 && lon < 35 && lat > 34 && lat < 36) cont = 'AS'; // Cyprus north
    if (lon > 42 && lon < 49 && lat > 8 && lat < 12) cont = 'AF'; // Somaliland
    unknown.push([f.properties.name, cont]);
  }
  groups[cont].push(...polys(g));
}
console.error('unknown:', unknown);
const round = (v) => Math.round(v * 100) / 100;
const out = {};
for (const [k, ps] of Object.entries(groups)) {
  let merged = pc.union(...ps.map(p => [p]));
  // drop tiny rings
  merged = merged.filter(poly => {
    const r = poly[0]; let a = 0;
    for (let i = 0; i < r.length - 1; i++) a += r[i][0] * r[i + 1][1] - r[i + 1][0] * r[i][1];
    return Math.abs(a / 2) > 0.02;
  });
  out[k] = merged.map(poly => poly.map(ring => ring.map(([x, y]) => [round(x), round(y)])));
}
out.ICE = ice.map(poly => poly.map(ring => ring.map(([x, y]) => [round(x), round(y)])));
fs.writeFileSync(process.argv[3], 'export const CONTINENT_SHAPES = ' + JSON.stringify(out) + ';\n');
console.error('written', fs.statSync(process.argv[3]).size);
