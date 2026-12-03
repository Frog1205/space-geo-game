// 校验月球 / 火星数据：15 个地标、id 唯一、类型合法、坐标范围、知识库里都有对应事实；火星对比数值逐字出现在知识库「关键数据」中
import { readFileSync } from 'node:fs';
import { MOON, MOON_TYPES } from '../data/moon.js';
import { MARS, MARS_TYPES, MARS_COMPARE } from '../data/mars.js';
import { GALAXY, GALAXY_TYPES } from '../data/galaxy.js';
const kb = JSON.parse(readFileSync(new URL('../data/knowledge.json', import.meta.url), 'utf8')).facts;
const errs = [];
for (const [name, list, types] of [['月球', MOON, MOON_TYPES], ['火星', MARS, MARS_TYPES]]) {
  if (list.length !== 15) errs.push(`${name}地标应为 15 个，实际 ${list.length}`);
  const ids = new Set();
  for (const m of list) {
    if (ids.has(m.id)) errs.push(`${name} id 重复 ${m.id}`); ids.add(m.id);
    if (!types[m.type]) errs.push(`${m.id} 类型无效 ${m.type}`);
    if (!(m.lat >= -90 && m.lat <= 90 && m.lon >= -180 && m.lon <= 180)) errs.push(`${m.id} 坐标越界`);
    for (const f of ['name', 'stat', 'short', 'detail']) if (!m[f]) errs.push(`${m.id} 缺少 ${f}`);
    const mine = kb.filter(f => f.entity === m.id);
    for (const t of ['位置', '关键数据', '简介']) if (!mine.some(f => f.topic === t)) errs.push(`${m.id} 知识库缺少「${t}」事实`);
    if (mine.some(f => f.status !== 'ai-draft')) errs.push(`${m.id} 审核状态应为 ai-draft（尚无专家审核）`);
  }
}
for (const [id, c] of Object.entries(MARS_COMPARE)) {
  for (const side of [c.a, c.b]) {
    const f = kb.find(x => x.entity === side.entity && x.topic === '关键数据');
    if (!f) errs.push(`对比 ${id}：${side.entity} 没有关键数据事实`);
    else if (!f.text.includes(side.value)) errs.push(`对比 ${id}：「${side.value}」不在知识库事实「${f.text}」中`);
    else if (f.dispute) errs.push(`对比 ${id}：${side.entity} 的事实有争议，不应用于对比`);
  }
}
if (GALAXY.length !== 10) errs.push(`银河系卡片应为 10 张，实际 ${GALAXY.length}`);
{
  const ids = new Set();
  for (const g of GALAXY) {
    if (ids.has(g.id)) errs.push(`银河系 id 重复 ${g.id}`); ids.add(g.id);
    if (!GALAXY_TYPES[g.type]) errs.push(`${g.id} 类型无效`);
    if (!Array.isArray(g.pos) || g.pos.length !== 2) errs.push(`${g.id} 缺少 pos`);
    for (const f of ['name', 'stat', 'short', 'detail']) if (!g[f]) errs.push(`${g.id} 缺少 ${f}`);
    const mine = kb.filter(f => f.entity === g.id);
    for (const t of ['关键数据', '简介']) if (!mine.some(f => f.topic === t)) errs.push(`${g.id} 知识库缺少「${t}」事实`);
    if (mine.some(f => f.status !== 'ai-draft')) errs.push(`${g.id} 审核状态应为 ai-draft`);
  }
}
console.log(`月球 ${MOON.length} · 火星 ${MARS.length} 个地标 · 银河系 ${GALAXY.length} 张卡，对比 ${Object.keys(MARS_COMPARE).length} 组，错误 ${errs.length}`); errs.forEach(e => console.log(' -', e));
process.exit(errs.length ? 1 : 0);
