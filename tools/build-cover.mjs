// 生成封面美术：assets/cover-globe.svg（北极上空俯视的地球 + 地平线地标）、cover-sky.svg（北天星图）、cover-walker.svg（旅人走路 8 帧）。
// 用法：node tools/build-cover.mjs，之后运行 node tools/build-sw.mjs。
// 陆地轮廓只用 data/continent-shapes.js（大洲级，卡通示意，不表示国界）；地标按真实经度摆放；星座按真实赤经 / 赤纬投影。
import { writeFileSync } from 'node:fs';
import { CONTINENT_SHAPES as C } from '../data/continent-shapes.js';
const n = (v) => +v.toFixed(1), rad = Math.PI / 180;

/* ---------- 地球：正射投影，视点在北极上空，经度逆时针增加 ---------- */
const R = 1000, LAND = { AS: '#f3b94d', EU: '#efe0b0', AF: '#ea8350', NA: '#86bf8b', SA: '#e79a8d', OC: '#d9b48a', ICE: '#f7f4e8' };
const proj = ([lon, lat]) => { const r = R * Math.cos(Math.max(lat, 0) * rad); return [r * Math.cos(lon * rad), -r * Math.sin(lon * rad)]; };
function dp(p, eps) {   // Douglas–Peucker 简化
  if (p.length < 3) return p;
  const [a, b] = [p[0], p[p.length - 1]], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy); let m = 0, k = 0;
  for (let i = 1; i < p.length - 1; i++) { const d = L ? Math.abs(dy * (p[i][0] - a[0]) - dx * (p[i][1] - a[1])) / L : Math.hypot(p[i][0] - a[0], p[i][1] - a[1]); if (d > m) { m = d; k = i; } }
  return m > eps ? [...dp(p.slice(0, k + 1), eps).slice(0, -1), ...dp(p.slice(k), eps)] : [a, b];
}
const area = (p) => Math.abs(p.reduce((s, [x, y], i) => { const q = p[(i + 1) % p.length]; return s + x * q[1] - q[0] * y; }, 0)) / 2;
const LONG = 4;   // 数据在 60°E、65°N 等处有人为切分的长直边：投影前要加密成弧线，且不描浅滩线
const dense = (r) => r.flatMap((q, i) => { if (!i) return [q]; const o = r[i - 1], k = Math.ceil(Math.hypot(q[0] - o[0], q[1] - o[1]) / 2); return Array.from({ length: k || 1 }, (_, j) => [o[0] + (q[0] - o[0]) * (j + 1) / (k || 1), o[1] + (q[1] - o[1]) * (j + 1) / (k || 1)]); });
const rings = (key) => (C[key] || []).flat().filter((r) => r.some((q) => q[1] > 0));
const toPath = (p, z) => 'M' + p.map((q) => q.map(Math.round).join(' ')).join('L') + z;
const landPath = (key) => rings(key).map((r) => dp(dense(r).map(proj), 1.8)).filter((p) => p.length > 3 && area(p) > 45).map((p) => toPath(p, 'Z')).join('');
const coast = (key) => rings(key).filter((r) => area(dense(r).map(proj)) > 45).flatMap((r) => { const runs = [[r[0]]]; for (let i = 1; i < r.length; i++) { if (Math.hypot(r[i][0] - r[i - 1][0], r[i][1] - r[i - 1][1]) > LONG) runs.push([]); runs.at(-1).push(r[i]); } return runs; }).filter((r) => r.length > 2).map((r) => toPath(dp(r.map(proj), 3), '')).join('');
const lands = Object.fromEntries(Object.keys(LAND).map((k) => [k, landPath(k)]));

/* ---------- 地平线地标：原点在地面，向上为 -y，光从右侧来 ---------- */
const P = (d, f) => `<path d="${d}" fill="${f}"/>`;
const INK = '#17384a', SNOW = '#fbf6e6';
const peak = (x, w, h, lit, dark) => P(`M${x - w / 2} 6L${x} ${-h}L${x + w / 2} 6Z`, lit) + P(`M${x - w / 2} 6L${x} ${-h}L${x - w * .04} ${-h * .55}L${x + w * .08} ${-h * .3}L${x - w * .02} 6Z`, dark)
  + P(`M${x - w * .17} ${-h * .66}L${x} ${-h}L${x + w * .17} ${-h * .66}L${x + w * .08} ${-h * .72}L${x + w * .02} ${-h * .6}L${x - w * .07} ${-h * .71}Z`, SNOW);
