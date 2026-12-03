// 小星聊天面板：PC 为右下角面板，手机为全屏抽屉。只调用 askXiaoxing。
import { askXiaoxing, loadKnowledge } from './xiaoxing-client.js';
import { speak, stop as stopSpeech } from './tts.js';

// 预设问题必须能在知识库中找到答案（见 eval/xiaoxing-eval.json）
const PRESETS = ['珠峰有多高？', '世界上最深的湖是哪个？', '撒哈拉沙漠有多大？', '南极洲有人住吗？', '天空之镜在哪里？', '马里亚纳海沟有多深？'];
const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const stripSources = (t) => t.replace(/【来源[^】]*】?\s*$/, '').replace(/【[^】]*$/, '');

// 来源编号 → "地点 · 主题"，用于展示
let factIndex = null;
async function sourceLabels(ids) {
  if (!ids.length) return [];
  try {
    if (!factIndex) {
      const data = await loadKnowledge();
      factIndex = new Map(data.facts.map(f => [f.id, `${f.name} · ${f.topic}`]));
    }
  } catch { return ids; }
  return [...new Set(ids.map(id => factIndex.get(id) || id))];
}

export function initChat({ progress, onOpen = () => {} }) {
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

  function add(role, html) {
    const d = document.createElement('div');
    d.className = 'msg ' + role; d.innerHTML = html;
    log.appendChild(d); log.scrollTop = log.scrollHeight;
    return d;
  }
  const head = panel.querySelector('.chat-head b');
  function setMascot(m) {
    mascot = m; history.length = 0; log.innerHTML = '';
    head.textContent = m ? `${m.emoji} ${m.name}` : '🤖 小星';
    // 吉祥物模式：预设问题换成这座城市的（都能在知识库里找到答案）
    const qs = m ? [`${m.cityName}在哪个大洲？`, `${m.cityName}的地理位置有什么特点？`, `${m.cityName}大概有多少人？`] : PRESETS;
    presets.innerHTML = qs.map(q => `<button type="button" class="qchip">${esc(q)}</button>`).join('');
    add('bot', m ? `你好呀，我是${esc(m.cityName)}的吉祥物<b>${esc(m.name)}</b>！（游戏里的虚构角色）${esc(m.catchphrase)}想知道${esc(m.cityName)}的什么地理小秘密？` : '你好，我是<b>小星</b>！想知道什么宇宙和地理的秘密？点下面的问题，或者直接问我吧～');
  }
  function open(m = null) {
    panel.classList.remove('hidden'); onOpen();
    if ((m?.city || null) !== (mascot?.city || null) || !log.children.length) setMascot(m);
    // 只在有鼠标的设备上自动聚焦；手机上自动弹出键盘会挡住预设问题
    if (matchMedia('(pointer: fine)').matches) setTimeout(() => input.focus(), 50);
  }
  function close() { panel.classList.add('hidden'); stopSpeech(); }
  // 🔊 按钮：点一次朗读，再点停止
  log.addEventListener('click', (e) => {
    const b = e.target.closest('.tts-btn'); if (!b) return;
    const playing = b.classList.contains('playing');
    log.querySelectorAll('.tts-btn.playing').forEach(x => x.classList.remove('playing'));
    if (playing) { stopSpeech(); return; }
    b.classList.add('playing');
    speak(b.closest('.msg').dataset.say || '', { onend: () => b.classList.remove('playing') });
  });

  async function send(q) {
    q = (q || '').trim().slice(0, 200);
    if (!q || busy) return;
    busy = true; input.value = '';
    add('user', esc(q));
    const bubble = add('bot', '<span class="dots">小星思考中…</span>');
    let streamed = '';
    try {
      const profile = { ...progress.memory(), type: progress.ageType(), ...(mascot ? { mascot: mascot.city } : {}) };
      const r = await askXiaoxing({
        question: q, history: history.slice(-6), profile,
        onToken: (t) => {
          streamed += t;
          bubble.innerHTML = esc(stripSources(streamed)).replace(/\n/g, '<br>');
          log.scrollTop = log.scrollHeight;
        },
      });
      history.push({ role: 'user', content: q }, { role: 'assistant', content: r.body });
      const labels = await sourceLabels(r.sources);
      const src = labels.length ? `<div class="src">📚 知识来源：${labels.map(esc).join('、')}</div>` : '';
      const mode = r.provider === 'offline' || r.provider === 'mock' ? '<div class="src">（离线模式：直接引用星图资料库）</div>' : '';
      bubble.dataset.say = r.body;
      bubble.innerHTML = esc(r.body).replace(/\n/g, '<br>') + src + mode + '<button type="button" class="tts-btn" aria-label="朗读" title="朗读">🔊</button>';
    } catch {
      bubble.textContent = '哎呀，小星刚才走神了，再问一次好吗？';
    }
    busy = false; log.scrollTop = log.scrollHeight;
  }
  return { open, openMascot: (m) => open(m), close, toggle: () => panel.classList.contains('hidden') ? open(null) : close() };
}
