// 图鉴（含路线、掌握度）与飞到地点（从 main.js 拆出；通过 ctx 访问主流程）
import { progress, BADGES, allItems } from './progress.js';
import { dateKey } from './daily.js';
import { ROUTES } from '../data/routes.js';
import { XP } from '../data/world.js';
import { LANDFORMS, LANDFORM_TYPES, LANDFORM_CATS } from '../data/landforms.js';
import { sfx } from './audio.js';

export function initPassport(ctx) {
  const { $, show, say, toast, earth, openCard, closeCard, stopDetective, contName } = ctx;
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
      `🗺️ 城市任务 ${Object.values(progress.state.quests || {}).filter(q => q.done).length}/${ctx.QUESTS.length || 91}`,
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
    if (ctx.quest) stopDetective();
    const big = entry.item.kind === 'continent' || entry.item.kind === 'ocean';
    earth.flyTo(entry.item.lon, entry.item.lat, big ? 2.6 : 1.7);
    sfx.whoosh();
    if (progress.isFound(entry.item.id)) openCard(entry.item);
    else { closeCard(); earth.select(entry.item.id); say(`<b>${entry.item.name}</b> 就在这里！点击它来收集印章吧。`); }
  }
  $('#pp-grid').addEventListener('click', (e) => {
    const cell = e.target.closest('.stampcell[data-id]');
    if (!cell || ctx.mode !== 'earth') { if (cell && ctx.mode === 'hub') toast('先进入地球，再从图鉴飞过去吧！'); return; }
    const entry = earth.items.get(cell.dataset.id);
    if (!entry || (entry.item.hidden && !progress.isFound(entry.item.id))) return;
    show($('#passport'), false);
    flyToPlace(entry);
  });


  return { flyToPlace, render: renderPassport };
}
