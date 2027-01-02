// 小星服务端：托管游戏静态文件 + 提供 /api/xiaoxing 接口（API Key 只保存在服务端）
// 启动：cd server && npm install && node index.mjs   （默认端口 8787，可用 PORT 修改）
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { KnowledgeBase } from '../js/knowledge.js';
import { SYSTEM_PROMPT, checkInput, buildUserContent, cleanHistory, mockAnswer, searchQuery } from '../js/xiaoxing-core.js';
import { createDailyLimiter, capHistory, clientIp } from './limits.mjs';
import { PROVIDERS, providerChain, providerStatus } from './providers.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(here, '..');
const PORT = Number(process.env.PORT || 8787);
// 吉祥物人设：只接受城市 id，人设文字一律取自服务端文件（不接受客户端传来的人设内容，防注入）
const MASCOTS = new Map((JSON.parse(await readFile(path.join(ROOT, 'data/mascots.json'), 'utf8').catch(() => '{"mascots":[]}')).mascots || []).map(m => [m.city, m]));
const kb = new KnowledgeBase(JSON.parse(await readFile(path.join(ROOT, 'data/knowledge.json'), 'utf8')).facts);

// 简单的按 IP 限流：每 10 分钟最多 RATE_LIMIT 次提问
const RATE_LIMIT = Number(process.env.RATE_LIMIT || 30);
const hitsByIp = new Map();
function allow(ip) {
  const now = Date.now(), list = (hitsByIp.get(ip) || []).filter(t => now - t < 600_000);
  if (list.length >= RATE_LIMIT) return false;
  list.push(now); hitsByIp.set(ip, list);
  return true;
}

const daily = createDailyLimiter();

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml' };
const PUBLIC_DIRS = ['index.html', 'css/', 'js/', 'lib/', 'data/', 'assets/'];

async function serveStatic(req, res) {
  let raw;
  try { raw = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { res.writeHead(400).end('Bad request'); return; }
  const file = path.resolve(ROOT, raw.replace(/^\/+/, '') || 'index.html');
  // 必须用解析后的真实路径判断（防止 /js/..%2Fserver%2F.env 之类的路径穿越），并拒绝任何以点开头的文件或目录
  const rel = path.relative(ROOT, file).split(path.sep).join('/');
  const allowed = !rel.startsWith('..') && !path.isAbsolute(rel) && !rel.split('/').some(seg => seg.startsWith('.'))
    && PUBLIC_DIRS.some(p => rel === p || (p.endsWith('/') && rel.startsWith(p)));
  if (!allowed) { res.writeHead(404).end('Not found'); return; }
  try {
    const body = await readFile(file);
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' }).end(body);
  } catch { res.writeHead(404).end('Not found'); }
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let size = 0, data = '', tooLarge = false;
    // 超限时不销毁连接（否则客户端只看到连接重置），丢弃剩余数据并返回 400
    req.on('data', c => { size += c.length; if (size > 32_000) { if (!tooLarge) { tooLarge = true; data = ''; reject(new Error('too large')); } } else if (!tooLarge) data += c; });
    req.on('end', () => { if (tooLarge) return; try { resolve(JSON.parse(data || '{}')); } catch (e) { reject(e); } });
  });
}

async function chat(req, res) {
  let body;
  try { body = await readJson(req); } catch { res.writeHead(400).end('bad request'); return; }
  res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
  const send = (event, data) => res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  const ip = clientIp(req); // 分钟限流与每日上限共用同一个 IP 解析
  if (!body || typeof body !== 'object' || Array.isArray(body)) body = {};
  const question = String(body.question || '').trim();
  const list = (v, n) => (Array.isArray(v) ? v : []).map(String).map(x => x.slice(0, 40)).slice(-n);
  const profile = { type: ['kid', 'adult', 'senior'].includes(body?.profile?.type) ? body.profile.type : 'adult', found: list(body?.profile?.found, 12), weak: list(body?.profile?.weak, 6) };
  const mid = body?.profile?.mascot;
  if (typeof mid === 'string' && /^city-\d{1,3}$/.test(mid) && MASCOTS.has(mid)) profile.mascot = MASCOTS.get(mid);

  const finish = (text, provider, extra = {}) => { send('token', { text }); send('done', { provider, ...extra }); res.end(); };
  if (!allow(ip)) return finish('小星有点累啦，休息几分钟再来问我吧！\n【来源 无】', 'limit');
  const check = checkInput(question);
  if (!check.ok) return finish(`${check.reply}\n【来源 无】`, 'guard');

  const quota = daily.take(ip);
  if (quota !== 'ok') return finish(quota === 'ip' ? '今天问太多啦，小星要休息了，明天再来找我玩吧！\n【来源 无】' : '今天来找小星的小伙伴太多啦，小星累坏了，明天再来吧！\n【来源 无】', 'limit', { reason: 'daily', scope: quota === 'ip' ? 'ip' : 'total' });

  const history = capHistory(cleanHistory(Array.isArray(body.history) ? body.history : []));
  const result = kb.search(searchQuery(question, history, kb), 6);
  send('meta', { facts: result.hits.map(h => ({ id: h.f.id, name: h.f.name, entity: h.f.entity, status: h.f.status })) });
  const messages = [...history, { role: 'user', content: buildUserContent(question, result.hits, profile) }];

  const abort = new AbortController();
  res.on('close', () => abort.abort());
  for (const id of providerChain(body.provider)) {
    let started = false, usage = null;
    try {
      for await (const chunk of PROVIDERS[id].stream(SYSTEM_PROMPT, messages, abort.signal)) {
        if (typeof chunk === 'object') { usage = chunk.usage; continue; }
        started = true;
        send('token', { text: chunk });
      }
      send('done', { provider: id, model: PROVIDERS[id].model(), usage });
      return res.end();
    } catch (err) {
      console.error(`[xiaoxing] ${id} 失败：${err?.status || ''} ${err?.message?.slice(0, 160)}`);
      if (abort.signal.aborted) return res.end();
      if (started) { send('token', { text: '\n（网络有点不稳定，回答被打断了，请再问一次）' }); send('done', { provider: id, partial: true }); return res.end(); }
      // 还没输出任何内容：自动切换到下一个供应商
    }
  }
  finish(mockAnswer(question, result, profile), 'mock');
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  try {
    if (url.pathname === '/api/health' && req.method === 'GET') {
      // 只列出已配置的供应商 id，不返回 Key 或模型细节
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }).end(JSON.stringify({ ok: true, providers: providerChain() }));
    } else if (url.pathname === '/api/xiaoxing/providers' && req.method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' }).end(JSON.stringify({ providers: providerStatus(), chain: providerChain() }));
    } else if (url.pathname === '/api/xiaoxing/chat' && req.method === 'POST') {
      await chat(req, res);
    } else if (req.method === 'GET') {
      await serveStatic(req, res);
    } else res.writeHead(405).end();
  } catch (e) {
    console.error(e);
    if (!res.headersSent) res.writeHead(500).end('server error'); else res.end();
  }
}).listen(PORT, () => {
  const chain = providerChain();
  console.log(`星图旅人服务已启动：http://localhost:${PORT}`);
  console.log(`小星供应商顺序：${chain.length ? chain.join(' → ') + ' → 模拟' : '未配置任何 API Key，使用模拟模式'}`);
});
