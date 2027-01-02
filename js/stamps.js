// 护照印章与奖章的绘制（图鉴和盖章动画共用；含大洲剪影数据，按需加载）
import { progress } from './progress.js';
import { CONTINENTS, OCEANS } from '../data/world.js';
import { LANDFORM_TYPES } from '../data/landforms.js';
import { LANDFORM_EN } from '../data/landform-en.js';
import { SILHOUETTES } from '../data/silhouettes.js';
import { ico, icoOf } from './icons.js';

// 印章：发现后盖上墨水章（颜色按大洲，形状与倾角由 id 决定，每次打开都一样）；没去过的只留空位
const INK = { AS: '#b3382a', EU: '#2b5c8f', AF: '#a2601a', NA: '#2c7558', SA: '#a13459', OC: '#157078', AN: '#48687a' };
const SHAPES = ['box', 'round', 'notch', 'arch', 'oval'];   // 后两种放不下长地名
const hash = (s) => [...String(s)].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7);
function skyline(h) {   // 城市章：由 id 生成的天际线，同一座城市永远同一张
  let x = 2, d = 'M2 40'; const r = () => { h = (h * 1103515245 + 12345) >>> 0; return (h >>> 8) / 16777216; };
  while (x < 94) { const w = 7 + r() * 9, y = 40 - (8 + r() * 26), t = r(), x2 = Math.min(98, x + w), m = (x + x2) / 2; d += t < .2 ? `V${y + 5}L${m} ${y - 4}L${x2} ${y + 5}` : t < .34 ? `V${y}H${m}V${y - 8}V${y}H${x2}` : t < .5 ? `V${y + 4}Q${m} ${y - 5} ${x2} ${y + 4}` : `V${y}H${x2}`; d = d.replace(/\d+\.\d+/g, (v) => (+v).toFixed(1)); x = x2; if (r() < .25) { d += 'V40'; x += 2; d += `H${x.toFixed(1)}`; } }
  return `<svg class="pic city" viewBox="0 0 100 42" aria-hidden="true"><path d="${d}V40H2Z"/></svg>`;
}
const LL = (v, a, b) => `${Math.abs(v).toFixed(1)}°${v >= 0 ? a : b}`;
const day = (id) => { const t = progress.state.found[id]; if (!(t > 1e12)) return ''; const d = new Date(t); return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`; };
export function stampCell(item) {
  const yes = progress.isFound(item.id), veil = item.hidden && !yes, h = hash(item.id);
  const pic = veil ? ico('help', 'pic') : item.kind === 'continent' ? `<svg class="pic land" viewBox="0 0 100 100" aria-hidden="true"><path d="${SILHOUETTES[item.key]}"/></svg>` : item.kind === 'city' ? skyline(h) : ico(item.kind === 'ocean' ? 'wave' : item.art || icoOf(LANDFORM_TYPES[item.type]?.icon) || 'pin', 'pic');
  const en = veil ? '' : item.en || LANDFORM_EN[item.id] || CONTINENTS[item.key]?.en || OCEANS[item.key]?.en || '';
  const shape = item.kind === 'continent' ? 'visa' : item.kind === 'ocean' ? 'oval' : SHAPES[h % (en.length > 13 || item.name.length > 5 ? 3 : SHAPES.length)];
  const ink = item.kind === 'ocean' ? '#1f6796' : INK[item.cont || item.key] || INK.OC;
  return `<div class="stampcell ${yes ? 'yes' : 'no'} s-${shape}" data-id="${item.id}" style="--ink2:${ink};--tilt:${(h >> 4) % 7 - 3}deg">${pic}<span class="n">${veil ? '？？？' : item.name}</span>${en ? `<span class="en" aria-hidden="true">${en}</span>` : ''}<span class="d">${yes ? day(item.id) || '已到访' : item.sub || (item.kind === 'city' || item.kind === 'landform' ? `${LL(item.lat, 'N', 'S')} ${LL(item.lon, 'E', 'W')}` : '待盖章')}</span></div>`;
}
export const medal = (icon) => `<span class="medal">${ico(icoOf(icon) || 'star')}</span>`;
