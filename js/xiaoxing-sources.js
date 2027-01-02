// 从回答中拆出来源编号，便于界面单独展示（单独成文件：首屏只需要它，xiaoxing-core.js 打开小星时再加载）
export function splitSources(text) {
  const m = text.match(/【来源\s*([^】]*)】\s*$/);
  if (!m) return { body: text.trim(), sources: [] };
  return { body: text.slice(0, m.index).trim(), sources: m[1].split(/\s+/).filter(s => /^f\d{4}$/.test(s)) };
}
