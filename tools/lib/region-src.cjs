// 区域图来源指纹：continent-shapes.js 全文 + texture.js 中 buildIdMap 函数源码，两者都会影响烘焙结果
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const root = path.join(__dirname, '..', '..');
const h = (s) => crypto.createHash('sha256').update(s).digest('hex').slice(0, 12);
function fnSource(src, name) {
  const i = src.indexOf(`function ${name}(`); if (i < 0) throw new Error(`texture.js 中找不到 ${name}`);
  let d = 0, j = src.indexOf('{', i);
  for (let k = j; k < src.length; k++) { if (src[k] === '{') d++; else if (src[k] === '}' && --d === 0) return src.slice(i, k + 1); }
  throw new Error(`${name} 括号不匹配`);
}
module.exports = function regionSrc() {
  const shapes = fs.readFileSync(path.join(root, 'data/continent-shapes.js'), 'utf8');
  const tex = fs.readFileSync(path.join(root, 'js/texture.js'), 'utf8');
  return `${h(shapes)}-${h(fnSource(tex, 'buildIdMap'))}`;
};
