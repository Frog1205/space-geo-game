// 校验 data/recipes.js：元素 12 种、配方 ≥ 40、产物 id 存在、无重复配方（A+B 与 B+A 视为同一个）、元素 id 合法、解释非空
import { ELEMENTS, RECIPES, recipeKey } from '../data/recipes.js';
import { LANDFORMS } from '../data/landforms.js';
const errs = [], ids = new Set(LANDFORMS.map(l => l.id)), els = new Set(ELEMENTS.map(e => e.id)), seen = new Set();
if (ELEMENTS.length !== 12) errs.push(`元素应为 12 种，实际 ${ELEMENTS.length}`);
if (els.size !== ELEMENTS.length) errs.push('元素 id 有重复');
if (RECIPES.length < 40) errs.push(`配方应 ≥ 40，实际 ${RECIPES.length}`);
for (const r of RECIPES) {
  const k = recipeKey(r.a, r.b);
  if (!els.has(r.a) || !els.has(r.b)) errs.push(`${k} 含未知元素`);
  if (!ids.has(r.product)) errs.push(`${k} 产物 ${r.product} 不存在`);
  if (seen.has(k)) errs.push(`重复配方 ${k}`); seen.add(k);
  if (!r.why || r.why.length < 8) errs.push(`${k} 缺少科学解释`);
  if (r.status !== 'ai-draft' && r.status !== 'ai-checked' && r.status !== 'expert-verified') errs.push(`${k} 审核状态无效`);
}
const prods = new Set(RECIPES.map(r => r.product));
console.log(`元素 ${ELEMENTS.length} 种，配方 ${RECIPES.length} 个，覆盖地貌 ${prods.size}/${LANDFORMS.length}，错误 ${errs.length}`);
errs.forEach(e => console.log(' -', e)); process.exit(errs.length ? 1 : 0);
