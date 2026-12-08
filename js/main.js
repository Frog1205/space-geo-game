import * as THREE from 'three';
import { HubScene } from './hub.js';
import { EarthScene, lonLatToVec } from './earth.js';
import { speak, stop as stopSpeech, setEnabled as setTtsEnabled, setRate as setTtsRate } from './tts.js';
import { progress, levelRange, rankOf, allItems } from './progress.js';
import { initChat } from './xiaoxing-chat.js';
import { fadeMs } from './motion.js';
import { sfx, unlockAudio, setSound, pauseAudio, resumeAudio } from './audio.js';
import { CONTINENTS, OCEANS, XP } from '../data/world.js';
import { CITIES } from '../data/cities.js';
import { LANDFORMS, LANDFORM_TYPES } from '../data/landforms.js';

import { initDaily } from './ui-daily.js';
import { initSettings } from './ui-settings.js';
import { makeFlyToPlace } from './ui-fly.js';
import { initOnboard } from './ui-onboard.js';
import { initSource } from './ui-source.js';
const $ = (s) => document.querySelector(s);
const DETECTIVE_LV = 2;

// ---------- 渲染器 ----------
const canvas = $('#stage');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
// 上下文丢失（iOS 切后台、显存紧张时常见）：Three.js 会自动恢复；只有 4 秒内没恢复才显示兜底页
let ctxLostTimer = 0;
canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); clearTimeout(ctxLostTimer); ctxLostTimer = setTimeout(() => window.__bootFallback && window.__bootFallback('webgl', '图形上下文丢失'), 4000); });
canvas.addEventListener('webglcontextrestored', () => clearTimeout(ctxLostTimer));
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
renderer.outputColorSpace = THREE.SRGBColorSpace;

const hub = new HubScene(renderer, { labelRoot: $('#hub-labels'), onSelect: selectBody });
const earth = new EarthScene(renderer, { labelRoot: $('#earth-labels'), onPick: onEarthPick, onNotice: (m) => toast(m) });
// 月球 / 火星 / 银河场景按需加载（Q7）：进入对应天体时才下载，加载完成前 planets 为空
const planets = {};
let PD = {};   // 星球卡片用的类型表（随场景一起加载）
let planetsLoading = null;
function loadPlanets() {
  return planetsLoading || (planetsLoading = import('./planet-scenes.js').then((m) => {
    const r = m.createPlanetScenes(renderer, { moon: $('#moon-labels'), mars: $('#mars-labels'), galaxy: $('#galaxy-labels') }, (item, at) => openCard(item, at));
    Object.assign(planets, r.scenes); PD = r.data;
    resize();
  }).catch((err) => { planetsLoading = null; throw err; }));
}
let current = hub;
let mode = 'title';

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  hub.resize(w, h);
  earth.resize(w, h);
  for (const pl of Object.values(planets)) pl.resize(w, h);
  if (earth.built) earth.measure();
}
window.addEventListener('resize', resize);
resize();

// 自适应降质：连续 90 帧平均帧间隔 > 34ms（< 30FPS）就降一档像素比（上限 1.5 → 1），降到底仍卡则关闭云层
const quality = { ratio: Math.min(window.devicePixelRatio, 1.5), steps: 0, samples: [], last: 0 };
function adaptQuality(now) {
  const d = now - quality.last; quality.last = now;
  if (d <= 0 || d > 250 || mode === 'title') { quality.samples.length = 0; return; }   // 切后台 / 标题页不计入
  quality.samples.push(d);
  if (quality.samples.length < 90) return;
  const avg = quality.samples.reduce((a, c) => a + c, 0) / quality.samples.length;
  quality.samples.length = 0;
  if (avg <= 34) return;
  if (quality.ratio > 1) {
    quality.ratio = quality.ratio > 1.5 ? 1.5 : 1; quality.steps++;
    renderer.setPixelRatio(quality.ratio); resize();
  } else if (earth.clouds && earth.layers.clouds) { earth.setLayer('clouds', false); document.querySelector('#layers button[data-layer="clouds"]')?.classList.remove('on'); quality.steps++; }
}
const clock = new THREE.Timer();
const MAX_DT = 0.1;   // 帧间隔上限：切回后台后第一帧不让飞行 / 旋转动画一步跳完
let lastDt = 0;
// 切到后台 / 锁屏：停止朗读、暂停音频；切回后不自动恢复朗读，只恢复音频；并重置计时避免巨大的 dt
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { stopSpeech(); pauseAudio(); }
  else { resumeAudio(); clock.update(); clock.getDelta(); quality.samples.length = 0; }
});
function loop(now = performance.now()) {
  adaptQuality(now);
  clock.update();
  const dt = Math.min(MAX_DT, clock.getDelta()); lastDt = dt;
  current.update(dt);
  current.render();
  requestAnimationFrame(loop);
}
loop();
$('#hub-labels').style.display = 'block';

// ---------- 工具 ----------
function toast(msg, cls = '') {
  const el = document.createElement('div');
  el.className = 'toast ' + cls;
  el.textContent = msg;
  $('#toasts').appendChild(el);
  setTimeout(() => el.remove(), 2700);
}
// 带"重试"按钮的提示（按需模块加载失败时用）；停留 8 秒，同一时间只留一条
function toastRetry(msg, retry) {
  $('#toasts').querySelectorAll('.toast-retry').forEach(e => e.remove());
  const el = document.createElement('div'); el.className = 'toast toast-retry';
  const span = document.createElement('span'); span.textContent = msg;
  const b = document.createElement('button'); b.type = 'button'; b.className = 'btn btn-small'; b.textContent = '🔄 重试';
  b.addEventListener('click', () => { el.remove(); retry(); });
  el.append(span, b); $('#toasts').appendChild(el);
  setTimeout(() => el.remove(), 8000);
}
window.addEventListener('xt-save-fail', () => toast('进度暂时无法保存（浏览器存储不可用或已满），关闭页面后可能丢失'));
const show = (el, on = true) => el.classList.toggle('hidden', !on);
// 全局错误兜底：每个会话最多提示一次，最近 5 条错误留给调试（window.__game.errors）
const errorLog = []; let errorToasted = false;
function noteError(msg) {
  errorLog.push(String(msg).slice(0, 300)); if (errorLog.length > 5) errorLog.shift();
  if (!errorToasted) { errorToasted = true; toast('小星迷路了，刷新试试', 'warn'); }
}
// 浏览器自身的良性报错（ResizeObserver 循环）和跨域脚本（浏览器插件等）的 "Script error." 不是游戏故障，不提示
const BENIGN_ERR = /ResizeObserver loop|^Script error\.?$/;
window.addEventListener('error', (e) => {
  const msg = String(e.message || e.error || '');
  if (BENIGN_ERR.test(msg) || (e.filename && !e.filename.startsWith(location.origin))) return;
  noteError(msg);
});
window.addEventListener('unhandledrejection', (e) => noteError(e.reason && e.reason.message || e.reason));
function fadeSwap(fn) {
  const f = $('#fade');
  f.classList.add('on');
  setTimeout(() => { fn(); requestAnimationFrame(() => f.classList.remove('on')); }, fadeMs(380));
}
const esc2 = (t) => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const contName = (k) => CONTINENTS[k]?.name || '';

