// 成长系统：经验、等级、发现记录、徽章（保存在 localStorage）
import { LEVELS, RANKS, XP, CONTINENTS, OCEANS } from '../data/world.js';
import { CITIES } from '../data/cities.js';
import { LANDFORMS, LANDFORM_TYPES, LANDFORM_CATS } from '../data/landforms.js';
import { isYesterday } from './daily.js';
import { ROUTES } from '../data/routes.js';
import { MOON_IDS, MARS_IDS, GALAXY_IDS } from '../data/bodies.js';

const KEY = 'xingtu-progress-v1';
const listeners = new Set();

const defaults = () => ({ xp: 0, found: {}, deep: {}, badges: {}, settings: { depth: 'detail', sound: true }, detectiveBest: 0, tipsSeen: false, onboarded: false, weak: {}, knowledge: {}, crafted: {}, quests: {}, questActive: '', daily: null, streak: { n: 0, last: '', best: 0 } });
let state = load();

function isObj(v) { return v && typeof v === 'object' && !Array.isArray(v); }
// 存档校验：字段类型与默认值不符（被手改 / 旧版本 / 损坏）时，该字段退回默认值，其余合法字段保留
function sanitize(s) {
  const d = defaults(), out = { ...s };
  for (const k of Object.keys(d)) {
    const dv = d[k], v = s[k];
    if (dv === null) { if (v !== null && !isObj(v)) out[k] = null; continue; }
    if (typeof dv === 'number') { if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) out[k] = dv; }
    else if (isObj(dv)) { out[k] = isObj(v) ? { ...dv, ...v } : dv; }
    else if (typeof v !== typeof dv) out[k] = dv;
  }
  return out;
}
function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    // 旧存档没有 onboarded 字段：视为老玩家，不再弹出新手引导
    if (isObj(s) && typeof s.xp === 'number' && Number.isFinite(s.xp)) return sanitize({ ...defaults(), onboarded: 'onboarded' in s ? !!s.onboarded : true, ...s, settings: { ...defaults().settings, ...(isObj(s.settings) ? s.settings : {}) } });
  } catch (e) { /* ignore */ }
  return defaults();
}
function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* ignore */ } }

export const BADGES = [
  { id: 'continents', name: '七大洲收集者', icon: '🌍', desc: '发现全部七大洲', test: (f) => Object.keys(CONTINENTS).every(k => f['cont-' + k]) },
  { id: 'oceans', name: '四大洋航海家', icon: '🌊', desc: '发现全部四大洋', test: (f) => ['PAC', 'ATL', 'IND', 'ARC'].every(k => f['ocean-' + k]) },
  { id: 'southern', name: '隐藏的第五大洋', icon: '🦭', desc: '找到隐藏的南大洋', test: (f) => f['ocean-SOU'] },
  { id: 'deserts', name: '沙漠探险家', icon: '🐪', desc: '发现所有沙漠', test: (f) => LANDFORMS.filter(l => l.type === 'desert').every(l => f[l.id]) },
  { id: 'peaks', name: '世界之巅', icon: '🏔️', desc: '发现所有山峰、山脉和火山', test: (f) => LANDFORMS.filter(l => LANDFORM_TYPES[l.type].cat === 'mountain').every(l => f[l.id]) },
  { id: 'water', name: '江河湖海', icon: '💧', desc: '发现所有河流、湖泊和瀑布', test: (f) => LANDFORMS.filter(l => LANDFORM_TYPES[l.type].cat === 'water').every(l => f[l.id]) },
  { id: 'city10', name: '城市漫游者', icon: '🏙️', desc: '探访 10 座超级城市', test: (f) => CITIES.filter(c => f[c.id]).length >= 10 },
  { id: 'cityAll', name: '环球都市通', icon: '🌆', desc: '探访全部 500 万人以上城市', test: (f) => CITIES.every(c => f[c.id]) },
  { id: 'allCont', name: '六洲城市之旅', icon: '✈️', desc: '在六个有人定居的大洲各探访一座城市', test: (f) => ['AS', 'EU', 'AF', 'NA', 'SA', 'OC'].every(k => CITIES.some(c => c.cont === k && f[c.id])) },
  // 宇宙与坚持：test 的第二个参数是整个存档（只读已有字段，不新增存档字段）
  { id: 'moonAll', name: '月球探险家', icon: '🌙', desc: '发现月球上的全部地标', test: (f) => MOON_IDS.every(id => f[id]) },
  { id: 'marsAll', name: '火星探险家', icon: '🔴', desc: '发现火星上的全部地标', test: (f) => MARS_IDS.every(id => f[id]) },
  { id: 'galaxyAll', name: '银河旅行者', icon: '🌌', desc: '看遍银河系里的全部天体卡片', test: (f) => GALAXY_IDS.every(id => f[id]) },
  { id: 'routes3', name: '路线达人', icon: '🗺️', desc: '完成 3 条主题探险路线', test: (f, st) => ROUTES.filter(r => st['route-' + r.id]).length >= 3 },
  { id: 'streak7', name: '七天探索', icon: '🔥', desc: '连续探索 7 天（每天完成一次每日挑战）', test: (f, st) => (st.streak?.best || 0) >= 7 },
  { id: 'wonders', name: '奇观猎人', icon: '🧭', desc: '发现所有峡谷、奇石和海洋奇观', test: (f) => LANDFORMS.filter(l => ['wonder', 'sea'].includes(LANDFORM_TYPES[l.type].cat)).every(l => f[l.id]) },
];

