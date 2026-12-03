// 小星知识检索：中文二元分词 + BM25 + 实体名匹配 + 意图加权（浏览器与 Node 通用）
const SUFFIX = /(沙漠|山脉|高原|大峡谷|峡谷|瀑布|冰川|冰盖|雨林|草原|盆地|海沟|巨石|盐沼|火山|大裂谷|峡湾|山水)$/;
const MANUAL_ALIAS = { '珠峰': 'land-0', '撒哈拉': 'land-22', '五大湖': 'land-46', '大峡谷': 'land-33', '泰加林': 'land-19', '艾尔斯岩': 'land-37', '天空之镜': 'land-38', '帝都': 'city-1', '魔都': 'city-0', '山城': 'city-2', '登月': 'moon-0', '阿波罗11号': 'moon-0', '阿波罗17号': 'moon-1', '嫦娥四号': 'moon-2', '嫦娥五号': 'moon-3' };
const INTENTS = [
  [/人口|多少人|人多|有人住|住着/, ['人口']],
  [/哪个洲|哪个大洲|在哪|哪里|位置|经纬/, ['位置']],
  [/最高|多高|海拔|高峰/, ['最高峰', '关键数据']],
  [/多长|最长|长河|河流/, ['最长河', '关键数据']],
  [/多深|深度|最深/, ['平均深度', '最深处', '关键数据']],
  [/面积|多大/, ['面积', '关键数据']],
  [/故事|剧情/, ['城市故事']],
];
function tokens(s) {
  s = s.toLowerCase().replace(/[，。、！？：；（）"“”‘’《》\s,.!?:;()\-]/g, ' ');
  const out = [];
  for (const part of s.split(/\s+/)) {
    if (!part) continue;
    if (/^[a-z0-9.]+$/.test(part)) { out.push(part); continue; }
    for (let i = 0; i < part.length - 1; i++) out.push(part.slice(i, i + 2));
    if (part.length === 1) out.push(part);
  }
  return out;
}
export class KnowledgeBase {
  constructor(facts) {
    this.facts = facts;
    this.docs = facts.map(f => { const t = tokens(f.name + ' ' + f.name + ' ' + f.topic + ' ' + f.text); const tf = {}; t.forEach(x => tf[x] = (tf[x] || 0) + 1); return { tf, len: t.length }; });
    this.avg = this.docs.reduce((a, d) => a + d.len, 0) / this.docs.length;
    this.df = {};
    this.docs.forEach(d => Object.keys(d.tf).forEach(x => this.df[x] = (this.df[x] || 0) + 1));
    // 实体名与别名（长名优先匹配）
    const names = new Map();
    for (const f of facts) {
      names.set(f.name, f.entity);
      const short = f.name.replace(SUFFIX, '');
      if (short.length >= 2 && short !== f.name) names.set(short, f.entity);
    }
    for (const [a, id] of Object.entries(MANUAL_ALIAS)) names.set(a, id);
    this.names = [...names.entries()].sort((a, b) => b[0].length - a[0].length);
  }
  entitiesIn(q) {
    const found = new Set(); let rest = q;
    for (const [name, id] of this.names) if (rest.includes(name)) { found.add(id); rest = rest.split(name).join('□'); }
    return found;
  }
  search(q, k = 5) {
    const qt = [...new Set(tokens(q))], N = this.docs.length;
    const ents = this.entitiesIn(q);
    const topics = INTENTS.filter(([re]) => re.test(q)).flatMap(([, t]) => t);
    const wantStory = /故事|剧情/.test(q);
    const scored = this.facts.map((f, i) => {
      const d = this.docs[i]; let s = 0;
      for (const t of qt) {
        const tf = d.tf[t]; if (!tf) continue;
        const idf = Math.log(1 + (N - this.df[t] + 0.5) / (this.df[t] + 0.5));
        s += idf * tf * 2.2 / (tf + 1.2 * (0.25 + 0.75 * d.len / this.avg));
      }
      if (ents.has(f.entity)) s += 8;
      if (topics.includes(f.topic)) s += ents.size ? 6 : 2;
      if (f.status === 'fiction' && !wantStory) s -= 10;
      return { f, s };
    }).filter(x => x.s > 0).sort((a, b) => b.s - a.s);
    return { hits: scored.slice(0, k), entities: [...ents], confident: ents.size > 0 && scored.length > 0 && scored[0].s >= 12 };
  }
}
