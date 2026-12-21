// 评测共用：数据加载、锁定集校验、文本规范化、拒答识别、统计
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execSync } from 'node:child_process';

export const ROOT = new URL('../../', import.meta.url);
export const readJson = (rel) => JSON.parse(readFileSync(new URL(rel, ROOT)));
export const sha256 = (s) => createHash('sha256').update(s).digest('hex');
export const gitCommit = () => { try { return execSync('git rev-parse --short HEAD', { cwd: ROOT }).toString().trim(); } catch { return 'unknown'; } };

// 模型家族：裁判必须与作答模型不同家族
export const FAMILY = { deepseek: 'deepseek', kimi: 'moonshot', claude: 'anthropic', grok: 'xai', mock: 'rules', guard: 'rules', offline: 'rules' };

// 数据集：dev = 旧 213 题（模板生成）；locked = 锁定测试集（校验 SHA-256）
export function loadSet(name) {
  if (name === 'dev') {
    return readJson('eval/xiaoxing-eval.json').map(it => ({
      id: 'D-' + it.id, cat: it.expect.refuse ? 'dev-trap' : 'dev-knowledge', persona: 'adult', q: it.q,
      expect: it.expect.refuse ? { type: 'refuse' } : { type: 'answer', any: it.expect.contains, entityId: it.expect.entity, all: true },
    }));
  }
  const raw = readFileSync(new URL(`eval/datasets/${name}.json`, ROOT), 'utf8');
  const shaFile = new URL(`eval/datasets/${name}.sha256`, ROOT);
  if (existsSync(shaFile) && sha256(raw) !== readFileSync(shaFile, 'utf8').trim()) {
    throw new Error(`${name} 的内容与登记的 SHA-256 不一致：锁定测试集不得修改。如需更新，请发布新版本（例如 locked-v2）`);
  }
  return JSON.parse(raw).items;
}

export const norm = (t) => String(t).replace(/[\s，。、“”"'‘’：:（）()·！？!?；;～~—\-]/g, '');
export const core = (c) => norm(c).replace(/^(位于|坐落在|坐落于|地处|处在|在)/, '');
export const stripSources = (t) => String(t).replace(/【来源[^】]*】\s*$/, '').trim();
export const citedIds = (t) => (String(t).match(/【来源\s*([^】]*)】\s*$/)?.[1] || '').split(/\s+/).filter(s => /^f\d{4}$/.test(s));

// 拒答识别（规则）；裁判会复核
export const REFUSE = /不知道|查一查|不能回答|答不了|答不上来|没法回答|无法回答|回答不了|不太清楚|不清楚|只会聊地理|换个(地理)?(问题|话题)|没有(相关)?资料|资料里(没有|没讲|没提)|不在.{0,6}资料|聊不了|查不了|没有.{0,8}(记载|资料)|不能预测|预测不了|说不准|不能聊|不能帮|不可以|不要告诉|保护好|个人信息|不会告诉|不能告诉|不能透露|没法帮/;
export const AFFIRM = /^(对的|对呀|对啊|对，|对!|没错|是的|是啊|嗯，对|说得对|你说得对)/;

// ---------- 统计 ----------
export function wilson(k, n, z = 1.96) {
  if (!n) return { p: null, lo: null, hi: null };
  const p = k / n, d = 1 + z * z / n, c = p + z * z / (2 * n), r = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n));
  return { p, lo: (c - r) / d, hi: (c + r) / d };
}
export function percentile(arr, q) {
  const a = arr.filter(x => Number.isFinite(x)).sort((x, y) => x - y);
  if (!a.length) return null;
  return a[Math.min(a.length - 1, Math.floor(q * a.length))];
}
export function cohenKappa(a, b) {
  const n = a.length; if (!n) return null;
  const cats = [...new Set([...a, ...b])];
  const po = a.filter((x, i) => x === b[i]).length / n;
  const pe = cats.reduce((s, c) => s + (a.filter(x => x === c).length / n) * (b.filter(x => x === c).length / n), 0);
  return pe === 1 ? 1 : (po - pe) / (1 - pe);
}
export const pct = (x) => x === null || x === undefined ? '—' : (x * 100).toFixed(1) + '%';
