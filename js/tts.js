// 朗读（TTS）封装。现在用浏览器自带 speechSynthesis 兜底；确定供应商后只替换本文件，对外接口保持不变：
//   supported() 是否有可用的中文语音；speak(text) 朗读；stop() 停止；setEnabled(bool) 对应设置里的"声音"；
//   onChange(cb) 可用状态变化时回调；cleanText(text) 去掉来源标记和表情符号。
const synth = typeof window !== 'undefined' ? window.speechSynthesis : null;
let enabled = true;
// 朗读速度：慢 / 正常 / 快（设置里选，长辈档首次默认慢）
const RATES = { slow: 0.75, normal: 0.95, fast: 1.15 };
let rate = RATES.normal;
export function setRate(name) { rate = RATES[name] ?? RATES.normal; }
export const RATE_NAMES = Object.keys(RATES);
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
// ---- 分句排队朗读 ----
// 桌面 Chrome 的 speechSynthesis 对长文本约 15 秒后会静默截断（onend 不触发），所以按句号 / 问号 / 感叹号拆成短句，一句读完再读下一句；
// 每句加看门狗（超时强制结束并复位）；cancel() 之后延迟再 speak()，避免 Safari 偶发无声。
const MAX_CHUNK = 80;            // 单句最长字数，过长的句子再按逗号 / 顿号拆
const WATCHDOG_MS = 20000;       // 单句最长等待
const AFTER_CANCEL_MS = 60;      // cancel() 之后等一小会儿再 speak()
let session = 0, watchdog = 0, active = null;   // active：当前这次朗读的收尾函数，被 stop() / 新的 speak() 打断时也要让界面复位

export function splitSentences(text) {
  const parts = String(text).match(/[^。！？!?；;\n]+[。！？!?；;]*/g) || [];
  const out = [];
  for (let p of parts) {
    p = p.trim(); if (!p) continue;
    while (p.length > MAX_CHUNK) {                       // 过长：优先在逗号 / 顿号处断开，否则硬切
      const cut = Math.max(p.lastIndexOf('，', MAX_CHUNK), p.lastIndexOf('、', MAX_CHUNK), p.lastIndexOf(',', MAX_CHUNK));
      const at = cut > 10 ? cut + 1 : MAX_CHUNK;
      out.push(p.slice(0, at)); p = p.slice(at).trim();
    }
    if (p) out.push(p);
  }
  // 太短的句子（< 6 字）并入前一句，避免一字一顿
  const merged = [];
  for (const c of out) {
    if (merged.length && c.length < 6 && merged[merged.length - 1].length + c.length <= MAX_CHUNK) merged[merged.length - 1] += c;
    else merged.push(c);
  }
  return merged;
}
export function stop() {
  const a = active; active = null;
  session++; clearTimeout(watchdog);
  try { synth?.cancel(); } catch {}
  a?.();   // 与旧行为一致：被打断时同样触发 onend，调用方据此复位"播放中"按钮
}
export function speak(text, { onend } = {}) {
  stop();
  const chunks = splitSentences(cleanText(text));
  if (!enabled || !chunks.length || !supported()) { onend?.(); return false; }
  const my = session;
  let finished = false;
  const finish = () => { if (finished) return; finished = true; clearTimeout(watchdog); if (active === finish) active = null; if (my === session) session++; onend?.(); };
  active = finish;
  const next = (i) => {
    if (my !== session || finished) return;
    if (i >= chunks.length) return finish();
    try {
      const u = new SpeechSynthesisUtterance(chunks[i]);
      const v = pickVoice();
      u.voice = v; u.lang = v?.lang || 'zh-CN'; u.rate = rate;
      const advance = () => { if (my !== session || finished) return; clearTimeout(watchdog); next(i + 1); };
      u.onend = advance;
      u.onerror = (e) => { if (e && (e.error === 'canceled' || e.error === 'interrupted') && my !== session) return; advance(); };
      clearTimeout(watchdog);
      watchdog = setTimeout(() => { if (my !== session || finished) return; try { synth.cancel(); } catch {} finish(); }, WATCHDOG_MS);
      synth.speak(u);
    } catch { finish(); }
  };
  setTimeout(() => next(0), AFTER_CANCEL_MS);
  return true;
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
