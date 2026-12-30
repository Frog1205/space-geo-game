// check:fast / check:all 共用：没有 8000 服务时自动起一个（只关自己起的），并行运行检查脚本，按列表顺序汇总
import { spawn } from 'node:child_process';
import { availableParallelism } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const lib = path.dirname(fileURLToPath(import.meta.url)), tools = path.dirname(lib), root = path.dirname(tools);
const PORT = 8000;
// 测帧率 / 内存 / 耗时的脚本，并行时数字会失真，放到最后单独跑
export const SERIAL = new Set(['check-memory', 'check-perf', 'check-leak', 'check-slow-start']);
export const defaultJobs = () => Math.max(1, Math.floor(availableParallelism() / 2));
export function parseJobs(argv) {
  const v = argv.find(a => a.startsWith('--jobs='))?.slice(7);
  if (v === undefined) return defaultJobs();
  const n = Number(v);
  if (!Number.isInteger(n) || n < 1) { console.error(`--jobs 要求正整数，收到"${v}"`); process.exit(2); }
  return n;
}
async function probe() {
  try { const r = await fetch(`http://localhost:${PORT}/index.html`, { signal: AbortSignal.timeout(3000) }); return (await r.text()).includes('星图旅人') ? 'ours' : 'other'; } catch { return 'none'; }
}
const children = new Set();
// 每个子进程单独成组，结束时连同它起的浏览器一起关掉
const killTree = c => { try { process.kill(-c.pid, 'SIGKILL'); } catch { c.kill('SIGKILL'); } };
const track = c => { children.add(c); c.on('exit', () => children.delete(c)); return c; };
process.on('exit', () => children.forEach(killTree));
for (const [sig, code] of [['SIGINT', 130], ['SIGTERM', 143], ['SIGHUP', 129]]) process.on(sig, () => process.exit(code));
export async function ensureServer() {
  const state = await probe();
  if (state === 'ours') return;
  if (state === 'other') { console.error(`端口 ${PORT} 被别的服务占用（首页不是本项目），请先关掉它`); process.exit(2); }
  const srv = track(spawn(process.execPath, [path.join(lib, 'serve-static.mjs'), String(PORT)], { stdio: 'ignore', detached: process.platform !== 'win32' }));
  for (let i = 0; i < 50 && srv.exitCode === null; i++) {
    if (await probe() === 'ours') { console.log(`已自动启动静态服务器（端口 ${PORT}），结束时关闭`); return; }
    await new Promise(r => setTimeout(r, 100));
  }
  console.error('静态服务器启动失败'); process.exit(2);
}
function once(name, timeout) {
  return new Promise(resolve => {
    const c = track(spawn(process.execPath, [path.join(tools, `${name}.mjs`)], { cwd: root, detached: process.platform !== 'win32' }));
    let out = '';
    const add = d => { out = (out + d).slice(-4000); };
    c.stdout.on('data', add); c.stderr.on('data', add);
    const timer = setTimeout(() => killTree(c), timeout);
    c.on('close', code => { clearTimeout(timer); resolve({ ok: code === 0, out }); });
  });
}
// 返回与 names 同序的结果；失败自动重试 1 次。onResult 按完成顺序回调（进度），汇总请用返回值
export async function runChecks(names, { jobs = defaultJobs(), timeout = 300000, onResult = () => {} } = {}) {
  await ensureServer();
  const results = new Array(names.length);
  const run = async i => {
    const t0 = Date.now(); let r, tries = 0;
    do { r = await once(names[i], timeout); tries++; } while (!r.ok && tries < 2);
    results[i] = { name: names[i], ok: r.ok, tries, sec: Math.round((Date.now() - t0) / 1000), tail: r.ok ? '' : r.out.trim().split('\n').slice(-4).join('\n') };
    onResult(results[i]);
  };
  const queue = names.map((n, i) => i).filter(i => !SERIAL.has(names[i]));
  await Promise.all(Array.from({ length: jobs }, async () => { while (queue.length) await run(queue.shift()); }));
  for (let i = 0; i < names.length; i++) if (SERIAL.has(names[i])) await run(i);
  return results;
}