const tree = (x, h, c, d) => P(`M${x - 3} 4V${-h * .3}H${x + 3}V4Z`, '#7a4a35') + P(`M${x - h * .2} ${-h * .18}L${x} ${-h}L${x + h * .2} ${-h * .18}Z`, c) + P(`M${x - h * .2} ${-h * .18}L${x} ${-h}V${-h * .18}Z`, d);
const block = (x, w, h, c, d, win = '#ffe3a1') => P(`M${x} 6V${-h}H${x + w}V6Z`, c) + P(`M${x} 6V${-h}H${x + w * .42}V6Z`, d) + Array.from({ length: Math.floor(h / 22) }, (_, i) => `<rect x="${n(x + w * .58)}" y="${n(-h + 10 + i * 21)}" width="${n(w * .22)}" height="9" fill="${win}"/>`).join('');
const palm = (x, h, l) => `<path d="M${x} 4Q${x + l * .2} ${-h * .5} ${x + l} ${-h}" stroke="#8a5a3c" stroke-width="7" fill="none" stroke-linecap="round"/>` + [[-44, 6], [-30, -22], [4, -34], [34, -18], [44, 12]].map(([a, b]) => `<path d="M${x + l} ${-h}Q${x + l + a * .6} ${-h + b - 16} ${x + l + a} ${-h + b + 8}Q${x + l + a * .5} ${-h + b + 2} ${x + l} ${-h}Z" fill="${a < 5 ? '#2f7d63' : '#4fa277'}"/>`).join('');
const boat = (c) => P('M-46 -8H46Q36 16 24 16H-26Q-40 12 -46 -8Z', INK) + P('M-2 -14V-98Q44 -60 42 -14Z', SNOW) + P('M-8 -14V-82Q-40 -46 -38 -14Z', c);
const MARKS = [
  [139, peak(0, 190, 132, '#5f93a8', '#3c6b84')],                                                            // 富士山
  [121, block(-62, 34, 92, '#6fb0b4', '#3f7f8c') + block(-24, 30, 156, '#f0c98a', '#cf9a5c') + P('M-13 -154L-9 -196L-5 -154Z', '#cf9a5c') + block(10, 38, 118, '#e5765a', '#b94f3d') + block(52, 26, 70, '#6fb0b4', '#3f7f8c')],  // 东亚沿海城市
  [104, [-46, -22, 4, 28, 50].map((x, i) => { const h = [96, 140, 118, 150, 88][i]; return `<path d="M${x} 4Q${x + 4} ${-h * .6} ${x + 14} ${-h}" stroke="${i % 2 ? '#4fa277' : '#2f7d63'}" stroke-width="8" fill="none" stroke-linecap="round"/>` + [.45, .68, .9].map((t, j) => `<path d="M${n(x + 12 * t)} ${n(-h * t)}q${j % 2 ? -26 : 26} -14 ${j % 2 ? -34 : 34} 6q${j % 2 ? 18 : -18} 4 ${j % 2 ? 34 : -34} -6Z" fill="${j % 2 ? '#2f7d63' : '#6cb884'}"/>`).join(''); }).join('')],   // 竹林
  [86, peak(-92, 170, 128, '#7fa9b5', '#4b7890') + peak(88, 190, 146, '#7fa9b5', '#4b7890') + peak(0, 230, 206, '#93bac2', '#56849a')],   // 喜马拉雅山脉
  [68, tree(-26, 70, '#4fa277', '#2f7d63') + tree(8, 96, '#4fa277', '#2f7d63') + tree(38, 62, '#4fa277', '#2f7d63')],
  [47, P('M-130 8Q-70 -62 -10 -40Q40 -84 130 8Z', '#f2bd72') + P('M-130 8Q-70 -62 -10 -40Q-36 -10 -20 8Z', '#d88f4e') + P('M-10 -40Q40 -84 130 8H60Q50 -40 24 -58Q8 -54 -10 -40Z', '#e7a55e')],   // 阿拉伯沙丘
  [31, P('M-20 6L62 -112L144 6Z', '#f2c77c') + P('M-20 6L62 -112L50 6Z', '#c98b4b') + P('M-112 6L-50 -82L12 6Z', '#f2c77c') + P('M-112 6L-50 -82L-58 6Z', '#c98b4b')],   // 金字塔
  [12, peak(-50, 140, 92, '#7fa9b5', '#4b7890') + peak(36, 160, 118, '#93bac2', '#56849a') + tree(92, 56, '#4fa277', '#2f7d63')],   // 阿尔卑斯山
  [-3, P('M-14 6L-9 -112H9L14 6Z', SNOW) + P('M-13 -22L-11.6 -54H11.6L13 -22Z M-10.3 -82L-9 -112H9L10.3 -82Z', '#d9452f') + P('M-14 -112H14V-118H-14Z M-8 -118V-136H8V-118Z', INK) + P('M-6 -134V-120H6V-134Z', '#ffd978') + P('M-12 -136L0 -152L12 -136Z', '#d9452f') + P('M-50 8Q0 -16 50 8Z', '#3f7f8c')],   // 大西洋灯塔
  [-19, P('M-92 6L-24 -92H22L92 6Z', '#8d5b4f') + P('M-92 6L-24 -92H-2L-16 6Z', '#64403d') + P('M-24 -92H22L30 -76L14 -60L6 -78L-4 -46L-14 -76L-28 -84Z', '#f0693f') + P('M-6 -96C-40 -116 -20 -150 2 -142C2 -172 50 -172 46 -142C70 -132 54 -102 30 -108C22 -98 8 -94 -6 -96Z', '#f2e6d0')],   // 冰岛火山
  [-36, P('M-70 10L-48 -66L-14 -96L12 -52L40 -70L72 10Z', SNOW) + P('M-70 10L-48 -66L-14 -96L-26 -30L-10 10Z', '#a9d3d6') + P('M12 -52L40 -70L30 -20L44 10H20Z', '#cfe8e4')],   // 冰山
  [-55, boat('#e5765a')],
  [-74, block(-74, 36, 104, '#f0c98a', '#cf9a5c') + block(-34, 42, 168, '#6fb0b4', '#3f7f8c') + P('M-26 -166H0L-9 -186H-17Z M-15 -184V-216H-11V-184Z', '#3f7f8c') + block(12, 34, 130, '#e5765a', '#b94f3d') + block(50, 30, 84, '#f0c98a', '#cf9a5c')],   // 北美东岸城市
  [-92, tree(-40, 78, '#4fa277', '#2f7d63') + tree(-8, 108, '#6cb884', '#3c8b69') + tree(26, 84, '#4fa277', '#2f7d63') + tree(54, 60, '#6cb884', '#3c8b69')],
  [-111, P('M-108 6L-92 -74H-34L-20 6Z M4 6L18 -108H70L92 6Z', '#e5765a') + P('M-108 6L-92 -74H-70L-76 6Z M4 6L18 -108H36L32 6Z', '#a8473a') + P('M-97 -50H-30L-28 -40H-99Z M11 -50H81L83 -38H10Z M15 -84H74L76 -74H14Z', '#f2a071')],   // 科罗拉多高原
  [-122, `<path d="M-60 4V-74M60 4V-74M-130 4Q-96 -6 -60 -74Q0 -6 60 -74Q96 -6 130 4" stroke="#d9452f" stroke-width="8" fill="none" stroke-linejoin="round"/>` + P('M-132 -6H132V4H-132Z', '#b53826')],   // 太平洋岸大桥
  [-157, P('M-84 8Q-10 -34 84 8Z', '#f2d49a') + palm(-18, 104, -20) + palm(16, 126, 26)],   // 夏威夷棕榈岛
  [178, P('M-74 8C-70 -46 -10 -62 36 -36C50 -28 58 -34 60 -54C40 -60 34 -74 36 -86C52 -84 62 -78 68 -68C74 -80 86 -86 100 -84C98 -68 86 -58 74 -54C76 -22 60 4 40 8Z', '#2f6f8a') + P('M-74 8C-70 -10 -40 -8 -10 8Z', '#dcebe2') + `<circle cx="-46" cy="-16" r="4" fill="${SNOW}"/><path d="M-34 -56Q-36 -84 -56 -86M-34 -56Q-32 -88 -12 -88" stroke="#e9f4ec" stroke-width="6" fill="none" stroke-linecap="round"/>`],   // 太平洋鲸
  [158, boat('#f3b94d')],
];
const sym = {
  m: P('M-28 12L0 -34L28 12Z', '#8db1ba') + P('M-28 12L0 -34L-4 12Z', '#56849a') + P('M-10 -17L0 -34L10 -17L3 -21L-3 -15Z', '#fbf6e6'), h: P('M-20 10L0 -22L20 10Z', '#dd9c34') + P('M-20 10L0 -22L-3 10Z', '#b9782b'),
  t: P('M-9 12L0 -22L9 12Z', '#3c8b69') + P('M-9 12L0 -22V12Z', '#2f7d63'), d: '<path d="M-26 6Q-13 -10 0 6Q13 -10 26 6" fill="none" stroke="#d18f35" stroke-width="5" stroke-linecap="round"/>',
};
const SYMBOLS = {   // [经度, 纬度]：山脉、丘陵、针叶林、沙漠
  m: [[79, 33], [84, 30.5], [90, 31], [95, 31.5], [76, 41], [81, 42.5], [87, 43], [88, 49], [93, 47.5], [43, 42.7], [9, 46.3], [-117, 51.5], [-113, 47], [-109, 43.5], [-106, 39.5], [-150, 63]],
  h: [[59, 54], [59.5, 58], [60, 62], [121, 50], [120, 46], [110, 34], [128, 57], [136, 62], [142, 65], [-80, 38], [-76, 41.5], [7, 61], [12, 64.5]],
  t: [[68, 60], [72, 62.5], [76, 59.5], [82, 61], [86, 58.5], [92, 60.5], [96, 57.5], [101, 61], [105, 58], [111, 60], [116, 57], [119, 62], [99, 65], [108, 65.5], [88, 64.5], [78, 65], [28, 62.5], [38, 61.5], [46, 58.5], [-122, 56], [-116, 58], [-108, 56.5], [-100, 55], [-92, 52], [-84, 50], [-74, 50.5], [-71, 53]],
  d: [[97, 42], [103, 43], [109, 42], [83, 39], [60, 41], [45, 24], [49, 21], [52, 28], [3, 24], [12, 22], [22, 24], [-112, 32]],
};
const symbols = Object.entries(SYMBOLS).flatMap(([k, l]) => l.map(([lon, lat]) => `<g transform="rotate(${90 - lon})translate(0 ${n(-R * Math.cos(lat * rad))})">${sym[k]}</g>`)).join('');
const lake = [[[103.7, 51.5], [105, 51.8], [107.5, 52.8], [109.3, 54.5], [109.8, 55.7]], [[-91.5, 46.8], [-88, 47.6], [-85, 47]], [[-87, 42], [-86.9, 45.5]], [[-82.5, 43.5], [-83, 45.6]]].map((l) => `<path d="M${l.map((q) => proj(q).map(Math.round).join(' ')).join('L')}" fill="none" stroke="#2f93a6" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"/>`).join('');
const V = R + 230, circle = (r, a) => `<circle r="${r}" ${a}/>`;
const globe = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-V} ${-V} ${2 * V} ${2 * V}"><defs><clipPath id="c"><circle r="${R}"/></clipPath></defs>
${MARKS.map(([lon, s]) => `<g transform="rotate(${90 - lon})translate(0 ${-R})">${s}</g>`).join('\n')}
<g clip-path="url(#c)">${circle(R, 'fill="#2f93a6"')}${circle(R * .9, 'fill="#28879c"')}${circle(R * .72, 'fill="#217a91"')}
<g fill="none" stroke="#d9f0ea" stroke-opacity=".22" stroke-width="2">${[15, 30, 45, 60, 75].map((l) => circle(n(R * Math.cos(l * rad)), '')).join('')}<path d="${Array.from({ length: 12 }, (_, i) => `M${n(R * .26 * Math.cos(i * 30 * rad))} ${n(R * .26 * Math.sin(i * 30 * rad))}L${n(R * Math.cos(i * 30 * rad))} ${n(R * Math.sin(i * 30 * rad))}`).join('')}"/></g>
<path d="${Object.keys(LAND).map(coast).join('')}" fill="none" stroke="#7cc8c6" stroke-opacity=".55" stroke-width="13" stroke-linejoin="round"/>
${Object.entries(lands).map(([k, d]) => d && `<path fill-rule="evenodd" d="${d}" fill="${LAND[k]}"/>`).join('\n')}${lake}${symbols}</g>
<circle r="${R - 3}" fill="none" stroke="#e8f6ee" stroke-opacity=".5" stroke-width="6"/></svg>`;
writeFileSync('assets/cover-globe.svg', globe);

/* ---------- 北天星图：以北天极为中心的方位投影（面向北方仰望，赤经顺时针增加），[赤经 h, 赤纬 °, 星等] ---------- */
const STARS = {
  UMa: [[11.062, 61.75, 1.8], [11.031, 56.38, 2.4], [11.897, 53.69, 2.4], [12.257, 57.03, 3.3], [12.900, 55.96, 1.8], [13.399, 54.93, 2.2], [13.792, 49.31, 1.9]],
  UMi: [[2.530, 89.26, 2.0], [17.537, 86.59, 4.3], [16.766, 82.04, 4.2], [15.734, 77.79, 4.3], [14.845, 74.16, 2.1], [15.345, 71.83, 3.0], [16.292, 75.76, 4.9]],
  Cas: [[0.153, 59.15, 2.3], [0.675, 56.54, 2.2], [0.945, 60.72, 2.5], [1.430, 60.24, 2.7], [1.907, 63.67, 3.4]],
  Cep: [[21.310, 62.59, 2.5], [21.478, 70.56, 3.2], [23.656, 77.63, 3.2], [22.828, 66.20, 3.5], [22.181, 58.20, 3.4]],
};
const LINES = { UMa: [[0, 1], [1, 2], [2, 3], [3, 0], [3, 4], [4, 5], [5, 6]], UMi: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 3]], Cas: [[0, 1], [1, 2], [2, 3], [3, 4]], Cep: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 0], [1, 3]] };
const K = 11, sky = ([ra, dec]) => { const a = (180 - (ra - 12.4) * 15) * rad, r = (90 - dec) * K; return [n(r * Math.cos(a)), n(-r * Math.sin(a))]; };
const star = ([x, y], m) => { const s = Math.max(3, 11 - m * 1.9), q = s * .3; return `M${n(x)} ${n(y - s)}L${n(x + q)} ${n(y - q)}L${n(x + s)} ${n(y)}L${n(x + q)} ${n(y + q)}L${n(x)} ${n(y + s)}L${n(x - q)} ${n(y + q)}L${n(x - s)} ${n(y)}L${n(x - q)} ${n(y - q)}Z`; };
writeFileSync('assets/cover-sky.svg', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-560 -560 1120 1120"><g fill="none" stroke="#cfe9e4"><g stroke-opacity=".16" stroke-width="1.5">${[10, 20, 30, 40, 50].map((d) => circle(d * K, '')).join('')}<path d="${Array.from({ length: 24 }, (_, i) => { const a = i * 15 * rad, s = i % 6 ? 490 : 110; return `M${n(s * Math.cos(a))} ${n(s * Math.sin(a))}L${n(550 * Math.cos(a))} ${n(550 * Math.sin(a))}`; }).join('')}"/></g>
<path stroke-opacity=".5" stroke-width="1.6" d="${Object.entries(LINES).flatMap(([k, l]) => l.map(([a, b]) => `M${sky(STARS[k][a]).join(' ')}L${sky(STARS[k][b]).join(' ')}`)).join('')}"/></g>
<path fill="#fff3d6" d="${Object.values(STARS).flat().map((s) => star(sky(s), s[2])).join('')}"/></svg>`);