export function levelOf(xp) {
  let lv = 1;
  for (let i = 0; i < LEVELS.length; i++) if (xp >= LEVELS[i]) lv = i + 1;
  if (xp >= LEVELS[LEVELS.length - 1]) lv = LEVELS.length + Math.floor((xp - LEVELS[LEVELS.length - 1]) / 600);
  return lv;
}
export function levelRange(lv) {
  const lo = lv <= LEVELS.length ? LEVELS[lv - 1] : LEVELS[LEVELS.length - 1] + (lv - LEVELS.length) * 600;
  const hi = lv < LEVELS.length ? LEVELS[lv] : lo + 600;
  return [lo, hi];
}
export function rankOf(lv) {
  let r = RANKS[0];
  for (const x of RANKS) if (lv >= x[0]) r = x;
  return { title: r[1], icon: r[2] };
}

// ---- 知识点掌握度 ----
const CONT_CITY = { AS: '亚洲城市', EU: '欧洲城市', AF: '非洲城市', NA: '北美城市', SA: '南美城市', OC: '大洋洲城市' };
// 通用知识（gen-N，N 对应 tools/build-general-facts.mjs 里 TOPICS 的顺序，共 48 个）归并为 7 个大类
const GEN_GROUPS = { '地球运动与坐标': [0, 1, 2, 3, 4, 38], '地球内部与地壳运动': [6, 7, 8, 9, 46, 47], '大气与天气气候': [11, 12, 14, 15, 16, 17, 18, 19, 20, 36],
  '水与海洋': [5, 10, 13, 21, 22, 23, 27, 28], '地貌与地图': [24, 25, 26, 29, 30, 31, 32, 33], '人文与资源': [34, 35, 37], '天文': [39, 40, 41, 42, 43, 44, 45] };
export const GEN_GROUP_OF = Object.fromEntries(Object.entries(GEN_GROUPS).flatMap(([g, ids]) => ids.map(i => [i, g])));
export const TOPICS = ['大洲', '大洋', ...Object.values(LANDFORM_CATS), ...Object.values(CONT_CITY), ...Object.keys(GEN_GROUPS)];
// 实体 id → 知识点名称（没有对应知识点返回 null）
export function topicOf(id) {
  if (id.startsWith('gen-')) return GEN_GROUP_OF[+id.slice(4)] || null;
  if (id.startsWith('cont-')) return '大洲';
  if (id.startsWith('ocean-')) return '大洋';
  if (id.startsWith('land-')) { const l = LANDFORMS.find(x => x.id === id); return l ? LANDFORM_CATS[LANDFORM_TYPES[l.type].cat] : null; }
  if (id.startsWith('city-')) { const c = CITIES.find(x => x.id === id); return c ? CONT_CITY[c.cont] || null : null; }
  return null;
}
// 星级：答对 ≥1 → 1 星，≥3 → 2 星，≥6 且最近一次没有答错 → 3 星
export function starsOf(k) {
  if (!k || !k.r) return 0;
  if (k.r >= 6 && !(k.tw && k.tw > (k.t || 0))) return 3;
  return k.r >= 3 ? 2 : 1;
}

