// 地貌炼成：点选两个元素合成真实地貌。配方数据见 data/recipes.js。
import { ELEMENTS, RECIPES, findRecipe } from '../data/recipes.js';
import { LANDFORMS, LANDFORM_TYPES } from '../data/landforms.js';
import { XP } from '../data/world.js';

const el = (id) => ELEMENTS.find(e => e.id === id);
const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function initCraft({ progress, onFly = () => {}, sfx = {} }) {
  const root = document.getElementById('craft');
  const grid = root.querySelector('#craft-els'), slotA = root.querySelector('#craft-a'), slotB = root.querySelector('#craft-b');
  const out = root.querySelector('#craft-out'), sum = root.querySelector('#craft-sum');
  let a = null, b = null, locked = false;

  grid.innerHTML = ELEMENTS.map(e => `<button type="button" class="el" data-el="${e.id}"><span>${e.icon}</span><em>${e.name}</em></button>`).join('');
  const crafted = () => Object.keys(progress.state.crafted || {});
  function renderSlots() {
    slotA.textContent = a ? el(a).icon + ' ' + el(a).name : '？'; slotB.textContent = b ? el(b).icon + ' ' + el(b).name : '？';
    slotA.classList.toggle('on', !!a); slotB.classList.toggle('on', !!b);
  }
  function renderSummary() { sum.textContent = `已合成 ${crafted().length} / ${new Set(RECIPES.map(r => r.product)).size} 种地貌`; }
  const book = root.querySelector('#craft-book'), bookBtn = root.querySelector('#craft-book-btn');
  const total = RECIPES.length;
  function renderBook() {
    const done = new Set(crafted());
    const n = RECIPES.filter(r => done.has(r.product)).length;
    book.innerHTML = `<p class="book-sum">已炼成 ${n} / ${total}</p><ul>` + RECIPES.map(r => {
      const item = LANDFORMS.find(l => l.id === r.product);
      if (done.has(r.product)) return `<li class="done"><b>${el(r.a).icon}${el(r.a).name} ＋ ${el(r.b).icon}${el(r.b).name} → ${esc(item.name)}</b><small>🔬 ${esc(r.why)}</small></li>`;
      const hint = r.a === r.b ? '需要两个相同的元素' : '需要两种不同的元素';
      return `<li class="todo"><b>？？？</b><small>${hint}（${LANDFORM_TYPES[item.type].label}）</small></li>`;
    }).join('') + '</ul>';
  }
  function toggleBook(on) {
    const open = on ?? book.classList.contains('hidden');
    book.classList.toggle('hidden', !open); bookBtn.setAttribute('aria-expanded', open);
    if (open) renderBook();
  }
  bookBtn.addEventListener('click', () => { sfx.click?.(); toggleBook(); });
  function reset() { toggleBook(false); a = b = null; locked = false; out.innerHTML = '<p class="hint">点两个元素，看看会变出什么！</p>'; renderSlots(); renderSummary(); }

  function result() {
    const r = findRecipe(a, b);
    if (!r) {
      const known = [a, b].map(id => ({ id, n: RECIPES.filter(x => x.a === id || x.b === id).length }));
      const best = known.sort((x, y) => y.n - x.n)[0];
      out.innerHTML = `<div class="craft-fail"><div class="big">🌫️</div><p><b>什么也没有变出来……</b></p><p>${el(a).name}和${el(b).name}还合不成地貌，换个搭档试试吧。小提示：<b>${el(best.id).name}</b>可以参与 ${best.n} 个配方哦！</p><button class="btn btn-small" id="craft-again">再试一次</button></div>`;
      sfx.click?.(); return;
    }
    const item = LANDFORMS.find(l => l.id === r.product), t = LANDFORM_TYPES[item.type];
    const gained = progress.craft(item.id);
    out.innerHTML = `<div class="craft-ok"><div class="big">${t.icon}</div><p><b>合成成功：${esc(item.name)}</b>${gained ? ` <span class="craft-xp">新发现 +${gained} XP</span>` : ''}</p>
      <p class="craft-why">🔬 ${esc(r.why)}<small>（科学小解释 · AI 草稿，待专家审核）</small></p>
      <p class="craft-stat">📏 ${esc(item.stat)}</p>
      <div class="craft-actions"><button class="btn btn-small" id="craft-fly">📍 飞过去看看</button><button class="btn btn-small btn-ghost" id="craft-again">再合成一个</button></div></div>`;
    out.querySelector('#craft-fly').onclick = () => onFly(item);
    gained ? sfx.discover?.() : sfx.open?.();
    renderSummary();
  }

  grid.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-el]'); if (!btn || locked) return;
    const id = btn.dataset.el; sfx.click?.();
    if (!a) a = id; else if (!b) b = id; else return;
    renderSlots();
    if (a && b) { locked = true; result(); }
  });
  root.addEventListener('click', (e) => {
    if (e.target.closest('#craft-again')) { reset(); return; }
    if (e.target === slotA && !locked) { a = b; b = null; renderSlots(); }
    if (e.target === slotB && !locked) { b = null; renderSlots(); }
  });
  return { open() { reset(); root.classList.remove('hidden'); } };
}
