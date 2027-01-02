// T-Docker：没有可选依赖（@anthropic-ai/sdk）时服务端仍能启动。
// 把 server/ 及其依赖复制到临时目录，npm ci --omit=dev --omit=optional，配上 ANTHROPIC_API_KEY 让 Claude "已配置但装不上 SDK"，
// 断言 /api/health 正常、问答（落到模拟模式）正常、node_modules 里确实没有 SDK。
import { spawn, spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import net from 'node:net';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tmp = mkdtempSync(path.join(tmpdir(), 'xingtu-nosdk-'));
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('✗', m); } };
const filter = (src) => !/node_modules|\.env$|\.git(\/|$)/.test(src) && !/[\\/](assets|lib|docs|dist|tests)([\\/]|$)/.test(src.slice(root.length));
for (const d of ['server', 'js', 'data', 'css', 'index.html']) cpSync(path.join(root, d), path.join(tmp, d), { recursive: true, filter });
let child;
try {
  const r = spawnSync('npm', ['ci', '--omit=dev', '--omit=optional'], { cwd: path.join(tmp, 'server'), encoding: 'utf8' });
  ok(r.status === 0, 'npm ci --omit=optional 应成功：' + (r.stderr || '').slice(-200));
  ok(!existsSync(path.join(tmp, 'server/node_modules/@anthropic-ai/sdk')), '不应安装 SDK');
  const port = await new Promise(res => { const s = net.createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });
  const env = { ...process.env, PORT: String(port), ANTHROPIC_API_KEY: 'sk-test', DEEPSEEK_API_KEY: '', MOONSHOT_API_KEY: '', XAI_API_KEY: '', XIAOXING_PROVIDERS: 'claude' };
  child = spawn(process.execPath, ['server/index.mjs'], { cwd: tmp, env, stdio: ['ignore', 'pipe', 'pipe'] });
  await new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('启动超时')), 20000); child.stdout.on('data', d => { if (String(d).includes('已启动')) { clearTimeout(t); res(); } }); child.on('exit', c => { clearTimeout(t); rej(new Error('提前退出 ' + c)); }); });
  const h = await fetch(`http://127.0.0.1:${port}/api/health`);
  ok(h.ok, '/api/health 应正常');
  const c = await fetch(`http://127.0.0.1:${port}/api/xiaoxing/chat`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ question: '珠穆朗玛峰有多高？' }) });
  const body = await c.text();
  ok(c.status === 200 && /event: done/.test(body), `问答应走完（模拟模式），实际 ${c.status}`);
} catch (e) { bad++; console.log('✗', e.message); }
finally { child?.kill(); rmSync(tmp, { recursive: true, force: true }); }
console.log(bad ? `无 SDK 启动检查失败 ${bad} 项` : '无 SDK 启动检查通过（optional 依赖缺失时服务端正常启动与问答）');
process.exit(bad ? 1 : 0);
