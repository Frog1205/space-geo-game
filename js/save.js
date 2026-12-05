// 存档导出 / 导入：没有账号系统，用 JSON 文件在设备之间搬进度。
// 导入的文件一律当作不可信输入：只保留已知字段，逐项校验类型和范围，未知字段（含 __proto__ / constructor）全部丢弃。
import { progress, BADGES, TOPICS, levelOf } from './progress.js';

export const SAVE_APP = 'xingtu', SAVE_VERSION = 1, SAVE_MAX_BYTES = 1024 * 1024;
const ID_RE = /^[a-z]{2,6}-[A-Za-z0-9]{1,8}$/, CITY_RE = /^city-\d{1,3}$/, DATE_RE = /^\d{4}-\d{2}-\d{2}$/, PRODUCT_RE = /^[A-Za-z0-9_-]{1,40}$/;
const BADGE_IDS = new Set(BADGES.map(b => b.id)), TOPIC_SET = new Set(TOPICS);
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
const int = (v, lo, hi, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : d);
const ts = (v) => int(v, 0, 4e12, 0);
const text = (v, max) => String(v ?? '').replace(/[\u0000-\u001f<>&"'`]/g, '').slice(0, max);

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

// 返回 { ok: true, state, summary } 或 { ok: false, error }
export function sanitizeSave(raw) {
  if (typeof raw !== 'string') return { ok: false, error: '读不出文件内容。' };
  if (raw.length > SAVE_MAX_BYTES) return { ok: false, error: '文件太大了（超过 1MB），不像是星图旅人的存档。' };
  let j;
  try { j = JSON.parse(raw); } catch { return { ok: false, error: '这不是有效的存档文件（不是 JSON 格式）。' }; }
  if (!isObj(j) || j.app !== SAVE_APP || !isObj(j.progress)) return { ok: false, error: '这不是星图旅人导出的存档文件。' };
  if (j.version !== SAVE_VERSION) return { ok: false, error: `存档版本（${text(j.version, 10)}）和当前游戏不一致，无法导入。` };
  const p = j.progress;
  if (typeof p.xp !== 'number' || !Number.isFinite(p.xp)) return { ok: false, error: '存档里缺少经验值，文件可能已损坏。' };
  const st = {
    xp: int(p.xp, 0, 1e7),
    found: pickMap(p.found, k => ID_RE.test(k), v => (typeof v === 'number' ? ts(v) : undefined)),
    deep: pickMap(p.deep, k => ID_RE.test(k), () => 1),
    badges: pickMap(p.badges, k => BADGE_IDS.has(k), v => (typeof v === 'number' ? ts(v) : undefined), 50),
    settings: {},
    detectiveBest: int(p.detectiveBest, 0, 1000),
    tipsSeen: !!p.tipsSeen,
    onboarded: !!p.onboarded,
    weak: pickMap(p.weak, k => ID_RE.test(k), v => (isObj(v) ? { name: text(v.name, 40), n: int(v.n, 0, 999), t: ts(v.t) } : undefined), 500),
    knowledge: pickMap(p.knowledge, k => TOPIC_SET.has(k), v => (isObj(v) ? { r: int(v.r, 0, 99999), w: int(v.w, 0, 99999), t: ts(v.t), tw: ts(v.tw) } : undefined), 100),
    crafted: pickMap(p.crafted, k => PRODUCT_RE.test(k), v => (typeof v === 'number' ? ts(v) : undefined), 500),
    quests: pickMap(p.quests, k => CITY_RE.test(k), v => (isObj(v) ? { step: int(v.step, 0, 3), done: !!v.done } : undefined), 200),
    questActive: typeof p.questActive === 'string' && CITY_RE.test(p.questActive) ? p.questActive : '',
    ...pickMap(p, k => /^route-[a-z0-9-]{1,20}$/.test(k), v => (v ? true : undefined), 50),
    daily: null,   // 每日挑战按天重新生成，不导入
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
  if (isObj(p.streak)) st.streak = { n: int(p.streak.n, 0, 9999), last: DATE_RE.test(p.streak.last) ? p.streak.last : '', best: int(p.streak.best, 0, 9999) };
  const summary = {
    exportedAt: typeof j.exportedAt === 'string' ? text(j.exportedAt, 30) : '',
    xp: st.xp, level: levelOf(st.xp), found: Object.keys(st.found).length, badges: Object.keys(st.badges).length,
    crafted: Object.keys(st.crafted).length, quests: Object.values(st.quests).filter(q => q.done).length, streakBest: st.streak.best,
  };
  return { ok: true, state: st, summary };
}

export function exportSave() {
  const { daily, ...rest } = progress.state;
  return JSON.stringify({ app: SAVE_APP, version: SAVE_VERSION, exportedAt: new Date().toISOString(), progress: rest }, null, 1);
}
export const summaryText = (s) => `${s.found} 个发现、${s.xp} XP（Lv.${s.level}）、${s.badges} 枚徽章、${s.crafted} 个炼成、${s.quests} 个已完成的城市任务、最长连续 ${s.streakBest} 天${s.exportedAt ? `（导出于 ${s.exportedAt.slice(0, 10)}）` : ''}`;
