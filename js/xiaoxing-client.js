// 小星前端客户端：调用服务端 /api/xiaoxing/chat（流式）。
// 服务端不可用时（例如纯静态托管或 claude.ai 预览页），自动改用本地知识库的离线模式。
import { splitSources } from './xiaoxing-sources.js';

const API = (typeof window !== 'undefined' && window.XIAOXING_API) || 'api/xiaoxing';
let offlineKb = null;
// Q91：本次页面会话内记住"服务端不存在"（404 / 405 / 501，纯静态托管），之后直接离线作答，不再发 POST。
// 网络错误 / 429 / 其他 5xx 不记，仍按原逻辑重试
let serverGone = false;
const GONE = [404, 405, 501];
let kbData = null;

// 知识库 JSON 只下载一次（约 200KB），离线作答和来源显示共用；失败时允许重试
export function loadKnowledge() {
  if (!kbData) kbData = fetch('data/knowledge.json').then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).catch(e => { kbData = null; throw e; });
  return kbData;
}

// 检索和离线作答模块只有离线时才用，按需加载，不占首屏（Q63）
const lazy = load => { let p = null; return () => p || (p = load().catch(e => { p = null; throw e; })); };
const loadKbModule = lazy(() => import('./knowledge.js'));
const loadCore = lazy(() => import('./xiaoxing-core.js'));
// 打开聊天面板时预取：知识库 JSON + 两个模块，玩家打字时下载完（Q21）
export function prefetchOffline() { return Promise.all([loadKnowledge(), loadKbModule(), loadCore()]); }

async function offline(question, profile, history = []) {
  const [data, { KnowledgeBase }, { checkInput, mockAnswer, searchQuery, cleanHistory }] = await prefetchOffline();
  offlineKb ||= new KnowledgeBase(data.facts);
  const check = checkInput(question);
  const note = profile.mascot ? '（吉祥物现在没法上线聊天，由小星来回答～）\n' : '';
  return check.ok ? note + mockAnswer(question, offlineKb.search(searchQuery(question, cleanHistory(history), offlineKb), 6), profile) : `${check.reply}\n【来源 无】`;
}

/**
 * 向小星提问。
 * @param {object} o
 * @param {string} o.question 问题
 * @param {Array<{role:'user'|'assistant', content:string}>} [o.history] 最近的对话
 * @param {{type?:'kid'|'adult'|'senior', found?:string[], weak?:string[]}} [o.profile] 玩家类型与探索记录
 * @param {string} [o.provider] 指定供应商：deepseek | kimi | claude | grok（不指定则按服务端顺序）
 * @param {(text:string)=>void} [o.onToken] 每收到一段文字就回调
 * @param {AbortSignal} [o.signal]
 * @returns {Promise<{text:string, body:string, sources:string[], provider:string}>}
 */
export async function askXiaoxing({ question, history = [], profile = {}, provider, onToken, signal, offlineOnly = false } = {}) {
  let text = '', usedProvider = 'offline', reason = null, scope = null;
  try {
    if (serverGone) throw new Error('server-gone');
    if (offlineOnly) throw new Error('offline-only');   // 今日额度用完：不请求服务端，直接用本地资料库作答
    const res = await fetch(`${API}/chat`, {
      method: 'POST', signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question, history, profile, provider }),
    });
    if (GONE.includes(res.status)) serverGone = true;
    if (!res.ok || !res.body || !(res.headers.get('content-type') || '').includes('event-stream')) throw new Error('no-server');
    usedProvider = 'server'; // 已连上服务端；收到 done 事件后改为实际供应商，避免中途断流被误标为离线
    const reader = res.body.getReader(), decoder = new TextDecoder();
    let buf = '';
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });
      let i;
      while ((i = buf.indexOf('\n\n')) >= 0) {
        const block = buf.slice(0, i); buf = buf.slice(i + 2);
        const event = /^event: (.*)$/m.exec(block)?.[1];
        const data = /^data: (.*)$/m.exec(block)?.[1];
        if (!event || !data) continue;
        const payload = JSON.parse(data);
        if (event === 'token') { text += payload.text; onToken && onToken(payload.text); }
        if (event === 'done') { usedProvider = payload.provider; reason = payload.reason || null; scope = payload.scope || null; }
      }
    }
  } catch (err) {
    if (signal?.aborted) throw err;
    if (!text) { text = await offline(question, profile, history); onToken && onToken(text); usedProvider = 'offline'; }
  }
  return { text, ...splitSources(text), provider: usedProvider, reason, scope };
}

export async function xiaoxingProviders() {
  if (serverGone) return { providers: [], chain: [], offline: true };
  try {
    const res = await fetch(`${API}/providers`);
    if (GONE.includes(res.status)) { serverGone = true; return { providers: [], chain: [], offline: true }; }
    return await res.json();
  } catch { return { providers: [], chain: [], offline: true }; }
}
