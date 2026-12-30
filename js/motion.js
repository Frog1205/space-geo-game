// 动态效果开关：设置里"动态效果 = 跟随系统 / 正常 / 减少"。减少时：自动旋转关闭、飞行镜头缩短、转场和弹出动画几乎无动画。
// 所有功能都不依赖动画结束事件，减少动态效果后行为一致，只是不再"动"。
import { progress } from './progress.js';

const mq = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
let reduced = false;
export const isReduced = () => reduced;
// 动画时长（秒）：减少动态效果时最长 0.4 秒
export const flyDur = (sec) => (reduced ? Math.min(sec, 0.4) : sec);
export const fadeMs = (ms) => (reduced ? Math.min(ms, 120) : ms);

export function refreshMotion() {
  const pref = progress.setting('motion');   // 'auto'（默认）| 'normal' | 'reduce'
  reduced = pref === 'reduce' || (pref !== 'normal' && !!mq?.matches);
  if (typeof document !== 'undefined') document.documentElement.classList.toggle('reduce-motion', reduced);
  return reduced;
}
refreshMotion();
try { mq?.addEventListener('change', refreshMotion); } catch { /* 旧浏览器 */ }
