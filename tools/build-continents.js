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
function clip(g, b) { return pc.intersection(polys(g), b); }
let unknown = [];
for (const f of fc.features) {
  const id = f.id, g = f.geometry;
  if (!g) continue;
  const a2 = id ? iso.numericToAlpha2(id) : null;
  let cont = a2 && countries[a2] ? countries[a2].continent : null;
  if (a2 === 'AQ') cont = 'AN';
  if (a2 === 'GL') ice.push(...polys(g));
  if (a2 === 'RU') { // split along Ural approx lon 60
    groups.EU.push(...clip(g, box(-180, -90, 60, 90)));
    groups.AS.push(...clip(g, box(60, -90, 180, 90)));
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
