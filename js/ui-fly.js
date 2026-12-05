// 飞到某个地点：已发现的直接打开卡片；未发现的只高亮并提示（不自动发现、不给 XP）。图鉴、搜索和"下一站"提示共用
import { progress } from './progress.js';
import { sfx } from './audio.js';

export function makeFlyToPlace(ctx) {
  const { say, earth, openCard, closeCard, stopDetective } = ctx;
  return function flyToPlace(entry) {
    if (ctx.quest) stopDetective();
    const big = entry.item.kind === 'continent' || entry.item.kind === 'ocean';
    earth.flyTo(entry.item.lon, entry.item.lat, big ? 2.6 : 1.7);
    sfx.whoosh();
    if (progress.isFound(entry.item.id)) openCard(entry.item);
    else { closeCard(); earth.select(entry.item.id); say(`<b>${entry.item.name}</b> 就在这里！点击它来收集印章吧。`); }
  };
}
