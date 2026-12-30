// 存档导出 / 导入：没有账号系统，用 JSON 文件在设备之间搬进度。
// 导入的文件一律当作不可信输入：只保留已知字段，逐项校验类型和范围，未知字段（含 __proto__ / constructor）全部丢弃。
import { progress, BADGES, TOPICS, levelOf } from './progress.js';
import { normalizeState, isObj, text } from './state-normalize.js';

export const SAVE_APP = 'xingtu', SAVE_VERSION = 1, SAVE_MAX_BYTES = 1024 * 1024;
const BADGE_IDS = new Set(BADGES.map(b => b.id)), TOPIC_SET = new Set(TOPICS);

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
  const st = normalizeState(p, { badgeIds: BADGE_IDS, topics: TOPIC_SET });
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
