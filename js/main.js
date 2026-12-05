import * as THREE from 'three';
import { HubScene } from './hub.js';
import { EarthScene, lonLatToVec, vecToLonLat } from './earth.js';
import { speak, stop as stopSpeech, setEnabled as setTtsEnabled, setRate as setTtsRate, supported as ttsSupported } from './tts.js';
import { progress, levelRange, rankOf, BADGES, allItems } from './progress.js';
import { initChat } from './xiaoxing-chat.js';
import { loadKnowledge } from './xiaoxing-client.js';
import { isReduced, fadeMs, refreshMotion } from './motion.js';
import { sanitizeSave, exportSave, summaryText, SAVE_MAX_BYTES } from './save.js';
import { buildDaily, dateKey, shareText } from './daily.js';
import { initCraft } from './craft.js';
import { createMoon } from './moon.js';
import { createMars } from './mars.js';
import { renderPostcard, postcardBlob } from './postcard.js';
import { GalaxyScene } from './galaxy.js';
import { GALAXY, GALAXY_TYPES } from '../data/galaxy.js';
import { MOON, MOON_TYPES } from '../data/moon.js';
import { MARS, MARS_TYPES, MARS_COMPARE, compareNote } from '../data/mars.js';
import { ROUTES } from '../data/routes.js';
import { LANDFORM_EN } from '../data/landform-en.js';
import { ROUNDS, buildClues, haversineKm, starsFor, xpFor, pickTargets } from './guess.js';
import { sfx, unlockAudio, setSound } from './audio.js';
import { CONTINENTS, OCEANS, XP } from '../data/world.js';
import { CITIES } from '../data/cities.js';
import { LANDFORMS, LANDFORM_TYPES, LANDFORM_CATS } from '../data/landforms.js';

const $ = (s) => document.querySelector(s);
const DETECTIVE_LV = 2;

// ---------- 渲染器 ----------
const canvas = $('#stage');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
// 上下文丢失（iOS 切后台、显存紧张时常见）：Three.js 会自动恢复；只有 4 秒内没恢复才显示兜底页
let ctxLostTimer = 0;
canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); clearTimeout(ctxLostTimer); ctxLostTimer = setTimeout(() => window.__bootFallback && window.__bootFallback('webgl', '图形上下文丢失'), 4000); });
canvas.addEventListener('webglcontextrestored', () => clearTimeout(ctxLostTimer));
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;

const hub = new HubScene(renderer, { labelRoot: $('#hub-labels'), onSelect: selectBody });
const earth = new EarthScene(renderer, { labelRoot: $('#earth-labels'), onPick: onEarthPick, onNotice: (m) => toast(m) });
const moon = createMoon(renderer, { labelRoot: $('#moon-labels'), onPick: (item, at) => openCard(item, at) });
const mars = createMars(renderer, { labelRoot: $('#mars-labels'), onPick: (item, at) => openCard(item, at) });
const galaxy = new GalaxyScene(renderer, { labelRoot: $('#galaxy-labels'), onPick: (item, at) => openCard(item, at) });
const planets = { moon, mars, galaxy };
let current = hub;
let mode = 'title';

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  hub.resize(w, h);
  earth.resize(w, h);
  moon.resize(w, h);
  mars.resize(w, h);
  galaxy.resize(w, h);
  if (earth.built) earth.measure();
}
window.addEventListener('resize', resize);
resize();

// 自适应降质：连续 90 帧平均帧间隔 > 38ms（< 26FPS）就降一档像素比（2 → 1.5 → 1），降到底仍卡则关闭云层
const quality = { ratio: Math.min(window.devicePixelRatio, 2), steps: 0, samples: [], last: 0 };
function adaptQuality(now) {
  const d = now - quality.last; quality.last = now;
  if (d <= 0 || d > 250 || mode === 'title') { quality.samples.length = 0; return; }   // 切后台 / 标题页不计入
  quality.samples.push(d);
  if (quality.samples.length < 90) return;
  const avg = quality.samples.reduce((a, c) => a + c, 0) / quality.samples.length;
  quality.samples.length = 0;
  if (avg <= 38) return;
  if (quality.ratio > 1) {
    quality.ratio = quality.ratio > 1.5 ? 1.5 : 1; quality.steps++;
    renderer.setPixelRatio(quality.ratio); resize();
  } else if (earth.clouds && earth.layers.clouds) { earth.setLayer('clouds', false); document.querySelector('#layers button[data-layer="clouds"]')?.classList.remove('on'); quality.steps++; }
}
const clock = new THREE.Timer();
function loop(now = performance.now()) {
  adaptQuality(now);
  clock.update();
  const dt = Math.min(0.12, clock.getDelta());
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
  if (e.type === 'reset') { updateHUD(); hub.refresh(); earth.built && earth.refreshAllLabels(); moon.built && moon.refreshAllLabels(); mars.built && mars.refreshAllLabels(); galaxy.built && galaxy.refreshAllLabels(); updateDetectiveBtn(); }
});

