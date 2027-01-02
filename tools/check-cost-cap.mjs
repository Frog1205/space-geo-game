// Q55 成本上限检查：不需要 API Key（服务端走 mock）。node tools/check-cost-cap.mjs
import { spawn } from 'node:child_process';
import net from 'node:net';
import { createDailyLimiter, capHistory, MAX_HISTORY_TURNS, MAX_HISTORY_CHARS } from '../server/limits.mjs';

let fail = 0;
const ok = (c, m) => { if (!c) { fail++; console.error('✗', m); } else console.log('✓', m); };

// 1. 单元：次日归零（注入时钟）
let t = Date.UTC(2026, 11, 14, 23, 0);
const lim = createDailyLimiter({ perIp: 3, total: 5, now: () => t });
const r = [1, 2, 3, 4].map(() => lim.take('a'));
ok(r.join() === 'ok,ok,ok,ip', '同 IP 第 4 次被拒');
ok(lim.take('b') === 'ok' && lim.take('b') === 'ok', '另一 IP 仍可用（全站第 4、5 次）');
ok(lim.take('c') === 'total', '全站第 6 次被拒');
t = Date.UTC(2026, 11, 15, 0, 1);
ok(lim.take('a') === 'ok' && lim.take('c') === 'ok', '次日（UTC）归零');

// 2. 历史上限
const h = Array.from({ length: 10 }, (_, i) => ({ role: i % 2 ? 'assistant' : 'user', content: 'x'.repeat(800) }));
const c = capHistory(h);
ok(c.length <= MAX_HISTORY_TURNS && c.reduce((s, m) => s + m.content.length, 0) <= MAX_HISTORY_CHARS && (!c.length || c[0].role === 'user'), '历史条数与总字符受限且以 user 开头');

// 3. 集成：服务端 mock，上限 3 / 5
const port = await new Promise(res => { const s = net.createServer().listen(0, () => { const p = s.address().port; s.close(() => res(p)); }); });
const srv = spawn(process.execPath, ['server/index.mjs'], { env: { ...process.env, PORT: String(port), DAILY_LIMIT_PER_IP: '3', DAILY_LIMIT_TOTAL: '5', RATE_LIMIT: '1000', DEEPSEEK_API_KEY: '', KIMI_API_KEY: '', ANTHROPIC_API_KEY: '', XAI_API_KEY: '' }, stdio: ['ignore', 'pipe', 'inherit'] });
try {
  for (let i = 0; i < 60; i++) { try { await fetch(`http://127.0.0.1:${port}/api/xiaoxing/providers`); break; } catch { await new Promise(r => setTimeout(r, 150)); } }
  const ask = async () => {
    const res = await fetch(`http://127.0.0.1:${port}/api/xiaoxing/chat`, { method: 'POST', body: JSON.stringify({ question: '地球有多大' }) });
    const txt = await res.text();
    return /"provider":"limit"/.test(txt) ? (txt.includes('今天问太多啦') ? 'ip' : txt.includes('小伙伴太多') ? 'total' : 'limit?') : 'ok';
  };
  const a = []; for (let i = 0; i < 4; i++) a.push(await ask());
  ok(a.join() === 'ok,ok,ok,ip', `服务端：同 IP 第 4 次被拒且文案为"明天再来"（${a}）`);
} finally { srv.kill(); }
process.exit(fail ? 1 : 0);