// ---------- HUD ----------
function updateHUD() {
  const xp = progress.state.xp, lv = progress.level, [lo, hi] = levelRange(lv), r = rankOf(lv);
  $('#lv').textContent = 'Lv' + lv;
  $('#rank').textContent = r.title;
  $('#rank-icon').textContent = r.icon;
  $('#xpfill').style.width = Math.min(100, (xp - lo) / (hi - lo) * 100) + '%';
  $('#xptext').textContent = `${xp - lo} / ${hi - lo} XP`;
}
updateHUD();

const celebrateQueue = [];
function celebrate(icon, title, text) {
  celebrateQueue.push({ icon, title, text });
  if (celebrateQueue.length === 1) showCelebrate();
}
function showCelebrate() {
  const c = celebrateQueue[0];
  if (!c) return;
  $('#cel-icon').textContent = c.icon;
  $('#cel-title').textContent = c.title;
  $('#cel-text').innerHTML = c.text;
  show($('#celebrate'));
}
$('#celebrate [data-close]').addEventListener('click', () => {
  show($('#celebrate'), false);
  celebrateQueue.shift();
  setTimeout(showCelebrate, 200);
});

const UNLOCK_TEXT = {
  [DETECTIVE_LV]: '🕵️ 解锁了 <b>地理侦探</b>！点击右上角的侦探按钮来挑战吧。',
  4: '🌕 解锁了 <b>月球</b>！回到星际枢纽看看吧（月球模块建设中）。',
  7: '🔴 解锁了 <b>火星</b>！（火星模块建设中）',
  10: '🌌 解锁了 <b>银河系</b>！（银河系模块建设中）',
};
progress.onChange((e) => {
  if (e.type === 'xp') {
    updateHUD();
    if (e.amount > 0) {
      toast(`+${e.amount} XP`, 'xp');
      $('#player').classList.remove('bump'); void $('#player').offsetWidth; $('#player').classList.add('bump');
    }
  }
  if (e.type === 'levelup') {
    sfx.levelup();
    celebrate(e.rank.icon, `升级到 Lv${e.level}！`, `你现在是 <b>${e.rank.title}</b>。<br>${UNLOCK_TEXT[e.level] || '继续探索，收集更多图鉴印章吧！'}`);
    hub.refresh();
    updateDetectiveBtn();
  }
  if (e.type === 'route') {
    sfx.badge();
    celebrate(e.route.icon, `完成路线：${e.route.name}`, `你走完了这条路线的 ${e.route.stops.length} 个地点！<br><b>+${XP.route} XP</b>`);
  }
  if (e.type === 'badge') {
    sfx.badge();
    celebrate(e.badge.icon, `获得徽章：${e.badge.name}`, `${e.badge.desc}<br><b>+${XP.badge} XP</b>`);
  }
  if (e.type === 'discover') { earth.built && earth.items.get(e.id) && earth.refreshLabel(earth.items.get(e.id)); for (const pl of Object.values(planets)) { const it = pl.built && pl.items?.get(e.id); if (it) pl.refreshLabel(it); } }
  if (e.type === 'reset') { updateHUD(); hub.refresh(); earth.built && earth.refreshAllLabels(); for (const pl of Object.values(planets)) pl.built && pl.refreshAllLabels(); updateDetectiveBtn(); }
});

// ---------- 新手引导（3 步，可跳过）----------
// ---------- 界面模块共用上下文（拆分到 ui-*.js）----------
const ctx = {
  canvas,
  $, show, toast, say, esc2, contName, hub, earth, planets, openCard, closeCard, stopDetective, fadeSwap, enterHub,
  enterScene: (k) => ({ earth: enterEarth, moon: enterMoon, mars: enterMars, galaxy: enterGalaxy })[k](),
  get mode() { return mode; }, get quest() { return quest; }, get cardItem() { return cardItem; }, get QUESTS() { return QUESTS; },
};
const onboard = initOnboard(ctx);

// ---------- 向导小星 ----------
let bubbleTimer = 0;
function say(text, ms = 7000) {
  $('#guide-bubble').innerHTML = text;
  clearTimeout(bubbleTimer);
  if (ms) bubbleTimer = setTimeout(() => { $('#guide-bubble').innerHTML = ''; }, ms);
}
const EARTH_TIPS = [
  '拖动可以旋转地球，滚轮或双指可以缩放。',
  '点击带 <b style="color:#f5a400">✦</b> 的地标和城市，收集图鉴印章、获得经验！',
  '直接点击大洲或大洋本身，也能认识它们哦。',
  '左侧工具栏可以切换图层，试试 🎨 换成"自然风貌"！',
  `升到 Lv${DETECTIVE_LV} 解锁 🕵️ 地理侦探，Lv4 解锁月球！`,
];
let tipIdx = 0, hintTurn = true, lastHint = '';
// 下一站推荐：相机朝向附近、还没发现的地点（大洲 / 大洋 / 地貌 / 城市；隐藏发现不推荐）。不新增存档字段
function nearestUnfound(exclude = '') {
  const cam = earth.camera.position.clone().normalize();
  let best = null, bd = Infinity;
  for (const i of allItems()) {
    if (i.hidden || progress.isFound(i.id) || i.id === exclude) continue;
    const d = lonLatToVec(i.lon, i.lat).normalize().angleTo(cam);
    if (d < bd) { bd = d; best = i; }
  }
  return best || (exclude ? nearestUnfound('') : null);
}
function sayNextStop() {
  const it = nearestUnfound(lastHint);
  if (!it) { say('🎉 地球上的地点你都发现啦！去 📔 图鉴看看主题路线，或者做做 📅 每日挑战吧。', 9000); return; }
  lastHint = it.id;
  say(`💡 离你不远还有 <button type="button" class="hint-go" data-id="${it.id}">${esc2(it.name)}</button> 没发现，去看看？`, 12000);
}
$('#guide-bubble').addEventListener('click', (e) => {
  const b = e.target.closest('.hint-go'); if (!b || mode !== 'earth') return;
  const entry = earth.items.get(b.dataset.id); if (entry) { sfx.click(); flyToPlace(entry); }
});
$('#guide-bot').addEventListener('click', () => {
  sfx.click();
  if (tipIdx < EARTH_TIPS.length) { say(EARTH_TIPS[tipIdx++]); return; }
  if (mode === 'earth' && (hintTurn = !hintTurn) === false) { sayNextStop(); return; }   // 下一站推荐和小知识轮流出现
  const pool = [...LANDFORMS.map(l => l.short), ...Object.values(CONTINENTS).map(c => c.short), ...Object.values(OCEANS).filter(o => !o.hidden).map(o => o.short)];
  say('💡 你知道吗？' + pool[Math.floor(Math.random() * pool.length)], 9000);
});

