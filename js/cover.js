// 封面：北极上空俯视的地球缓慢自转，可拖动；旅人经过真实经度上的地标时显示名字
import { isReduced } from './motion.js';

// 经度要与 tools/build-cover.mjs 的 MARKS 一致
const PLACES = [[139, '富士山'], [121, '东海之滨'], [104, '四川竹林'], [86, '喜马拉雅山脉'], [47, '阿拉伯沙漠'], [31, '吉萨金字塔'], [12, '阿尔卑斯山'], [-19, '冰岛火山'], [-36, '北大西洋冰山'], [-74, '纽约'], [-111, '科罗拉多高原'], [-122, '旧金山湾'], [-157, '夏威夷群岛'], [178, '北太平洋']];
const SPEED = 2.2;   // 度 / 秒，向东自转（从北极看为逆时针）

export function initCover() {
  const root = document.getElementById('title'), globe = document.getElementById('cv-globe'), place = document.getElementById('cv-place');
  let lon = 96, last = 0, vel = 0, drag = null, raf = 0, shown;
  const draw = () => {
    globe.style.transform = `rotate(${lon - 90}deg)`;
    const hit = PLACES.find(([l]) => Math.abs(((lon - l + 540) % 360) - 180) < 6.5), name = hit ? hit[1] : '';
    if (name !== shown) { shown = name; place.classList.toggle('off', !name); if (name) place.textContent = name; }
  };
  const tick = (t) => {
    raf = requestAnimationFrame(tick);
    if (!drag && Math.abs(vel) < 4 && t - last < 32) return;   // 慢速自转 30 帧足够，省电
    const dt = Math.min(0.05, (t - last) / 1000); last = t;
    if (!drag) { vel *= Math.exp(-2.5 * dt); lon -= ((isReduced() ? 0 : SPEED) + vel) * dt; }
    lon = ((lon % 360) + 360) % 360;
    draw();
  };
  const angle = (e) => { const b = globe.parentElement.getBoundingClientRect(); return Math.atan2(e.clientY - b.top - b.height / 2, e.clientX - b.left - b.width / 2) * 180 / Math.PI; };
  globe.addEventListener('pointerdown', (e) => { drag = { a: angle(e), t: e.timeStamp }; vel = 0; globe.setPointerCapture(e.pointerId); });
  globe.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const a = angle(e), d = ((a - drag.a + 540) % 360) - 180, dt = Math.max(8, e.timeStamp - drag.t) / 1000;
    lon += d; vel = Math.max(-90, Math.min(90, -d / dt)); drag = { a, t: e.timeStamp };
  });
  for (const k of ['pointerup', 'pointercancel']) globe.addEventListener(k, () => { drag = null; });
  draw(); raf = requestAnimationFrame(tick);
  return {
    leave() {
      cancelAnimationFrame(raf);
      if (!isReduced()) {   // 真正的标题页立即移除（不挡点击、读屏不重复）；过渡由一份不可交互的美术副本播放
        const ghost = document.createElement('div'); ghost.className = 'screen cover leaving'; ghost.setAttribute('aria-hidden', 'true');
        const art = root.querySelector('.cv-art').cloneNode(true); art.querySelectorAll('[id]').forEach((e) => e.removeAttribute('id'));
        ghost.append(art); document.body.append(ghost); setTimeout(() => ghost.remove(), 1300);
      }
      root.classList.add('hidden');
    },
  };
}
