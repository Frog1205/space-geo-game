// 图鉴（含路线、掌握度）与飞到地点（从 main.js 拆出；通过 ctx 访问主流程）
import { progress, BADGES, allItems, rankOf } from './progress.js';
import { dateKey } from './daily.js';
import { ROUTES } from '../data/routes.js';
import { XP, CONTINENTS, OCEANS } from '../data/world.js';
import { LANDFORM_EN } from '../data/landform-en.js';
import { SILHOUETTES } from '../data/silhouettes.js';
import { ico, icoOf } from './icons.js';
import { LANDFORMS, LANDFORM_TYPES, LANDFORM_CATS } from '../data/landforms.js';
import { sfx } from './audio.js';

export function initPassport(ctx) {
  const { $, show, say, toast, earth, openCard, closeCard, stopDetective, contName } = ctx;
  // ---------- 图鉴 ----------
  let ppTab = 'world';
  // 印章：发现后盖上墨水章（颜色按大洲，形状与倾角由 id 决定，每次打开都一样）；没去过的只留空位
  const INK = { AS: '#b3382a', EU: '#2b5c8f', AF: '#a2601a', NA: '#2c7558', SA: '#a13459', OC: '#157078', AN: '#48687a' };
  const SHAPES = ['box', 'round', 'notch', 'arch', 'oval'];   // 后两种放不下长地名
  const hash = (s) => [...String(s)].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7);
  function skyline(h) {   // 城市章：由 id 生成的天际线，同一座城市永远同一张
    let x = 2, d = 'M2 40'; const r = () => { h = (h * 1103515245 + 12345) >>> 0; return (h >>> 8) / 16777216; };
    while (x < 94) { const w = 7 + r() * 9, y = 40 - (8 + r() * 26), t = r(), x2 = Math.min(98, x + w), m = (x + x2) / 2; d += t < .2 ? `V${y + 5}L${m} ${y - 4}L${x2} ${y + 5}` : t < .34 ? `V${y}H${m}V${y - 8}V${y}H${x2}` : t < .5 ? `V${y + 4}Q${m} ${y - 5} ${x2} ${y + 4}` : `V${y}H${x2}`; d = d.replace(/\d+\.\d+/g, (v) => (+v).toFixed(1)); x = x2; if (r() < .25) { d += 'V40'; x += 2; d += `H${x.toFixed(1)}`; } }
    return `<svg class="pic city" viewBox="0 0 100 42" aria-hidden="true"><path d="${d}V40H2Z"/></svg>`;
  }
  const LL = (v, a, b) => `${Math.abs(v).toFixed(1)}°${v >= 0 ? a : b}`;
  const day = (id) => { const t = progress.state.found[id]; if (!(t > 1e12)) return ''; const d = new Date(t); return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`; };
  function stampCell(item) {
    const yes = progress.isFound(item.id), veil = item.hidden && !yes, h = hash(item.id);
    const pic = veil ? ico('help', 'pic') : item.kind === 'continent' ? `<svg class="pic land" viewBox="0 0 100 100" aria-hidden="true"><path d="${SILHOUETTES[item.key]}"/></svg>` : item.kind === 'city' ? skyline(h) : ico(item.kind === 'ocean' ? 'wave' : icoOf(LANDFORM_TYPES[item.type]?.icon) || 'pin', 'pic');
    const en = veil ? '' : item.en || LANDFORM_EN[item.id] || CONTINENTS[item.key]?.en || OCEANS[item.key]?.en || '';
    const shape = item.kind === 'continent' ? 'visa' : item.kind === 'ocean' ? 'oval' : SHAPES[h % (en.length > 13 || item.name.length > 5 ? 3 : SHAPES.length)];
    const ink = item.kind === 'ocean' ? '#1f6796' : INK[item.cont || item.key] || INK.OC;
    return `<div class="stampcell ${yes ? 'yes' : 'no'} s-${shape}" data-id="${item.id}" style="--ink2:${ink};--tilt:${(h >> 4) % 7 - 3}deg">${pic}<span class="n">${veil ? '？？？' : item.name}</span>${en ? `<span class="en" aria-hidden="true">${en}</span>` : ''}<span class="d">${yes ? day(item.id) || '已到访' : item.sub || (item.kind === 'city' || item.kind === 'landform' ? `${LL(item.lat, 'N', 'S')} ${LL(item.lon, 'E', 'W')}` : '待盖章')}</span></div>`;
  }
  function renderPassport() {
    const items = allItems();
    const f = (k) => items.filter(i => i.kind === k);
    const pair = (arr) => [arr.filter(i => progress.isFound(i.id)).length, arr.length], cnt = (arr) => pair(arr).join('/');
    const planet = (k) => Object.keys(progress.state.found).filter(x => x.startsWith(k)).length;
    $('#pp-who').innerHTML = `<dt>级别</dt><dd>Lv${progress.level} ${rankOf(progress.level).title}</dd><dt>经验</dt><dd>${progress.state.xp} XP</dd><dt>连续探索</dt><dd>${progress.streakNow(dateKey())} 天</dd><dt>侦探连对</dt><dd>最高 ${progress.flag('detectiveBest') || 0} 题</dd>`;
    $('#pp-summary').innerHTML = [
      ['大洲', ...pair(f('continent'))], ['大洋', ...pair(f('ocean').filter(o => !o.hidden))], ['地貌', ...pair(f('landform'))], ['城市', ...pair(f('city'))],
      ['月球', planet('moon-'), 15], ['火星', planet('mars-'), 15], ['银河系', planet('gal-'), 10],
      ['徽章', Object.keys(progress.state.badges).length, BADGES.length], ['城市任务', Object.values(progress.state.quests || {}).filter(q => q.done).length, ctx.QUESTS.length || 91],
    ].map(([n, a, t]) => `<li><span>${n}</span><i style="--p:${Math.min(1, a / t)}"></i><b>${a}/${t}</b></li>`).join('');
    $('#pp-mrz').textContent = `P<STAR<ATLAS<TRAVELER<<LV${String(progress.level).padStart(2, '0')}<<XP${String(progress.state.xp).padStart(6, '0')}<<<<<<`;
    const tabs = [['world', '洲与洋'], ['land', '地貌'], ['city', '城市'], ['routes', '路线'], ['overview', '徽章'], ['mastery', '掌握度']];
    $('#pp-tabs').innerHTML = tabs.map(([k, n]) => `<button data-tab="${k}" class="${ppTab === k ? 'on' : ''}">${n}</button>`).join('');
    let html = '';
    if (ppTab === 'overview') {
      html = BADGES.map(b => {
        const yes = !!progress.state.badges[b.id];
        return `<div class="stampcell badge ${yes ? 'yes' : 'no'}"><span class="medal">${ico(icoOf(b.icon) || 'star')}</span><span class="n">${b.name}</span><span class="d">${b.desc}</span></div>`;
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
      html = `<div class="pp-section">建议复习</div><div class="mastery-review">${review.length ? review.map(r => `<span class="pill">${r.name}${r.r + r.w ? `（答错 ${r.w} 次）` : '（还没练过）'}</span>`).join('') : '<span class="pill">太棒了，暂时没有需要复习的！</span>'}</div>
        <div class="pp-section">知识点掌握度（来自你自己的答题记录，只保存在本机）</div>` +
        rows.map(r => `<div class="mastery-row"><span class="mn">${r.name}</span><span class="ms" aria-label="${r.stars} 星">${'★'.repeat(r.stars)}${'☆'.repeat(3 - r.stars)}</span><span class="mc">对 ${r.r} · 错 ${r.w}</span></div>`).join('');
    } else {
      for (const k of ['AS', 'EU', 'AF', 'NA', 'SA', 'OC']) {
        const arr = f('city').filter(c => c.cont === k).sort((a, b) => b.pop - a.pop).map(c => ({ ...c, sub: `约${c.pop}万` }));
        html += `<div class="pp-section">${contName(k)} · ${cnt(arr)}</div>` + arr.map(stampCell).join('');
      }
    }
    $('#pp-grid').innerHTML = html; $('#pp-grid').className = `pp-grid t-${ppTab}`;
  }
  $('#btn-passport').addEventListener('click', () => { sfx.open(); renderPassport(); show($('#passport')); });
  $('#pp-tabs').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { sfx.click(); ppTab = b.dataset.tab; renderPassport(); $('#pp-grid').scrollTop = 0; } });
  $('#pp-grid').addEventListener('click', (e) => {
    const cell = e.target.closest('.stampcell[data-id]');
    if (!cell || ctx.mode !== 'earth') { if (cell && ctx.mode === 'hub') toast('先进入地球，再从图鉴飞过去吧！'); return; }
    const entry = earth.items.get(cell.dataset.id);
    if (!entry || (entry.item.hidden && !progress.isFound(entry.item.id))) return;
    show($('#passport'), false);
    ctx.flyToPlace(entry);
  });


  return { render: renderPassport };
}