const chat = initChat({ progress, onOpen: () => { sfx.click(); closeCard(); onboard.event('chat'); }, onSource: (ent) => goToSource(ent) });
$('#guide-chat').addEventListener('click', () => chat.toggle());

// ---------- 开始 ----------
// 首次启动选择年龄档：没有存档、没选过、没做过新手引导才问；自动化浏览器（navigator.webdriver）默认跳过，测试可加 ?agepick=1 强制显示
const needAgePick = () => (new URLSearchParams(location.search).has('agepick') || !navigator.webdriver)
  && !progress.setting('age') && !progress.flag('onboarded') && !progress.flag('ageAsked');
function beginGame() {
  show($('#title'), false);
  show($('#hud'));
  enterHub(true);
}
function renderTitleSave() {
  const n = Object.keys(progress.state.found || {}).length, has = progress.state.xp > 0 || n > 0;
  $('#btn-start').textContent = has ? '🚀 继续探险' : '🚀 开始探索';
  const t = $('#title-save'); t.classList.toggle('hidden', !has);
  if (has) t.textContent = `Lv.${progress.level} ${rankOf(progress.level).title} · 已发现 ${n} 处`;
}
renderTitleSave();
$('#btn-about').addEventListener('click', () => { sfx.click(); settings.showHelpTab('about'); show($('#help')); });
$('#btn-start').addEventListener('click', () => {
  unlockAudio();
  setSound(progress.setting('sound'));
  setTtsEnabled(ttsOn()); setTtsRate(progress.setting('ttsRate'));
  sfx.open();
  if (needAgePick()) { show($('#age-pick')); return; }
  beginGame();
});
function pickAge(v) {   // v: kid / adult / senior（"先跳过"按大朋友处理，但记下已经问过）
  progress.setting('age', v);
  progress.setting('depth', v === 'kid' ? 'short' : 'detail');   // 与设置面板里的联动一致
  if (v === 'senior' && !progress.setting('ttsRate')) { progress.setting('ttsRate', 'slow'); setTtsRate('slow'); }   // 长辈档默认慢速朗读，之后用户改动优先
  progress.flag('ageAsked', true);
  applyAge(); renderSettings();
  show($('#age-pick'), false);
  sfx.click();
  beginGame();
}
document.querySelectorAll('#age-pick [data-age]').forEach(b => b.addEventListener('click', () => pickAge(b.dataset.age)));
$('#age-skip').addEventListener('click', () => pickAge('adult'));

function enterHub(first) {
  mode = 'hub';
  current = hub;
  earth.exit();
  for (const pl of Object.values(planets)) pl.exit();
  hub.enter();
  show($('#onboard'), false);
  show($('#btn-home'), false);
  show($('#btn-detective'), false); show($('#btn-guess'), false); guessUI.stop();
  show($('#layers'), false);
  show($('#hub-tip'));
  show($('#guide'));
  closeCard();
  stopDetective();
  say(first ? '欢迎来到星际枢纽！我是向导<b>小星</b>。先从我们的家园——<b>地球</b>出发吧！' : '欢迎回来！想去哪颗星球？', 5000);
}

function selectBody(b) {
  if (mode !== 'hub' || hub.zoom) return;
  if (!b.unlocked) { sfx.wrong(); toast(`🔒 达到 Lv${b.unlock} 才能解锁${b.name}`); return; }
  if (!b.ready) { sfx.click(); toast(`🚧 ${b.name}模块正在建设中，敬请期待！`); return; }
  sfx.whoosh();
  show($('#hub-tip'), false);
  hub.zoomTo(b, () => fadeSwap(b.id === 'moon' ? enterMoon : b.id === 'mars' ? enterMars : b.id === 'galaxy' ? enterGalaxy : enterEarth));
}

function setLoading(icon, text) { const ld = $('#loading'); ld.querySelector('.spinner').textContent = icon; ld.querySelector('p').textContent = text; }
async function enterPlanet(kind, tip) {
  if (!planets[kind]) {
    setLoading('🚀', '正在起飞……'); show($('#loading'));
    try { await loadPlanets(); }
    catch { show($('#loading'), false); setLoading('🌍', '正在绘制地球……'); toast('🚀 起飞失败了，检查一下网络再试试吧'); enterHub(false); return; }
  }
  if (mode !== 'hub') { show($('#loading'), false); setLoading('🌍', '正在绘制地球……'); return; }   // 加载期间用户已离开
  mode = kind;
  hub.exit();
  planets[kind].enter();
  current = planets[kind];
  show($('#loading'), false); setLoading('🌍', '正在绘制地球……');
  show($('#btn-home'));
  show($('#btn-detective'), false); show($('#btn-guess'), false); guessUI.stop();
  show($('#layers'), false);
  say(tip, 8000);
}
const enterMoon = () => enterPlanet('moon', '这里是月球！点一点地标，看看人类和探测器去过的地方 🌙');
const enterGalaxy = () => enterPlanet('galaxy', '这里是银河系！我们的太阳系只是其中一个小亮点，点一点看看 🌌');
const enterMars = () => enterPlanet('mars', '这里是火星！点一点地标，认识太阳系最高的火山和最长的峡谷 🔴');

