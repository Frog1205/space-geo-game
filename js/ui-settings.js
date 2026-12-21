// 设置、检查更新、存档导入导出（从 main.js 拆出；通过 ctx 访问主流程）
import { progress } from './progress.js';
import { speak, setEnabled as setTtsEnabled, setRate as setTtsRate, supported as ttsSupported } from './tts.js';
import { refreshMotion } from './motion.js';
import { sanitizeSave, exportSave, summaryText, SAVE_MAX_BYTES } from './save.js';
import { dateKey } from './daily.js';
import { sfx, setSound } from './audio.js';

export function initSettings(ctx) {
  const { $, show, toast, openCard, updateDailyBadge } = ctx;
  function applyContrast() { document.body.classList.toggle('hc', !!progress.setting('contrast')); }
  applyContrast();
  function applyAge() { document.body.classList.toggle('age-senior', progress.ageType() === 'senior'); document.body.classList.toggle('age-kid', progress.ageType() === 'kid'); }
  applyAge();
  const ttsOn = () => { const v = progress.setting('tts'); return v === undefined ? progress.setting('sound') : !!v; };   // 旧存档没有 tts 字段时沿用音效开关
  function renderSettings() {
    document.querySelectorAll('#set-age button').forEach(b => b.classList.toggle('on', b.dataset.v === progress.ageType()));
    document.querySelectorAll('#set-depth button').forEach(b => b.classList.toggle('on', b.dataset.v === progress.setting('depth')));
    document.querySelectorAll('#set-sound button').forEach(b => b.classList.toggle('on', (b.dataset.v === 'on') === progress.setting('sound')));
    document.querySelectorAll('#set-tts button').forEach(b => b.classList.toggle('on', (b.dataset.v === 'on') === ttsOn()));
    document.querySelectorAll('#set-rate button').forEach(b => b.classList.toggle('on', b.dataset.v === (progress.setting('ttsRate') || 'normal')));
    $('#set-rate-test').disabled = !(ttsOn() && ttsSupported());
    document.querySelectorAll('#set-motion button').forEach(b => b.classList.toggle('on', b.dataset.v === (progress.setting('motion') || 'auto')));
    document.querySelectorAll('#set-contrast button').forEach(b => b.classList.toggle('on', (b.dataset.v === 'on') === !!progress.setting('contrast')));
    show($('#set-confirm'), false);
  }
  $('#set-help').addEventListener('click', () => { sfx.click(); showHelpTab('play'); show($('#help')); });
  function showHelpTab(t) {
    document.querySelectorAll('#help-tabs button').forEach(b => { const on = b.dataset.tab === t; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
    $('#help-play').classList.toggle('hidden', t !== 'play'); $('#help-about').classList.toggle('hidden', t !== 'about');
  }
  document.querySelectorAll('#help-tabs button').forEach(b => b.addEventListener('click', () => { sfx.click(); showHelpTab(b.dataset.tab); }));
  $('#btn-settings').addEventListener('click', () => { sfx.click(); renderSettings(); updMsg(''); resetFeedbackBox(); showVersion(); show($('#settings')); });
  $('#set-age').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    progress.setting('age', b.dataset.v);
    progress.setting('depth', b.dataset.v === 'kid' ? 'short' : 'detail');   // 小朋友用简明内容，其余用详细内容
    applyAge(); renderSettings(); sfx.click(); if (ctx.cardItem) openCard(ctx.cardItem);
  });
  $('#set-depth').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { progress.setting('depth', b.dataset.v); renderSettings(); sfx.click(); if (ctx.cardItem) openCard(ctx.cardItem); } });
  $('#set-sound').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { const on = b.dataset.v === 'on'; progress.setting('sound', on); setSound(on); renderSettings(); sfx.click(); } });
  $('#set-rate').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { progress.setting('ttsRate', b.dataset.v); setTtsRate(b.dataset.v); renderSettings(); sfx.click(); } });
  $('#set-rate-test').addEventListener('click', () => { if (!$('#set-rate-test').disabled) speak('你好，我是小星，这就是现在的朗读速度。'); });
  $('#set-contrast').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { progress.setting('contrast', b.dataset.v === 'on'); applyContrast(); renderSettings(); sfx.click(); } });
  $('#set-motion').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { progress.setting('motion', b.dataset.v); refreshMotion(); renderSettings(); sfx.click(); } });
  $('#set-tts').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { const on = b.dataset.v === 'on'; progress.setting('tts', on); setTtsEnabled(on); renderSettings(); sfx.click(); } });
  // ---- 检查更新（PWA）----
  const hasSW = 'serviceWorker' in navigator && location.protocol.startsWith('http');
  const swVersion = (timeout = 1500) => new Promise((resolve) => {   // 向当前接管页面的 SW 询问版本
    const c = navigator.serviceWorker?.controller; if (!c) return resolve('');
    const t = setTimeout(() => { navigator.serviceWorker.removeEventListener('message', on); resolve(''); }, timeout);
    const on = (e) => { if (e.data?.type === 'version') { clearTimeout(t); navigator.serviceWorker.removeEventListener('message', on); resolve(e.data.version); } };
    navigator.serviceWorker.addEventListener('message', on); c.postMessage('version');
  });
  async function showVersion() { const v = hasSW ? await swVersion() : ''; $('#set-ver').textContent = v ? `（${v}）` : (hasSW ? '（未安装离线包）' : ''); }
  if (!hasSW) show($('#set-update-row'), false);
  const updMsg = (t) => { $('#set-update-msg').textContent = t; };
  $('#set-update').addEventListener('click', async () => {
    sfx.click(); updMsg('正在检查…');
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      if (!reg) { updMsg('还没有安装离线包（刷新页面后会自动安装）。'); return; }
      const before = await swVersion();
      await Promise.race([reg.update(), new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 20000))]);   // 弱网 / 卡住时 20 秒放弃
      await new Promise(r => setTimeout(r, 400));
      const pending = reg.installing || reg.waiting;
      const after = await swVersion();
      if (pending || (before && after && before !== after)) {
        updMsg('发现新版本，正在更新…');
        // 新版本 skipWaiting 后会接管页面；等它接管（最多 8 秒）再刷新。只刷新页面，不动存档
        await new Promise(r => { const t = setTimeout(r, 8000); navigator.serviceWorker.addEventListener('controllerchange', () => { clearTimeout(t); r(); }, { once: true }); if (!pending) { clearTimeout(t); r(); } });
        setTimeout(() => location.reload(), 300);
      } else updMsg('已经是最新版本。');
    } catch { updMsg('暂时检查不了更新，请联网后再试。'); }
  });
  // ---- 存档导出 / 导入 ----
  let pendingImport = null;   // 已校验、等待用户二次确认的存档
  const saveMsg = (t) => { $('#set-save-msg').textContent = t; };
  // ---- Q67：复制试玩反馈（不含昵称等个人信息）----
  const SCENE = { title: '标题页', hub: '星际枢纽', earth: '地球', moon: '月球', mars: '火星', galaxy: '银河系' };
  function resetFeedbackBox() { const box = $('#set-fb-text'); box.value = ''; show(box, false); updMsg(''); }   // Q69：每次打开设置面板都复位
  $('#set-feedback').addEventListener('click', async () => {
    sfx.click();
    const q = ctx.getQuality?.() || {};
    const text = [
      `版本：${(await swVersion(800)) || '无离线包'}`,
      `UA：${navigator.userAgent}`,
      `当前场景：${SCENE[ctx.getMode?.()] || ctx.getMode?.() || '未知'}`,
      `设置：年龄档 ${progress.ageType()}，高对比 ${progress.setting('contrast') ? '开' : '关'}，朗读 ${progress.setting('tts') ? '开' : '关'}`,
      `视口：${innerWidth}x${innerHeight} @${devicePixelRatio}x`,
      `画质：像素比 ${q.ratio ?? '?'}，自动降档 ${q.steps ?? 0} 次`,
      `进度：Lv.${progress.level}，已发现 ${progress.foundCount()} 项`,
      `最近错误（${ctx.feedbackErrors.length}）：`, ...ctx.feedbackErrors.map(e => '- ' + e)
    ].join('\n');
    const box = $('#set-fb-text'); box.value = text;
    try { await navigator.clipboard.writeText(text); show(box, false); updMsg('已复制，请粘贴给开发者 ✓'); }
    catch { show(box, true); box.focus(); box.select(); updMsg('请长按 / 全选上面的文字复制'); }
  });
  $('#set-export').addEventListener('click', () => {
    sfx.click();
    try {
      const url = URL.createObjectURL(new Blob([exportSave()], { type: 'application/json' }));
      const a = document.createElement('a'); a.href = url; a.download = `xingtu-save-${dateKey()}.json`;
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 2000);
      saveMsg('存档已导出。请把文件保存在安全的地方，换设备时用"导入存档"恢复。');
    } catch { saveMsg('导出失败了，请换个浏览器再试。'); }
  });
  $('#set-import').addEventListener('click', () => { sfx.click(); $('#set-file').value = ''; $('#set-file').click(); });
  $('#set-file').addEventListener('change', async (e) => {
    const f = e.target.files?.[0]; if (!f) return;
    pendingImport = null; saveMsg('');
    if (f.size > SAVE_MAX_BYTES) { saveMsg('文件太大了（超过 1MB），不像是星图旅人的存档。当前进度没有改动。'); return; }
    let r;
    try { r = sanitizeSave(await f.text()); } catch { r = { ok: false, error: '读不出文件内容。' }; }
    if (!r.ok) { sfx.wrong(); saveMsg(`${r.error}当前进度没有改动。`); return; }
    pendingImport = r.state;
    const cur = progress.state;
    $('#set-confirm-msg').textContent = `将用存档里的内容覆盖当前进度。存档：${summaryText(r.summary)}。当前：${Object.keys(cur.found).length} 个发现、${cur.xp} XP（Lv.${progress.level}）。覆盖后无法恢复，建议先导出当前存档！`;
    $('#set-confirm-ok').textContent = '确认导入';
    show($('#set-confirm')); $('#set-cancel').focus();
  });
  $('#set-reset').addEventListener('click', () => {
    const st = progress.state;
    const n = Object.keys(st.found).length, badges = Object.keys(st.badges).length, crafted = Object.keys(st.crafted || {}).length;
    pendingImport = null; $('#set-confirm-ok').textContent = '确认清空';
    $('#set-confirm-msg').textContent = `将清空：${n} 个发现、${st.xp} XP（Lv.${progress.level}）、${badges} 枚徽章、${crafted} 个炼成、城市任务与连续探索天数。清空后无法恢复！建议先点上面的"导出存档"。`;
    show($('#set-confirm')); $('#set-cancel').focus();
  });
  $('#set-cancel').addEventListener('click', () => { pendingImport = null; show($('#set-confirm'), false); $('#set-reset').focus(); });
  $('#set-confirm-ok').addEventListener('click', () => {
    if (pendingImport) {   // 导入：整体替换后刷新页面，让界面、场景和对话全部用新进度重建
      progress.importState(pendingImport); pendingImport = null;
      try { localStorage.removeItem('xingtu-chat-v1'); } catch {}
      toast('存档已导入，正在刷新…'); show($('#set-confirm'), false);
      setTimeout(() => location.reload(), 700);
      return;
    }
    progress.reset(); setSound(progress.setting('sound')); setTtsEnabled(ttsOn()); setTtsRate(progress.setting('ttsRate')); renderSettings(); applyAge(); applyContrast(); updateDailyBadge(); toast('进度已重置'); });

  return { applyAge, applyContrast, ttsOn, showHelpTab, render: renderSettings };
}
