// 小星前端客户端：调用服务端 /api/xiaoxing/chat（流式）。
// 服务端不可用时（例如纯静态托管或 claude.ai 预览页），自动改用本地知识库的离线模式。
import { KnowledgeBase } from './knowledge.js';
import { checkInput, mockAnswer, splitSources } from './xiaoxing-core.js';

const API = (typeof window !== 'undefined' && window.XIAOXING_API) || 'api/xiaoxing';
let offlineKb = null;

async function offline(question, profile) {
  if (!offlineKb) {
    const data = await (await fetch('data/knowledge.json')).json();
    offlineKb = new KnowledgeBase(data.facts);
  }
  const check = checkInput(question);
  return check.ok ? mockAnswer(question, offlineKb.search(question, 6), profile) : `${check.reply}\n【来源 无】`;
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
export async function askXiaoxing({ question, history = [], profile = {}, provider, onToken, signal } = {}) {
  let text = '', usedProvider = 'offline';
  try {
    const res = await fetch(`${API}/chat`, {
      method: 'POST', signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question, history, profile, provider }),
    });
    if (!res.ok || !res.body || !(res.headers.get('content-type') || '').includes('event-stream')) throw new Error('no-server');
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
        if (event === 'done') usedProvider = payload.provider;
      }
    }
  } catch (err) {
    if (signal?.aborted) throw err;
    if (!text) { text = await offline(question, profile); onToken && onToken(text); usedProvider = 'offline'; }
  }
  return { text, ...splitSources(text), provider: usedProvider };
}

export async function xiaoxingProviders() {
  try { return await (await fetch(`${API}/providers`)).json(); } catch { return { providers: [], chain: [], offline: true }; }
}
