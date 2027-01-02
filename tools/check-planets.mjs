// 校验月球 / 火星数据：15 个地标、id 唯一、类型合法、坐标范围、知识库里都有对应事实；火星对比数值逐字出现在知识库「关键数据」中
import { readFileSync } from 'node:fs';
import { MOON, MOON_TYPES } from '../data/moon.js';
import { MARS, MARS_TYPES, MARS_COMPARE, compareRatio, compareNote } from '../data/mars.js';
import { GALAXY, GALAXY_TYPES } from '../data/galaxy.js';
import { MOON_IDS, MARS_IDS, GALAXY_IDS } from '../data/bodies.js';
const kb = JSON.parse(readFileSync(new URL('../data/knowledge.json', import.meta.url), 'utf8')).facts;
const errs = [];
for (const [n, ids, list] of [['月球', MOON_IDS, MOON], ['火星', MARS_IDS, MARS], ['银河', GALAXY_IDS, GALAXY]]) if (JSON.stringify(ids) !== JSON.stringify(list.map(x => x.id))) errs.push(`data/bodies.js 的${n} ID 与 data 不一致，请同步`);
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
// C4：对比卡的数值与倍数都要能在知识库里找到——m 与 value 里的数字一致，知识库有「地球对比」事实且倍数相同
const toMeters = (v) => { const m = /([\d.]+)\s*(公里|米)/.exec(v); return m ? parseFloat(m[1]) * (m[2] === '公里' ? 1000 : 1) : NaN; };
for (const [id, c] of Object.entries(MARS_COMPARE)) {
  for (const side of [c.a, c.b]) {
    const real = toMeters(side.value);
    if (!(Math.abs(real - side.m) <= side.m * 0.001)) errs.push(`对比 ${id}：${side.label} 的 m=${side.m} 与 value「${side.value}」（${real} 米）不一致`);
  }
  const f = kb.find(x => x.entity === c.a.entity && x.topic === '地球对比');
  if (!f) errs.push(`对比 ${id}：知识库缺少「地球对比」事实（请运行 node tools/build-knowledge.mjs）`);
  else {
    for (const need of [c.a.value, c.b.value, `${compareRatio(c)} 倍`]) if (!f.text.includes(need)) errs.push(`对比 ${id}：知识库对比事实缺少「${need}」：${f.text}`);
    if (!f.text.includes(compareNote(c))) errs.push(`对比 ${id}：卡片说明与知识库对比事实不一致`);
  }
  if (/\d/.test(c.note.replace('{ratio}', ''))) errs.push(`对比 ${id}：note 里不应手写数字（用 {ratio}）`);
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
