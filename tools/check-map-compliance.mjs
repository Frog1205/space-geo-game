// Q20 地图合规回归（无需浏览器，不需要服务器）。
// ① 地图数据只有大洲级轮廓、绘制代码中没有国界 / 行政边界；② 全部文本数据里没有争议表述；
// ③ 页面与明信片保留"卡通示意，不表示国界"声明。发现问题时退出码为 1。
import { readFileSync, readdirSync } from 'node:fs';
let bad = 0, n = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log('  ✗', m); } };
const rd = (f) => readFileSync(f, 'utf8');

// ① 数据与绘制代码
const { CONTINENT_SHAPES: S } = await import('../data/continent-shapes.js');
const keys = Object.keys(S);
ok(keys.length >= 6 && keys.length <= 8, `轮廓分组应为大洲级（6–8 组），实际 ${keys.length}：${keys}`);
ok(keys.every(k => /^[A-Z]{2}$/.test(k) || k === 'ICE'), `分组名应为大洲代码（ICE=格陵兰冰盖）：${keys}`);
const { CONTINENTS } = await import('../data/world.js');
ok(keys.every(k => k === 'ICE' || CONTINENTS[k]), '轮廓分组应与 data/world.js 的大洲一致');
// 地图完整性：没有横穿地图的错误直边；西伯利亚北部、南极大陆存在；欧洲不越过大西洋
const inside = (k, x, y) => S[k].some(poly => poly.reduce((c, r) => { for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > y) !== (r[j][1] > y) && x < (r[j][0] - r[i][0]) * (y - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; }, false));
for (const k of keys) ok(!S[k].flat().some(r => r.some((q, i) => i && Math.abs(q[0] - r[i - 1][0]) > 20 && q[1] > -89)), `${k} 轮廓有跨越 20° 以上经度的错误直边（180° 经线处理）`);
for (const [k, x, y, name] of [['AS', 125, 67, '雅库特北部'], ['AS', -173, 66.5, '楚科奇东端'], ['AS', 90, 67, '西伯利亚'], ['AN', 90, -80, '东南极'], ['AN', -110, -80, '西南极'], ['EU', 25, 66.8, '拉普兰']]) ok(inside(k, x, y), `${name}应属于 ${k}`);
for (const [x, y, name] of [[-40, 66, '北大西洋'], [-100, 66, '加拿大北部']]) ok(!inside('EU', x, y), `${name}不应属于欧洲`);
const DRAW = ['tools/build-cover.mjs', 'js/texture.js', 'js/earth.js', 'js/moon.js', 'js/mars.js', 'js/planet.js', 'js/postcard.js', 'tools/bake-textures.cjs'];
for (const f of DRAW) { let t = ''; try { t = rd(f); } catch { continue; } ok(!/countries|admin[-_ ]?[01]|geojson|boundary_lines|国界线|行政边界/i.test(t.replace(/不表示国界/g, '')), `${f} 含国界 / 行政边界相关绘制字样`); }

// ② 文本表述（知识库、地点、故事、题库、界面）
const FILES = ['data/knowledge.json', 'data/cities.js', 'data/landforms.js', 'data/world.js', 'data/quests.json', 'data/mascots.json', 'data/quizbank.json', 'data/general-facts.json', 'data/routes.js', 'data/recipes.js', 'index.html', ...readdirSync('js').map(f => 'js/' + f)];
const BANNED = [
  [/台湾(国|共和国)|中华民国|台湾(总统|政府|当局)|Republic of China|Taiwan,? (a )?(country|nation)/i, '把台湾表述为国家 / 政权'],
  [/(国家)[：:（(]?台湾|台湾（国家）|台湾\s*[|·]\s*国家/, '把台湾列为国家'],
  [/藏南|阿克赛钦|Arunachal|Aksai/i, '涉及边界争议地区'],
  [/克什米尔/, '克什米尔：需人工确认表述'],
  [/钓鱼岛(?!.{0,6}(中国|我国))|Senkaku|尖阁/, '钓鱼岛表述需标明属于中国'],
  [/南海(诸岛)?(属于|归|是)(?!中国)[^，。]{0,4}(越南|菲律宾|马来西亚)/, '南海归属错误'],
  [/(香港|澳门)(国|特区政府除外)/, '把港澳列为国家'],
  [/九段线|断续线|国境线|边境线/, '涉及国界线绘制的描述'],
];
for (const f of FILES) {
  let t; try { t = rd(f); } catch { continue; }
  for (const [re, why] of BANNED) { const m = t.match(re); ok(!m, `${f}：${why}（“${m?.[0]}”）`); }
  // 台湾提及：必须是"中国台湾 / 台湾省 / 台湾岛 / 台湾海峡 / 台湾地区"之类
  for (const m of t.matchAll(/.{0,6}台湾.{0,4}/g)) {
    const s = m[0];
    if (!/中国台湾|台湾省|台湾岛|台湾海峡|台湾地区|台湾山脉|台湾盆地|台湾香蕉|在台湾/.test(s) && !/^.{0,6}台湾$/.test(s.slice(0, 8)) ) ok(false, `${f}：台湾表述需带“中国 / 省 / 岛 / 海峡 / 地区”：“${s}”`);
  }
}
const tw = rd('data/knowledge.json').match(/.{0,8}台湾.{0,6}/g) || [];
ok(tw.length > 0, '知识库里应有台湾相关条目（检测有效性对照）');

// ③ 声明
ok(/不表示国界/.test(rd('index.html')), 'index.html 缺少“不表示国界”声明');
ok(/不表示国界/.test(rd('js/postcard.js')), '明信片缺少“不表示国界”声明');

console.log(`${n - bad}/${n} 项通过`);
process.exit(bad ? 1 : 0);