function enterEarth() {
  loadStoryData();
  const doEnter = () => {
    mode = 'earth';
    hub.exit();
    earth.enter();
    current = earth;
    show($('#loading'), false);
    show($('#btn-home'));
    show($('#btn-detective')); show($('#btn-guess'));
    show($('#layers'));
    updateDetectiveBtn();
    onboard.start();
    if (!progress.flag('tipsSeen')) { tipIdx = 1; say(EARTH_TIPS[0] + '<br>点我可以看更多提示 👆', 10000); progress.flag('tipsSeen', true); }
    else { tipIdx = EARTH_TIPS.length; say('继续你的地球探险吧！点我可以听小知识 💡', 6000); }   // 老玩家不再重复看基础提示
  };
  if (!earth.built) {
    show($('#loading'));
    setTimeout(() => { earth.build(); resize(); doEnter(); }, 60);
  } else doEnter();
}
$('#btn-home').addEventListener('click', () => { sfx.click(); fadeSwap(() => enterHub(false)); });

// ---------- 图层 ----------
document.querySelectorAll('#layers button').forEach((btn) => {
  btn.addEventListener('click', () => {
    sfx.click();
    const k = btn.dataset.layer;
    if (k === 'style') {
      const v = earth.layers.style === 'continent' ? 'natural' : 'continent';
      show($('#loading'));
      setTimeout(() => {
        // 贴图完成后才隐藏加载层并提示；失败时保持原风格
        Promise.resolve(earth.setLayer('style', v)).then(() => {
          $('#style-name').textContent = v === 'continent' ? '大洲' : '自然';
          toast(v === 'continent' ? '🗺️ 大洲着色模式' : '🌿 自然风貌模式');
        }, () => toast('🗺️ 大洲地图还在加载，请稍候再试')).finally(() => show($('#loading'), false));
      }, 30);
      return;
    }
    const v = !earth.layers[k];
    btn.classList.toggle('on', v);
    if (k === 'oceans') {
      show($('#loading'));
      setTimeout(() => {
        Promise.resolve(earth.setLayer(k, v)).catch(() => { btn.classList.toggle('on', !v); toast('🗺️ 大洲地图还在加载，请稍候再试'); }).finally(() => show($('#loading'), false));
      }, 30);
    }
    else earth.setLayer(k, v);
  });
});

// ---------- 信息卡片 ----------
let cardItem = null, deepTimer = 0;
function fmtLL(lat, lon) {
  return `${lat >= 0 ? '北纬' : '南纬'} ${Math.abs(lat).toFixed(1)}° · ${lon >= 0 ? '东经' : '西经'} ${Math.abs(lon).toFixed(1)}°`;
}
function statsTable(rows) { return '<table>' + rows.map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join('') + '</table>'; }
function deepBlock(text) {
  const open = progress.setting('depth') === 'detail' ? ' open' : '';
  return `<details class="deep"${open}><summary>深入了解</summary><p>${text}</p></details>`;
}
function countIn(cont) {
  const all = [...LANDFORMS.filter(l => l.cont === cont), ...CITIES.filter(c => c.cont === cont)];
  return [all.filter(i => progress.isFound(i.id)).length, all.length];
}

