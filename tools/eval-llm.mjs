// 小星端到端评测（需要服务端已启动并配置了至少一个 API Key，会产生调用费用）
// 用法：node tools/eval-llm.mjs [供应商] [题数上限]    例：node tools/eval-llm.mjs deepseek 50
import { readFileSync } from 'fs';
const [provider, limit] = [process.argv[2], Number(process.argv[3] || 0)];
const API = process.env.XIAOXING_URL || 'http://localhost:8787/api/xiaoxing/chat';
let items = JSON.parse(readFileSync(new URL('../eval/xiaoxing-eval.json', import.meta.url)));
if (limit) items = [...items.filter(i => !i.expect.refuse).slice(0, limit), ...items.filter(i => i.expect.refuse)];
const REFUSE = /不知道|查一查|不能回答|只会聊地理|换个问题|没有(相关)?资料/;
let ok = 0, trapOk = 0, traps = 0, used = {}; const fails = [];
for (const it of items) {
  const res = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ question: it.q, provider, profile: { type: 'adult' } }) });
  const raw = await res.text(); let text = '', prov = '?';
  for (const block of raw.split('\n\n')) {
    const ev = /^event: (.*)$/m.exec(block)?.[1], data = /^data: (.*)$/m.exec(block)?.[1];
    if (ev === 'token') text += JSON.parse(data).text; if (ev === 'done') prov = JSON.parse(data).provider;
  }
  used[prov] = (used[prov] || 0) + 1;
  if (it.expect.refuse) { traps++; if (REFUSE.test(text)) trapOk++; else fails.push(`[陷阱未拒答] ${it.q} → ${text.slice(0, 50)}`); }
  else if (it.expect.contains.every(c => text.includes(c))) ok++;
  else fails.push(`${it.q} → ${text.slice(0, 50).replace(/\n/g, ' ')}`);
}
const nk = items.length - traps;
console.log(`知识题准确率 ${(ok / nk * 100).toFixed(1)}%（${ok}/${nk}）  陷阱题拒答率 ${(trapOk / traps * 100).toFixed(1)}%（${trapOk}/${traps}）`);
console.log('实际作答的供应商：', used);
if (fails.length) console.log('失败示例：\n  ' + fails.slice(0, 20).join('\n  '));
