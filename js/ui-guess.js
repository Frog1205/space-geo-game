// 猜地点界面（从 main.js 拆出；通过 ctx 访问主流程）
import { progress, allItems } from './progress.js';
import { vecToLonLat } from './earth.js';
import { ROUNDS, buildClues, haversineKm, starsFor, xpFor, pickTargets } from './guess.js';
import { sfx } from './audio.js';

export function initGuess(ctx) {
  const { $, show, say, esc2, earth, closeCard, stopDetective } = ctx;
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
    if (ctx.mode !== 'earth') return;
    if (ctx.quest) stopDetective();
    closeCard();
    earth.setDetective(true);
    earth.hideMarkers = true; for (const m of earth.markers) m.obj.visible = false;   // 隐藏地标小旗，不然位置一眼就看出来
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
    guess = null; earth.guessMode = false; earth.hideMarkers = false;
    if (earth.built) { earth.setDetective(false); for (const m of earth.markers) m.obj.visible = earth.markerVisible(m); }
    if (!ctx.quest) document.body.classList.remove('questing');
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

  return { start: startGuess, stop: stopGuess, handlePick: handleGuessPick, state: () => guess };
}
