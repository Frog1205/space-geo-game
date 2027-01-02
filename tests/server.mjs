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
const raw = (port, method, p, body, extra = {}) => new Promise((resolve, reject) => {
  const req = http.request({ host: '127.0.0.1', port, method, path: p, headers: { ...(body != null ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) } : {}), ...extra } }, res => {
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

const ask = (port, obj, extra) => raw(port, 'POST', '/api/xiaoxing/chat', typeof obj === 'string' ? obj : JSON.stringify(obj), extra);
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

// ④ /api/health 与 TRUST_PROXY：未设置时忽略 X-Forwarded-For；设置后按最右侧（可信代理追加的）IP 计数（分钟限流与每日上限共用）
s = await start({ RATE_LIMIT: '2', DAILY_LIMIT_PER_IP: '3' });
try {
  const h = await raw(s.port, 'GET', '/api/health');
  const hj = JSON.parse(h.body);
  ok(h.status === 200 && hj.ok === true && Array.isArray(hj.providers), '/api/health 应返回 {ok:true, providers:[]}');
  const spoof = [];
  for (let i = 0; i < 3; i++) spoof.push(await ask(s.port, { question: '月球有多大？' }, { 'X-Forwarded-For': `9.9.9.${i}` }));
  ok(/"provider":"limit"/.test(spoof[2].body), '未设置 TRUST_PROXY 时伪造 X-Forwarded-For 不能绕过限流');
} finally { await s.stop(); }
s = await start({ RATE_LIMIT: '2', DAILY_LIMIT_PER_IP: '3', TRUST_PROXY: '1', DEEPSEEK_API_KEY: 'sk-secret-xyz', DEEPSEEK_BASE_URL: 'http://127.0.0.1:1' });
try {
  const h = await raw(s.port, 'GET', '/api/health');
  ok(h.status === 200 && h.body.includes('deepseek') && !h.body.includes('sk-secret-xyz'), '/api/health 列出已配置供应商且不泄露 Key');
  const a = [];
  // 客户端伪造的左侧值每次不同、代理追加的右侧真实 IP 相同 → 仍应被限流
  for (let i = 0; i < 3; i++) a.push(await ask(s.port, { question: '月球有多大？' }, { 'X-Forwarded-For': `6.6.6.${i}, 1.1.1.1` }));
  ok(/"provider":"limit"/.test(a[2].body), 'TRUST_PROXY=1：伪造左侧 X-Forwarded-For 不能绕过限流（按最右侧真实 IP 计数）');
  const b = await ask(s.port, { question: '月球有多大？' }, { 'X-Forwarded-For': '2.2.2.2' });
  ok(!/"provider":"limit"/.test(b.body), 'TRUST_PROXY=1：不同 IP 各自计数');
} finally { await s.stop(); }
s = await start({ RATE_LIMIT: '100', DAILY_LIMIT_PER_IP: '2', TRUST_PROXY: '1' });
try {
  const a = [];
  for (let i = 0; i < 3; i++) a.push(await ask(s.port, { question: '月球有多大？' }, { 'X-Forwarded-For': '3.3.3.3' }));
  ok(/"reason":"daily"/.test(a[2].body), 'TRUST_PROXY=1：每日上限按真实 IP 计数');
  const b = await ask(s.port, { question: '月球有多大？' }, { 'X-Forwarded-For': '4.4.4.4' });
  ok(!/"reason":"daily"/.test(b.body), 'TRUST_PROXY=1：另一个 IP 不受每日上限牵连');
} finally { await s.stop(); }

// ⑤ CLIENT_IP_HEADER：设置后按专用头计数，伪造 X-Forwarded-For 无效；未设置时该头被忽略；值非法时回退
s = await start({ RATE_LIMIT: '2', DAILY_LIMIT_PER_IP: '100', CLIENT_IP_HEADER: 'Fly-Client-IP', TRUST_PROXY: '1' });
try {
  const a = [];
  for (let i = 0; i < 3; i++) a.push(await ask(s.port, { question: '月球有多大？' }, { 'Fly-Client-IP': '7.7.7.7', 'X-Forwarded-For': `8.8.8.${i}` }));
  ok(/"provider":"limit"/.test(a[2].body), 'CLIENT_IP_HEADER：按专用头计数，伪造 X-Forwarded-For 无效');
  const b = await ask(s.port, { question: '月球有多大？' }, { 'Fly-Client-IP': '7.7.7.8' });
  ok(!/"provider":"limit"/.test(b.body), 'CLIENT_IP_HEADER：不同专用头 IP 各自计数');
  const c = [];
  for (let i = 0; i < 3; i++) c.push(await ask(s.port, { question: '月球有多大？' }, { 'Fly-Client-IP': `bad value ${i}!`, 'X-Forwarded-For': '5.5.5.5' }));
  ok(/"provider":"limit"/.test(c[2].body), 'CLIENT_IP_HEADER：值含非法字符时回退到 X-Forwarded-For 最右侧');
} finally { await s.stop(); }
s = await start({ RATE_LIMIT: '2', DAILY_LIMIT_PER_IP: '100' });
try {
  const a = [];
  for (let i = 0; i < 3; i++) a.push(await ask(s.port, { question: '月球有多大？' }, { 'Fly-Client-IP': `9.1.1.${i}` }));
  ok(/"provider":"limit"/.test(a[2].body), '未设置 CLIENT_IP_HEADER 时专用头被忽略（伪造无效）');
} finally { await s.stop(); }

// Q94：离线 / 模拟模式对常见问句（有几颗、流经哪些、有水吗）也要带知识来源作答
s = await start({});
try {
  for (const q of ['月球上有水吗？', '太阳系有几颗行星？', '尼罗河流经哪些地方？']) {
    const r = await ask(s.port, { question: q });
    ok(hasDone(r) && /f\d{4}/.test(r.body) && !/还不知道/.test(r.body), `模拟模式应带来源作答：${q}`);
  }
  const moon = await ask(s.port, { question: '月球上有水吗？' });
  ok(/水冰/.test(moon.body), '"月球上有水吗"应答出南极水冰，而不是月球概况');
  const mars = await ask(s.port, { question: '火星上有水吗？' });
  ok(/冰/.test(mars.body) && !/687/.test(mars.body), '"火星上有水吗"应答出冰盖，不应答成火星的一年');
} finally { await s.stop(); }

console.log(fails ? `服务端回归测试：${fails}/${total} 项失败` : `服务端回归测试：${total} 项全部通过`);
process.exit(fails ? 1 : 0);