/* ---------- 旅人：向右走，8 帧横排（每帧 200×260，脚底 y=250） ---------- */
const limb = (x, y, a1, a2, l1, l2, w, c, foot) => {
  const kx = x + l1 * Math.sin(a1), ky = y + l1 * Math.cos(a1), fx = kx + l2 * Math.sin(a2), fy = ky + l2 * Math.cos(a2);
  return `<path d="M${n(x)} ${n(y)}L${n(kx)} ${n(ky)}L${n(fx)} ${n(fy)}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>` + (foot ? `<path d="M${n(fx - 11)} ${n(fy - 6)}H${n(fx + 9)}Q${n(fx + 25)} ${n(fy - 2)} ${n(fx + 24)} ${n(fy + 10)}H${n(fx - 11)}Z" fill="${foot}"/>` : `<circle cx="${n(fx)}" cy="${n(fy)}" r="9" fill="#f6c9a0"/>`);
};
function frame(i) {
  const t = i / 8 * 2 * Math.PI, s = Math.sin(t), up = -3 * Math.abs(Math.cos(t)) + 2;
  const leg = (ph, c, f) => { const a = .5 * Math.sin(t + ph), lift = Math.max(0, Math.cos(t + ph)); return limb(98, 186, a, a - .9 * lift, 28, 27, 19, c, f); };
  return `<g transform="translate(${i * 200} ${n(up)})">${limb(92, 130, -.5 * -s * .9 + .1, .5 + .3 * s, 26, 24, 14, '#a93523')}${leg(Math.PI, '#173f54', '#0f2c3c')}${leg(0, '#22566e', '#173f54')}
<path d="M40 104Q36 96 46 94L74 92V176L48 174Q38 172 38 162Z" fill="#e9a93f"/><path d="M40 104Q36 96 46 94L54 93.5V174.5L48 174Q38 172 38 162Z" fill="#c27f2b"/><path d="M36 82L84 74L86 88L38 96Z" fill="#f7efda"/><path d="M36 82L46 80.4L48 94.4L38 96Z" fill="#cdbf9a"/>
<path d="M72 98Q96 84 120 98Q130 140 126 192Q98 204 70 192Q64 140 72 98Z" fill="#d9452f"/><path d="M72 98Q82 92 92 91Q82 140 90 198Q78 196 70 192Q64 140 72 98Z" fill="#b53826"/><path d="M68 160L127 160L127.5 171L68 171Z" fill="#8c2a1d"/>
<path d="M76 98Q100 112 124 96L126 108Q100 124 74 110Z" fill="#f3b94d"/><path d="M78 106L50 ${n(116 + 4 * s)}L46 ${n(132 + 6 * s)}L82 118Z" fill="#dd9c34"/>
<circle cx="102" cy="62" r="40" fill="#fbf3de"/><path d="M102 22A40 40 0 0 0 84 97.7Q66 62 102 22Z" fill="#d8cdb0"/><path d="M98 42H128Q141 44 141 60Q141 82 124 84H102Q90 82 90 64Q90 46 98 42Z" fill="#1d4f66"/><path d="M110 50H126Q133 52 133 62" fill="none" stroke="#a9dbd8" stroke-width="5" stroke-linecap="round"/><circle cx="70" cy="62" r="9" fill="#d9452f"/>
${limb(106, 122, .9 + .14 * s, 2.05, 27, 25, 15, '#e5553d')}<g transform="rotate(${n(-22 + 2 * s)} 146 118)"><path d="M126 108H160V124H126Z" fill="#e9a93f"/><path d="M160 104H180V128H160Z" fill="#f7cf7a"/><path d="M126 116H180V124H126Z" fill="#b9782b" fill-opacity=".45"/><path d="M180 102H185V130H180Z" fill="#173f54"/></g></g>`;
}
writeFileSync('assets/cover-walker.svg', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 260">${Array.from({ length: 8 }, (_, i) => `<svg x="${i * 200}" width="200" height="260" viewBox="${i * 200} 0 200 260">${frame(i)}</svg>`).join('\n')}</svg>`);

/* ---------- 月球与火星：平涂两阶，光从右侧来 ---------- */
const ball = (c, d, spots) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-100 -100 200 200"><clipPath id="c"><circle r="100"/></clipPath><g clip-path="url(#c)"><circle r="100" fill="${c}"/>${spots}<path d="M-110 -110H30A118 118 0 0 0 -10 110H-110Z" fill="${d}" fill-opacity=".5"/></g></svg>`;
const crater = ([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#cfc8ae"/><path d="M${x - r} ${y}A${r} ${r} 0 0 0 ${x + r} ${y}A${r} ${n(r * .72)} 0 0 1 ${x - r} ${y}Z" fill="#fffaea"/>`;
writeFileSync('assets/cover-moon.svg', ball('#efe8d0', '#8fb3b3', [[34, -42, 17], [58, 12, 11], [8, 20, 24], [44, 56, 14], [-34, -18, 15], [-20, 66, 12], [-4, -66, 9], [72, -22, 6]].map(crater).join('')));
writeFileSync('assets/cover-mars.svg', ball('#e5765a', '#7c3a3a', '<path d="M-60 -92Q0 -70 60 -92L40 -110H-40Z" fill="#fbf0dc"/><path d="M-20 -14Q20 -30 54 -8Q80 0 110 -14V10Q70 26 40 12Q10 2 -20 -14Z M10 46Q40 34 76 50Q50 64 10 46Z" fill="#b94f3d"/>'));
