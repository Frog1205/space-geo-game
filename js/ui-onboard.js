// 新手引导（从 main.js 拆出；通过 ctx 访问主流程）
import { progress } from './progress.js';
import { XP } from '../data/world.js';
import { sfx } from './audio.js';

export function initOnboard(ctx) {
  const { $, show, toast, canvas } = ctx;
  const OB_STEPS = [
    { evt: 'rotate', text: '👆 先用手指（鼠标）按住地球拖一拖，转一转它吧！' },
    { evt: 'continent', text: '🌍 很好！现在点一下任意一个大洲，认识它。' },
    { evt: 'chat', text: '💬 最后，点右下角的「问小星」，向我问个问题吧！' },
  ];
  let obIdx = -1, obDrag = 0;
  function obRender() {
    const st = OB_STEPS[obIdx];
    $('#ob-step').textContent = `新手引导 ${obIdx + 1}/${OB_STEPS.length}`;
    $('#ob-text').textContent = st.text;
    $('#ob-dots').innerHTML = OB_STEPS.map((_, i) => `<i class="${i <= obIdx ? 'on' : ''}"></i>`).join('');
  }
  function startOnboarding() {
    if (progress.flag('onboarded')) return;
    if (obIdx >= 0) { show($('#onboard')); return; }
    obIdx = 0; obDrag = 0; obRender(); show($('#onboard'));
  }
  function endOnboarding(reward) {
    obIdx = -1; show($('#onboard'), false); progress.flag('onboarded', true);
    if (reward) { progress.addXP(XP.onboard, 'onboard'); toast(`🎓 新手引导完成！+${XP.onboard} XP`); sfx.discover(); }
  }
  function onboardEvent(evt) {
    // 只在地球场景、且引导横幅可见时推进（在月球拖动、在枢纽开聊天不算）
    if (obIdx < 0 || ctx.mode !== 'earth' || $('#onboard').classList.contains('hidden') || OB_STEPS[obIdx].evt !== evt) return;
    obIdx++;
    if (obIdx >= OB_STEPS.length) endOnboarding(true); else { obRender(); sfx.click(); }
  }
  // 引导横幅与侦探任务面板（.quest）/ 城市任务面板（#qline）同时出现时，横幅下移避免重叠
  function placeOnboard() {
    const ob = $('#onboard'); if (ob.classList.contains('hidden')) return;
    let bottom = 0;
    for (const sel of ['#quest', '#qline', '#guess']) {
      const e = $(sel); if (!e || e.classList.contains('hidden')) continue;
      const r = e.getBoundingClientRect(); if (r.height) bottom = Math.max(bottom, r.bottom);
    }
    ob.style.top = bottom ? `${Math.round(bottom + 8)}px` : '';
    // 下移后已经没有足够空间（例如手机横屏）：暂时隐藏横幅，任务面板关闭后自动恢复
    const want = !!bottom && ob.getBoundingClientRect().bottom > window.innerHeight - 150;
    if (want !== ob.classList.contains('ob-suppressed')) ob.classList.toggle('ob-suppressed', want);   // 只在状态变化时改 class，避免 MutationObserver 自触发死循环
  }
  {
    const mo = new MutationObserver(placeOnboard), ro = new ResizeObserver(placeOnboard);
    for (const sel of ['#quest', '#qline', '#onboard']) { const e = $(sel); if (e) { mo.observe(e, { attributes: true, attributeFilter: ['class'] }); ro.observe(e); } }
    window.addEventListener('resize', placeOnboard);
  }
  $('#ob-skip').addEventListener('click', () => { sfx.click(); endOnboarding(false); });
  canvas.addEventListener('pointermove', (e) => { if (obIdx === 0 && ctx.mode === 'earth' && e.buttons) { obDrag += Math.abs(e.movementX) + Math.abs(e.movementY); if (obDrag > 120) onboardEvent('rotate'); } });
  canvas.addEventListener('wheel', () => onboardEvent('rotate'), { passive: true });

  return { start: startOnboarding, event: onboardEvent };
}
