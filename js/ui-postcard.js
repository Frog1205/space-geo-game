// 旅行明信片界面（从 main.js 拆出；通过 ctx 访问主流程）
import { progress, allItems } from './progress.js';
import { dateKey } from './daily.js';
import { MOON } from '../data/moon.js';
import { MARS } from '../data/mars.js';
import { renderPostcard, postcardBlob } from './postcard.js';
import { sfx } from './audio.js';

export function initPostcard(ctx) {
  const { $, show } = ctx;
  // ---------- 旅行明信片 ----------
  let pcBlob = null, pcUrl = '';
  async function openPostcard() {
    const names = new Map([...allItems(), ...MOON.map(m => ({ id: m.id, name: m.name })), ...MARS.map(m => ({ id: m.id, name: m.name }))].map(i => [i.id, i.name]));
    const found = Object.entries(progress.state.found).sort((a, b) => b[1] - a[1]);
    const last = found.map(e => names.get(e[0])).find(Boolean) || '';
    const isCity = (id) => id.startsWith('city-'), isLand = (id) => id.startsWith('land-');
    const stats = { level: progress.level, xp: progress.state.xp, found: found.length, cities: found.filter(e => isCity(e[0])).length, landforms: found.filter(e => isLand(e[0])).length,
      streak: progress.streakNow(dateKey()), lastName: last, date: dateKey() };
    const canvas = renderPostcard(stats);
    pcBlob = await postcardBlob(canvas);
    if (pcUrl) URL.revokeObjectURL(pcUrl);
    pcUrl = URL.createObjectURL(pcBlob);
    $('#pc-img').src = pcUrl;
    const canShareFile = !!(navigator.canShare && navigator.canShare({ files: [new File([pcBlob], 'x.png', { type: 'image/png' })] }));
    show($('#pc-share'), canShareFile);
    // iOS Safari 对 <a download> 支持不稳：不能分享文件时，提示长按图片保存（图片本身就是 <img>，可长按）
    const ua = navigator.userAgent || '';
    const isIOS = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    // 长按提示按平台只显示一条：iOS 无文件分享 → "添加到照片"文案；其他触屏设备 → 简短提示；PC 不显示
    const touch = (navigator.maxTouchPoints || 0) > 0 || !!(window.matchMedia && matchMedia('(pointer: coarse)').matches);
    const tip = $('#pc-ios-tip');
    if (!tip.dataset.ios) tip.dataset.ios = tip.innerHTML;
    tip.innerHTML = (isIOS && !canShareFile) ? tip.dataset.ios : '<b>📱 长按图片可保存</b>';
    show(tip, touch || (isIOS && !canShareFile));
    show($('#postcard'));
  }
  $('#btn-postcard').addEventListener('click', () => { sfx.open(); openPostcard(); });
  $('#pc-save').addEventListener('click', () => {
    if (!pcUrl) return; sfx.click();
    const a = document.createElement('a'); a.href = pcUrl; a.download = `xingtu-postcard-${dateKey()}.png`; document.body.appendChild(a); a.click(); a.remove();
  });
  $('#pc-share').addEventListener('click', async () => {
    try { await navigator.share({ files: [new File([pcBlob], '星图旅人明信片.png', { type: 'image/png' })], title: '我的星图旅人明信片' }); } catch { /* 用户取消 */ }
  });

  return { open: openPostcard };
}