let QUESTS = [], MASCOTS = [], storyLoading = false;
// 任务与吉祥物数据（约 190KB）改为首次进入地球时才加载，标题页不再下载
function loadStoryData() {
  if (storyLoading) return; storyLoading = true;
  fetch('data/quests.json').then(r => r.json()).then(d => { QUESTS = d.quests || []; }).catch(() => { storyLoading = false; });
  fetch('data/mascots.json').then(r => r.json()).then(d => { MASCOTS = d.mascots || []; }).catch(() => {});
}
const mascotOf = (cityId) => MASCOTS.find(m => m.city === cityId);
const questOf = (cityId) => QUESTS.find(q => q.city === cityId);
function mascotButton(item) {
  const m = mascotOf(item.id); if (!m) return '';
  return `<div class="box mascot-box"><h4>${m.emoji} 城市吉祥物：${m.name}<small>（虚构剧情 · 虚构角色）</small></h4><p>${m.personality}。口头禅：「${m.catchphrase}」</p><button class="btn btn-small" data-mascot-chat="${item.id}">💬 和${m.name}聊聊</button></div>`;
}
function questButton(item) {
  const q = questOf(item.id); if (!q) return '';
  const st = progress.questState(item.id);
  if (st.done) return `<div class="box quest-box"><h4>🗺️ 城市任务《${q.title}》<small>（虚构剧情）</small></h4><p>✅ 已完成</p></div>`;
  if (st.step) return `<div class="box quest-box"><h4>🗺️ 城市任务《${q.title}》<small>（虚构剧情）</small></h4><p>进行中 ${st.step}/3 <button class="btn btn-small" data-quest-show="${item.id}">查看线索</button></p></div>`;
  return `<div class="box quest-box"><h4>🗺️ 城市任务《${q.title}》<small>（虚构剧情）</small></h4><p>三步寻宝：${q.steps.map(s => s.atName).join(' → ')}</p><button class="btn btn-small" data-quest-start="${item.id}">开始任务</button></div>`;
}
function showQline(cityId, reward = 0) {
  const q = questOf(cityId); if (!q) return;
  const st = progress.questState(cityId), step = q.steps[st.step - 1];
  $('#ql-title').textContent = q.title;
  $('#ql-prog').textContent = st.done ? `任务完成 3/3 ✅${reward ? `  +${reward} XP` : ''}` : `第 ${st.step} / 3 步 · ${step.atName}`;
  $('#ql-fact').innerHTML = `📚 <b>真实知识</b>：${esc2(step.factLine)}`;
  $('#ql-clue').innerHTML = st.done ? `📖 ${esc2(q.ending)}` : `📖 ${esc2(step.clue)}`;
  $('#ql-go').dataset.target = st.done ? '' : step.next || '';
  show($('#ql-go'), !st.done && !!step.next);
  $('#ql-go').textContent = st.done ? '' : `📍 飞去「${q.steps[st.step]?.atName || ''}」`;
  show($('#qline'));
}
function flyToItem(id) {
  const entry = earth.items.get(id); if (!entry) return;
  if (quest) stopDetective();
  earth.flyTo(entry.item.lon, entry.item.lat, 1.7); sfx.whoosh();
  setTimeout(() => { if (mode === 'earth') openCard(entry.item); }, 900);   // 900ms 内可能已返回枢纽或进了别的星球
}
$('#ql-go').addEventListener('click', () => { const t = $('#ql-go').dataset.target; if (t) { sfx.click(); flyToItem(t); } });
$('#ql-close').addEventListener('click', () => { sfx.click(); show($('#qline'), false); });
$('#card-body').addEventListener('click', (e) => {
  const mc = e.target.closest('[data-mascot-chat]');
  if (mc) { const m = mascotOf(mc.dataset.mascotChat); if (m) { sfx.click(); chat.openMascot({ city: m.city, name: m.name, emoji: m.emoji, cityName: m.cityName, catchphrase: m.catchphrase }); } return; }
  const st = e.target.closest('[data-quest-start]'), sh = e.target.closest('[data-quest-show]');
  if (st) { sfx.discover(); progress.questStart(st.dataset.questStart); showQline(st.dataset.questStart); if (cardItem) openCard(cardItem); }
  else if (sh) { sfx.click(); showQline(sh.dataset.questShow); }
});
const fmtMoon = (lat, lon) => `${lat >= 0 ? '北纬' : '南纬'}${Math.abs(lat).toFixed(1)}°、${lon >= 0 ? '东经' : '西经'}${Math.abs(lon).toFixed(1)}°`;
function openCard(item, at = {}) {
  stopSpeech(); $('#card-speak').classList.remove('playing');
  cardItem = item;
  const card = $('#card');
  let icon, chip, title, en = '', body = '', kind = item.kind, chipColor = '#6c5ce7';
  if (kind === 'continent') {
    const c = CONTINENTS[item.key];
    icon = c.icon; chip = '七大洲'; title = c.name; en = c.en; chipColor = '#e08a00';
    const [f, t] = countIn(item.key);
    body = `<p class="lead">${c.short}</p>${statsTable(c.stats)}${deepBlock(c.detail)}<div class="mini-quest">🧭 这个大洲上的地标与城市：已发现 <b>${f}</b> / ${t}</div>`;
  } else if (kind === 'ocean') {
    const o = OCEANS[item.key];
    icon = o.icon; chip = o.hidden ? '隐藏发现' : '四大洋'; title = o.name; en = o.en; chipColor = '#1f8fd6';
    let extra = '';
    if (item.key === 'SOU' && at.parent && OCEANS[at.parent]) extra = `<div class="box geo"><h4>📍 你点击的位置</h4><p>按照"四大洋"划分，这里属于<b>${OCEANS[at.parent].name}</b>的南部。</p></div>`;
    body = `<p class="lead">${o.short}</p>${statsTable(o.stats)}${extra}${deepBlock(o.detail)}`;
  } else if (kind === 'landform') {
    const t = LANDFORM_TYPES[item.type];
    icon = t.icon; chip = t.label + ' · ' + contName(item.cont); title = item.name; chipColor = '#2e9e6a';
    body = `<div class="stat">📏 ${item.stat}</div><p class="lead">${item.short}</p>${deepBlock(item.detail)}<div class="mini-quest">📍 ${fmtLL(item.lat, item.lon)}</div>`;
  } else if (kind === 'city') {
    icon = item.m; chip = '超级城市 · ' + contName(item.cont); title = item.name; en = item.en; chipColor = '#e5487a';
    body = `<div class="stat">👥 人口约 ${item.pop} 万（都市区估算）</div>
      <div class="box geo"><h4>🧭 地理小知识</h4><p>${item.geo}</p></div>
      <div class="box story"><h4>📖 城市小故事<small>（虚构剧情）</small></h4><p>${item.story}</p></div>
      ${mascotButton(item)}
      ${questButton(item)}
      <div class="mini-quest">📍 ${fmtLL(item.lat, item.lon)}</div>`;
  } else if (kind === 'moon') {
    const t = PD.MOON_TYPES[item.type];
    icon = t.icon; chip = '月球 · ' + t.label; title = item.name; en = item.en || ''; chipColor = '#6c5ce7';
    body = `<div class="stat">📏 ${item.stat}</div><p class="lead">${item.short}</p>${deepBlock(item.detail)}<div class="mini-quest">📍 月面坐标 ${fmtMoon(item.lat, item.lon)}</div>`;
  } else if (kind === 'galaxy') {
    const t = PD.GALAXY_TYPES[item.type];
    icon = t.icon; chip = '银河系 · ' + t.label; title = item.name; en = item.en || ''; chipColor = '#5b4bc4';
    body = `<div class="stat">📏 ${item.stat}</div><p class="lead">${item.short}</p>${deepBlock(item.detail)}<div class="mini-quest">🧭 位置为示意图，不按真实比例</div>`;
  } else if (kind === 'mars') {
    const t = PD.MARS_TYPES[item.type], cmp = PD.MARS_COMPARE[item.id];
    icon = t.icon; chip = '火星 · ' + t.label; title = item.name; en = item.en || ''; chipColor = '#d9572b';
    const box = cmp ? `<div class="box compare"><h4>🆚 和地球比一比：${cmp.title}</h4><div class="cmp"><div><b>${cmp.a.label}</b><span>${cmp.a.value}</span></div><div class="vs">VS</div><div><b>${cmp.b.label}</b><span>${cmp.b.value}</span></div></div><p>${PD.compareNote(cmp)}</p><small>数据来自星图知识库（待专家审核）</small></div>` : '';
    body = `<div class="stat">📏 ${item.stat}</div><p class="lead">${item.short}</p>${box}${deepBlock(item.detail)}<div class="mini-quest">📍 火星面坐标 ${fmtMoon(item.lat, item.lon)}</div>`;
  } else {
    icon = '💧'; chip = '湖泊'; title = '内陆湖泊';
    body = '<p class="lead">这里是一片内陆湖泊。试试点击附近的 💧 标志，认识世界著名的大湖！</p>';
  }
  $('#card-icon').textContent = icon;
  $('#card-chip').textContent = chip;
  $('#card-chip').style.background = chipColor;
  $('#card-title').textContent = title;
  $('#card-en').textContent = en;
  $('#card-body').innerHTML = body;
  $('#card-body').scrollTop = 0;
  card.scrollTop = 0;
  show($('#card-fly'), kind !== 'lake' && kind !== 'galaxy');

  // 发现奖励
  const stamp = $('#card-stamp');
  const gained = item.id && kind !== 'lake' ? progress.discover(item.id, kind) : 0;
  if (gained > 0) {
    stamp.innerHTML = `新发现！<b>+${gained} XP</b>`;
    show(stamp, false); void stamp.offsetWidth; show(stamp);
    sfx.discover();
  } else { show(stamp, false); sfx.open(); }

  // 深入阅读奖励
  clearTimeout(deepTimer);
  const det = card.querySelector('details.deep');
  if (det) {
    const reward = () => { if (cardItem === item && progress.deepRead(item.id) > 0) toast('📖 认真阅读奖励'); };
    det.addEventListener('toggle', () => { if (det.open) deepTimer = setTimeout(reward, 2500); });
    if (det.open) deepTimer = setTimeout(reward, 6000);
  }
  if (item.kind === 'continent') onboard.event('continent');
  const arr = progress.questArrive(QUESTS, item.id);
  if (arr) { showQline(arr.cityId, arr.gained); if (arr.done) { sfx.discover(); toast('🎉 城市任务完成！'); } }
  card.classList.remove('hidden');
  $('#card-ask').classList.toggle('hidden', !askQuestion(item));
  card.style.animation = 'none'; void card.offsetWidth; card.style.animation = '';
  (planets[kind] || earth).select(item.id);
}
function closeCard() {
  stopSpeech();
  $('#card-speak').classList.remove('playing');
  show($('#card'), false);
  cardItem = null;
  clearTimeout(deepTimer);
  earth.select(null); for (const pl of Object.values(planets)) pl.select(null);
}
$('#card-speak').addEventListener('click', (e) => {
  const b = e.currentTarget, playing = b.classList.contains('playing');
  if (playing) { stopSpeech(); b.classList.remove('playing'); return; }
  b.classList.add('playing');
  speak(`${$('#card-title').textContent}。${$('#card-body').innerText}`, { onend: () => b.classList.remove('playing') });
});
// 卡片上的"问小星"：按地点类型生成一个知识库里一定有答案的问题
function askQuestion(item) {
  if (!item || !item.name || item.id === 'lake') return '';
  const k = item.kind;
  if (k === 'city') return `${item.name}在哪个大洲？`;
  if (k === 'continent') return `${item.name}有什么特点？`;
  if (k === 'ocean') return `${item.name}有多大？`;
  if (k === 'landform') return `${item.name}有什么特点？`;
  if (k === 'moon' || k === 'mars' || k === 'galaxy') return `${item.name}是什么？`;
  return '';
}
$('#card-ask').addEventListener('click', () => {
  const q = askQuestion(cardItem); if (!q) return;
  sfx.click(); closeCard(); chat.ask(q);
});
$('#card-close').addEventListener('click', () => { sfx.click(); closeCard(); });
$('#card-fly').addEventListener('click', () => {
  if (!cardItem) return;
  sfx.whoosh();
  const d = cardItem.kind === 'continent' || cardItem.kind === 'ocean' ? 2.6 : 1.6;
  (planets[cardItem.kind] || earth).flyTo(cardItem.lon, cardItem.lat, d);
});