// ---------- 新手引导（3 步，可跳过）----------
const OB_STEPS = [
  { evt: 'rotate', text: '👆 先用手指（鼠标）按住地球拖一拖，转一转它吧！' },
  { evt: 'continent', text: '🌍 很好！现在点一下任意一个大洲，认识它。' },
  { evt: 'chat', text: '💬 最后，点右下角的「问小星」，向我问个问题吧！' },
];
let obIdx = -1, obDrag = 0;
function obRender() {
  const st = OB_STEPS[obIdx];
  $('#ob-step').textContent = `新手引导 ${obIdx + 1}/${OB_STEPS.length}`;
  $('#ob-text').textContent = st.text;
  $('#ob-dots').innerHTML = OB_STEPS.map((_, i) => `<i class="${i <= obIdx ? 'on' : ''}"></i>`).join('');
}
function startOnboarding() {
  if (progress.flag('onboarded')) return;
  if (obIdx >= 0) { show($('#onboard')); return; }
  obIdx = 0; obDrag = 0; obRender(); show($('#onboard'));
}
function endOnboarding(reward) {
  obIdx = -1; show($('#onboard'), false); progress.flag('onboarded', true);
  if (reward) { progress.addXP(XP.onboard, 'onboard'); toast(`🎓 新手引导完成！+${XP.onboard} XP`); sfx.discover(); }
}
function onboardEvent(evt) {
  // 只在地球场景、且引导横幅可见时推进（在月球拖动、在枢纽开聊天不算）
  if (obIdx < 0 || mode !== 'earth' || $('#onboard').classList.contains('hidden') || OB_STEPS[obIdx].evt !== evt) return;
  obIdx++;
  if (obIdx >= OB_STEPS.length) endOnboarding(true); else { obRender(); sfx.click(); }
}
// 引导横幅与侦探任务面板（.quest）/ 城市任务面板（#qline）同时出现时，横幅下移避免重叠
function placeOnboard() {
  const ob = $('#onboard'); if (ob.classList.contains('hidden')) return;
  let bottom = 0;
  for (const sel of ['#quest', '#qline', '#guess']) {
    const e = $(sel); if (!e || e.classList.contains('hidden')) continue;
    const r = e.getBoundingClientRect(); if (r.height) bottom = Math.max(bottom, r.bottom);
  }
  ob.style.top = bottom ? `${Math.round(bottom + 8)}px` : '';
  // 下移后已经没有足够空间（例如手机横屏）：暂时隐藏横幅，任务面板关闭后自动恢复
  const want = !!bottom && ob.getBoundingClientRect().bottom > window.innerHeight - 150;
  if (want !== ob.classList.contains('ob-suppressed')) ob.classList.toggle('ob-suppressed', want);   // 只在状态变化时改 class，避免 MutationObserver 自触发死循环
}
{
  const mo = new MutationObserver(placeOnboard), ro = new ResizeObserver(placeOnboard);
  for (const sel of ['#quest', '#qline', '#onboard']) { const e = $(sel); if (e) { mo.observe(e, { attributes: true, attributeFilter: ['class'] }); ro.observe(e); } }
  window.addEventListener('resize', placeOnboard);
}
$('#ob-skip').addEventListener('click', () => { sfx.click(); endOnboarding(false); });
canvas.addEventListener('pointermove', (e) => { if (obIdx === 0 && mode === 'earth' && e.buttons) { obDrag += Math.abs(e.movementX) + Math.abs(e.movementY); if (obDrag > 120) onboardEvent('rotate'); } });
canvas.addEventListener('wheel', () => onboardEvent('rotate'), { passive: true });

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

const chat = initChat({ progress, onOpen: () => { sfx.click(); closeCard(); onboardEvent('chat'); }, onSource: (ent) => goToSource(ent) });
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
$('#btn-about').addEventListener('click', () => { sfx.click(); showHelpTab('about'); show($('#help')); });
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
  moon.exit();
  mars.exit();
  galaxy.exit();
  hub.enter();
  show($('#onboard'), false);
  show($('#btn-home'), false);
  show($('#btn-detective'), false); show($('#btn-guess'), false); stopGuess();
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

function enterPlanet(kind, tip) {
  mode = kind;
  hub.exit();
  planets[kind].enter();
  current = planets[kind];
  show($('#loading'), false);
  show($('#btn-home'));
  show($('#btn-detective'), false); show($('#btn-guess'), false); stopGuess();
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
    startOnboarding();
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
    const t = MOON_TYPES[item.type];
    icon = t.icon; chip = '月球 · ' + t.label; title = item.name; en = item.en || ''; chipColor = '#6c5ce7';
    body = `<div class="stat">📏 ${item.stat}</div><p class="lead">${item.short}</p>${deepBlock(item.detail)}<div class="mini-quest">📍 月面坐标 ${fmtMoon(item.lat, item.lon)}</div>`;
  } else if (kind === 'galaxy') {
    const t = GALAXY_TYPES[item.type];
    icon = t.icon; chip = '银河系 · ' + t.label; title = item.name; en = item.en || ''; chipColor = '#5b4bc4';
    body = `<div class="stat">📏 ${item.stat}</div><p class="lead">${item.short}</p>${deepBlock(item.detail)}<div class="mini-quest">🧭 位置为示意图，不按真实比例</div>`;
  } else if (kind === 'mars') {
    const t = MARS_TYPES[item.type], cmp = MARS_COMPARE[item.id];
    icon = t.icon; chip = '火星 · ' + t.label; title = item.name; en = item.en || ''; chipColor = '#d9572b';
    const box = cmp ? `<div class="box compare"><h4>🆚 和地球比一比：${cmp.title}</h4><div class="cmp"><div><b>${cmp.a.label}</b><span>${cmp.a.value}</span></div><div class="vs">VS</div><div><b>${cmp.b.label}</b><span>${cmp.b.value}</span></div></div><p>${compareNote(cmp)}</p><small>数据来自星图知识库（待专家审核）</small></div>` : '';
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
  if (item.kind === 'continent') onboardEvent('continent');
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
  earth.select(null); moon.select(null); mars.select(null); galaxy.select(null);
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
  if (guess) return handleGuessPick(at);
  if (quest) return handleQuestPick(item, at);
  openCard(item, at);
}

