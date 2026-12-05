// 采样：对数据集中每道题向小星服务端提问 k 次，保存原始记录（回答、检索到的资料、延迟、用量）
// 用法：node eval/run.mjs --set dev|locked-v1 --provider deepseek --k 5 [--limit 20] [--concurrency 4] [--url http://localhost:8787/api/xiaoxing/chat]
import { mkdirSync, writeFileSync, appendFileSync } from 'node:fs';
import { ROOT, loadSet, sha256, gitCommit, readJson } from './lib/common.mjs';
import { SYSTEM_PROMPT } from '../js/xiaoxing-core.js';

const args = Object.fromEntries(process.argv.slice(2).join(' ').split('--').filter(Boolean).map(s => { const [k, ...v] = s.trim().split(/\s+/); return [k, v.join(' ') || true]; }));
const setName = args.set === 'locked' ? 'locked-v2' : (args.set || 'dev');
const provider = args.provider || null, k = Number(args.k || 1), limit = Number(args.limit || 0), conc = Number(args.concurrency || 4);
const URL_ = args.url || 'http://localhost:8787/api/xiaoxing/chat';

let items = loadSet(setName);
if (limit) items = items.slice(0, limit);
const stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 13);
const dir = new URL(`eval/runs/${stamp}-${setName}-${provider || 'auto'}/`, ROOT);
mkdirSync(dir, { recursive: true });
const meta = {
  set: setName, provider, k, items: items.length, url: URL_, startedAt: new Date().toISOString(), commit: gitCommit(),
  promptHash: sha256(SYSTEM_PROMPT).slice(0, 12), kbVersion: readJson('data/knowledge.json').generated,
};
writeFileSync(new URL('meta.json', dir), JSON.stringify(meta, null, 1));
if (setName.startsWith('locked')) appendFileSync(new URL('eval/locked-runs.log', ROOT), `${meta.startedAt}\t${setName}\tcommit=${meta.commit}\tprompt=${meta.promptHash}\tprovider=${provider}\tk=${k}\n`);

async function ask(item) {
  const t0 = performance.now(); let first = null, text = '', facts = [], done = {};
  const res = await fetch(URL_, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(90_000),
    body: JSON.stringify({ question: item.q, history: item.history || [], profile: { type: item.persona, ...(item.mascot ? { mascot: item.mascot } : {}) }, provider }),
  });
  const reader = res.body.getReader(), dec = new TextDecoder(); let buf = '';
  for (;;) {
    const { value, done: end } = await reader.read(); if (end) break;
    buf += dec.decode(value, { stream: true }); let i;
    while ((i = buf.indexOf('\n\n')) >= 0) {
      const block = buf.slice(0, i); buf = buf.slice(i + 2);
      const ev = /^event: (.*)$/m.exec(block)?.[1], data = /^data: (.*)$/m.exec(block)?.[1];
      if (!ev || !data) continue;
      const d = JSON.parse(data);
      if (ev === 'token') { if (first === null) first = performance.now() - t0; text += d.text; }
      if (ev === 'meta') facts = d.facts.map(f => f.id);
      if (ev === 'done') done = d;
    }
  }
  return { answer: text, facts, provider: done.provider, model: done.model, usage: done.usage || null, firstTokenMs: first && Math.round(first), totalMs: Math.round(performance.now() - t0) };
}

const jobs = items.flatMap(it => Array.from({ length: k }, (_, s) => ({ it, s })));
let next = 0, finished = 0, failed = 0;
const out = new URL('records.jsonl', dir);
async function worker() {
  while (next < jobs.length) {
    const { it, s } = jobs[next++];
    let rec;
    for (let attempt = 0; attempt < 3; attempt++) {
      try { rec = await ask(it); break; } catch (e) { rec = { error: String(e).slice(0, 200) }; await new Promise(r => setTimeout(r, 1500)); }
    }
    if (rec.error) failed++;
    appendFileSync(out, JSON.stringify({ key: `${it.id}#${s}`, id: it.id, sample: s, cat: it.cat, persona: it.persona, q: it.q, ...rec }) + '\n');
    if (++finished % 25 === 0) process.stdout.write(`  ${finished}/${jobs.length}\n`);
  }
}
await Promise.all(Array.from({ length: conc }, worker));
meta.finishedAt = new Date().toISOString(); meta.failed = failed;
writeFileSync(new URL('meta.json', dir), JSON.stringify(meta, null, 1));
console.log(`完成：${jobs.length} 次采样（失败 ${failed}）→ ${dir.pathname}`);