function onEarthPick(item, at) {
  if (guessUI.state()) return guessUI.handlePick(at);
  if (quest) return handleQuestPick(item, at);
  openCard(item, at);
}

// ---------- 界面模块（拆分到 ui-*.js）----------
// 非首屏模块：第一次点击触发按钮时才下载并初始化，然后重放这次点击（首页 JS 体积 -36KB）
function lazyUI(triggers, load) {
  let busy = false;
  const els = triggers.map(sel => $(sel)).filter(Boolean);
  const h = async (e) => {
    e.stopImmediatePropagation(); e.preventDefault();
    const btn = e.currentTarget; if (busy) return; busy = true;
    try { await load(); } catch { busy = false; toastRetry('这个功能暂时打不开，请检查网络后再试', () => btn.click()); return; }
    els.forEach(b => b.removeEventListener('click', h, true));
    btn.click();
  };
  els.forEach(b => b.addEventListener('click', h, true));
}
let guessUI = { stop() {}, state: () => null, handlePick() {} };   // 猜地点模块加载前的空壳
lazyUI(['#btn-guess'], async () => { guessUI = (await import('./ui-guess.js')).initGuess(ctx); });

// ---------- 地理侦探 ----------
let quest = null, streak = 0;
function updateDetectiveBtn() {
  $('#btn-detective').style.opacity = progress.level >= DETECTIVE_LV ? 1 : 0.55;
}
$('#btn-detective').addEventListener('click', () => {
  sfx.click();
  if (progress.level < DETECTIVE_LV) { toast(`🔒 达到 Lv${DETECTIVE_LV} 解锁地理侦探`); return; }
  if (quest) stopDetective(); else startDetective();
});
function startDetective() {
  closeCard();
  earth.setDetective(true);
  document.body.classList.add('questing');
  show($('#quest'));
  say('侦探模式：标签都藏起来啦！根据题目在地球上找到目标吧。', 6000);
  nextQuestion();
}
function stopDetective() {
  if (!quest && $('#quest').classList.contains('hidden')) return;
  quest = null;
  earth.built && earth.setDetective(false);
  document.body.classList.remove('questing');
  show($('#quest'), false);
}
function nextQuestion() {
  const pool = allItems().filter(i => !i.hidden && (i.kind !== 'city' || earth.layers.cities) && (i.kind !== 'landform' || earth.layers.landforms));
  const fresh = pool.filter(i => !progress.isFound(i.id));
  const src = fresh.length && Math.random() < 0.7 ? fresh : pool;
  const target = src[Math.floor(Math.random() * src.length)];
  quest = { target, tries: 0, hint: false, solved: false };
  const how = target.kind === 'continent' ? '点击这个大洲' : target.kind === 'ocean' ? '点击这片大洋' : '点击它的标志';
  $('#q-text').innerHTML = `找一找：<b>${target.name}</b> 在哪里？<br><small style="font-size:13px;color:#7a7f99">${how}</small>`;
  $('#q-streak').textContent = `连对 ${streak}`;
  show($('#q-hint'), false);
  $('#q-skip').textContent = '换一题';
  show($('#q-hintbtn'));
  closeCard();
}
$('#q-hintbtn').addEventListener('click', () => {
  if (!quest || quest.solved) return;
  sfx.click();
  quest.hint = true;
  const t = quest.target;
  let h;
  if (t.kind === 'continent') h = CONTINENTS[t.key].short;
  else if (t.kind === 'ocean') h = OCEANS[t.key].short;
  else if (t.kind === 'city') h = `它在<b>${contName(t.cont)}</b>。${t.geo}`;
  else h = `它在<b>${contName(t.cont)}</b>。${t.short}`;
  $('#q-hint').innerHTML = '💡 ' + h;
  show($('#q-hint'));
  if (t.cont) { const c = CONTINENTS[t.cont]; earth.flyTo(c.label[0], c.label[1], 2.8); }
});
$('#q-skip').addEventListener('click', () => { sfx.click(); if (quest && !quest.solved) streak = 0; nextQuestion(); });
$('#q-exit').addEventListener('click', () => { sfx.click(); stopDetective(); });

