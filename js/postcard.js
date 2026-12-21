// 旅行明信片：Canvas 绘制 1080×1080 卡通明信片（只含称号、等级和发现数，不含任何个人信息）
import { rankOf } from './progress.js';

const FONT = "'PingFang SC','Microsoft YaHei','Noto Sans CJK SC','Noto Sans SC','WenQuanYi Micro Hei',sans-serif";
export const POSTCARD_SIZE = 1080;

function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }

// stats: { level, xp, found, total, cities, landforms, streak, lastName, date }
export function renderPostcard(stats, canvas = document.createElement('canvas')) {
  const S = POSTCARD_SIZE; canvas.width = S; canvas.height = S;
  const ctx = canvas.getContext('2d'), rank = rankOf(stats.level);
  // 背景：夜空渐变 + 星星
  const g = ctx.createLinearGradient(0, 0, 0, S); g.addColorStop(0, '#1b1450'); g.addColorStop(0.65, '#3b2a8a'); g.addColorStop(1, '#6a4bc4');
  ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
  let seed = 5; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < 90; i++) { ctx.fillStyle = `rgba(255,255,255,${0.3 + rnd() * 0.6})`; ctx.beginPath(); ctx.arc(rnd() * S, rnd() * S * 0.7, 1 + rnd() * 3, 0, Math.PI * 2); ctx.fill(); }
  // 邮票式边框
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 12; ctx.setLineDash([26, 14]); rr(ctx, 40, 40, S - 80, S - 80, 36); ctx.stroke(); ctx.setLineDash([]);
  // 标题
  ctx.textAlign = 'center'; ctx.fillStyle = '#ffd54a'; ctx.strokeStyle = '#1b1450'; ctx.lineWidth = 10; ctx.lineJoin = 'round';
  ctx.font = `900 84px ${FONT}`; ctx.strokeText('星图旅人', S / 2, 170); ctx.fillText('星图旅人', S / 2, 170);
  ctx.font = `700 34px ${FONT}`; ctx.fillStyle = '#fff'; ctx.lineWidth = 6; ctx.strokeText('· 旅行明信片 ·', S / 2, 225); ctx.fillText('· 旅行明信片 ·', S / 2, 225);
  // 卡通地球
  const cx = S / 2, cy = 520, R = 190;
  const eg = ctx.createRadialGradient(cx - 60, cy - 70, 30, cx, cy, R); eg.addColorStop(0, '#6fd0ff'); eg.addColorStop(1, '#1f78d1');
  ctx.fillStyle = eg; ctx.strokeStyle = '#1b1450'; ctx.lineWidth = 10; ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, R - 4, 0, Math.PI * 2); ctx.clip(); ctx.fillStyle = '#5fcf86';
  for (const [x, y, w, h] of [[-90, -70, 120, 80], [20, -10, 110, 130], [-130, 50, 90, 70], [60, -120, 70, 50]]) { ctx.beginPath(); ctx.ellipse(cx + x + w / 2, cy + y + h / 2, w / 2, h / 2, 0.4, 0, Math.PI * 2); ctx.fill(); }
  ctx.restore();
  ctx.font = `64px ${FONT}`; ctx.fillStyle = '#fff'; ctx.fillText('🚀', cx + 215, cy - 150); ctx.fillText('⭐', cx - 240, cy - 120);
  // 称号牌
  ctx.fillStyle = '#fff'; ctx.strokeStyle = '#1b1450'; ctx.lineWidth = 8; rr(ctx, 170, 770, S - 340, 150, 30); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#1b1450'; ctx.font = `900 54px ${FONT}`; ctx.fillText(`${rank.icon} Lv${stats.level} ${rank.title}`, S / 2, 835);
  ctx.font = `700 34px ${FONT}`; ctx.fillStyle = '#4a3f8f';
  ctx.fillText(`已发现 ${stats.found} 处 · 城市 ${stats.cities} · 地貌 ${stats.landforms}${stats.streak ? ` · 连续 ${stats.streak} 天` : ''}`, S / 2, 890);
  // 最近发现
  ctx.fillStyle = '#fff'; ctx.font = `700 38px ${FONT}`;
  ctx.fillText(stats.lastName ? `最近一站：${stats.lastName}` : '我的探险刚刚开始！', S / 2, 975);
  ctx.font = `600 22px ${FONT}`; ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.fillText(`${stats.date} · 卡通示意图，不表示国界 · 部分剧情为虚构`, S / 2, 1022);
  return canvas;
}

export function postcardBlob(canvas) { return new Promise((res) => canvas.toBlob(res, 'image/png')); }
