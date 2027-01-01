// 庆祝动画：发现地点时盖护照章；升级 / 徽章 / 走完路线时给庆祝弹窗换上对应的画面
import { progress, allItems } from './progress.js';
import { isReduced } from './motion.js';
import { sfx } from './audio.js';
import { stampCell, medal } from './stamps.js';

const LABEL = { continent: '大洲', ocean: '大洋', landform: '地貌', city: '城市' }, SPACE = { moon: ['月球', 15], mars: ['火星', 15], gal: ['银河系', 10] };
const TOOL = '<svg class="stp-tool" viewBox="0 0 132 150" aria-hidden="true"><path d="M52 10a14 14 0 0 1 28 0c0 14-7 20-7 38h-14c0-18-7-24-7-38z" fill="#b9733c"/><path d="M52 10a14 14 0 0 1 12-13.8V48h-5c0-18-7-24-7-38z" fill="#8d5429"/><path d="M34 48h64l8 24H26z" fill="#d08f52"/><path d="M34 48h26l-4 24H26z" fill="#a9683a"/><path d="M14 72h104v20H14z" fill="#17384a"/><path d="M14 72h40v20H14z" fill="#0d2733"/><path d="M18 92h96v8H18z" fill="#cf3d28"/></svg>';
let live = null;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function tally(item) {   // "城市 12/91"
  const sp = SPACE[String(item.id).split('-')[0]];
  if (sp) return [sp[0], Object.keys(progress.state.found).filter((k) => k.startsWith(item.id.split('-')[0] + '-')).length, sp[1]];
  const all = allItems().filter((i) => i.kind === item.kind && !(i.hidden && !progress.isFound(i.id)));
  return [LABEL[item.kind] || '地点', all.filter((i) => progress.isFound(i.id)).length, all.length];
}
// 画面中心：避开右侧 / 底部的知识卡；放不下就叠在卡片上沿（很快会飞走）
function spot() {
  const c = document.querySelector('#card:not(.hidden)')?.getBoundingClientRect(), W = innerWidth, H = innerHeight;
  if (c && c.left > 300) return [c.left / 2, H * .5];
  return [W / 2, Math.max(190, Math.min(H * .5, c ? c.top - 20 : H * .5))];
}
// 返回的 Promise 在印章飞走后完成。连续发现时上一张立即收起，不排队
export async function stampPage(item, amount) {
  live?.remove();
  const el = live = document.createElement('div'), calm = isReduced(), [x, y] = spot(), [name, n, total] = tally(item);
  el.className = 'stp'; el.style.left = x + 'px'; el.style.top = y + 'px';
  const blots = calm ? '' : Array.from({ length: 9 }, (_, i) => { const a = i / 9 * 6.283 + .3, r = 92 + (i * 37) % 34; return `<i class="stp-blot" style="--x:${(Math.cos(a) * r * 1.15).toFixed(0)}px;--y:${(Math.sin(a) * r * .85).toFixed(0)}px"></i>`; }).join('');
  el.innerHTML = `<div class="stp-page">${stampCell(item)}<p class="stp-n"><span>${name} ${n}/${total}</span><span>+${amount} XP</span></p></div>${blots}${TOOL}`;
  el.style.setProperty('--ink2', el.querySelector('.stampcell').style.getPropertyValue('--ink2')); el.setAttribute('aria-hidden', 'true');   // 读屏由 #toasts 的经验提示和卡片标题播报
  el.querySelector('.stampcell').removeAttribute('data-id');
  document.body.append(el);
  if (!calm) await wait(445);
  if (live === el) { sfx.stamp(); if (!calm) try { navigator.vibrate?.(18); } catch {} setTimeout(sfx.discover, 130); }
  await wait(calm ? 1500 : 850);
  if (live !== el) return;
  const btn = document.querySelector('#btn-passport');
  if (!calm && btn) {
    const b = btn.getBoundingClientRect(); el.style.setProperty('--dx', b.left + b.width / 2 - x + 'px'); el.style.setProperty('--dy', b.top + b.height / 2 - y + 'px');
    el.classList.add('fly'); await wait(400);
    btn.classList.remove('got'); void btn.offsetWidth; btn.classList.add('got'); setTimeout(() => btn.classList.remove('got'), 450);
  }
  el.remove(); if (live === el) live = null;
}

const COLORS = ['#cf3d28', '#f3b94d', '#7cc8c6', '#1b6f82', '#6cb884', '#fff3d6'];
const bits = () => isReduced() ? '' : Array.from({ length: 22 }, (_, i) => { const a = i / 22 * 6.283, r = 84 + (i * 53) % 70; return `<i class="bit" style="--c:${COLORS[i % 6]};--t:${.28 + (i % 5) * .03}s;--x:${(Math.cos(a) * r * 1.25).toFixed(0)}px;--y:${(Math.sin(a) * r * .8 - 20).toFixed(0)}px"></i>`; }).join('');
export function celebrateArt(box, art) {
  box.className = 'burst art';
  if (art.type === 'badge') box.innerHTML = bits() + `<div class="cel-medal">${medal(art.icon)}</div>`;
  else if (art.type === 'level') { box.innerHTML = bits() + `<div class="cel-id"><i></i><b class="cel-lv">Lv${art.level}</b></div>`; if (!isReduced()) setTimeout(sfx.stamp, 900); }
  else if (art.type === 'route') {
    const all = new Map(allItems().map((i) => [i.id, i]));
    box.innerHTML = `<div class="cel-route">${art.stops.map((id) => all.get(id)).filter(Boolean).map(stampCell).join('')}</div>`;
    box.querySelectorAll('.stampcell').forEach((e, i) => { e.style.setProperty('--i', i); e.removeAttribute('data-id'); if (!isReduced()) setTimeout(sfx.stamp, 260 + i * 220); });
  }
}
