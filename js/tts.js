// 朗读（TTS）封装。现在用浏览器自带 speechSynthesis 兜底；确定供应商后只替换本文件，对外接口保持不变：
//   supported() 是否有可用的中文语音；speak(text) 朗读；stop() 停止；setEnabled(bool) 对应设置里的"声音"；
//   onChange(cb) 可用状态变化时回调；cleanText(text) 去掉来源标记和表情符号。
const synth = typeof window !== 'undefined' ? window.speechSynthesis : null;
let enabled = true;
const listeners = new Set();

const isZh = (v) => /^zh/i.test(v.lang) || /chinese|中文|普通话/i.test(v.name);
function pickVoice() {
  const vs = synth?.getVoices?.() || [];
  return vs.find(v => /^zh[-_]CN$/i.test(v.lang)) || vs.find(isZh) || null;
}
export function supported() { return !!synth && typeof SpeechSynthesisUtterance !== 'undefined' && !!pickVoice(); }
export function cleanText(text) {
  return String(text || '')
    .replace(/【[^】]*】?/g, '')                                  // 来源标记
    .replace(/[\p{Extended_Pictographic}‍️⃣]/gu, '') // 表情符号
    .replace(/[·•▪►★☆]/g, ' ')
    .replace(/\s+/g, ' ').trim();
}
export function stop() { try { synth?.cancel(); } catch {} }
export function speak(text, { onend } = {}) {
  stop();
  const t = cleanText(text);
  if (!enabled || !t || !supported()) { onend?.(); return false; }
  try {
    const u = new SpeechSynthesisUtterance(t);
    const v = pickVoice();
    u.voice = v; u.lang = v.lang || 'zh-CN'; u.rate = 0.95;
    u.onend = u.onerror = () => onend?.();
    synth.speak(u);
    return true;
  } catch { onend?.(); return false; }
}
export function setEnabled(on) { enabled = !!on; if (!enabled) stop(); notify(); }
export function onChange(cb) { listeners.add(cb); return () => listeners.delete(cb); }
function notify() {
  if (typeof document !== 'undefined') document.body?.classList.toggle('no-tts', !(enabled && supported()));
  listeners.forEach(cb => { try { cb(); } catch {} });
}
if (synth) {
  try { synth.addEventListener('voiceschanged', notify); } catch {}
  if (typeof document !== 'undefined') document.addEventListener('DOMContentLoaded', notify);
  setTimeout(notify, 300);
}
