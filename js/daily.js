// 每日挑战：每天 3 道选择题。题目与答案只来自 data/knowledge.json（城市 / 地貌的位置、城市人口、各大洲最高峰）。
// 选题优先级：易错项 → 已发现的地点 → 其余地点（保证新玩家也能玩）。同一天用日期做随机种子；当天的题目由 progress 存档，保证重复进入不变。
export const CONTINENT_NAMES = ['亚洲', '欧洲', '非洲', '北美洲', '南美洲', '大洋洲', '南极洲'];

export const dateKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const dayNum = (k) => { const [y, m, d] = k.split('-').map(Number); return Math.round(Date.UTC(y, m - 1, d) / 86400000); };
export const isYesterday = (prev, today) => !!prev && dayNum(today) - dayNum(prev) === 1;

function rngFor(seed) {
  let h = 2166136261;
  for (const c of seed) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
  return () => { h |= 0; h = (h + 0x6d2b79f5) | 0; let t = Math.imul(h ^ (h >>> 15), 1 | h); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const shuffle = (arr, rnd) => { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

// 事实库索引：entity → { name, kind, 各主题的事实 }
function index(facts) {
  const m = new Map();
  for (const f of facts) {
    if (f.status === 'fiction' || f.dispute) continue;      // 虚构剧情与有争议的事实不出题
    const e = m.get(f.entity) || { id: f.entity, name: f.name, kind: f.kind, t: {} };
    e.t[f.topic] = f; m.set(f.entity, e);
  }
  return m;
}
const contOf = (e) => e.t['位置']?.text.match(/位于(亚洲|欧洲|非洲|北美洲|南美洲|大洋洲|南极洲)/)?.[1] || null;
const popOf = (e) => +(e.t['人口']?.text.match(/人口约(\d+)万/)?.[1] || 0);
const peakOf = (e) => e.t['最高峰']?.text.match(/最高峰：(\S+)\s+[\d.]+\s*米/)?.[1] || null;

function pick4(answer, pool, rnd) {
  const wrong = shuffle(pool.filter(x => x !== answer), rnd).slice(0, 3);
  const opts = shuffle([answer, ...wrong], rnd);
  return { options: opts, answer: opts.indexOf(answer) };
}

// 为某个实体出一道题；做不到返回 null
function makeQuestion(e, ents, rnd) {
  if (e.kind === 'city' || e.kind === 'landform') {
    const c = contOf(e);
    if (e.kind === 'city' && popOf(e) && rnd() < 0.5) {       // 人口比较
      const others = shuffle([...ents.values()].filter(o => o.kind === 'city' && o.id !== e.id && popOf(o) && Math.abs(popOf(o) - popOf(e)) / Math.max(popOf(o), popOf(e)) >= 0.2), rnd);
      const o = others[0];
      if (o) {
        const pair = shuffle([e, o], rnd);
        return { entity: e.id, name: e.name, q: `${pair[0].name}和${pair[1].name}，哪一座的都市区人口更多？`, options: pair.map(x => x.name), answer: popOf(pair[0]) > popOf(pair[1]) ? 0 : 1, fact: [e.t['人口'].id, o.t['人口'].id] };
      }
    }
    if (!c) return null;
    const r = pick4(c, CONTINENT_NAMES, rnd);
    return { entity: e.id, name: e.name, q: `${e.name}位于哪个大洲？`, ...r, fact: [e.t['位置'].id] };
  }
  if (e.kind === 'continent' && peakOf(e)) {
    const peaks = [...new Set([...ents.values()].filter(o => o.kind === 'continent').map(peakOf).filter(Boolean))];
    const r = pick4(peakOf(e), peaks, rnd);
    if (r.options.length < 2) return null;
    return { entity: e.id, name: e.name, q: `${e.name}的最高峰是哪一座？`, ...r, fact: [e.t['最高峰'].id] };
  }
  return null;
}

// facts: knowledge.json 的 facts；state: { weak: {id: {...}}, found: {id: ts} }
export function buildDaily(date, facts, { weak = {}, found = {} } = {}, n = 3, bank = []) {
  const ents = index(facts), rnd = rngFor('xingtu-daily-' + date);
  const ok = (id) => ents.has(id) && makeQuestion(ents.get(id), ents, () => 0.9) !== null;   // 能出题才进候选池
  const order = [];
  const add = (ids) => { for (const id of ids) if (!order.includes(id) && ok(id)) order.push(id); };
  add(shuffle(Object.keys(weak), rnd));
  add(shuffle(Object.keys(found).sort(), rnd));
  if (order.length < n) add(shuffle([...ents.keys()].sort(), rnd));
  const qs = [], nEntity = bank.length ? n - 1 : n;     // 有题库时，最后一题来自通用知识题库
  for (const id of order) { const q = makeQuestion(ents.get(id), ents, rnd); if (q) qs.push(q); if (qs.length >= nEntity) break; }
  if (bank.length) {
    const weakGen = bank.filter(b => weak[b.topic]);       // 优先复习答错过的通用知识点
    const pool = shuffle(weakGen.length ? weakGen : bank, rnd), b = pool[0];
    const opts = shuffle([b.answer, ...b.distractors], rnd);
    qs.push({ entity: b.topic, name: b.topicName, q: b.q, options: opts, answer: opts.indexOf(b.answer), fact: [], explain: b.explain, bank: b.id });
  }
  return qs;
}

// 分享文案：纯文字，不含个人信息
export const shareText = (date, right, total, streak) =>
  `星图旅人 ${date.slice(5)} 每日挑战 ${right}/${total}${streak > 0 ? ` 🔥连续 ${streak} 天` : ''}`;
