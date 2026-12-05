// 搜索地点（从 main.js 拆出；通过 ctx 访问主流程）
import { progress, allItems } from './progress.js';
import { LANDFORM_EN } from '../data/landform-en.js';
import { sfx } from './audio.js';

export function initSearch(ctx) {
  const { $, show, toast, esc2, earth, contName, flyToPlace } = ctx;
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
    if (ctx.mode !== 'earth') { toast('先进入地球，再搜索地点吧！'); return; }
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

  return { search: searchPlaces };
}
