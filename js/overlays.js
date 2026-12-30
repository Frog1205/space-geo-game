// 浮层栈：最上层判定、焦点陷阱与回退、Esc、手机返回键（Q26 / Q29 / Q39，从 main.js 拆出，行为不变）。
// 依赖由 main.js 注入：closeCard()、chat（含 close）、guessUI（含 stop，可能被懒加载替换，所以传带 stop 的代理对象）。
export function initOverlays({ closeCard, chat, guessUI }) {
  const show = (el, on = true) => el.classList.toggle('hidden', !on);
  // 弹窗无障碍：role/aria-modal；打开时焦点进入弹窗，关闭后还给原来的元素
  document.querySelectorAll('.modal').forEach(m => {
    m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true');
    let prev = null;
    new MutationObserver(() => {
      if (!m.classList.contains('hidden')) {
        prev = document.activeElement;
        const t = m.querySelector('[data-close], .card-close, button, input');
        if (t) t.focus({ preventScroll: true });
      } else if (prev) {
        // 背后还有别的浮层（如卡片）时，焦点回到那个浮层里，而不是还给浮层外的触发按钮
        const top = topOverlay(), t = top && !top.contains(prev) ? top.querySelector('.card-close:not(:disabled), [data-close]:not(:disabled), button:not(:disabled), input:not(:disabled)') : prev;
        try { (t || prev).focus({ preventScroll: true }); } catch {} prev = null;
        setTimeout(focusTopIfLost, 0);
      }
    }).observe(m, { attributes: true, attributeFilter: ['class'] });
  });
  // 浮层关闭后焦点若不在剩余最上层内（触发按钮已隐藏、焦点落到 body 等），把焦点放回最上层的第一个控件（Q29）
  function focusTopIfLost() {
    const top = topOverlay(); if (!top || top.contains(document.activeElement)) return;
    const t = top.querySelector('.card-close:not(:disabled), [data-close]:not(:disabled), button:not(:disabled), input:not(:disabled)');
    try { t && t.focus({ preventScroll: true }); } catch {}
  }
  for (const id of ['card', 'chat']) {
    const el = document.getElementById(id);
    if (el) new MutationObserver(() => { if (el.classList.contains('hidden')) setTimeout(focusTopIfLost, 0); }).observe(el, { attributes: true, attributeFilter: ['class'] });
  }
  // 最上层浮层：按层级从低到高排列（卡片 z25 < 小星 z30 < 弹窗 z40），取最后一个；升级庆祝弹窗常在打开卡片时弹出，必须优先于卡片。焦点陷阱与 Esc 共用
  function topOverlay() {
    const vis = (el) => el && !el.classList.contains('hidden') && getComputedStyle(el).display !== 'none';
    const open = [document.getElementById('card'), document.getElementById('chat'), ...document.querySelectorAll('.modal')].filter(vis);
    return open[open.length - 1] || null;
  }
  // 焦点陷阱：有浮层（弹窗 / 卡片 / 小星对话）打开时，Tab 只在最上层浮层内循环，不跑到背后的画面和按钮
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Tab') return;
    const root = topOverlay(); if (!root) return;
    const f = [...root.querySelectorAll('button, input, select, textarea, a[href], [tabindex]:not([tabindex="-1"])')].filter(el => !el.disabled && el.getClientRects().length && !el.closest('.hidden'));
    if (!f.length) return;
    const i = f.indexOf(document.activeElement);
    if (i < 0 || (e.shiftKey && i === 0) || (!e.shiftKey && i === f.length - 1)) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); }
  });
  // 关闭最上层浮层。返回 'none'（没有浮层）/ 'blocked'（最上层是庆祝 / 年龄选择弹窗，不可关）/ 'closed'
  function dismissTop() {
    const top = topOverlay();
    if (!top) return 'none';
    if (top.id === 'celebrate' || top.id === 'age-pick') return 'blocked';
    if (top.id === 'card') closeCard();
    else if (top.id === 'chat') chat.close();
    else show(top, false);
    return 'closed';
  }
  // Esc 每次只关最上层浮层；没有浮层时才退出猜地点
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && dismissTop() === 'none') guessUI.stop();
  });

  // 手机返回键（Q26）：每有一层浮层 / 猜地点就 pushState 一条记录；返回键（popstate）只关最上层；
  // 用界面关掉浮层时，把多余的记录用 history.go 弹掉，历史不会越按越多
  let pushed = 0, ignorePop = false, dirtyHist = false;
  const histLayers = () => {
    const vis = (el) => el && !el.classList.contains('hidden') && getComputedStyle(el).display !== 'none';
    return [document.getElementById('card'), document.getElementById('chat'), document.getElementById('guess'), ...document.querySelectorAll('.modal')].filter(vis).length;
  };
  function syncHistory() {
    if (ignorePop) { dirtyHist = true; return; }
    const n = histLayers();
    try {
      while (pushed < n) { history.pushState({ xtLayer: pushed + 1 }, ''); pushed++; }
      if (pushed > n) { const k = pushed - n; pushed = n; ignorePop = true; history.go(-k); setTimeout(() => { if (ignorePop) { ignorePop = false; if (dirtyHist) { dirtyHist = false; syncHistory(); } } }, 800); }
    } catch { /* 沙盒 / 禁用 history：放弃，返回键走浏览器默认 */ }
  }
  window.addEventListener('popstate', () => {
    if (ignorePop) { ignorePop = false; if (dirtyHist) { dirtyHist = false; syncHistory(); } return; }
    if (!pushed) return;
    pushed--;
    if (dismissTop() === 'none') guessUI.stop();
    syncHistory();   // 最上层不可关时补回刚弹掉的记录
  });
  // 刷新后残留（Q43）：开着浮层刷新时，历史里还留着 {xtLayer:n} 记录，但此时 pushed=0；回退 n 步到无浮层的那条记录，返回键才不会多按几次
  try {
    const left = Number(history.state?.xtLayer) || 0;
    if (left > 0) {
      ignorePop = true; history.go(-left);
      setTimeout(() => { if (ignorePop) { ignorePop = false; if (dirtyHist) { dirtyHist = false; syncHistory(); } } }, 800);
    }
  } catch { /* 沙盒 / 禁用 history */ }
  {
    const mo = new MutationObserver(syncHistory);
    for (const el of [document.getElementById('card'), document.getElementById('chat'), document.getElementById('guess'), ...document.querySelectorAll('.modal')]) if (el) mo.observe(el, { attributes: true, attributeFilter: ['class'] });
  }
}
