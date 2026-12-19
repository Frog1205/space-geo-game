// 服务端回归测试：随机端口启动 server/index.mjs（无 API Key，走模拟模式），跨平台
import { spawn } from 'node:child_process';
import net from 'node:net';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let fails = 0, total = 0;
const ok = (c, m) => { total++; if (!c) { fails++; console.log('✗', m); } };

const freePort = () => new Promise(r => { const s = net.createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });

// 用原始 http 请求，避免 fetch 对 URL 的规范化改写路径
const raw = (port, method, p, body) => new Promise((resolve, reject) => {
  const req = http.request({ host: '127.0.0.1', port, method, path: p, headers: body != null ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) } : {} }, res => {
    let data = ''; res.setEncoding('utf8'); res.on('data', c => data += c); res.on('end', () => resolve({ status: res.statusCode, body: data }));
  });
  req.on('error', reject);
  req.setTimeout(15000, () => req.destroy(new Error('timeout')));
  if (body != null) req.write(body);
  req.end();
});

async function start(extraEnv) {
  const port = await freePort();
  const env = { ...process.env, PORT: String(port), DEEPSEEK_API_KEY: '', MOONSHOT_API_KEY: '', ANTHROPIC_API_KEY: '', XAI_API_KEY: '', XIAOXING_PROVIDERS: '', ...extraEnv };
  const child = spawn(process.execPath, ['server/index.mjs'], { cwd: root, env, stdio: ['ignore', 'pipe', 'pipe'] });
  await new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('服务启动超时')), 20000);
    child.stdout.on('data', d => { if (String(d).includes('已启动')) { clearTimeout(t); resolve(); } });
    child.on('exit', c => { clearTimeout(t); reject(new Error('服务提前退出 ' + c)); });
  });
  return { port, stop: () => new Promise(r => { child.removeAllListeners('exit'); child.on('exit', r); child.kill(); }) };
}

const ask = (port, obj) => raw(port, 'POST', '/api/xiaoxing/chat', typeof obj === 'string' ? obj : JSON.stringify(obj));
const hasDone = r => r.status === 200 && /event: done/.test(r.body);

// ① 路径穿越与静态文件
let s = await start({});
try {
  for (const p of ['/js/..%2Fserver%2F.env', '/js/%2e%2e/server/.env', '/.env', '/js/..%252Fserver%252F.env', '/server/index.mjs', '/.git/config'])
    ok((await raw(s.port, 'GET', p)).status === 404, `${p} 应为 404`);
  ok((await raw(s.port, 'GET', '/%E0%A4%A')).status === 400, '/%E0%A4%A 应为 400');
  ok((await raw(s.port, 'GET', '/js/main.js')).status === 200, '/js/main.js 应为 200');
  ok((await raw(s.port, 'GET', '/')).status === 200, '/ 应为 200');
  ok((await raw(s.port, 'PUT', '/js/main.js', '')).status === 405, 'PUT 应为 405');

  // ② 畸形请求体：不崩溃，返回 400 或正常 SSE
  const bad = ['[1]', '"x"', 'null', '{"profile":5,"history":"x"}', '{"profile":{"found":5,"weak":"a"},"question":5}', '{"history":[1,null,{"role":"user"}],"question":"月球"}', '{bad json'];
  for (const b of bad) {
    const r = await ask(s.port, b).catch(e => ({ status: 0, body: String(e) }));
    ok(r.status === 400 || hasDone(r), `畸形请求体 ${b.slice(0, 30)} 应为 400 或 SSE（实际 ${r.status}）`);
  }
  const big = await ask(s.port, JSON.stringify({ question: 'x'.repeat(40000) })).catch(() => ({ status: 0 }));
  ok(big.status === 400, '超过 32KB 应返回 400');
  // 之后服务仍然存活
  const r = await ask(s.port, { question: '月球有多大？', profile: { type: 'kid' } });
  ok(hasDone(r) && /"provider":"mock"/.test(r.body), '模拟模式应正常回答并返回 done（provider=mock）');
  ok((await raw(s.port, 'GET', '/api/xiaoxing/providers')).status === 200, 'providers 接口应为 200');
} finally { await s.stop(); }

// ③ 供应商必然失败（假 Key + 不可连接的地址）时回退到 mock
s = await start({ DEEPSEEK_API_KEY: 'sk-fake', DEEPSEEK_BASE_URL: 'http://127.0.0.1:1', XIAOXING_PROVIDERS: 'deepseek' });
try {
  const r = await ask(s.port, { question: '月球有多大？' });
  ok(hasDone(r), '供应商失败应回退并收到 done');
  ok(/"provider":"mock"/.test(r.body), '回退后 provider 应为 mock');
  const pv = await raw(s.port, 'GET', '/api/xiaoxing/providers');
  ok(!pv.body.includes('sk-fake'), 'providers 接口不得泄露 Key');
} finally { await s.stop(); }

console.log(fails ? `服务端回归测试：${fails}/${total} 项失败` : `服务端回归测试：${total} 项全部通过`);
process.exit(fails ? 1 : 0);
