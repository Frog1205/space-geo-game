// 小星聊天面板：PC 为右下角面板，手机为全屏抽屉。只调用 askXiaoxing。
import { askXiaoxing, loadKnowledge, prefetchOffline } from './xiaoxing-client.js';
import { speak, stop as stopSpeech } from './tts.js';

// 预设问题必须能在知识库中找到答案（见 eval/xiaoxing-eval.json）
const PRESETS = ['珠峰有多高？', '世界上最深的湖是哪个？', '撒哈拉沙漠有多大？', '南极洲有人住吗？', '天空之镜在哪里？', '马里亚纳海沟有多深？'];
const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const stripSources = (t) => t.replace(/【来源[^】]*】?\s*$/, '').replace(/【[^】]*$/, '');

// 来源编号 → { l: "地点 · 主题", e: 实体编号 }，用于展示和点击跳转
let factIndex = null;
async function sourceLabels(ids) {
  if (!ids.length) return [];
  try {
    if (!factIndex) {
      const data = await loadKnowledge();
      factIndex = new Map(data.facts.map(f => [f.id, { l: `${f.name} · ${f.topic}`, e: f.entity }]));
    }
  } catch { return ids.map(id => ({ l: id, e: '' })); }
  const seen = new Set(), out = [];
  for (const id of ids) {
    const x = factIndex.get(id) || { l: id, e: '' };
    if (!seen.has(x.l)) { seen.add(x.l); out.push(x); }
  }
  return out;
}
const srcChips = (srcs) => srcs.map(s => s.e
  ? `<button type="button" class="src-chip" data-ent="${esc(s.e)}" title="去看看：${esc(s.l)}">${esc(s.l)}</button>`
  : `<span class="src-chip off" aria-disabled="true">${esc(s.l)}</span>`).join('');

// Q95："不知道"兜底话术里的推荐地点「X」→ 可点击标签（按名称找知识库里的实体；找不到就不显示）
async function tipLabel(body) {
  const name = /去看看「([^」]{1,20})」/.exec(body)?.[1];
  if (!name) return [];
  try {
    const f = (await loadKnowledge()).facts.find(x => x.name === name && x.entity);
    return f ? [{ l: name, e: f.entity, tip: true }] : [];
  } catch { return []; }
}

