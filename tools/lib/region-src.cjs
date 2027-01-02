// 区域图来源指纹：continent-shapes.js 全文 + texture.js 中会影响烘焙结果的全部声明
// （buildIdMap 及其依赖的 projector / tracePolys / polyline / CONT_KEYS / LAKES_POLY）
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const root = path.join(__dirname, '..', '..');
const h = (s) => crypto.createHash('sha256').update(s).digest('hex').slice(0, 12);
const DEPS = ['buildIdMap', 'projector', 'tracePolys', 'polyline', 'CONT_KEYS', 'LAKES_POLY'];
// 取出 `function name(` 或 `const name =` 开始、到第一个 { 或 [ 对应的括号闭合为止的源码（参数表里不能含括号）
function declSource(src, name) {
  let i = src.indexOf(`function ${name}(`);
  if (i < 0) i = src.indexOf(`const ${name} =`);
  if (i < 0) throw new Error(`texture.js 中找不到 ${name}`);
  const open = src.slice(i).search(/[{[]/) + i, o = src[open], c = o === '{' ? '}' : ']';
  let d = 0;
  for (let k = open; k < src.length; k++) { if (src[k] === o) d++; else if (src[k] === c && --d === 0) return src.slice(i, k + 1); }
  throw new Error(`${name} 括号不匹配`);
}
module.exports = function regionSrc() {
  const shapes = fs.readFileSync(path.join(root, 'data/continent-shapes.js'), 'utf8');
  const tex = fs.readFileSync(path.join(root, 'js/texture.js'), 'utf8');
  return `${h(shapes)}-${h(DEPS.map(n => declSource(tex, n)).join('\n'))}`;
};