// ---------- 猜地点 Lite（无场景图版：文字线索 + 在地球上点位置）----------
let guess = null;   // { qs, i, used, answered, stars: [], total }
const starText = (n) => '⭐'.repeat(n) + '☆'.repeat(3 - n);
function guessRender() {
  const g = guess, t = g.qs[g.i], clues = g.clues;
  $('#g-prog').textContent = `第 ${g.i + 1} / ${ROUNDS} 题`;
  $('#g-clues').innerHTML = clues.slice(0, g.used).map(c => `<li>${esc2(c)}</li>`).join('');
  show($('#g-more'), !g.answered && g.used < clues.length);
  show($('#g-center'), !g.answered);
  show($('#g-next'), g.answered);
  $('#g-next').textContent = g.i + 1 >= ROUNDS ? '看结果 ➜' : '下一题 ➜';
  if (!g.answered) show($('#g-result'), false);
  void t;
}
function startGuess() {
  if (mode !== 'earth') return;
  if (quest) stopDetective();
  closeCard();
  earth.setDetective(true);
  for (const m of earth.markers) m.obj.visible = false;   // 隐藏地标小旗，不然位置一眼就看出来
  earth.guessMode = true;
  document.body.classList.add('questing');
  const qs = pickTargets(allItems());
  guess = { qs, i: 0, used: 1, answered: false, stars: [], total: 0, clues: buildClues(qs[0]) };
  show($('#guess'));
  say('猜地点：先看线索，再在地球上点一个你觉得的位置！线索越少，星星越多。', 7000);
  guessRender();
}
function stopGuess() {
  if (!guess && $('#guess').classList.contains('hidden')) return;
  guess = null; earth.guessMode = false;
  if (earth.built) { earth.setDetective(false); for (const m of earth.markers) m.obj.visible = earth.markerVisible(m); }
  if (!quest) document.body.classList.remove('questing');
  show($('#guess'), false);
}
function handleGuessPick(at) {
  const g = guess; if (!g || g.answered || !at || at.lon === undefined) return;
  const t = g.qs[g.i], km = Math.round(haversineKm(at.lon, at.lat, t.lon, t.lat));
  const stars = starsFor(km, g.used);
  g.answered = true; g.stars.push(stars); g.total += stars;
  progress.answered(t.id, stars >= 2);
  stars >= 2 ? sfx.discover() : sfx.wrong();
  $('#g-result').innerHTML = `你点的位置离答案约 <b>${km}</b> 公里 ${starText(stars)}<br>答案是 <b>${esc2(t.name)}</b>${t.kind === 'city' ? ' 🏙️' : ''}`;
  show($('#g-result'));
  earth.flyTo(t.lon, t.lat, 1.9);
  guessRender();
}
function guessNext() {
  const g = guess; if (!g || !g.answered) return;
  if (g.i + 1 >= ROUNDS) {   // 一局结束：结算
    const xp = xpFor(g.total);
    if (xp) progress.addXP(xp, 'guess');
    $('#g-clues').innerHTML = `<li>本局共 ${g.total} / ${ROUNDS * 3} 颗星 ${xp ? `，获得 ${xp} XP` : ''}</li>`;
    $('#g-result').innerHTML = g.stars.map((s, k) => `第 ${k + 1} 题 ${starText(s)}`).join('<br>');
    show($('#g-more'), false); show($('#g-center'), false);
    $('#g-next').textContent = '再来一局';
    g.finished = true;
    $('#g-next').onclick = () => { $('#g-next').onclick = null; startGuess(); };
    return;
  }
  g.i++; g.used = 1; g.answered = false; g.clues = buildClues(g.qs[g.i]);
  guessRender();
}
$('#btn-guess').addEventListener('click', () => { sfx.click(); if (guess) stopGuess(); else startGuess(); });
$('#g-more').addEventListener('click', () => { if (guess && guess.used < guess.clues.length) { guess.used++; sfx.click(); guessRender(); } });
$('#g-next').addEventListener('click', () => { if (guess && !guess.finished) { sfx.click(); guessNext(); } });
$('#g-quit').addEventListener('click', () => { sfx.click(); stopGuess(); });
$('#g-center').addEventListener('click', () => { if (guess && !guess.answered) handleGuessPick(vecToLonLat(earth.camera.position.clone().normalize())); });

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

