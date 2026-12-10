// 地理侦探（Q45，从 main.js 拆出，行为不变）：出题、提示、判定、连对计数。
// 依赖 ctx：$、show、say、toast、contName、earth、openCard、closeCard。
import { progress, allItems } from './progress.js';
import { sfx } from './audio.js';
import { CONTINENTS, OCEANS, XP } from '../data/world.js';

export const DETECTIVE_LV = 2;

export function initDetective(ctx) {
  const { $, show, say, toast, contName, earth, openCard, closeCard } = ctx;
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

  return { updateDetectiveBtn, startDetective, stopDetective, handleQuestPick, get quest() { return quest; } };
}
