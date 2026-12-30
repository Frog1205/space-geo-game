// 每日挑战界面（从 main.js 拆出；通过 ctx 访问主流程）
import { progress } from './progress.js';
import { buildDaily, dateKey, shareText } from './daily.js';
import { loadKnowledge } from './xiaoxing-client.js';
import { XP } from '../data/world.js';
import { sfx } from './audio.js';

export function initDaily(ctx) {
  const { $, show, esc2 } = ctx;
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

  return { updateBadge: updateDailyBadge };
}
