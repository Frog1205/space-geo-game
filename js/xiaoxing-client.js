// 小星前端客户端：调用服务端 /api/xiaoxing/chat（流式）。
// 服务端不可用时（例如纯静态托管或 claude.ai 预览页），自动改用本地知识库的离线模式。
import { KnowledgeBase } from './knowledge.js';
import { checkInput, mockAnswer, splitSources, searchQuery, cleanHistory } from './xiaoxing-core.js';

const API = (typeof window !== 'undefined' && window.XIAOXING_API) || 'api/xiaoxing';
let offlineKb = null;
let kbData = null;

// 知识库 JSON 只下载一次（约 200KB），离线作答和来源显示共用；失败时允许重试
export function loadKnowledge() {
  if (!kbData) kbData = fetch('data/knowledge.json').then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).catch(e => { kbData = null; throw e; });
  return kbData;
}

async function offline(question, profile, history = []) {
  if (!offlineKb) offlineKb = new KnowledgeBase((await loadKnowledge()).facts);
  const check = checkInput(question);
  const note = profile.mascot ? '（吉祥物现在没法上线聊天，由小星来回答～）\n' : '';
  return check.ok ? note + mockAnswer(question, offlineKb.search(searchQuery(question, cleanHistory(history)), 6), profile) : `${check.reply}\n【来源 无】`;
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
  let text = '', usedProvider = 'offline', reason = null;
  try {
    if (offlineOnly) throw new Error('offline-only');   // 今日额度用完：不请求服务端，直接用本地资料库作答
    const res = await fetch(`${API}/chat`, {
      method: 'POST', signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question, history, profile, provider }),
    });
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
        if (event === 'done') { usedProvider = payload.provider; reason = payload.reason || null; }
      }
    }
  } catch (err) {
    if (signal?.aborted) throw err;
    if (!text) { text = await offline(question, profile, history); onToken && onToken(text); usedProvider = 'offline'; }
  }
  return { text, ...splitSources(text), provider: usedProvider, reason };
}

export async function xiaoxingProviders() {
  try { return await (await fetch(`${API}/providers`)).json(); } catch { return { providers: [], chain: [], offline: true }; }
}
