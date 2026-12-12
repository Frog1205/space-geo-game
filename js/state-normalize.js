// 存档规范化：本地 localStorage 读取（progress.load）与导入存档文件（save.sanitizeSave）共用同一套逐字段校验。
// 一律当作不可信输入：只保留已知字段，逐项校验类型和范围，未知字段（含 __proto__ / constructor）全部丢弃。
const ID_RE = /^[a-z]{2,6}-[A-Za-z0-9]{1,8}$/, CITY_RE = /^city-\d{1,3}$/, DATE_RE = /^\d{4}-\d{2}-\d{2}$/, PRODUCT_RE = /^[A-Za-z0-9_-]{1,40}$/;
export { DATE_RE };
export const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
export const int = (v, lo, hi, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : d);
const ts = (v) => int(v, 0, 4e12, 0);
export const text = (v, max) => String(v ?? '').replace(/[\u0000-\u001f<>&"'`]/g, '').slice(0, max);

// 把任意 map 里"键合法、值合法"的项挑出来，最多 limit 项
function pickMap(src, keyOk, valueOf, limit = 3000) {
  const out = {}; let n = 0;
  if (!isObj(src)) return out;
  for (const k of Object.keys(src)) {
    if (n >= limit) break;
    if (!keyOk(k)) continue;
    const v = valueOf(src[k]); if (v === undefined) continue;
    out[k] = v; n++;
  }
  return out;
}

function normDaily(d) {
  if (!isObj(d) || typeof d.date !== 'string' || !DATE_RE.test(d.date) || !Array.isArray(d.qs) || d.qs.length < 1 || d.qs.length > 20) return null;
  const qs = [];
  for (const q of d.qs) {
    if (!isObj(q) || !Array.isArray(q.options) || q.options.length < 2 || q.options.length > 6 || !q.options.every(o => typeof o === 'string')
      || !Number.isInteger(q.answer) || q.answer < 0 || q.answer >= q.options.length || typeof q.q !== 'string' || typeof q.entity !== 'string' || typeof q.name !== 'string') return null;
    qs.push({ ...q, fact: Array.isArray(q.fact) ? q.fact.filter(x => typeof x === 'string') : [] });
  }
  const ans = Array.isArray(d.ans) ? d.ans.slice(0, qs.length).map((a, i) => (Number.isInteger(a) && a >= 0 && a < qs[i].options.length ? a : undefined)) : [];
  // 稀疏 / 非法答案 → 视为未答（用 delete 保持 ans[i] === undefined 语义）
  const clean = []; ans.forEach((a, i) => { if (a !== undefined) clean[i] = a; });
  const done = !!d.done && qs.every((_, i) => clean[i] !== undefined);
  return { date: d.date, qs, ans: clean, done };
}

// opts: { badgeIds:Set, topics:Set, keepDaily:boolean（true=本地读取：保留每日挑战与 ageAsked） }
// 返回规范化后的存档（不含 ageAsked 以外的未知字段）。xp 必须由调用方先确认为有限数字。
export function normalizeState(p, { badgeIds, topics, keepDaily = false } = {}) {
  const st = {
    xp: int(p.xp, 0, 1e7),
    found: pickMap(p.found, k => ID_RE.test(k), v => (typeof v === 'number' ? ts(v) : undefined)),
    deep: pickMap(p.deep, k => ID_RE.test(k), () => 1),
    badges: pickMap(p.badges, k => !badgeIds || badgeIds.has(k), v => (typeof v === 'number' ? ts(v) : undefined), 50),
    settings: {},
    detectiveBest: int(p.detectiveBest, 0, 1000),
    tipsSeen: !!p.tipsSeen,
    onboarded: !!p.onboarded,
    weak: pickMap(p.weak, k => ID_RE.test(k), v => (isObj(v) ? { name: text(v.name, 40), n: int(v.n, 0, 999), t: ts(v.t) } : undefined), 500),
    knowledge: pickMap(p.knowledge, k => !topics || topics.has(k), v => (isObj(v) ? { r: int(v.r, 0, 99999), w: int(v.w, 0, 99999), t: ts(v.t), tw: ts(v.tw) } : undefined), 100),
    crafted: pickMap(p.crafted, k => PRODUCT_RE.test(k), v => (typeof v === 'number' ? ts(v) : undefined), 500),
    quests: pickMap(p.quests, k => CITY_RE.test(k), v => (isObj(v) ? { step: int(v.step, 0, 3), done: !!v.done } : undefined), 200),
    questActive: typeof p.questActive === 'string' && CITY_RE.test(p.questActive) ? p.questActive : '',
    ...pickMap(p, k => /^route-[a-z0-9-]{1,20}$/.test(k), v => (v ? true : undefined), 50),
    daily: keepDaily ? normDaily(p.daily) : null,   // 导入时不带每日挑战：按天重新生成
    streak: { n: 0, last: '', best: 0 },
  };
  const s = isObj(p.settings) ? p.settings : {};
  st.settings.depth = s.depth === 'short' ? 'short' : 'detail';
  st.settings.sound = s.sound === undefined ? true : !!s.sound;
  if (s.tts !== undefined) st.settings.tts = !!s.tts;
  if (['kid', 'adult', 'senior'].includes(s.age)) st.settings.age = s.age;
  if (s.contrast !== undefined) st.settings.contrast = !!s.contrast;
  if (['auto', 'normal', 'reduce'].includes(s.motion)) st.settings.motion = s.motion;
  if (['slow', 'normal', 'fast'].includes(s.ttsRate)) st.settings.ttsRate = s.ttsRate;
  if (isObj(p.streak)) st.streak = { n: int(p.streak.n, 0, 9999), last: typeof p.streak.last === 'string' && DATE_RE.test(p.streak.last) ? p.streak.last : '', best: int(p.streak.best, 0, 9999) };
  if (keepDaily && p.ageAsked === true) st.ageAsked = true;   // 仅本地读取保留
  return st;
}