export const progress = {
  get state() { return state; },
  get level() { return levelOf(state.xp); },
  isFound(id) { return !!state.found[id]; },
  foundCount(filter) { return Object.keys(state.found).filter(filter || (() => true)).length; },
  onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  emit(evt) { listeners.forEach(fn => fn(evt)); },

  addXP(amount, reason) {
    const before = levelOf(state.xp);
    state.xp += amount;
    const after = levelOf(state.xp);
    save();
    this.emit({ type: 'xp', amount, reason });
    if (after > before) this.emit({ type: 'levelup', level: after, rank: rankOf(after) });
  },

  // 记录一次发现；返回获得的经验（已发现过则为 0）
  discover(id, kind) {
    if (state.found[id]) return 0;
    state.found[id] = Date.now();
    const amount = XP[kind] || 10;
    this.addXP(amount, 'discover');
    this.emit({ type: 'discover', id, kind, amount });
    this.checkBadges();
    this.checkRoutes();
    return amount;
  },
  deepRead(id) {
    if (state.deep[id]) return 0;
    state.deep[id] = 1;
    this.addXP(XP.deepRead, 'deep');
    return XP.deepRead;
  },
  // 侦探答错记录：id -> { name, n }；一次答对（不用提示）后清除
  miss(id, name) {
    const w = state.weak[id] || { name, n: 0 };
    w.n++; w.t = Date.now(); state.weak[id] = w; save();
  },
  mastered(id) { if (state.weak[id]) { delete state.weak[id]; save(); } },
  // 记录一次答题结果（侦探 / 每日挑战）；只存在本机
  answered(entityId, correct) {
    const topic = topicOf(entityId); if (!topic) return;
    if (!state.knowledge) state.knowledge = {};
    const k = state.knowledge[topic] || (state.knowledge[topic] = { r: 0, w: 0, t: 0, tw: 0 });
    if (correct) { k.r++; k.t = Date.now(); } else { k.w++; k.tw = Date.now(); }
    save(); this.emit({ type: 'knowledge' });
  },
  // 掌握度列表与建议复习的 3 个知识点
  mastery() {
    const kn = state.knowledge || {};
    const rows = TOPICS.map(name => ({ name, ...(kn[name] || { r: 0, w: 0 }), stars: starsOf(kn[name]) }));
    const review = rows.filter(r => r.w > 0 && r.stars < 3).sort((a, b) => (b.w - b.r) - (a.w - a.r)).slice(0, 3);
    if (review.length < 3) for (const r of rows.filter(x => x.r + x.w === 0)) { if (review.length >= 3) break; review.push(r); }
    return { rows, review };
  },
  // 给小星的记忆：最近发现的名称 + 容易答错的名称
  memory() {
    const names = new Map(allItems().map(i => [i.id, i.name]));
    const found = Object.entries(state.found).sort((a, b) => a[1] - b[1]).map(e => names.get(e[0])).filter(Boolean).slice(-12);
    const weak = Object.values(state.weak).sort((a, b) => a.t - b.t).map(w => w.name).slice(-6);
    return { found, weak };
  },
  // 炼成：首次合成某个地貌获得经验；返回获得的经验
  craft(productId) {
    if (!state.crafted) state.crafted = {};
    if (state.crafted[productId]) return 0;
    state.crafted[productId] = Date.now(); save();
    this.addXP(XP.craft, 'craft');
    this.emit({ type: 'craft', id: productId });
    return XP.craft;
  },
  // ---- 城市任务（故事线）----
  // quests[cityId] = { step: 已到达的步数 0–3, done }；到达第 1 步 = 在该城市开始任务
  questState(cityId) { return (state.quests || {})[cityId] || { step: 0, done: false }; },
  questStart(cityId) {
    if (!state.quests) state.quests = {};
    if (!state.quests[cityId]) state.quests[cityId] = { step: 1, done: false };
    state.questActive = cityId; save(); this.emit({ type: 'quest' });
    return state.quests[cityId];
  },
  // 玩家打开了某地点的卡片：如果正好是进行中任务的下一站，则前进一步。返回 { cityId, step, done, gained } 或 null
  questArrive(quests, placeId) {
    for (const cityId of [state.questActive, ...Object.keys(state.quests || {})]) {
      const st = state.quests?.[cityId], q = quests.find(x => x.city === cityId);
      if (!st || !q || st.done || st.step >= 3 || q.steps[st.step].at !== placeId) continue;
      st.step++; let gained = 0;
      if (st.step >= 3) { st.done = true; gained = XP.quest; }
      state.questActive = cityId; save();
      if (gained) this.addXP(gained, 'quest');
      this.emit({ type: 'quest' });
      return { cityId, step: st.step, done: st.done, gained };
    }
    return null;
  },
  // ---- 每日挑战 ----
  // 取得（或创建）当天的挑战；当天内重复调用返回同一份题目
  dailyGet(date, makeQs) {
    if (!state.daily || state.daily.date !== date) { state.daily = { date, qs: makeQs(), ans: [], done: false }; save(); }
    return state.daily;
  },
  // 回答第 i 题；返回 { correct, done, gained }。已答过的题不重复计分
  dailyAnswer(i, choice) {
    const d = state.daily, q = d?.qs[i];
    if (!q || d.ans[i] !== undefined) return null;
    d.ans[i] = choice;
    const correct = choice === q.answer;
    let gained = 0;
    if (correct) { gained += XP.daily; this.mastered(q.entity); } else this.miss(q.entity, q.name);
    this.answered(q.entity, correct);
    let done = false;
    if (d.qs.every((_, k) => d.ans[k] !== undefined)) {
      done = d.done = true;
      const st = state.streak;
      if (st.last !== d.date) { st.n = isYesterday(st.last, d.date) ? st.n + 1 : 1; st.last = d.date; st.best = Math.max(st.best || 0, st.n); }
      gained += XP.dailyDone;
    }
    save();
    if (done) this.checkBadges();   // 连续天数 / 补发徽章
    if (gained) this.addXP(gained, 'daily');
    this.emit({ type: 'daily', done });
    return { correct, done, gained };
  },
  // 今天的连续天数：最近一次完成是今天或昨天才算数，否则已中断
  streakNow(today) { const st = state.streak; return st.last === today || isYesterday(st.last, today) ? st.n : 0; },
  checkBadges() {
    for (const b of BADGES) {
      if (!state.badges[b.id] && b.test(state.found, state)) {
        state.badges[b.id] = Date.now();
        save();
        this.emit({ type: 'badge', badge: b });
        this.addXP(XP.badge, 'badge');
      }
    }
  },
  // 主题路线：全部站点都发现后首次完成，奖励一次（flag 'route-<id>' 记录）
  routeProgress(route) { return route.stops.filter(id => state.found[id]).length; },
  checkRoutes() {
    for (const r of ROUTES) {
      if (state['route-' + r.id] || this.routeProgress(r) < r.stops.length) continue;
      state['route-' + r.id] = true; save();
      this.emit({ type: 'route', route: r });
      this.checkBadges();
      this.addXP(XP.route, 'route');
    }
  },
  setting(k, v) {
    if (v === undefined) return state.settings[k];
    state.settings[k] = v; save(); this.emit({ type: 'settings' });
  },
  // 年龄档：kid / adult / senior。旧存档没有该字段时，按内容深度推断（简明 → kid，其余 → adult）
  ageType() {
    const a = state.settings.age;
    return ['kid', 'adult', 'senior'].includes(a) ? a : (state.settings.depth === 'short' ? 'kid' : 'adult');
  },
  flag(k, v) { if (v === undefined) return state[k]; state[k] = v; save(); },
  reset() { state = defaults(); save(); this.emit({ type: 'reset' }); },
  // 导入已经过 js/save.js 校验的存档（整体替换，调用方随后应刷新页面）
  importState(clean) { state = { ...defaults(), ...clean, ageAsked: true, settings: { ...defaults().settings, ...(clean.settings || {}) } }; save(); },
};

export function allItems() {
  const items = [];
  for (const [k, c] of Object.entries(CONTINENTS)) items.push({ id: 'cont-' + k, kind: 'continent', key: k, name: c.name, icon: c.icon, lon: c.label[0], lat: c.label[1] });
  for (const [k, o] of Object.entries(OCEANS)) items.push({ id: 'ocean-' + k, kind: 'ocean', key: k, name: o.name, icon: o.icon, lon: o.label[0], lat: o.label[1], hidden: o.hidden });
  for (const l of LANDFORMS) items.push({ ...l, icon: LANDFORM_TYPES[l.type].icon });
  for (const c of CITIES) items.push({ ...c, icon: '🏙️' });
  return items;
}
