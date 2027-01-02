// 程序化生成卡通风格的星球贴图（等距圆柱投影）
// 大洲轮廓数据约 800KB，只有现场绘制贴图或点击识别区域时才需要，改为按需加载（标题页不再下载）
let CONTINENT_SHAPES = null, shapesPromise = null;
export function loadShapes() {
  if (CONTINENT_SHAPES) return Promise.resolve(CONTINENT_SHAPES);
  // 失败时清掉缓存的 Promise，下次调用会重新尝试加载
  if (!shapesPromise) {
    shapesPromise = import('../data/continent-shapes.js')
      .then((m) => (CONTINENT_SHAPES = m.CONTINENT_SHAPES))
      .catch((err) => { shapesPromise = null; throw err; });
  }
  return shapesPromise;
}
export const shapesReady = () => !!CONTINENT_SHAPES;
import { CONTINENTS, OCEANS } from '../data/world.js';

const CONT_KEYS = ['AS', 'EU', 'AF', 'NA', 'SA', 'OC', 'AN'];

// ---------- 大洋划分（简化版，适合教学展示） ----------
function atlanticWest(lat) {
  if (lat < -56) return -67;
  if (lat < -45) return -71.5;
  if (lat < -40) return -69;
  if (lat < 0) return -66;
  if (lat < 8) return -77;
  if (lat < 9.5) return -79.5;
  if (lat < 15) return -84;
  if (lat < 17) return -90;
  return -100;
}
function lerpLine(pts, lon) {
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, y0] = pts[i], [x1, y1] = pts[i + 1];
    if (lon >= x0 && lon <= x1) return y0 + (y1 - y0) * (lon - x0) / (x1 - x0);
  }
  return null;
}
const SUNDA = [[95, 6], [106, -6], [115, -8.5], [125, -9], [130, -10]];
function isIndian(lon, lat) {
  if (lon < 95) return true;
  if (lat >= 6) return lon < 99.5;
  if (lat >= -10) {
    if (lon > 130) return false;
    const y = lerpLine(SUNDA, lon);
    return y !== null && lat < y;
  }
  if (lat >= -20) return lon < 130;
  return lon < 147;
}
export function oceanAt(lon, lat) {
  if (lon >= 46 && lon <= 55.5 && lat >= 36.5 && lat <= 47.5) return 'LAKE';
  if (lat > 66) return 'ARC';
  const wb = atlanticWest(lat);
  const eb = lat < 30 ? 20 : 60;
  let o;
  if (lon > wb && lon < eb) o = 'ATL';
  else if (lon <= wb) o = 'PAC';
  else if (lat >= 30) o = 'PAC';
  else o = isIndian(lon, lat) ? 'IND' : 'PAC';
  return o;
}

