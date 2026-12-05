// 校验 data/quests.json：91 座城市各一条、3 步、事实 id 存在且属于该步地点、虚构文字带"虚构剧情"标注、数字与原文一致
import { readFileSync } from 'node:fs';
import { CITIES } from '../data/cities.js';
const read = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const kb = new Map(read('../data/knowledge.json').facts.map(f => [f.id, f]));
const qs = read('../data/quests.json').quests, errs = [];
const seen = new Set(qs.map(q => q.city));
for (const c of CITIES) if (!seen.has(c.id)) errs.push(`缺少城市 ${c.id} ${c.name}`);
for (const q of qs) {
  const tag = `${q.cityName}(${q.city})`;
  if (q.status !== 'ai-draft' && q.status !== 'ai-checked' && q.status !== 'expert-verified') errs.push(`${tag} 审核状态无效`);
  if (q.steps?.length !== 3) { errs.push(`${tag} 不是 3 步`); continue; }
  if (q.steps[0].at !== q.city) errs.push(`${tag} 第 1 步应在城市本身`);
  if (!/虚构/.test(q.ending)) errs.push(`${tag} 结尾缺"虚构剧情"标注`);
  q.steps.forEach((s, i) => {
    if (!/虚构/.test(s.clue)) errs.push(`${tag} 第${i + 1}步线索缺"虚构剧情"标注`);
    if (!s.factIds?.length) errs.push(`${tag} 第${i + 1}步没有事实 id`);
    for (const id of s.factIds || []) {
      const f = kb.get(id);
      if (!f) errs.push(`${tag} 第${i + 1}步 id ${id} 不存在`);
      else if (f.entity !== s.at) errs.push(`${tag} 第${i + 1}步 id ${id} 不属于 ${s.at}`);
      else if (f.status === 'fiction') errs.push(`${tag} 第${i + 1}步引用了虚构条目 ${id}`);
    }
    const src = (s.factIds || []).map(id => kb.get(id)?.text || '').join('');
    for (const n of s.factLine.match(/\d+(?:\.\d+)?/g) || []) if (!src.includes(n)) errs.push(`${tag} 第${i + 1}步事实句数字 ${n} 不在原文`);
    for (const m of s.factLine.match(/最.|第一|唯一/g) || []) if (!src.includes(m)) errs.push(`${tag} 第${i + 1}步事实句出现原文没有的"${m}"`);
    if (i < 2 && !s.next) errs.push(`${tag} 第${i + 1}步缺少下一站`);
  });
}
console.log(`quests ${qs.length}/${CITIES.length} 条，错误 ${errs.length}`); errs.slice(0, 20).forEach(e => console.log(' -', e));
process.exit(errs.length ? 1 : 0);
