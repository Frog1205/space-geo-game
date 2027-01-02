// 信息卡片逻辑（Q44，从 main.js 拆出，行为不变）：卡片内容、发现奖励、城市任务线索条、吉祥物入口、朗读与"问小星"。
// 依赖：ctx（共用上下文）+ chat / onboard（在 ctx 之后才创建，所以单独传入）。
import { speak, stop as stopSpeech } from './tts.js';
import { progress } from './progress.js';
import { sfx } from './audio.js';
import { CONTINENTS, OCEANS } from '../data/world.js';
import { CITIES } from '../data/cities.js';
import { LANDFORMS, LANDFORM_TYPES } from '../data/landforms.js';

export function initCard(ctx, { chat, onboard }) {
  const { $, show, toast, esc2, contName, earth, planets, stopDetective } = ctx;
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
    if (ctx.quest) stopDetective();
    earth.flyTo(entry.item.lon, entry.item.lat, 1.7); sfx.whoosh();
    setTimeout(() => { if (ctx.mode === 'earth') openCard(entry.item); }, 900);   // 900ms 内可能已返回枢纽或进了别的星球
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
    let icon, chip, title, en = '', body = '', kind = item.kind, chipColor = '#1b6f82';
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
      const t = ctx.PD.MOON_TYPES[item.type];
      icon = t.icon; chip = '月球 · ' + t.label; title = item.name; en = item.en || ''; chipColor = '#1b6f82';
      body = `<div class="stat">📏 ${item.stat}</div><p class="lead">${item.short}</p>${deepBlock(item.detail)}<div class="mini-quest">📍 月面坐标 ${fmtMoon(item.lat, item.lon)}</div>`;
    } else if (kind === 'galaxy') {
      const t = ctx.PD.GALAXY_TYPES[item.type];
      icon = t.icon; chip = '银河系 · ' + t.label; title = item.name; en = item.en || ''; chipColor = '#5b4bc4';
      body = `<div class="stat">📏 ${item.stat}</div><p class="lead">${item.short}</p>${deepBlock(item.detail)}<div class="mini-quest">🧭 位置为示意图，不按真实比例</div>`;
    } else if (kind === 'mars') {
      const t = ctx.PD.MARS_TYPES[item.type], cmp = ctx.PD.MARS_COMPARE[item.id];
      icon = t.icon; chip = '火星 · ' + t.label; title = item.name; en = item.en || ''; chipColor = '#d9572b';
      const box = cmp ? `<div class="box compare"><h4>🆚 和地球比一比：${cmp.title}</h4><div class="cmp"><div><b>${cmp.a.label}</b><span>${cmp.a.value}</span></div><div class="vs">VS</div><div><b>${cmp.b.label}</b><span>${cmp.b.value}</span></div></div><p>${ctx.PD.compareNote(cmp)}</p><small>数据来自星图知识库（待专家审核）</small></div>` : '';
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
      show(stamp, false); void stamp.offsetWidth; show(stamp);   // 音效由盖章动画在落章瞬间播放（ceremony.js）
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
  return {
    openCard, closeCard, loadStoryData,
    get cardItem() { return cardItem; }, get QUESTS() { return QUESTS; },
  };
}
