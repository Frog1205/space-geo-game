// 离线小星改动前后对比：同一批问句分别问旧版和新版，逐条列出变化。不联网。
// 用法：node tools/diff-offline.mjs [旧版本=origin/dev] [新版本=工作区] [--type=kid|adult] [--limit=N] [--dump=文件]
//   --dump  把新版对每个问句的回答写到文件（不对比也能拿来逐条检查答错对象的问题）
// 改 js/xiaoxing-core.js、js/knowledge.js 或知识库前后必跑，变化要逐条看。
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const opt = name => args.find(a => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const [oldRef = 'origin/dev', newRef] = args.filter(a => !a.startsWith('--'));
const type = opt('type') || 'kid';
const limit = Number(opt('limit')) || Infinity;

// 每个非虚构主题套这些问法
const FORMS = ['介绍一下X', 'X在哪里', 'X在哪个大洲', 'X有多大', 'X有多高', 'X有多长', 'X有多深', 'X有多远', 'X是怎么形成的', '为什么会有X',
  'X是什么', 'X有什么特点', 'X的人口有多少', 'X最高的地方在哪', 'X最深的地方有多深', 'X最高的山是哪座', 'X最长的河是哪条', 'X最大的湖是哪个'];
// 不点名主题的常见问句
const REGIONS = ['', '世界上', '中国', '日本', '亚洲', '非洲', '太平洋'];
const SUPS = ['最高的山', '最长的河', '最大的湖', '最深的湖', '最深的海沟', '最大的沙漠', '最大的岛', '最大的高原', '最大的瀑布', '最大的平原',
  '最大的雨林', '最冷的地方', '最热的地方', '最干的地方', '最大的海洋', '最小的大洋', '最大的大洲', '最小的大洲', '最大的洲', '最大的盆地', '最大的冰川', '最高的高原', '最大的峡谷', '最深的海', '人口最少的大洲', '海拔最高的首都', '最大的行星', '人口最多的城市'];
const COMMON = ['太阳系有多大', '宇宙有多大', '海啸有多大', '中国的首都是哪里', '木星有多少颗卫星', '天空为什么是蓝色的', '海水为什么是咸的',
  '为什么会有四季', '为什么会有白天和黑夜', '月亮为什么会变形状', '地球有几个大洲', '地球有几个大洋', '太阳系有几颗行星', '地球到月球有多远',
  '第一个登上月球的人是谁', '离太阳最近的行星是哪个', '恐龙为什么灭绝了', '地球比火星大吗', '木星比土星大吗', '最大的海洋动物是什么',
  '谁的海拔最高', '英国首都', '英国的首都是哪里', '悉尼是不是澳大利亚的首都', '长江从哪里来', '长江流到哪里', '太阳有多热', '太阳黑子有多热', '地震云是怎么形成的', '月食是怎么形成的', '日食是怎么形成的', '亚马逊雨林有多大', '最近的恒星是哪个'];

const readJSON = p => JSON.parse(readFileSync(join(ROOT, p), 'utf8'));
function questions() {
  const list = new Map();   // 问句（带历史时连历史一起）→ {q, history}
  const add = (q, history = []) => list.set(history.map(h => h.content).join('|') + '>' + q, { q, history });
  const names = new Set(readJSON('data/knowledge.json').facts.filter(f => !['fiction', 'expert-flagged'].includes(f.status)).map(f => f.name));
  for (const name of names) for (const form of FORMS) add(form.replace('X', name));
  for (const r of REGIONS) for (const s of SUPS) for (const end of ['是哪个', '在哪里', '']) add(`${r}${s}${end}`);
  for (const q of COMMON) add(q);
  // 开发集问句（锁定集不读）
  for (const x of readJSON('eval/xiaoxing-eval.json')) add(x.q);
  for (const file of readdirSync(join(ROOT, 'eval/datasets')).filter(f => /^dev-.*\.json$/.test(f)).sort()) {
    for (const x of readJSON(join('eval/datasets', file)).items || []) if (x.q) add(x.q, x.history || []);
  }
  return { list: [...list.values()], topics: names.size };
}

// 载入某个版本的离线作答；ref 为空表示当前工作区
async function load(ref, tmp) {
  let dir = ROOT;
  if (ref) {
    dir = mkdtempSync(join(tmp, 'v-'));
    const tar = execFileSync('git', ['-C', ROOT, 'archive', ref, 'js', 'data/knowledge.json'], { maxBuffer: 256 * 1024 * 1024 });
    execFileSync('tar', ['-x', '-C', dir], { input: tar });
    writeFileSync(join(dir, 'package.json'), '{"type":"module"}');
  }
  const url = p => pathToFileURL(join(dir, p)).href;
  const { KnowledgeBase } = await import(url('js/knowledge.js'));
  const core = await import(url('js/xiaoxing-core.js'));
  const kb = new KnowledgeBase(JSON.parse(readFileSync(join(dir, 'data/knowledge.json'), 'utf8')).facts);
  // 与 js/xiaoxing-client.js 的离线流程一致
  return ({ q, history }) => {
    const check = core.checkInput(q);
    if (!check.ok) return core.splitSources(check.reply).body;
    const query = core.searchQuery(q, core.cleanHistory(history), kb);
    return core.splitSources(core.mockAnswer(q, kb.search(query, 6), { type })).body;
  };
}

const tmp = mkdtempSync(join(tmpdir(), 'diff-offline-'));
try {
  const started = Date.now();
  const { list, topics } = questions();
  const before = await load(oldRef, tmp), after = await load(newRef, tmp);
  const DUNNO = /这个我还不知道/;
  const groups = { '答得出→不知道': [], '不知道→答得出': [], '答案变了': [] };
  const dump = [];
  for (const item of list) {
    const a = before(item), b = after(item);
    const label = (item.history.length ? `（接「${item.history.filter(h => h.role === 'user').at(-1)?.content}」）` : '') + item.q;
    dump.push(`${label}\t${b.replace(/\n/g, ' ')}`);
    if (a === b) continue;
    const da = DUNNO.test(a), db = DUNNO.test(b);
    if (da && db) continue;   // 都是不知道，只是推荐的地点不同
    groups[da ? '不知道→答得出' : db ? '答得出→不知道' : '答案变了'].push(`${label}\n    旧：${a}\n    新：${b}`);
  }
  console.log(`对比 ${oldRef} → ${newRef || '工作区'}（${type} 档）：${topics} 个主题，${list.length} 个问句，用时 ${((Date.now() - started) / 1000).toFixed(1)} 秒`);
  console.log(Object.entries(groups).map(([k, v]) => `${k} ${v.length}`).join(' · '));
  for (const [k, v] of Object.entries(groups)) {
    if (!v.length) continue;
    console.log(`\n== ${k}（${v.length}）==\n` + v.slice(0, limit).join('\n'));
    if (v.length > limit) console.log(`……其余 ${v.length - limit} 条未显示（去掉 --limit 查看）`);
  }
  if (opt('dump')) writeFileSync(opt('dump'), dump.join('\n') + '\n');
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