// ---------- 图鉴 ----------
let ppTab = 'overview';
function stampCell(item) {
  const yes = progress.isFound(item.id);
  const name = item.hidden && !yes ? '？？？' : item.name;
  return `<div class="stampcell ${yes ? 'yes' : 'no'}" data-id="${item.id}"><span class="e">${item.hidden && !yes ? '❔' : item.icon}</span><span class="n">${name}</span>${item.sub ? `<span class="d">${item.sub}</span>` : ''}</div>`;
}
function renderPassport() {
  const items = allItems();
  const f = (k) => items.filter(i => i.kind === k);
  const cnt = (arr) => `${arr.filter(i => progress.isFound(i.id)).length}/${arr.length}`;
  $('#pp-summary').innerHTML = [
    `🌍 大洲 ${cnt(f('continent'))}`, `🌊 大洋 ${cnt(f('ocean').filter(o => !o.hidden))}`,
    `⛰️ 地貌 ${cnt(f('landform'))}`, `🏙️ 城市 ${cnt(f('city'))}`,
    `🏅 徽章 ${Object.keys(progress.state.badges).length}/${BADGES.length}`,
    `🕵️ 侦探最高连对 ${progress.flag('detectiveBest') || 0}`,
    `🌙 月球 ${Object.keys(progress.state.found).filter(k => k.startsWith('moon-')).length}/15`, `🌌 银河系 ${Object.keys(progress.state.found).filter(k => k.startsWith('gal-')).length}/10`, `🔴 火星 ${Object.keys(progress.state.found).filter(k => k.startsWith('mars-')).length}/15`, `🔥 连续探索 ${progress.streakNow(dateKey())} 天`,
    `🗺️ 城市任务 ${Object.values(progress.state.quests || {}).filter(q => q.done).length}/${QUESTS.length || 91}`,
  ].map(s => `<span class="pill">${s}</span>`).join('');
  const tabs = [['overview', '🏅 徽章'], ['world', '🌍 洲与洋'], ['land', '⛰️ 地貌'], ['city', '🏙️ 城市'], ['routes', '🧭 路线'], ['mastery', '🎯 掌握度']];
  $('#pp-tabs').innerHTML = tabs.map(([k, n]) => `<button data-tab="${k}" class="${ppTab === k ? 'on' : ''}">${n}</button>`).join('');
  let html = '';
  if (ppTab === 'overview') {
    html = BADGES.map(b => {
      const yes = !!progress.state.badges[b.id];
      return `<div class="stampcell badge ${yes ? 'yes' : 'no'}"><span class="e">${b.icon}</span><span class="n">${b.name}</span><span class="d">${b.desc}</span></div>`;
    }).join('');
  } else if (ppTab === 'world') {
    html = '<div class="pp-section">七大洲</div>' + f('continent').map(stampCell).join('') +
      '<div class="pp-section">四大洋（+1 个隐藏发现）</div>' + f('ocean').map(stampCell).join('');
  } else if (ppTab === 'land') {
    for (const [cat, label] of Object.entries(LANDFORM_CATS)) {
      const arr = f('landform').filter(l => LANDFORM_TYPES[l.type].cat === cat).map(l => ({ ...l, sub: contName(l.cont) }));
      html += `<div class="pp-section">${label} · ${cnt(arr)}</div>` + arr.map(stampCell).join('');
    }
  } else if (ppTab === 'routes') {
    const byId = new Map(items.map(i => [i.id, i]));
    for (const r of ROUTES) {
      const got = progress.routeProgress(r), done = got >= r.stops.length;
      html += `<div class="pp-section">${r.icon} ${r.name} · ${got}/${r.stops.length}${done ? ' ✅ 已完成' : ''}</div><div class="pp-note">${r.desc}${done ? '' : `（走完得 ${XP.route} XP）`}</div>` +
        r.stops.map(id => byId.get(id)).filter(Boolean).map(it => stampCell({ ...it, sub: contName(it.cont) })).join('');
    }
  } else if (ppTab === 'mastery') {
    const { rows, review } = progress.mastery();
    html = `<div class="pp-section">📌 建议复习</div><div class="mastery-review">${review.length ? review.map(r => `<span class="pill">${r.name}${r.r + r.w ? `（答错 ${r.w} 次）` : '（还没练过）'}</span>`).join('') : '<span class="pill">太棒了，暂时没有需要复习的！</span>'}</div>
      <div class="pp-section">🎯 知识点掌握度（来自你自己的答题记录，只保存在本机）</div>` +
      rows.map(r => `<div class="mastery-row"><span class="mn">${r.name}</span><span class="ms" aria-label="${r.stars} 星">${'★'.repeat(r.stars)}${'☆'.repeat(3 - r.stars)}</span><span class="mc">对 ${r.r} · 错 ${r.w}</span></div>`).join('');
  } else {
    for (const k of ['AS', 'EU', 'AF', 'NA', 'SA', 'OC']) {
      const arr = f('city').filter(c => c.cont === k).sort((a, b) => b.pop - a.pop).map(c => ({ ...c, icon: c.m, sub: `约${c.pop}万` }));
      html += `<div class="pp-section">${contName(k)} · ${cnt(arr)}</div>` + arr.map(stampCell).join('');
    }
  }
  $('#pp-grid').innerHTML = html;
}
$('#btn-passport').addEventListener('click', () => { sfx.open(); renderPassport(); show($('#passport')); });
$('#pp-tabs').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { sfx.click(); ppTab = b.dataset.tab; renderPassport(); } });
// 飞到某个地点：已发现的直接打开卡片；未发现的只高亮并提示（不自动发现、不给 XP）。图鉴和搜索共用
function flyToPlace(entry) {
  if (quest) stopDetective();
  const big = entry.item.kind === 'continent' || entry.item.kind === 'ocean';
  earth.flyTo(entry.item.lon, entry.item.lat, big ? 2.6 : 1.7);
  sfx.whoosh();
  if (progress.isFound(entry.item.id)) openCard(entry.item);
  else { closeCard(); earth.select(entry.item.id); say(`<b>${entry.item.name}</b> 就在这里！点击它来收集印章吧。`); }
}
$('#pp-grid').addEventListener('click', (e) => {
  const cell = e.target.closest('.stampcell[data-id]');
  if (!cell || mode !== 'earth') { if (cell && mode === 'hub') toast('先进入地球，再从图鉴飞过去吧！'); return; }
  const entry = earth.items.get(cell.dataset.id);
  if (!entry || (entry.item.hidden && !progress.isFound(entry.item.id))) return;
  show($('#passport'), false);
  flyToPlace(entry);
});