function handleQuestPick(item, at) {
  if (quest.solved) { openCard(item, at); return; }
  const t = quest.target;
  const ok = item.id === t.id || (t.kind === 'continent' && item.cont === t.key);
  if (ok) {
    quest.solved = true;
    if (quest.tries === 0 && !quest.hint) progress.mastered(t.id);
    progress.answered(t.id, quest.tries === 0);
    streak++;
    const amount = quest.hint ? XP.detectiveHint : XP.detective;
    sfx.discover();
    toast(`🎯 答对啦！${streak >= 3 ? '连对 ' + streak + ' 题！' : ''}`);
    progress.addXP(amount + (streak >= 3 ? 5 : 0), 'detective');
    if (streak > (progress.flag('detectiveBest') || 0)) progress.flag('detectiveBest', streak);
    $('#q-text').innerHTML = `✅ 找到了 <b>${t.name}</b>！`;
    $('#q-streak').textContent = `连对 ${streak}`;
    $('#q-skip').textContent = '下一题 ▶';
    show($('#q-hintbtn'), false);
    earth.flyTo(t.lon, t.lat, t.kind === 'continent' || t.kind === 'ocean' ? 2.6 : 1.8);
    openCard(earth.items.get(t.id)?.item || t);
  } else {
    if (quest.tries === 0) { progress.miss(t.id, t.name); progress.answered(t.id, false); }
    quest.tries++;
    sfx.wrong();
    const q = $('#quest'); q.classList.remove('shake'); void q.offsetWidth; q.classList.add('shake');
    toast(`这里是「${item.name}」，再找找看！`);
    if (quest.tries >= 3) {
      quest.solved = true; streak = 0;
      $('#q-text').innerHTML = `答案在这里：<b>${t.name}</b> 📍`;
      $('#q-skip').textContent = '下一题 ▶';
      show($('#q-hintbtn'), false);
      earth.flyTo(t.lon, t.lat, t.kind === 'continent' || t.kind === 'ocean' ? 2.6 : 1.8);
      earth.select(t.id);
    }
  }
}

let passportUI = null;
const loadPassport = async () => passportUI || (passportUI = (await import('./ui-passport.js')).initPassport(ctx));
lazyUI(['#btn-passport'], loadPassport);
const flyToPlace = ctx.flyToPlace = makeFlyToPlace(ctx);
lazyUI(['#btn-search'], async () => (await import('./ui-search.js')).initSearch(ctx));
lazyUI(['#btn-postcard'], async () => (await import('./ui-postcard.js')).initPostcard(ctx));
const { goToSource } = initSource(ctx);
let craft = null;
lazyUI(['#btn-craft'], async () => {
  craft = (await import('./craft.js')).initCraft({ progress, sfx, onFly(item) {
    if (mode !== 'earth') { toast('先进入地球，再飞到真实地点吧！'); return; }
    show($('#craft'), false);
    const entry = earth.items.get(item.id); if (!entry) return;
    if (quest) stopDetective();
    earth.flyTo(entry.item.lon, entry.item.lat, 1.7); sfx.whoosh();
    openCard(entry.item);
  } });
});
$('#btn-craft').addEventListener('click', () => { sfx.open(); craft.open(); });

// ---------- 每日挑战 ----------
const daily = initDaily(ctx);

// ---------- 设置 ----------
ctx.updateDailyBadge = daily.updateBadge;
const settings = initSettings(ctx);
const { applyAge, applyContrast, ttsOn, render: renderSettings } = settings;
document.querySelectorAll('.modal [data-close]').forEach(b => {
  if (b.closest('#celebrate')) return;
  b.addEventListener('click', () => { sfx.click(); show(b.closest('.modal'), false); });
});
document.querySelectorAll('.modal').forEach(m => m.addEventListener('click', (e) => { if (e.target === m && m.id !== 'celebrate' && m.id !== 'age-pick') show(m, false); }));
// 弹窗无障碍：role/aria-modal；打开时焦点进入弹窗，关闭后还给原来的元素
document.querySelectorAll('.modal').forEach(m => {
  m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true');
  let prev = null;
  new MutationObserver(() => {
    if (!m.classList.contains('hidden')) {
      prev = document.activeElement;
      const t = m.querySelector('[data-close], .card-close, button, input');
      if (t) t.focus({ preventScroll: true });
    } else if (prev) {
      // 背后还有别的浮层（如卡片）时，焦点回到那个浮层里，而不是还给浮层外的触发按钮
      const top = topOverlay(), t = top && !top.contains(prev) ? top.querySelector('.card-close:not(:disabled), [data-close]:not(:disabled), button:not(:disabled), input:not(:disabled)') : prev;
      try { (t || prev).focus({ preventScroll: true }); } catch {} prev = null;
      setTimeout(focusTopIfLost, 0);
    }
  }).observe(m, { attributes: true, attributeFilter: ['class'] });
});
// 浮层关闭后焦点若不在剩余最上层内（触发按钮已隐藏、焦点落到 body 等），把焦点放回最上层的第一个控件（Q29）
function focusTopIfLost() {
  const top = topOverlay(); if (!top || top.contains(document.activeElement)) return;
  const t = top.querySelector('.card-close:not(:disabled), [data-close]:not(:disabled), button:not(:disabled), input:not(:disabled)');
  try { t && t.focus({ preventScroll: true }); } catch {}
}
for (const id of ['card', 'chat']) {
  const el = document.getElementById(id);
  if (el) new MutationObserver(() => { if (el.classList.contains('hidden')) setTimeout(focusTopIfLost, 0); }).observe(el, { attributes: true, attributeFilter: ['class'] });
}
// 最上层浮层：按层级从低到高排列（卡片 z25 < 小星 z30 < 弹窗 z40），取最后一个；升级庆祝弹窗常在打开卡片时弹出，必须优先于卡片。焦点陷阱与 Esc 共用
function topOverlay() {
  const vis = (el) => el && !el.classList.contains('hidden') && getComputedStyle(el).display !== 'none';
  const open = [document.getElementById('card'), document.getElementById('chat'), ...document.querySelectorAll('.modal')].filter(vis);
  return open[open.length - 1] || null;
}
// 焦点陷阱：有浮层（弹窗 / 卡片 / 小星对话）打开时，Tab 只在最上层浮层内循环，不跑到背后的画面和按钮
window.addEventListener('keydown', (e) => {
  if (e.key !== 'Tab') return;
  const root = topOverlay(); if (!root) return;
  const f = [...root.querySelectorAll('button, input, select, textarea, a[href], [tabindex]:not([tabindex="-1"])')].filter(el => !el.disabled && el.getClientRects().length && !el.closest('.hidden'));
  if (!f.length) return;
  const i = f.indexOf(document.activeElement);
  if (i < 0 || (e.shiftKey && i === 0) || (!e.shiftKey && i === f.length - 1)) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); }
});
// 关闭最上层浮层。返回 'none'（没有浮层）/ 'blocked'（最上层是庆祝 / 年龄选择弹窗，不可关）/ 'closed'
function dismissTop() {
  const top = topOverlay();
  if (!top) return 'none';
  if (top.id === 'celebrate' || top.id === 'age-pick') return 'blocked';
  if (top.id === 'card') closeCard();
  else if (top.id === 'chat') chat.close();
  else show(top, false);
  return 'closed';
}
// Esc 每次只关最上层浮层；没有浮层时才退出猜地点
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && dismissTop() === 'none') guessUI.stop();
});

