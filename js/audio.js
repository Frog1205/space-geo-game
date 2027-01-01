// 用 WebAudio 合成的轻量音效（无需音频文件）
let ctx = null;
let enabled = true;
export function setSound(on) { enabled = on; }
export function unlockAudio() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) ctx = new AC();
  }
  if (ctx && ctx.state === 'suspended') ctx.resume();
}
// 页面切到后台 / 锁屏：暂停音频；切回后恢复（之前已经被用户手势解锁过）
export function pauseAudio() { try { ctx && ctx.state === 'running' && ctx.suspend(); } catch {} }
export function resumeAudio() { try { ctx && ctx.state === 'suspended' && ctx.resume(); } catch {} }
function tone(freq, start, dur, type = 'sine', vol = 0.18) {
  if (!ctx || !enabled) return;
  const t = ctx.currentTime + start;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(ctx.destination);
  o.start(t); o.stop(t + dur + 0.05);
}
export const sfx = {
  click() { tone(660, 0, 0.08, 'triangle', 0.08); },
  open() { tone(520, 0, 0.12, 'sine', 0.1); tone(780, 0.06, 0.14, 'sine', 0.08); },
  discover() { [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.07, 0.25, 'triangle', 0.13)); },
  stamp() {   // 盖章："啪"——短促低频 + 一小段噪声
    if (!ctx || !enabled) return;
    const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(48, t + 0.12);
    g.gain.setValueAtTime(0.32, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18); o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + 0.2);
    const n = Math.floor(ctx.sampleRate * 0.06), buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3;
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), h = ctx.createGain(); s.buffer = buf; f.type = 'lowpass'; f.frequency.value = 1800; h.gain.value = 0.22; s.connect(f).connect(h).connect(ctx.destination); s.start(t);
  },
  levelup() { [392, 523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, i * 0.09, 0.35, 'square', 0.07)); },
  badge() { [784, 988, 1175, 1568].forEach((f, i) => tone(f, i * 0.1, 0.4, 'sine', 0.12)); },
  wrong() { tone(220, 0, 0.18, 'sawtooth', 0.07); tone(180, 0.12, 0.2, 'sawtooth', 0.06); },
  whoosh() {
    if (!ctx || !enabled) return;
    const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(200, t); o.frequency.exponentialRampToValueAtTime(900, t + 0.5);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.08, t + 0.1); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
    o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + 0.7);
  },
};