// ---------- 搜索地点 ----------
const searchable = () => allItems().filter(i => !i.hidden).map(i => ({ id: i.id, name: i.name, en: (i.en || LANDFORM_EN[i.id] || '').toLowerCase(), icon: i.icon || '📍', sub: i.cont ? contName(i.cont) : '' }));
function searchPlaces(q) {
  q = q.trim().toLowerCase(); if (!q) return [];
  const hit = searchable().filter(i => i.name.includes(q) || i.en.includes(q));
  hit.sort((a, b) => (b.name.startsWith(q) || b.en.startsWith(q)) - (a.name.startsWith(q) || a.en.startsWith(q)));
  return hit.slice(0, 8);
}
function renderSearch() {
  const q = $('#search-q').value, box = $('#search-results');
  if (!q.trim()) { box.innerHTML = '<div class="empty">输入地点名（中文或英文）试试。</div>'; return; }
  const r = searchPlaces(q);
  box.innerHTML = r.length ? r.map(i => `<button type="button" role="listitem" class="sr ${progress.isFound(i.id) ? 'found' : ''}" data-id="${i.id}"><span>${i.icon}</span><span>${esc2(i.name)}</span><small>${esc2(i.sub)}</small></button>`).join('') : '<div class="empty">没有找到，换个说法试试？</div>';
}
function chooseSearch(id) {
  const entry = earth.items.get(id); if (!entry) return;
  show($('#search'), false); flyToPlace(entry);
}
$('#btn-search').addEventListener('click', () => {
  if (mode !== 'earth') { toast('先进入地球，再搜索地点吧！'); return; }
  sfx.open(); $('#search-q').value = ''; renderSearch(); show($('#search'));
  requestAnimationFrame(() => $('#search-q').focus());
});
$('#search-q').addEventListener('input', renderSearch);
$('#search-q').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') { e.preventDefault(); const f = $('#search-results .sr'); if (f) chooseSearch(f.dataset.id); }
  else if (e.key === 'ArrowDown') { e.preventDefault(); $('#search-results .sr')?.focus(); }
});
$('#search-results').addEventListener('click', (e) => { const b = e.target.closest('.sr'); if (b) chooseSearch(b.dataset.id); });
$('#search-results').addEventListener('keydown', (e) => {
  const b = e.target.closest('.sr'); if (!b) return;
  if (e.key === 'ArrowDown') { e.preventDefault(); (b.nextElementSibling || b).focus(); }
  else if (e.key === 'ArrowUp') { e.preventDefault(); (b.previousElementSibling || $('#search-q')).focus(); }
});

// ---------- 旅行明信片 ----------
let pcBlob = null, pcUrl = '';
async function openPostcard() {
  const names = new Map([...allItems(), ...MOON.map(m => ({ id: m.id, name: m.name })), ...MARS.map(m => ({ id: m.id, name: m.name }))].map(i => [i.id, i.name]));
  const found = Object.entries(progress.state.found).sort((a, b) => b[1] - a[1]);
  const last = found.map(e => names.get(e[0])).find(Boolean) || '';
  const isCity = (id) => id.startsWith('city-'), isLand = (id) => id.startsWith('land-');
  const stats = { level: progress.level, xp: progress.state.xp, found: found.length, cities: found.filter(e => isCity(e[0])).length, landforms: found.filter(e => isLand(e[0])).length,
    streak: progress.streakNow(dateKey()), lastName: last, date: dateKey() };
  const canvas = renderPostcard(stats);
  pcBlob = await postcardBlob(canvas);
  if (pcUrl) URL.revokeObjectURL(pcUrl);
  pcUrl = URL.createObjectURL(pcBlob);
  $('#pc-img').src = pcUrl;
  show($('#pc-share'), !!(navigator.canShare && navigator.canShare({ files: [new File([pcBlob], 'x.png', { type: 'image/png' })] })));
  show($('#postcard'));
}
$('#btn-postcard').addEventListener('click', () => { sfx.open(); openPostcard(); });
$('#pc-save').addEventListener('click', () => {
  if (!pcUrl) return; sfx.click();
  const a = document.createElement('a'); a.href = pcUrl; a.download = `xingtu-postcard-${dateKey()}.png`; document.body.appendChild(a); a.click(); a.remove();
});
$('#pc-share').addEventListener('click', async () => {
  try { await navigator.share({ files: [new File([pcBlob], '星图旅人明信片.png', { type: 'image/png' })], title: '我的星图旅人明信片' }); } catch { /* 用户取消 */ }
});

