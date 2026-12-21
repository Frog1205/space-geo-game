// 猜地点 Lite（无场景图版）的纯函数：线索生成与遮名、球面距离、星级。线索全部来自 data/*.js 里已有的字段，不新增事实。
// 以后有了场景图，只需要把线索展示换成图片，评分逻辑不变。
import { CONTINENTS } from '../data/world.js';
import { LANDFORM_TYPES } from '../data/landforms.js';

export const ROUNDS = 5;
const SUFFIX = /(沙漠|山脉|高原|大峡谷|峡谷|瀑布|冰川|冰盖|雨林|草原|盆地|海沟|巨石|盐沼|火山|大裂谷|峡湾|山水|河|湖|山|峰|岛|礁|海)$/;

// 需要遮掉的写法：全名、去掉类型后缀的核心名、英文名，以及名字里任意连续 3 个字（如"珠穆朗玛峰"→"珠穆朗""穆朗玛""朗玛峰"）
export function nameVariants(item) {
  const v = new Set([item.name]);
  const core = item.name.replace(SUFFIX, '');
  if (core.length >= 2) v.add(core);
  if (item.en) v.add(item.en);
  for (let i = 0; i + 3 <= item.name.length; i++) v.add(item.name.slice(i, i + 3));
  // 名字只有 2 个字（北京、东京）时，3 字窗口不存在，全名已经在里面
  return [...v].filter(x => x.length >= 2).sort((a, b) => b.length - a.length);
}
export function maskName(text, item) {
  let t = String(text);
  for (const w of nameVariants(item)) t = t.split(w).join('这里');
  return t.replace(/(这里){2,}/g, '这里');
}

// 三条逐步变具体的线索
export function buildClues(item) {
  const cont = CONTINENTS[item.cont]?.name || '';
  if (item.kind === 'city') {
    return [
      `这是一座城市，在${cont}。`,
      maskName(item.geo, item),
      `都市区人口大约 ${item.pop} 万（近似值）。`,
    ];
  }
  const label = LANDFORM_TYPES[item.type]?.label || '地貌';
  return [
    `这是一处${label}，在${cont}。`,
    maskName(item.short, item),
    maskName(`关键数据：${item.stat}`, item),
  ];
}

export function haversineKm(lon1, lat1, lon2, lat2) {
  const r = Math.PI / 180, dLat = (lat2 - lat1) * r, dLon = (lon2 - lon1) * r;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.min(1, Math.sqrt(a)));
}
// 距离星级：≤300km 3 星、≤1000km 2 星、≤3000km 1 星；每多看一条线索少 1 星（最低 0）
export function starsFor(km, cluesUsed) {
  const base = km <= 300 ? 3 : km <= 1000 ? 2 : km <= 3000 ? 1 : 0;
  return Math.max(0, base - Math.max(0, cluesUsed - 1));
}
export const xpFor = (totalStars) => Math.min(30, totalStars * 2);

// 抽 n 个不重复的城市 / 地貌
export function pickTargets(items, n = ROUNDS, rnd = Math.random) {
  const pool = items.filter(i => !i.hidden && (i.kind === 'city' || i.kind === 'landform'));
  const a = [...pool];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a.slice(0, n);
}
