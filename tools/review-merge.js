// 审核结果合并规则（Q53）：浏览器与 Node 共用。
// 同一 id 取 date 较新的；日期相同且内容不同时保留 base（本地）。返回 { merged, conflicts }
// conflicts：两边 verdict 或 note 不同的 id（无论取哪边），界面上标出，提醒审核人复核
export function mergeReviews(base = {}, incoming = {}) {
  const merged = { ...base }, conflicts = [];
  for (const [id, r] of Object.entries(incoming)) {
    const a = merged[id];
    if (!a) { merged[id] = r; continue; }
    if (a.verdict === r.verdict && (a.note || '') === (r.note || '')) { if ((r.date || '') > (a.date || '')) merged[id] = r; continue; }
    conflicts.push(id);
    if ((r.date || '') > (a.date || '')) merged[id] = r;
  }
  return { merged, conflicts };
}
// 统计高风险条目：只有"通过"计入已审核，与 build-knowledge 口径一致
export function countReviews(facts, reviews) {
  const hi = facts.filter(f => f.risk === 'high' && f.status !== 'fiction');
  const c = { total: hi.length, pass: 0, wrong: 0, doubt: 0, todo: 0 };
  for (const f of hi) { const v = reviews[f.id]?.verdict; if (v === 'pass' || v === 'wrong' || v === 'doubt') c[v]++; else c.todo++; }
  return c;
}
// 导入校验（Q57）：只保留 { verdict ∈ pass/wrong/doubt, date: YYYY-MM-DD } 的对象条目；返回 { clean, dropped }
export function sanitizeReviews(obj) {
  const clean = {}; let dropped = 0;
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return { clean, dropped: 0 };
  for (const [id, r] of Object.entries(obj)) {
    const okDate = r && typeof r.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.date) && !Number.isNaN(Date.parse(r.date));
    if (r && typeof r === 'object' && !Array.isArray(r) && ['pass', 'wrong', 'doubt'].includes(r.verdict) && okDate) clean[id] = r; else dropped++;
  }
  return { clean, dropped };
}
