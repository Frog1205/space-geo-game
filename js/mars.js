// 火星 Lite：程序化卡通火星贴图 + 场景配置。数据见 data/mars.js，通用场景见 planet.js
import * as THREE from 'three';
import { PlanetScene } from './planet.js';
import { MARS, MARS_TYPES } from '../data/mars.js';

// 暗色区域 [纬度, 经度, 半径（度）, 颜色]
const DARK = [[8.4, 69.5, 12, '#8e4a30'], [55, -20, 22, '#9a5234'], [-40, 20, 18, '#9a5234'], [-25, 100, 14, '#97502f'], [10, -140, 12, '#9a5234']];
const LIGHT = [[-42.4, 70.5, 14, '#e0b184'], [-49, -43, 9, '#e3b98f'], [46.7, 117.5, 18, '#cf7b4e']];
const VOLCANO = [[18.65, -133.8, 5.5], [1, -113, 4], [11, -104.5, 3], [-9, -121, 3.5], [25, 147, 4]];

export function paintMars(size = 2048) {
  const W = size, H = size / 2, c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  let seed = 11; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  ctx.fillStyle = '#c4683f'; ctx.fillRect(0, 0, W, H);
  const px = (lon) => (lon + 180) / 360 * W, py = (lat) => (90 - lat) / 180 * H;
  const blob = (lat, lon, r, col) => {
    ctx.save(); ctx.translate(px(lon), py(lat)); ctx.scale(1 / Math.max(0.25, Math.cos(lat * Math.PI / 180)), 1);
    const rr = r / 180 * H, g = ctx.createRadialGradient(0, 0, rr * 0.2, 0, 0, rr);
    g.addColorStop(0, col); g.addColorStop(0.75, col); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.globalAlpha = 0.9; ctx.beginPath(); ctx.arc(0, 0, rr, 0, Math.PI * 2); ctx.fill(); ctx.restore();
  };
  for (const [la, lo, r, col] of DARK) blob(la, lo, r, col);
  for (const [la, lo, r, col] of LIGHT) blob(la, lo, r, col);
  // 火山：浅色圆 + 白边
  for (const [la, lo, r] of VOLCANO) {
    blob(la, lo, r, '#d98d62');
    ctx.save(); ctx.translate(px(lo), py(la)); ctx.scale(1 / Math.max(0.25, Math.cos(la * Math.PI / 180)), 1);
    ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 0, r / 180 * H * 0.55, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
  }
  // 水手谷：一条深色长带
  ctx.save(); ctx.strokeStyle = '#6e3320'; ctx.lineCap = 'round'; ctx.lineWidth = H * 0.018;
  ctx.beginPath(); ctx.moveTo(px(-95), py(-9)); ctx.quadraticCurveTo(px(-75), py(-16), px(-45), py(-12)); ctx.stroke(); ctx.restore();
  // 撞击坑
  for (let i = 0; i < 200; i++) {
    const lat = rnd() * 150 - 75, lon = rnd() * 360 - 180, rr = (0.6 + rnd() * rnd() * 4) / 180 * H;
    ctx.save(); ctx.translate(px(lon), py(lat)); ctx.scale(1 / Math.max(0.25, Math.cos(lat * Math.PI / 180)), 1);
    ctx.fillStyle = 'rgba(110,50,30,0.28)'; ctx.beginPath(); ctx.arc(0, 0, rr, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,220,190,0.55)'; ctx.lineWidth = 2; ctx.stroke(); ctx.restore();
  }
  // 极冠
  for (const [lat, dir] of [[90, 1], [-90, -1]]) {
    const g = ctx.createLinearGradient(0, py(lat), 0, py(lat - dir * 14));
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.7, '#f4f7ff'); g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fillRect(0, dir > 0 ? 0 : H - H * 14 / 180, W, H * 14 / 180);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

export const createMars = (renderer, opts) => new PlanetScene(renderer, { ...opts, kind: 'mars', items: MARS, types: MARS_TYPES, paint: paintMars, start: [-60, 10] });