// ---------- 地貌炼成 ----------
const craft = initCraft({
  progress, sfx,
  onFly(item) {
    if (mode !== 'earth') { toast('先进入地球，再飞到真实地点吧！'); return; }
    show($('#craft'), false);
    const entry = earth.items.get(item.id); if (!entry) return;
    if (quest) stopDetective();
    earth.flyTo(entry.item.lon, entry.item.lat, 1.7); sfx.whoosh();
    openCard(entry.item);
  },
});
// ---------- 小星"知识来源"跳转 ----------
const sceneOfEntity = (ent) => /^(cont|ocean|land|city)-/.test(ent) ? 'earth' : /^moon-/.test(ent) ? 'moon' : /^mars-/.test(ent) ? 'mars' : /^gal-/.test(ent) ? 'galaxy' : /^gen-/.test(ent) ? 'know' : '';
async function openKnowledge(ent) {
  show($('#know')); $('#know-title').textContent = '📚 知识点'; $('#know-body').innerHTML = '<p>正在翻资料…</p>';
  try {
    const facts = (await loadKnowledge()).facts.filter(f => f.entity === ent);
    if (!facts.length) throw new Error('empty');
    $('#know-title').textContent = `📚 ${facts[0].name}`;
    $('#know-body').innerHTML = facts.slice(0, 8).map(f => `<p>${esc2(f.text)}</p>`).join('');
  } catch { $('#know-body').innerHTML = '<p>这条资料暂时打不开，请稍后再试。</p>'; }
}
function goToSource(ent) {
  const kind = sceneOfEntity(ent);
  if (!kind) return;
  if (kind === 'know') return openKnowledge(ent);
  const body = hub.bodies.find(b => b.id === kind);
  if (body && !body.unlocked) { sfx.wrong(); toast(`🔒 达到 Lv${body.unlock} 才能解锁${body.name}`); return; }
  sfx.whoosh();
  const scene = kind === 'earth' ? earth : planets[kind];
  const arrive = () => {   // 等场景就绪（首次进入要构建），再飞到地点并打开知识卡
    const t0 = performance.now();
    const tryOpen = () => {
      const entry = mode === kind ? scene.items?.get?.(ent) : null;   // 地球首次进入要先构建，mode 稍后才切换
      if (entry) {
        if (kind === 'earth' && quest) stopDetective();
        if (scene.flyTo && entry.item.lon !== undefined) scene.flyTo(entry.item.lon, entry.item.lat, 1.7);
        setTimeout(() => { if (mode === kind) openCard(entry.item); }, 900);
      } else if (!/-body$/.test(ent) && performance.now() - t0 < 8000) setTimeout(tryOpen, 150);
    };
    tryOpen();
  };
  if (mode === kind) return arrive();
  fadeSwap(() => {
    if (mode !== 'hub') enterHub(false);   // 先回到枢纽，让当前星球收起来
    ({ earth: enterEarth, moon: enterMoon, mars: enterMars, galaxy: enterGalaxy })[kind]();
    arrive();
  });
}
$('#btn-craft').addEventListener('click', () => { sfx.open(); craft.open(); });

// ---------- 每日挑战 ----------
const esc2 = (t) => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function updateDailyBadge() {
  const today = dateKey(), d = progress.state.daily;
  const pending = !d || d.date !== today || !d.done;
  const b = $('#daily-badge');
  b.textContent = pending ? '!' : '✓'; b.classList.toggle('done', !pending); show(b);
}
async function openDaily() {
  const today = dateKey();
  show($('#daily')); $('#daily-body').innerHTML = '<p>正在准备今天的题目…</p>';
  updateDailyBadge();   // 跨零点后徽章不再显示昨天的 ✓
  let d;
  try {
    const facts = (await loadKnowledge()).facts;
    const bank = await fetch('data/quizbank.json').then(r => r.json()).then(j => j.questions || []).catch(() => []);
    d = progress.dailyGet(today, () => buildDaily(today, facts, { weak: progress.state.weak, found: progress.state.found }, 3, bank));
  } catch { $('#daily-body').innerHTML = '<p>题目加载失败了，请稍后再试。</p>'; return; }
  renderDaily();
}
function renderDaily() {
  const d = progress.state.daily, today = dateKey();
  const total = d.qs.length, answered = d.qs.filter((_, i) => d.ans[i] !== undefined).length;
  const streak = progress.streakNow(today);
  $('#daily-sum').innerHTML = [`🔥 连续探索 ${streak} 天`, `🏆 最长 ${progress.state.streak.best || 0} 天`, `📝 今日 ${answered}/${total}`].map(t => `<span class="pill">${t}</span>`).join('');
  const body = $('#daily-body');
  if (!total) { body.innerHTML = '<p>今天暂时没有合适的题目，明天再来吧！</p>'; return; }
  if (d.done) {
    const right = d.qs.filter((q, i) => d.ans[i] === q.answer).length;
    body.innerHTML = `<div class="daily-done"><div class="big">${right === total ? '🌟' : '👍'}</div><p><b>今天的挑战完成啦！</b>答对 ${right} / ${total} 题。</p><p>明天再来，连续天数就会继续增加～</p>
      <p><button class="btn btn-small" id="daily-share">📋 复制成绩</button></p><p class="fineprint" id="daily-share-msg" role="status" aria-live="polite"></p><textarea id="daily-share-text" class="hidden" readonly aria-label="成绩文字" rows="2"></textarea>
      <ul class="daily-review">${d.qs.map((q, i) => `<li>${d.ans[i] === q.answer ? '✅' : '❌'} ${esc2(q.q)} <b>${esc2(q.options[q.answer])}</b></li>`).join('')}</ul></div>`;
    return;
  }
  const i = d.qs.findIndex((_, k) => d.ans[k] === undefined), q = d.qs[i];
  body.innerHTML = `<div class="daily-q"><div class="daily-no">第 ${i + 1} / ${total} 题</div><p class="daily-text">${esc2(q.q)}</p>
    <div class="daily-opts">${q.options.map((o, k) => `<button class="btn daily-opt" data-i="${i}" data-k="${k}">${esc2(o)}</button>`).join('')}</div><div class="daily-fb" id="daily-fb"></div></div>`;
}
async function shareDaily() {
  sfx.click();
  const d = progress.state.daily, today = dateKey();
  const txt = shareText(today, d.qs.filter((q, i) => d.ans[i] === q.answer).length, d.qs.length, progress.streakNow(today));
  const msg = $('#daily-share-msg');
  try { await navigator.clipboard.writeText(txt); msg.textContent = '已复制：' + txt; return; } catch {}
  const ta = $('#daily-share-text'); ta.value = txt; ta.classList.remove('hidden'); ta.focus(); ta.select();
  msg.textContent = '请长按 / 按 Ctrl+C 复制上面的文字';
}
$('#daily-body').addEventListener('click', (e) => {
  if (e.target.closest('#daily-share')) { shareDaily(); return; }
  const next = e.target.closest('#daily-next');
  if (next) { sfx.click(); renderDaily(); updateDailyBadge(); return; }
  const b = e.target.closest('.daily-opt'); if (!b || b.disabled) return;
  const i = +b.dataset.i, k = +b.dataset.k, q = progress.state.daily.qs[i];
  const r = progress.dailyAnswer(i, k); if (!r) return;
  document.querySelectorAll('.daily-opt').forEach(x => { x.disabled = true; x.classList.toggle('right', +x.dataset.k === q.answer); x.classList.toggle('wrong', +x.dataset.k === k && k !== q.answer); });
  r.correct ? sfx.discover() : sfx.click();
  $('#daily-fb').innerHTML = `<p>${r.correct ? '答对啦！+' + XP.daily + ' XP 🎉' : '差一点～正确答案是「' + esc2(q.options[q.answer]) + '」'}${q.explain ? `<br><small>📚 ${esc2(q.explain)}</small>` : ''}${r.done ? `<br>🎊 今日挑战完成！额外 +${XP.dailyDone} XP` : ''}</p><button class="btn btn-small" id="daily-next">${r.done ? '看结果' : '下一题'}</button>`;
  $('#daily-sum').firstChild.textContent = `🔥 连续探索 ${progress.streakNow(dateKey())} 天`;
});
$('#btn-daily').addEventListener('click', () => { sfx.open(); openDaily(); });
updateDailyBadge();