export function initChat({ progress, onOpen = () => {}, onSource = () => {} }) {
  const panel = document.getElementById('chat');
  const log = panel.querySelector('.chat-log');
  const input = panel.querySelector('input');
  const form = panel.querySelector('form');
  const presets = panel.querySelector('.chat-presets');
  const history = [];
  let busy = false, mascot = null;   // mascot: { city, name, emoji, cityName }；null 表示和小星聊

  presets.innerHTML = PRESETS.map(q => `<button type="button" class="qchip">${esc(q)}</button>`).join('');
  presets.addEventListener('click', (e) => { if (e.target.classList.contains('qchip')) send(e.target.textContent); });
  panel.querySelector('[data-chat-close]').addEventListener('click', close);
  form.addEventListener('submit', (e) => { e.preventDefault(); send(input.value); });

  // 每日额度用完（服务端 done 事件 reason=daily）：记录 UTC 日期，当天禁用输入框，次日自动解除；预设问题仍可点（走离线作答）
  // 锁定信息 = { d: UTC 日期, s: 'ip' | 'total' }；localStorage 不可用时存在内存里，同样按日期判断（跨日自动解除）
  const LOCK_KEY = 'xingtu-daily-lock', today = () => new Date().toISOString().slice(0, 10);
  let lockedMem = null;
  const readLock = () => {
    let raw = null;
    try { raw = localStorage.getItem(LOCK_KEY); } catch { return lockedMem && lockedMem.d === today() ? lockedMem : null; }
    if (!raw) return lockedMem && lockedMem.d === today() ? lockedMem : null;
    const [d, s] = raw.split('|');     // 旧版只存日期
    return d === today() ? { d, s: s === 'total' ? 'total' : 'ip' } : null;
  };
  const isLocked = () => !!readLock();
  const submitBtn = form.querySelector('button[type=submit]');
  function applyLock() {
    const l = readLock();
    input.disabled = !!l; if (submitBtn) submitBtn.disabled = !!l;
    input.placeholder = l ? (l.s === 'total' ? '今天来的小伙伴太多啦，明天再来' : '今天的问题问完啦，明天再来') : '问问小星…';
    if (l) input.value = '';
  }
  function lockToday(scope) { lockedMem = { d: today(), s: scope === 'total' ? 'total' : 'ip' }; try { localStorage.setItem(LOCK_KEY, `${lockedMem.d}|${lockedMem.s}`); } catch {} applyLock(); }
  applyLock();

  function add(role, html) {
    const d = document.createElement('div');
    d.className = 'msg ' + role; d.innerHTML = html;
    log.appendChild(d);
    while (log.children.length > 60) log.firstElementChild.remove();   // 长时间聊天只保留最近 60 条，避免 DOM 无限增长（Q11）
    log.scrollTop = log.scrollHeight;
    return d;
  }
  const head = panel.querySelector('.chat-head b');
  function setMascot(m) {
    mascot = m; history.length = 0; log.innerHTML = '';
    head.textContent = m ? `${m.emoji} ${m.name}` : '🤖 小星';
    // 吉祥物模式：预设问题换成这座城市的（都能在知识库里找到答案）
    const qs = m ? [`${m.cityName}在哪个大洲？`, `${m.cityName}的地理位置有什么特点？`, `${m.cityName}大概有多少人？`] : PRESETS;
    presets.innerHTML = qs.map(q => `<button type="button" class="qchip">${esc(q)}</button>`).join('');
    add('bot', m ? `你好呀，我是${esc(m.cityName)}的吉祥物<b>${esc(m.name)}</b>！（虚构剧情：游戏里的虚构角色）${esc(m.catchphrase)}想知道${esc(m.cityName)}的什么地理小秘密？` : '你好，我是<b>小星</b>！想知道什么宇宙和地理的秘密？点下面的问题，或者直接问我吧～');
  }
  let opener = null;   // 打开前的焦点元素，关闭后还回去（键盘 / 读屏用户不会掉到页面顶部）
  function open(m = null) {
    if (panel.classList.contains('hidden')) { const a = document.activeElement; opener = a && a !== document.body && !panel.contains(a) ? a : null; }
    panel.classList.remove('hidden'); onOpen(); applyLock();
    prefetchOffline().catch(() => {});   // 打开面板就预取知识库（离线作答 / 来源标签都要用），玩家打字的几秒里下载完，首字不用再等（Q21）
    if ((m?.city || null) !== (mascot?.city || null) || !log.children.length) { setMascot(m); if (!m) restore(); }
    // 只在有鼠标的设备上自动聚焦；手机上自动弹出键盘会挡住预设问题
    if (matchMedia('(pointer: fine)').matches) setTimeout(() => input.focus(), 50);
  }
  function close() {
    const a = document.activeElement, had = !a || a === document.body || panel.contains(a);   // 预设按钮被重绘时焦点会掉到 body，也要还回去
    panel.classList.add('hidden'); bar.classList.add('hidden'); stopSpeech(); ctrl && ctrl.abort();
    const back = opener; opener = null;
    // 向导按钮在聊天打开期间被隐藏，要等界面状态刷新（MutationObserver）后再还焦点
    if (had) setTimeout(() => { const t = back && back.isConnected && back.offsetParent !== null ? back : document.getElementById('guide-chat'); try { t && t.focus(); } catch {} }, 80);
  }
  // 清空对话记录（屏幕、本机存档、内存里的 history）：先在面板里二次确认
  const clearBtn = panel.querySelector('[data-chat-clear]'), bar = panel.querySelector('.chat-confirm');
  const syncClear = () => { clearBtn.disabled = !log.querySelector('.msg.user'); };
  new MutationObserver(syncClear).observe(log, { childList: true }); syncClear();
  clearBtn.addEventListener('click', () => { if (clearBtn.disabled) return; bar.classList.remove('hidden'); bar.querySelector('[data-chat-clear-no]').focus(); });
  bar.querySelector('[data-chat-clear-no]').addEventListener('click', () => { bar.classList.add('hidden'); clearBtn.focus(); });
  bar.querySelector('[data-chat-clear-yes]').addEventListener('click', () => {
    ctrl && ctrl.abort(); stopSpeech(); clearSaved(); setMascot(mascot);   // setMascot 会清空 history 和屏幕，并重新打招呼、恢复预设问题
    bar.classList.add('hidden'); input.focus();
  });
  // 知识来源标签：点击后去对应的地点 / 知识点（手机上先收起全屏抽屉）
  log.addEventListener('click', (e) => {
    const c = e.target.closest('.src-chip[data-ent]'); if (!c) return;
    if (matchMedia('(max-width: 720px)').matches) close();
    onSource(c.dataset.ent);
  });
  // 🔊 按钮：点一次朗读，再点停止
  log.addEventListener('click', (e) => {
    const b = e.target.closest('.tts-btn'); if (!b) return;
    const playing = b.classList.contains('playing');
    log.querySelectorAll('.tts-btn.playing').forEach(x => x.classList.remove('playing'));
    if (playing) { stopSpeech(); return; }
    b.classList.add('playing');
    speak(b.closest('.msg').dataset.say || '', { onend: () => b.classList.remove('playing') });
  });

  // ---------- 对话历史持久化：只保存和小星的最近 10 条问答（吉祥物对话不保存） ----------
  const SAVE_KEY = 'xingtu-chat-v1', SAVE_MAX = 10;
  const loadSaved = () => { try { const a = JSON.parse(localStorage.getItem(SAVE_KEY) || '[]'); return Array.isArray(a) ? a.filter(x => x && typeof x.q === 'string' && typeof x.body === 'string') : []; } catch { return []; } };
  const saveTurn = (t) => { try { localStorage.setItem(SAVE_KEY, JSON.stringify([...loadSaved(), t].slice(-SAVE_MAX))); } catch { /* 隐私模式等 */ } };
  const clearSaved = () => { try { localStorage.removeItem(SAVE_KEY); } catch {} };
  progress.onChange?.((e) => { if (e && e.type === 'reset') { clearSaved(); history.length = 0; if (!mascot) setMascot(null); } });

  function renderBot(bubble, body, labels, provider) {
    // labels：[{ l, e }]；旧存档里是字符串数组（没有实体编号，显示为不可点击的灰色标签）
    const all = labels.map(x => typeof x === 'string' ? { l: x, e: '' } : x);
    const srcs = all.filter(x => !x.tip), tips = all.filter(x => x.tip);
    const src = (srcs.length ? `<div class="src">📚 知识来源：${srcChips(srcs)}</div>` : '') + (tips.length ? `<div class="src">🧭 去看看：${srcChips(tips)}</div>` : '');
    const mode = provider === 'offline' || provider === 'mock' ? '<div class="src offline-note">（离线模式：直接引用星图资料库）</div>' : '';
    bubble.dataset.say = body;
    bubble.innerHTML = esc(body).replace(/\n/g, '<br>') + src + mode + '<button type="button" class="tts-btn" aria-label="朗读" title="朗读">🔊</button>';
  }
  function restore() {
    const saved = loadSaved(); if (!saved.length) return;
    for (const t of saved) {
      add('user', esc(t.q)); renderBot(add('bot', ''), t.body, t.labels || [], t.provider);
      history.push({ role: 'user', content: t.q }, { role: 'assistant', content: t.body });
    }
  }

  // ---------- 发送 / 停止 / 重试 ----------
  const sendBtn = form.querySelector('button[type=submit]');
  let ctrl = null;
  function setBusy(on) {
    busy = on; sendBtn.textContent = on ? '停止' : '发送'; sendBtn.classList.toggle('btn-danger', on);
    sendBtn.setAttribute('aria-label', on ? '停止回答' : '发送');
    log.setAttribute('aria-busy', on ? 'true' : 'false');   // 流式输出期间不让读屏逐字播报，回答完整后再读一次
  }
  sendBtn.addEventListener('click', (e) => { if (busy) { e.preventDefault(); ctrl && ctrl.abort(); } });
  form.addEventListener('submit', (e) => { if (busy) e.stopImmediatePropagation(); }, true);

  async function send(q) {
    q = (q || '').trim().slice(0, 200);
    if (!q || busy) return;
    input.value = '';
    add('user', esc(q));
    ask(q);
  }
  async function ask(q) {
    setBusy(true); ctrl = new AbortController();
    const bubble = add('bot', '<span class="dots">小星在想<i>.</i><i>.</i><i>.</i></span>');
    let streamed = '';
    try {
      const profile = { ...progress.memory(), type: progress.ageType(), ...(mascot ? { mascot: mascot.city } : {}) };
      const r = await askXiaoxing({
        question: q, history: history.slice(-6), profile, signal: ctrl.signal, offlineOnly: isLocked(),
        onToken: (t) => {
          streamed += t;
          bubble.innerHTML = esc(stripSources(streamed)).replace(/\n/g, '<br>');
          log.scrollTop = log.scrollHeight;
        },
      });
      if (r.reason === 'daily') lockToday(r.scope);
      history.push({ role: 'user', content: q }, { role: 'assistant', content: r.body });
      const labels = r.sources.length ? await sourceLabels(r.sources) : await tipLabel(r.body);
      renderBot(bubble, r.body, labels, r.provider);
      if (!mascot) saveTurn({ q, body: r.body, labels, provider: r.provider });
    } catch (err) {
      if (ctrl.signal.aborted) {
        const part = stripSources(streamed).trim();
        bubble.innerHTML = (part ? esc(part).replace(/\n/g, '<br>') + ' ' : '') + '<span class="src">（已停止）</span>';
      } else {
        bubble.innerHTML = '哎呀，小星刚才走神了。<button type="button" class="qchip retry-btn">🔄 重试</button>';
        bubble.querySelector('.retry-btn').addEventListener('click', () => { bubble.remove(); ask(q); });
      }
    }
    setBusy(false); ctrl = null; log.scrollTop = log.scrollHeight;
  }
  // 从别处（地点卡片）直接向小星提一个问题：打开面板（吉祥物对话会切回小星）并发送
  const ask_ = (q) => { open(null); send(q); };
  return { open, ask: ask_, openMascot: (m) => open(m), close, toggle: () => panel.classList.contains('hidden') ? open(null) : close() };
}