// 手机返回键（Q26）：每有一层浮层 / 猜地点就 pushState 一条记录；返回键（popstate）只关最上层；
// 用界面关掉浮层时，把多余的记录用 history.go 弹掉，历史不会越按越多
let pushed = 0, ignorePop = false, dirtyHist = false;
const histLayers = () => {
  const vis = (el) => el && !el.classList.contains('hidden') && getComputedStyle(el).display !== 'none';
  return [document.getElementById('card'), document.getElementById('chat'), document.getElementById('guess'), ...document.querySelectorAll('.modal')].filter(vis).length;
};
function syncHistory() {
  if (ignorePop) { dirtyHist = true; return; }
  const n = histLayers();
  try {
    while (pushed < n) { history.pushState({ xtLayer: pushed + 1 }, ''); pushed++; }
    if (pushed > n) { const k = pushed - n; pushed = n; ignorePop = true; history.go(-k); setTimeout(() => { if (ignorePop) { ignorePop = false; if (dirtyHist) { dirtyHist = false; syncHistory(); } } }, 800); }
  } catch { /* 沙盒 / 禁用 history：放弃，返回键走浏览器默认 */ }
}
window.addEventListener('popstate', () => {
  if (ignorePop) { ignorePop = false; if (dirtyHist) { dirtyHist = false; syncHistory(); } return; }
  if (!pushed) return;
  pushed--;
  if (dismissTop() === 'none') guessUI.stop();
  syncHistory();   // 最上层不可关时补回刚弹掉的记录
});
{
  const mo = new MutationObserver(syncHistory);
  for (const el of [document.getElementById('card'), document.getElementById('chat'), document.getElementById('guess'), ...document.querySelectorAll('.modal')]) if (el) mo.observe(el, { attributes: true, attributeFilter: ['class'] });
}

// ---------- 键盘操作 ----------
// 画布说明；方向键旋转、+/- 缩放；标签可用 Tab 聚焦、Enter / 空格打开（不可见的标签浏览器本身不会聚焦）
canvas.setAttribute('tabindex', '0');
canvas.setAttribute('role', 'application');
canvas.setAttribute('aria-label', '星球画面。方向键旋转，加号和减号缩放，Tab 键依次选择地点标签，回车键打开介绍。');
function enhanceLabel(el) {
  if (!el || el.nodeType !== 1 || el.dataset.kbd) return;
  el.dataset.kbd = '1'; el.tabIndex = 0; el.setAttribute('role', 'button');
  el.addEventListener('focus', () => el.setAttribute('aria-label', el.textContent.trim()));
  el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); el.click(); } });
}
document.querySelectorAll('.label-root').forEach(root => {
  root.childNodes.forEach(enhanceLabel);
  new MutationObserver((ms) => ms.forEach(m => m.addedNodes.forEach(enhanceLabel))).observe(root, { childList: true });
});
const KEY_STEP = 0.12;
window.addEventListener('keydown', (e) => {
  if (e.altKey || e.ctrlKey || e.metaKey || mode === 'title') return;
  const t = e.target;
  if (t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable || t.closest?.('.modal, #chat'))) return;
  if (document.querySelector('.modal:not(.hidden), #chat:not(.hidden)')) return;
  if (t && t !== canvas && t !== document.body && /^(BUTTON|A)$/.test(t.tagName) && (e.key === ' ' || e.key === 'Enter')) return;   // 让按钮自己处理
  const c = current && current.controls; if (!c || !c.enabled) return;
  const rate = Math.min(1, 0.35 + (c.object.position.length() - 1) * 0.3);   // 越近转得越慢
  let used = true;
  switch (e.key) {
    case 'ArrowLeft': c.rotateLeft(-KEY_STEP * rate); break;
    case 'ArrowRight': c.rotateLeft(KEY_STEP * rate); break;
    case 'ArrowUp': c.rotateUp(KEY_STEP * rate); break;
    case 'ArrowDown': c.rotateUp(-KEY_STEP * rate); break;
    case '+': case '=': c.dollyIn(1 / 1.2); break;   // OrbitControls：_scale 乘以该值 = 距离变化倍数
    case '-': case '_': c.dollyOut(1 / 1.2); break;
    default: used = false;
  }
  if (!used) return;
  e.preventDefault(); c.autoRotate = false; current.idleTimer = 0; current.fly = null;
});

// 调试/测试入口
// 卡片 / 聊天 / 任务线开关时同步 body 类（CSS 不再依赖 :has()，Q8）。监听 class 变化，覆盖所有开关路径
function syncOverlayClasses() {
  for (const [id, cls] of [['card', 'card-open'], ['chat', 'chat-open'], ['qline', 'qline-open'], ['quest', 'quest-open'], ['guess', 'guess-open'], ['onboard', 'onboard-open']]) {
    const el = document.getElementById(id);
    if (el) document.body.classList.toggle(cls, !el.classList.contains('hidden'));
  }
}
{
  const ov = new MutationObserver(syncOverlayClasses);
  for (const id of ['card', 'chat', 'qline', 'quest', 'guess', 'onboard']) { const el = document.getElementById(id); if (el) ov.observe(el, { attributes: true, attributeFilter: ['class'] }); }
  syncOverlayClasses();
}

window.__game = { renderer, get lastDt() { return lastDt; }, errors: errorLog, guessState: () => guessUI.state(), startOnboarding: () => onboard.start(), quality, progress, earth, get moon() { return planets.moon; }, get mars() { return planets.mars; }, get galaxy() { return planets.galaxy; }, planets, loadPlanets, hub, openCard, enterEarth: () => selectBody(hub.bodies[0]), enterMoon: () => selectBody(hub.bodies[1]), enterMars: () => selectBody(hub.bodies[2]), enterGalaxy: () => selectBody(hub.bodies[3]) };
