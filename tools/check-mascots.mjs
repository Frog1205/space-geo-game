// 校验 data/mascots.json：91 张、名字唯一、字数限制、emoji 与 cities.js 一致、事实 id 存在且属于该城市、无不当词汇、全部标注虚构
import { readFileSync } from 'node:fs';
import { CITIES } from '../data/cities.js';
const BANNED = /总统|主席|政府|政党|宗教|耶稣|安拉|佛祖|杀|血|死|酒|烟|赌|毒|枪|炸|恨|滚|傻|笨蛋/;
const read = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const kb = new Map(read('../data/knowledge.json').facts.map(f => [f.id, f]));
const ms = read('../data/mascots.json').mascots, errs = [], names = new Set(), seen = new Set(ms.map(m => m.city));
for (const c of CITIES) if (!seen.has(c.id)) errs.push(`缺少城市 ${c.id} ${c.name}`);
for (const m of ms) {
  const tag = `${m.cityName}(${m.city})`, city = CITIES.find(c => c.id === m.city);
  if (!city) { errs.push(`${tag} 城市不存在`); continue; }
  if (!/^[一-龥]{2,4}$/.test(m.name)) errs.push(`${tag} 名字不是 2–4 个汉字：${m.name}`);
  if (names.has(m.name)) errs.push(`${tag} 名字重复：${m.name}`); names.add(m.name);
  for (const [k, max] of [['personality', 20], ['speech', 30], ['catchphrase', 15], ['hobby', 20]]) if (!m[k] || m[k].length > max) errs.push(`${tag} ${k} 长度不合格（${m[k]?.length ?? 0}>${max}）`);
  if (m.emoji !== city.m) errs.push(`${tag} emoji 与 cities.js 不一致`);
  if (m.fiction !== true) errs.push(`${tag} 未标注虚构`);
  if (!['ai-draft', 'ai-checked', 'expert-verified'].includes(m.status)) errs.push(`${tag} 审核状态无效`);
  if (BANNED.test(JSON.stringify([m.name, m.personality, m.speech, m.catchphrase, m.hobby]))) errs.push(`${tag} 含不适当词汇`);
  if (!m.factIds?.length) errs.push(`${tag} 没有事实 id`);
  for (const id of m.factIds || []) { const f = kb.get(id); if (!f) errs.push(`${tag} 事实 ${id} 不存在`); else if (f.entity !== m.city) errs.push(`${tag} 事实 ${id} 不属于该城市`); }
}
console.log(`mascots ${ms.length}/${CITIES.length} 张，错误 ${errs.length}`); errs.slice(0, 20).forEach(e => console.log(' -', e));
process.exit(errs.length ? 1 : 0);
