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