// ---------- 设置 ----------
function applyContrast() { document.body.classList.toggle('hc', !!progress.setting('contrast')); }
applyContrast();
function applyAge() { document.body.classList.toggle('age-senior', progress.ageType() === 'senior'); }
applyAge();
const ttsOn = () => { const v = progress.setting('tts'); return v === undefined ? progress.setting('sound') : !!v; };   // 旧存档没有 tts 字段时沿用音效开关
function renderSettings() {
  document.querySelectorAll('#set-age button').forEach(b => b.classList.toggle('on', b.dataset.v === progress.ageType()));
  document.querySelectorAll('#set-depth button').forEach(b => b.classList.toggle('on', b.dataset.v === progress.setting('depth')));
  document.querySelectorAll('#set-sound button').forEach(b => b.classList.toggle('on', (b.dataset.v === 'on') === progress.setting('sound')));
  document.querySelectorAll('#set-tts button').forEach(b => b.classList.toggle('on', (b.dataset.v === 'on') === ttsOn()));
  document.querySelectorAll('#set-rate button').forEach(b => b.classList.toggle('on', b.dataset.v === (progress.setting('ttsRate') || 'normal')));
  $('#set-rate-test').disabled = !(ttsOn() && ttsSupported());
  document.querySelectorAll('#set-motion button').forEach(b => b.classList.toggle('on', b.dataset.v === (progress.setting('motion') || 'auto')));
  document.querySelectorAll('#set-contrast button').forEach(b => b.classList.toggle('on', (b.dataset.v === 'on') === !!progress.setting('contrast')));
  show($('#set-confirm'), false);
}
$('#set-help').addEventListener('click', () => { sfx.click(); showHelpTab('play'); show($('#help')); });
function showHelpTab(t) {
  document.querySelectorAll('#help-tabs button').forEach(b => { const on = b.dataset.tab === t; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
  $('#help-play').classList.toggle('hidden', t !== 'play'); $('#help-about').classList.toggle('hidden', t !== 'about');
}
document.querySelectorAll('#help-tabs button').forEach(b => b.addEventListener('click', () => { sfx.click(); showHelpTab(b.dataset.tab); }));
$('#btn-settings').addEventListener('click', () => { sfx.click(); renderSettings(); updMsg(''); showVersion(); show($('#settings')); });
$('#set-age').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  progress.setting('age', b.dataset.v);
  progress.setting('depth', b.dataset.v === 'kid' ? 'short' : 'detail');   // 小朋友用简明内容，其余用详细内容
  applyAge(); renderSettings(); sfx.click(); if (cardItem) openCard(cardItem);
});
$('#set-depth').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { progress.setting('depth', b.dataset.v); renderSettings(); sfx.click(); if (cardItem) openCard(cardItem); } });
$('#set-sound').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { const on = b.dataset.v === 'on'; progress.setting('sound', on); setSound(on); renderSettings(); sfx.click(); } });
$('#set-rate').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { progress.setting('ttsRate', b.dataset.v); setTtsRate(b.dataset.v); renderSettings(); sfx.click(); } });
$('#set-rate-test').addEventListener('click', () => { if (!$('#set-rate-test').disabled) speak('你好，我是小星，这就是现在的朗读速度。'); });
$('#set-contrast').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { progress.setting('contrast', b.dataset.v === 'on'); applyContrast(); renderSettings(); sfx.click(); } });
$('#set-motion').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { progress.setting('motion', b.dataset.v); refreshMotion(); renderSettings(); sfx.click(); } });
$('#set-tts').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { const on = b.dataset.v === 'on'; progress.setting('tts', on); setTtsEnabled(on); renderSettings(); sfx.click(); } });
// ---- 检查更新（PWA）----
const hasSW = 'serviceWorker' in navigator && location.protocol.startsWith('http');
const swVersion = (timeout = 1500) => new Promise((resolve) => {   // 向当前接管页面的 SW 询问版本
  const c = navigator.serviceWorker?.controller; if (!c) return resolve('');
  const t = setTimeout(() => { navigator.serviceWorker.removeEventListener('message', on); resolve(''); }, timeout);
  const on = (e) => { if (e.data?.type === 'version') { clearTimeout(t); navigator.serviceWorker.removeEventListener('message', on); resolve(e.data.version); } };
  navigator.serviceWorker.addEventListener('message', on); c.postMessage('version');
});
async function showVersion() { const v = hasSW ? await swVersion() : ''; $('#set-ver').textContent = v ? `（${v}）` : (hasSW ? '（未安装离线包）' : ''); }
if (!hasSW) show($('#set-update-row'), false);
const updMsg = (t) => { $('#set-update-msg').textContent = t; };
$('#set-update').addEventListener('click', async () => {
  sfx.click(); updMsg('正在检查…');
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    if (!reg) { updMsg('还没有安装离线包（刷新页面后会自动安装）。'); return; }
    const before = await swVersion();
    await Promise.race([reg.update(), new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 20000))]);   // 弱网 / 卡住时 20 秒放弃
    await new Promise(r => setTimeout(r, 400));
    const pending = reg.installing || reg.waiting;
    const after = await swVersion();
    if (pending || (before && after && before !== after)) {
      updMsg('发现新版本，正在更新…');
      // 新版本 skipWaiting 后会接管页面；等它接管（最多 8 秒）再刷新。只刷新页面，不动存档
      await new Promise(r => { const t = setTimeout(r, 8000); navigator.serviceWorker.addEventListener('controllerchange', () => { clearTimeout(t); r(); }, { once: true }); if (!pending) { clearTimeout(t); r(); } });
      setTimeout(() => location.reload(), 300);
    } else updMsg('已经是最新版本。');
  } catch { updMsg('暂时检查不了更新，请联网后再试。'); }
});
// ---- 存档导出 / 导入 ----
let pendingImport = null;   // 已校验、等待用户二次确认的存档
const saveMsg = (t) => { $('#set-save-msg').textContent = t; };
$('#set-export').addEventListener('click', () => {
  sfx.click();
  try {
    const url = URL.createObjectURL(new Blob([exportSave()], { type: 'application/json' }));
    const a = document.createElement('a'); a.href = url; a.download = `xingtu-save-${dateKey()}.json`;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 2000);
    saveMsg('存档已导出。请把文件保存在安全的地方，换设备时用"导入存档"恢复。');
  } catch { saveMsg('导出失败了，请换个浏览器再试。'); }
});
$('#set-import').addEventListener('click', () => { sfx.click(); $('#set-file').value = ''; $('#set-file').click(); });
$('#set-file').addEventListener('change', async (e) => {
  const f = e.target.files?.[0]; if (!f) return;
  pendingImport = null; saveMsg('');
  if (f.size > SAVE_MAX_BYTES) { saveMsg('文件太大了（超过 1MB），不像是星图旅人的存档。当前进度没有改动。'); return; }
  let r;
  try { r = sanitizeSave(await f.text()); } catch { r = { ok: false, error: '读不出文件内容。' }; }
  if (!r.ok) { sfx.wrong(); saveMsg(`${r.error}当前进度没有改动。`); return; }
  pendingImport = r.state;
  const cur = progress.state;
  $('#set-confirm-msg').textContent = `将用存档里的内容覆盖当前进度。存档：${summaryText(r.summary)}。当前：${Object.keys(cur.found).length} 个发现、${cur.xp} XP（Lv.${progress.level}）。覆盖后无法恢复，建议先导出当前存档！`;
  $('#set-confirm-ok').textContent = '确认导入';
  show($('#set-confirm')); $('#set-cancel').focus();
});
$('#set-reset').addEventListener('click', () => {
  const st = progress.state;
  const n = Object.keys(st.found).length, badges = Object.keys(st.badges).length, crafted = Object.keys(st.crafted || {}).length;
  pendingImport = null; $('#set-confirm-ok').textContent = '确认清空';
  $('#set-confirm-msg').textContent = `将清空：${n} 个发现、${st.xp} XP（Lv.${progress.level}）、${badges} 枚徽章、${crafted} 个炼成、城市任务与连续探索天数。清空后无法恢复！建议先点上面的"导出存档"。`;
  show($('#set-confirm')); $('#set-cancel').focus();
});
$('#set-cancel').addEventListener('click', () => { pendingImport = null; show($('#set-confirm'), false); $('#set-reset').focus(); });
$('#set-confirm-ok').addEventListener('click', () => {
  if (pendingImport) {   // 导入：整体替换后刷新页面，让界面、场景和对话全部用新进度重建
    progress.importState(pendingImport); pendingImport = null;
    try { localStorage.removeItem('xingtu-chat-v1'); } catch {}
    toast('存档已导入，正在刷新…'); show($('#set-confirm'), false);
    setTimeout(() => location.reload(), 700);
    return;
  }
  progress.reset(); setSound(progress.setting('sound')); setTtsEnabled(ttsOn()); setTtsRate(progress.setting('ttsRate')); renderSettings(); applyAge(); applyContrast(); updateDailyBadge(); toast('进度已重置'); });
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
    } else if (prev) { try { prev.focus({ preventScroll: true }); } catch {} prev = null; }
  }).observe(m, { attributes: true, attributeFilter: ['class'] });
});
window.addEventListener('keydown', (e) => { if (e.key === 'Escape') { document.querySelectorAll('.modal:not(#celebrate):not(#age-pick)').forEach(m => show(m, false)); closeCard(); chat.close(); stopGuess(); } });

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
window.__game = { errors: errorLog, guessState: () => guess, startOnboarding, quality, progress, earth, moon, mars, galaxy, hub, openCard, enterEarth: () => selectBody(hub.bodies[0]), enterMoon: () => selectBody(hub.bodies[1]), enterMars: () => selectBody(hub.bodies[2]), enterGalaxy: () => selectBody(hub.bodies[3]) };
