// 小星"知识来源"跳转（从 main.js 拆出；通过 ctx 访问主流程）
import { loadKnowledge } from './xiaoxing-client.js';
import { sfx } from './audio.js';

export function initSource(ctx) {
  const { $, show, toast, esc2, hub, earth, planets, openCard, stopDetective, fadeSwap, enterHub, enterScene } = ctx;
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
    const arrive = () => {   // 等场景就绪（首次进入要构建），再飞到地点并打开知识卡
      const t0 = performance.now(); let tReady = 0;   // 星球场景按需加载：慢网下载期间最多等 30 秒，场景就绪后再给 8 秒构建
      const tryOpen = () => {
        const scene = kind === 'earth' ? earth : planets[kind];   // 星球场景按需加载，进入后才有
        const entry = ctx.mode === kind ? scene?.items?.get?.(ent) : null;   // 地球首次进入要先构建，ctx.mode 稍后才切换
        if (entry) {
          if (kind === 'earth' && ctx.quest) stopDetective();
          if (scene.flyTo && entry.item.lon !== undefined) scene.flyTo(entry.item.lon, entry.item.lat, 1.7);
          setTimeout(() => { if (ctx.mode === kind) openCard(entry.item); }, 900);
        } else if (!/-body$/.test(ent)) {
          const now = performance.now();
          if (ctx.mode === kind && !tReady) tReady = now;
          if (tReady ? now - tReady < 8000 : now - t0 < 30000) setTimeout(tryOpen, 150);
        }
      };
      tryOpen();
    };
    if (ctx.mode === kind) return arrive();
    fadeSwap(() => {
      if (ctx.mode !== 'hub') enterHub(false);   // 先回到枢纽，让当前星球收起来
      enterScene(kind);
      arrive();
    });
  }

  return { goToSource };
}
