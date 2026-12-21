// 启动器：先检测 WebGL，再加载主程序；失败时显示友好的兜底页（仍可使用小星问答）
const $ = (s) => document.querySelector(s);

function webglOk() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch { return false; }
}

let chatApi = null;
async function showFallback(kind, detail) {
  const el = $('#fallback');
  $('#title')?.classList.add('hidden');
  $('#fb-title').textContent = kind === 'webgl' ? '这个浏览器还不能飞向宇宙' : '星星暂时连不上啦';
  $('#fb-msg').textContent = kind === 'webgl'
    ? '星图旅人需要 3D 功能（WebGL）。请换用最新版的 Chrome、Edge、Safari，或在设置里打开"硬件加速"。'
    : '有些资源没有加载成功，可能是网络不稳定。检查一下网络，再试一次吧。';
  $('#fb-hint').textContent = detail ? `（技术信息：${String(detail).slice(0, 80)}）` : '';
  el.classList.remove('hidden');
  $('#fb-retry').onclick = () => location.reload();
  $('#fb-chat').onclick = async () => {
    try {
      if (!chatApi) {
        const [{ initChat }, { progress }] = await Promise.all([import('./xiaoxing-chat.js'), import('./progress.js')]);
        chatApi = initChat({ progress });
      }
      chatApi.open(null);
    } catch (e) { $('#fb-hint').textContent = '小星也暂时连不上，请稍后重试。'; }
  };
  $('#fb-retry').focus();
}

window.__bootFallback = showFallback;
if (!webglOk()) {
  showFallback('webgl');
} else {
  import('./main.js').catch((e) => { console.warn('主程序加载失败', e); showFallback('load', e && e.message); });
}

// 离线缓存：仅在 http(s) 下注册；失败不影响游戏
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