// ---------- 工具 ----------
function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}
function hexToRgb(h) {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function shade(hex, f) {
  const [r, g, b] = hexToRgb(hex);
  const m = (v) => Math.max(0, Math.min(255, Math.round(f > 0 ? v + (255 - v) * f : v * (1 + f))));
  return `rgb(${m(r)},${m(g)},${m(b)})`;
}
function rand(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

function projector(W, H) {
  return { x: (lon) => (lon + 180) / 360 * W, y: (lat) => (90 - lat) / 180 * H };
}
function tracePolys(ctx, polys, P) {
  for (const poly of polys) {
    for (const ring of poly) {
      ctx.moveTo(P.x(ring[0][0]), P.y(ring[0][1]));
      for (let i = 1; i < ring.length; i++) ctx.lineTo(P.x(ring[i][0]), P.y(ring[i][1]));
      ctx.closePath();
    }
  }
}
function allLandPath(ctx, P) {
  ctx.beginPath();
  for (const k of CONT_KEYS) tracePolys(ctx, CONTINENT_SHAPES[k], P);
}
function polyline(ctx, P, pts) {
  ctx.beginPath();
  ctx.moveTo(P.x(pts[0][0]), P.y(pts[0][1]));
  for (let i = 1; i < pts.length; i++) ctx.lineTo(P.x(pts[i][0]), P.y(pts[i][1]));
}
function ellipse(ctx, P, lon, lat, rx, ry, rot = 0) {
  const sx = P.x(1) - P.x(0), sy = P.y(0) - P.y(1);
  ctx.beginPath();
  ctx.ellipse(P.x(lon), P.y(lat), rx * sx, ry * sy, rot, 0, Math.PI * 2);
}

// ---------- 地理装饰数据（卡通示意） ----------
const MOUNTAIN_RANGES = [
  [[73, 35.5], [78, 33], [81, 30.5], [86, 28], [92, 28], [96, 29]],
  [[-76, 8], [-78, 0], [-76, -12], [-69, -18], [-70, -30], [-71, -40], [-73, -50]],
  [[-140, 61], [-124, 53], [-115, 46], [-109, 41], [-106, 35]],
  [[70, 42], [80, 42.5], [88, 43.5]],
  [[6, 45], [10, 46.5], [14, 47]],
  [[59, 51], [60, 60], [63, 68]],
  [[-8, 30.5], [0, 34], [8, 36]],
  [[145.5, -16], [150, -25], [149, -35], [146.5, -37.5]],
  [[45, 36], [51, 30.5], [57, 27.5]],
  [[40, 43.5], [48, 41]],
  [[-84.5, 34], [-79, 38.5], [-73, 43]],
  [[78, 36], [88, 36.5], [98, 35]],
];
const HIGHLANDS = [
  [88, 33, 13, 4.5], [39, 9, 3.5, 4], [-48, -15, 9, 6], [-62, 5, 4, 2.5], [34, -3, 4, 6], [65, 37, 4, 3],
];
const DESERTS = [
  [13, 23, 22, 7], [47, 22, 9, 6], [105, 43, 10, 3.5], [83, 39, 6, 2.2], [71, 27, 3.5, 2.5], [57, 32, 5, 3],
  [22, -23, 5.5, 5], [15, -24, 1.8, 6], [128, -25, 13, 6.5], [-69.5, -23, 1.3, 5.5], [-68, -45, 3, 5],
  [-113, 33, 4, 3.5], [-117, 40, 3, 3], [60, 41, 6, 3], [97, 37, 4, 1.8], [-78.5, -10, 1, 6],
];
const RAINFORESTS = [[-62, -4, 13, 7], [22, 0, 9, 5], [112, 1, 12, 6], [140, -5, 6, 3], [97, 18, 4, 5]];
const LAKES_POLY = [
  [[-92.1, 46.7], [-89.5, 48.0], [-88.0, 48.8], [-86.0, 48.7], [-84.6, 47.0], [-84.6, 46.5], [-86.5, 46.4], [-88.5, 47.0], [-90.5, 46.6]],
  [[-87.8, 45.9], [-87.0, 45.6], [-87.2, 44.0], [-87.8, 42.5], [-87.5, 41.7], [-86.6, 41.9], [-86.3, 43.5], [-86.0, 45.0], [-85.0, 45.8], [-86.5, 46.0]],
  [[-84.5, 46.0], [-83.5, 46.2], [-81.5, 45.9], [-80.2, 45.3], [-81.6, 44.6], [-81.7, 43.2], [-82.4, 43.0], [-82.7, 44.0], [-83.4, 44.4], [-83.5, 45.5]],
  [[-83.4, 41.7], [-82.0, 41.5], [-80.5, 42.0], [-79.0, 42.8], [-79.3, 42.9], [-81.0, 42.6], [-82.5, 42.0]],
  [[-79.8, 43.3], [-78.5, 43.4], [-76.6, 43.3], [-76.2, 44.1], [-77.5, 44.0], [-79.4, 43.7]],
];
const LAKES_ELL = [[33, -1, 1.6, 1.4], [-69.4, -15.8, 0.6, 0.4], [-20, 0, 0, 0]].filter(l => l[2] > 0);
const LAKES_LINE = [
  [[[104, 51.6], [106, 52.3], [108, 53.5], [109.5, 55.0], [109.7, 55.7]], 0.9],
  [[[29.2, -3.4], [29.5, -6], [30.5, -8.6]], 0.6],
  [[[34.4, -9.5], [34.6, -12], [35.2, -14.3]], 0.6],
];
const RIVERS = [
  [[33.2, 0.4], [32.5, 3.5], [31.6, 9.5], [32.5, 15.6], [33.5, 18.0], [31.8, 21.5], [32.9, 24.1], [32.7, 26.0], [31.2, 30.0], [31.0, 31.3]],
  [[37.3, 12.0], [35, 12], [32.5, 15.6]],
  [[-78, -9], [-73.5, -4.5], [-70, -4.2], [-65, -3.3], [-60, -3.1], [-56, -2.5], [-52, -1.8], [-49.5, -0.3]],
  [[91, 33.5], [97, 33], [99.5, 28], [100.2, 26.8], [102.5, 26.2], [104.6, 28.8], [106.5, 29.6], [111.3, 30.7], [112.9, 29.5], [114.3, 30.6], [116, 29.8], [117.5, 30.8], [118.8, 32.1], [121.8, 31.3]],
  [[96.0, 35.0], [99.5, 35.5], [101.7, 36.0], [103.8, 36.1], [106, 37.5], [106.4, 39.5], [107, 40.6], [109.9, 40.5], [111.2, 40.0], [110.5, 37.0], [110.4, 35.6], [110.4, 34.6], [113.6, 34.9], [116.5, 35.5], [117, 36.7], [118.9, 37.8]],
  [[-95.2, 47.2], [-93.2, 45.0], [-91.2, 43.5], [-91.0, 40.5], [-90.2, 38.6], [-89.2, 37.0], [-90.1, 35.1], [-91.2, 32.3], [-91.4, 31.0], [-90.1, 30.0], [-89.3, 29.2]],
  [[-111.5, 45.9], [-104.0, 47.8], [-100.8, 46.8], [-96.0, 41.3], [-94.6, 39.1], [-90.2, 38.8]],
  [[26.0, -11.0], [27.2, -6.0], [25.2, 0.5], [23.0, 2.0], [19.5, 1.5], [16.5, -1.0], [15.3, -4.3], [12.3, -6.0]],
  [[79.0, 30.0], [80.3, 26.4], [83.0, 25.3], [85.1, 25.6], [88.0, 24.8], [89.5, 23.0], [90.5, 22.0]],
  [[33, 57], [38, 57.6], [44, 56.3], [48.5, 55.8], [49, 53.2], [46, 51.5], [44.5, 48.7], [47.8, 45.8]],
  [[8.5, 48], [13, 48.6], [17, 48.1], [19, 47.5], [19, 45.3], [21.5, 44.6], [25, 43.7], [28, 45.2], [29.7, 45.2]],
  [[148, -36.5], [144, -36], [141, -34.2], [139.7, -34.2], [139.3, -35.6]],
  [[-10.7, 9.1], [-8, 12.6], [-4, 14.5], [-3, 16.8], [0, 16.3], [4, 12], [6.7, 8], [6.2, 4.3]],
  [[94.5, 33.5], [98.5, 30], [99.5, 25], [101, 21], [104.5, 17.5], [105.8, 15], [105.5, 12], [106.5, 10]],
  [[100, 51], [104, 52], [105, 55], [103, 58.5], [93, 59], [87, 61], [86, 67], [82, 72.5]],
];

// ---------- 地球贴图 ----------
let oceanCache = {};
function oceanLayer(colored) {
  const key = colored ? 'c' : 'p';
  if (oceanCache[key]) return oceanCache[key];
  const w = 1024, h = 512;
  const c = makeCanvas(w, h), ctx = c.getContext('2d');
  const img = ctx.createImageData(w, h);
  const cols = {};
  for (const [k, o] of Object.entries(OCEANS)) cols[k] = hexToRgb(o.color);
  cols.LAKE = hexToRgb('#6EC6F0');
  const plain = hexToRgb('#4AA8E0');
  const rnd = rand(7);
  for (let y = 0; y < h; y++) {
    const lat = 90 - (y + 0.5) / h * 180;
    for (let x = 0; x < w; x++) {
      const lon = (x + 0.5) / w * 360 - 180;
      const o = oceanAt(lon, lat);
      let col = colored ? cols[o] : (o === 'LAKE' ? cols.LAKE : plain);
      let f = 1 - Math.abs(lat) / 900;
      if (colored && lat < -60 && o !== 'LAKE') col = [col[0] * 0.82, col[1] * 0.9, col[2] * 0.97];
      const n = (rnd() - 0.5) * 6;
      const i = (y * w + x) * 4;
      img.data[i] = col[0] * f + n; img.data[i + 1] = col[1] * f + n; img.data[i + 2] = col[2] * f + n; img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  oceanCache[key] = c;
  return c;
}

export function paintEarth({ size = 4096, style = 'continent', oceans = true } = {}) {
  if (!CONTINENT_SHAPES) throw new Error('paintEarth 需要先 await loadShapes()');
  const W = size, H = size / 2;
  const P = projector(W, H);
  const k = W / 4096; // 线宽比例
  const canvas = makeCanvas(W, H);
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(oceanLayer(oceans), 0, 0, W, H);

  // 大洋分界虚线（南大洋）
  if (oceans) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.setLineDash([14 * k, 14 * k]);
    ctx.lineWidth = 3 * k;
    ctx.beginPath(); ctx.moveTo(0, P.y(-60)); ctx.lineTo(W, P.y(-60)); ctx.stroke();
    ctx.restore();
  }

  // 卡通波纹
  const r = rand(42);
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 3 * k; ctx.lineCap = 'round';
  for (let i = 0; i < 900; i++) {
    const x = r() * W, y = H * 0.08 + r() * H * 0.84;
    const s = (10 + r() * 14) * k;
    ctx.beginPath();
    ctx.arc(x, y, s, Math.PI * 1.15, Math.PI * 1.85);
    ctx.arc(x + s * 1.6, y, s, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
  }
  ctx.restore();

  // 浅海光晕
  ctx.save();
  ctx.lineJoin = 'round';
  allLandPath(ctx, P);
  ctx.strokeStyle = 'rgba(190,240,255,0.35)'; ctx.lineWidth = 26 * k; ctx.stroke();
  ctx.strokeStyle = 'rgba(220,250,255,0.45)'; ctx.lineWidth = 11 * k; ctx.stroke();
  ctx.restore();

  // 陆地图层（在单独画布上绘制，装饰只落在陆地内）
  const land = makeCanvas(W, H), lc = land.getContext('2d');
  if (style === 'continent') {
    for (const key of CONT_KEYS) {
      lc.beginPath(); tracePolys(lc, CONTINENT_SHAPES[key], P);
      lc.fillStyle = CONTINENTS[key].color; lc.fill('evenodd');
    }
  } else {
    allLandPath(lc, P);
    lc.fillStyle = '#8FD16A'; lc.fill('evenodd');
  }
  lc.globalCompositeOperation = 'source-atop';

  if (style === 'natural') {
    // 纬度带：苔原 / 冰原
    let g = lc.createLinearGradient(0, P.y(80), 0, P.y(50));
    g.addColorStop(0, '#F4F8FB'); g.addColorStop(0.35, '#C9D8C0'); g.addColorStop(0.7, '#6FB46A'); g.addColorStop(1, 'rgba(111,180,106,0)');
    lc.fillStyle = g; lc.fillRect(0, P.y(84), W, P.y(50) - P.y(84));
    lc.fillStyle = '#F4F8FB'; lc.fillRect(0, P.y(-60), W, H - P.y(-60));
    lc.beginPath(); tracePolys(lc, CONTINENT_SHAPES.ICE, P); lc.fillStyle = '#F4F8FB'; lc.fill('evenodd');
    lc.beginPath(); tracePolys(lc, CONTINENT_SHAPES.AN, P); lc.fill('evenodd');
    for (const [lon, lat, rx, ry] of RAINFORESTS) {
      lc.save(); lc.filter = `blur(${10 * k}px)`;
      ellipse(lc, P, lon, lat, rx, ry); lc.fillStyle = '#3E9E4F'; lc.fill(); lc.restore();
    }
    for (const [lon, lat, rx, ry] of DESERTS) {
      lc.save(); lc.filter = `blur(${12 * k}px)`;
      ellipse(lc, P, lon, lat, rx, ry); lc.fillStyle = '#F2D38A'; lc.fill(); lc.restore();
    }
    // 沙丘点缀
    lc.strokeStyle = 'rgba(214,160,80,0.55)'; lc.lineWidth = 3 * k;
    const rr = rand(3);
    for (const [lon, lat, rx, ry] of DESERTS) {
      for (let i = 0; i < rx * ry * 0.6; i++) {
        const a = rr() * Math.PI * 2, d = Math.sqrt(rr()) * 0.8;
        const x = P.x(lon + Math.cos(a) * rx * d), y = P.y(lat + Math.sin(a) * ry * d), s = 9 * k;
        lc.beginPath(); lc.arc(x, y, s, Math.PI * 1.2, Math.PI * 1.8); lc.stroke();
      }
    }
  } else {
    // 大洲模式下的冰盖轻微提亮
    lc.beginPath(); tracePolys(lc, CONTINENT_SHAPES.ICE, P);
    lc.fillStyle = 'rgba(255,255,255,0.55)'; lc.fill('evenodd');
  }

  // 高原（仅自然风貌）
  if (style === 'natural') {
    for (const [lon, lat, rx, ry] of HIGHLANDS) {
      lc.save(); lc.filter = `blur(${14 * k}px)`; lc.globalAlpha = 0.7;
      ellipse(lc, P, lon, lat, rx, ry); lc.fillStyle = '#C9A46A'; lc.fill(); lc.restore();
    }
  }
  // 山脉：沿山脉走向排列卡通"▲"符号
  const deg = P.x(1) - P.x(0);
  const peaks = [];
  for (const pts of MOUNTAIN_RANGES) {
    for (let i = 0; i < pts.length - 1; i++) {
      const [x0, y0] = pts[i], [x1, y1] = pts[i + 1];
      const len = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.round(len / 2.3));
      for (let j = 0; j < n; j++) {
        const t = (j + 0.5) / n;
        peaks.push([x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, ((i * 7 + j * 3) % 5) / 5]);
      }
    }
  }
  peaks.sort((a, b) => b[1] - a[1]);
  for (const [lon, lat, v] of peaks) {
    const x = P.x(lon), y = P.y(lat), w = (1.5 + v * 0.6) * deg, h = (1.3 + v * 0.7) * deg;
    lc.beginPath(); lc.moveTo(x - w / 2, y + h / 2); lc.lineTo(x, y - h / 2); lc.lineTo(x + w / 2, y + h / 2); lc.closePath();
    lc.fillStyle = style === 'natural' ? '#A8743F' : 'rgba(120,80,40,0.55)'; lc.fill();
    lc.lineWidth = 2 * k; lc.strokeStyle = style === 'natural' ? '#6d4522' : 'rgba(90,55,25,0.6)'; lc.stroke();
    lc.beginPath(); lc.moveTo(x - w * 0.18, y - h * 0.14); lc.lineTo(x, y - h / 2); lc.lineTo(x + w * 0.18, y - h * 0.14); lc.closePath();
    lc.fillStyle = 'rgba(255,255,255,0.95)'; lc.fill();
  }

  // 河流
  lc.strokeStyle = style === 'natural' ? '#3FA2E0' : 'rgba(40,140,220,0.85)';
  lc.lineWidth = 5 * k;
  for (const pts of RIVERS) { polyline(lc, P, pts); lc.stroke(); }
  // 湖泊
  lc.fillStyle = '#5BB8EC'; lc.strokeStyle = '#5BB8EC';
  for (const pts of LAKES_POLY) { polyline(lc, P, pts); lc.closePath(); lc.fill(); }
  for (const [lon, lat, rx, ry] of LAKES_ELL) { ellipse(lc, P, lon, lat, rx, ry); lc.fill(); }
  for (const [pts, w] of LAKES_LINE) { polyline(lc, P, pts); lc.lineWidth = w * (P.x(1) - P.x(0)); lc.stroke(); }

  ctx.drawImage(land, 0, 0);

  // 卡通描边
  ctx.save();
  ctx.lineJoin = 'round';
  if (style === 'continent') {
    for (const key of CONT_KEYS) {
      ctx.beginPath(); tracePolys(ctx, CONTINENT_SHAPES[key], P);
      ctx.strokeStyle = shade(CONTINENTS[key].color, -0.45); ctx.lineWidth = 3.2 * k; ctx.stroke();
    }
  } else {
    allLandPath(ctx, P);
    ctx.strokeStyle = '#3d7a3a'; ctx.lineWidth = 3 * k; ctx.stroke();
  }
  ctx.restore();
  return canvas;
}

// 大洲 ID 图（点击拾取用）
let idMap = null;
export function buildIdMap() {
  const w = 2048, h = 1024;
  const c = makeCanvas(w, h), ctx = c.getContext('2d', { willReadFrequently: true });
  const P = projector(w, h);
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w, h);
  CONT_KEYS.forEach((key, i) => {
    ctx.beginPath(); tracePolys(ctx, CONTINENT_SHAPES[key], P);
    ctx.fillStyle = `rgb(${(i + 1) * 30},0,0)`; ctx.fill('evenodd');
  });
  // 主要湖泊视为水体
  ctx.fillStyle = '#000';
  for (const pts of LAKES_POLY) { polyline(ctx, P, pts); ctx.closePath(); ctx.fill(); }
  const px = ctx.getImageData(0, 0, w, h).data, ids = new Uint8Array(w * h);
  for (let i = 0; i < ids.length; i++) ids[i] = Math.round(px[i * 4] / 30);   // 0=水体，1–7=大洲序号
  idMap = { w, h, ids };
  return idMap;
}
// 预烘焙区域图（tools/bake-region-grid.cjs 生成，行程编码，约 30KB），点击识别不再需要 800KB 轮廓数据
function decodeGrid(g) {
  const bin = atob(g.runs), ids = new Uint8Array(g.w * g.h);
  let o = 0;
  for (let i = 0; i + 1 < bin.length; i += 2) {
    const v = bin.charCodeAt(i) | (bin.charCodeAt(i + 1) << 8), n = (v >> 3) + 1, id = v & 7;
    ids.fill(id, o, o + n); o += n;
  }
  return { w: g.w, h: g.h, ids };
}
let gridPromise = null;
function loadGrid() {
  if (idMap) return Promise.resolve();
  if (!gridPromise) {
    gridPromise = import('../data/region-grid.js')
      .then((m) => { idMap = decodeGrid(m.REGION_GRID); })
      .catch((err) => { gridPromise = null; throw err; });
  }
  return gridPromise;
}
// 加载点击识别所需数据：优先预烘焙区域图；失败时退回到轮廓数据现场绘制
export function loadRegions() {
  if (idMap) return Promise.resolve();
  return loadGrid().catch(() => loadShapes().then(() => { if (!idMap) buildIdMap(); }));
}
export function regionAt(lon, lat) {
  if (!idMap) {
    if (!CONTINENT_SHAPES) return { kind: 'unknown' };   // 数据还在加载
    buildIdMap();
  }
  const x = Math.min(idMap.w - 1, Math.max(0, Math.floor((lon + 180) / 360 * idMap.w)));
  const y = Math.min(idMap.h - 1, Math.max(0, Math.floor((90 - lat) / 180 * idMap.h)));
  const v = idMap.ids[y * idMap.w + x] * 30;
  if (v < 15) {
    const o = oceanAt(lon, lat);
    if (o === 'LAKE') return { kind: 'lake' };
    if (lat < -60) return { kind: 'ocean', key: 'SOU', parent: o };
    return { kind: 'ocean', key: o };
  }
  const i = Math.max(0, Math.min(6, Math.round(v / 30) - 1));
  return { kind: 'continent', key: CONT_KEYS[i] };
}

// ---------- 月球 / 火星（星际枢纽用） ----------
export function paintMoon(size = 1024) {
  const W = size, H = size / 2, c = makeCanvas(W, H), ctx = c.getContext('2d');
  ctx.fillStyle = '#C9CCD6'; ctx.fillRect(0, 0, W, H);
  const r = rand(11);
  ctx.filter = `blur(${W / 120}px)`;
  for (let i = 0; i < 14; i++) {
    ctx.fillStyle = 'rgba(120,124,140,0.55)';
    ctx.beginPath();
    ctx.ellipse(W * (0.25 + r() * 0.5) + (r() > 0.5 ? 0 : W * 0.0), H * (0.25 + r() * 0.5), W * (0.03 + r() * 0.05), H * (0.05 + r() * 0.08), r() * 3, 0, 7);
    ctx.fill();
  }
  ctx.filter = 'none';
  for (let i = 0; i < 160; i++) {
    const x = r() * W, y = H * 0.08 + r() * H * 0.84, s = (2 + Math.pow(r(), 3) * 26) * W / 1024;
    ctx.fillStyle = 'rgba(150,154,168,0.9)'; ctx.beginPath(); ctx.arc(x, y, s, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(235,238,245,0.8)'; ctx.lineWidth = Math.max(1, s * 0.25);
    ctx.beginPath(); ctx.arc(x, y, s, Math.PI * 0.9, Math.PI * 1.9); ctx.stroke();
  }
  return c;
}

export function paintMars(size = 1024) {
  const W = size, H = size / 2, c = makeCanvas(W, H), ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#E9875A'); g.addColorStop(0.5, '#D9653B'); g.addColorStop(1, '#E07B4F');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  const r = rand(5);
  ctx.filter = `blur(${W / 90}px)`;
  for (let i = 0; i < 18; i++) {
    ctx.fillStyle = 'rgba(140,60,35,0.5)';
    ctx.beginPath(); ctx.ellipse(r() * W, H * (0.3 + r() * 0.45), W * (0.03 + r() * 0.07), H * (0.03 + r() * 0.06), r() * 3, 0, 7); ctx.fill();
  }
  ctx.filter = 'none';
  // 水手号峡谷
  ctx.strokeStyle = 'rgba(110,40,20,0.8)'; ctx.lineWidth = W / 220; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(W * 0.55, H * 0.52); ctx.bezierCurveTo(W * 0.6, H * 0.5, W * 0.66, H * 0.56, W * 0.72, H * 0.55); ctx.stroke();
  // 奥林帕斯山
  ctx.fillStyle = '#F2A378'; ctx.beginPath(); ctx.arc(W * 0.4, H * 0.4, W * 0.018, 0, 7); ctx.fill();
  ctx.strokeStyle = '#9b4426'; ctx.lineWidth = W / 500; ctx.stroke();
  // 极冠
  ctx.fillStyle = '#FFF6EE';
  ctx.fillRect(0, 0, W, H * 0.06); ctx.fillRect(0, H * 0.95, W, H * 0.05);
  return c;
}
