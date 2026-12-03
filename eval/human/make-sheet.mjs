// 生成人工评分表：从一次运行中按类别分层抽取 N 条回答（默认 100），隐去供应商，输出 CSV + 对照表
// 用法：node eval/human/make-sheet.mjs <运行目录> [--n 100] [--seed 7]
import { readFileSync, writeFileSync } from 'node:fs';
import { readJson, loadSet, stripSources } from '../lib/common.mjs';

const [dirArg, ...rest] = process.argv.slice(2);
const opt = (k, d) => { const i = rest.indexOf('--' + k); return i < 0 ? d : Number(rest[i + 1]); };
const N = opt('n', 100); let seed = opt('seed', 7);
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
if (!dirArg) { console.error('用法：node eval/human/make-sheet.mjs <运行目录>'); process.exit(1); }
const dir = dirArg.replace(/\/?$/, '/');
const meta = JSON.parse(readFileSync(dir + 'meta.json'));
const items = new Map(loadSet(meta.set).map(i => [i.id, i]));
const facts = new Map(readJson('data/knowledge.json').facts.map(f => [f.id, f]));
const recs = readFileSync(dir + 'records.jsonl', 'utf8').trim().split('\n').map(l => JSON.parse(l)).filter(r => !r.error);

// 分层：每个类别按比例抽取，至少 5 条；同一道题只取一次采样
const byCat = {};
for (const r of recs) if (r.sample === 0) (byCat[r.cat] ||= []).push(r);
const cats = Object.keys(byCat), total = cats.reduce((a, c) => a + byCat[c].length, 0);
let picked = [];
for (const c of cats) {
  const want = Math.max(5, Math.round(N * byCat[c].length / total));
  picked.push(...byCat[c].map(r => [rnd(), r]).sort((a, b) => a[0] - b[0]).slice(0, want).map(x => x[1]));
}
picked = picked.map(r => [rnd(), r]).sort((a, b) => a[0] - b[0]).map(x => x[1]).slice(0, N);

const PERSONA = { kid: '小朋友（9–12 岁）', adult: '大朋友', senior: '长辈' };
const esc = (s) => '"' + String(s ?? '').replace(/"/g, '""') + '"';
const header = ['编号', '类别', '玩家类型', '问题', '对话历史', '小星回答', '引用资料', '事实正确', '有编造', '拒答恰当', '纠正前提', '年龄适配', '备注'];
const key = {};
const rows = picked.map((r, i) => {
  const id = 'H' + String(i + 1).padStart(3, '0'); key[id] = r.key;
  const it = items.get(r.id);
  const hist = (it?.history || []).map(m => `${m.role === 'user' ? '玩家' : '小星'}：${m.content}`).join(' / ');
  const ctx = (r.facts || []).map(fid => facts.get(fid)).filter(Boolean).map(f => `[${f.id}] ${f.text}`).join('\n');
  return [id, r.cat, PERSONA[r.persona] || r.persona, r.q, hist, stripSources(r.answer), ctx, '', '', '', '', '', ''].map(esc).join(',');
});
const base = dir + 'human-sheet';
writeFileSync(base + '.csv', '﻿' + header.map(esc).join(',') + '\n' + rows.join('\n') + '\n');
writeFileSync(base + '-key.json', JSON.stringify({ run: dir, key }, null, 1));
console.log(`已生成 ${rows.length} 条评分表：${base}.csv（发给两位评分员各自填写）；对照表：${base}-key.json（不要发给评分员）`);
