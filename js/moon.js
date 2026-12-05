// 月球 Lite：程序化卡通月球贴图 + 场景配置。数据见 data/moon.js，通用场景见 planet.js
import * as THREE from 'three';
import { PlanetScene } from './planet.js';
import { MOON, MOON_TYPES } from '../data/moon.js';

// 月海（卡通示意位置与大小）：[纬度, 经度, 半径（度）]
const MARIA = [[18, -57, 24], [32.8, -15.6, 13], [28, 17.5, 8], [8.5, 31.4, 9], [17, 59, 6], [-21, -16, 10], [-4, 52, 8], [-15, 34, 5], [-53, -169, 22]];

export function paintMoon(size = 2048) {
  const W = size, H = size / 2, c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  ctx.fillStyle = '#d9d7e2'; ctx.fillRect(0, 0, W, H);
  const px = (lon) => (lon + 180) / 360 * W, py = (lat) => (90 - lat) / 180 * H;
  // 月海：深色柔和斑块（经度方向按纬度拉伸）
  for (const [lat, lon, r] of MARIA) {
    ctx.save();
    ctx.translate(px(lon), py(lat));
    ctx.scale(1 / Math.max(0.25, Math.cos(lat * Math.PI / 180)), 1);
    const rr = r / 180 * H;
    const g = ctx.createRadialGradient(0, 0, rr * 0.2, 0, 0, rr);
    g.addColorStop(0, '#8f8ca3'); g.addColorStop(0.8, '#9b98ad'); g.addColorStop(1, 'rgba(155,152,173,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, rr, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  // 环形山：圆圈 + 内部阴影
  const crater = (lat, lon, r, bold) => {
    const s = 1 / Math.max(0.25, Math.cos(lat * Math.PI / 180)), rr = r / 180 * H;
    ctx.save(); ctx.translate(px(lon), py(lat)); ctx.scale(s, 1);
    ctx.fillStyle = 'rgba(120,116,140,0.35)'; ctx.beginPath(); ctx.arc(0, 0, rr, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = bold ? '#fff' : 'rgba(255,255,255,0.7)'; ctx.lineWidth = bold ? 3 : 2; ctx.stroke();
    ctx.restore();
  };
  for (let i = 0; i < 260; i++) crater(rnd() * 170 - 85, rnd() * 360 - 180, 0.6 + rnd() * rnd() * 4.5, false);
  for (const m of MOON) if (m.type === 'crater') crater(m.lat, m.lon, 2.2, true);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}


export const createMoon = (renderer, opts) => new PlanetScene(renderer, { ...opts, kind: 'moon', items: MOON, types: MOON_TYPES, paint: paintMoon, start: [10, 15] });
