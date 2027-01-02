// 免浏览器：用临时 reviews 跑一次知识库构建，检查审核状态映射（Q49）
import { writeFileSync, readFileSync, mkdtempSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { execFileSync, spawnSync } from 'child_process';
const dir = mkdtempSync(join(tmpdir(), 'review-'));
const base = JSON.parse(readFileSync('data/knowledge.json', 'utf8')).facts;
const hi = base.filter(f => f.risk === 'high');
const fic = base.find(f => f.status === 'fiction');
const rev = {
  [hi[0].id]: { verdict: 'pass', note: '', reviewer: 't', date: '2026-12-12' },
  [hi[1].id]: { verdict: 'wrong', note: '应为 X', reviewer: 't', date: '2026-12-12' },
  [hi[2].id]: { verdict: 'doubt', note: '资料不一致', reviewer: 't', date: '2026-12-12' },
  [fic.id]: { verdict: 'pass', note: '', reviewer: 't', date: '2026-12-12' },
  f9999: { verdict: 'pass', note: '', reviewer: 't', date: '2026-12-12' },
};
const rf = join(dir, 'reviews.json'), out = join(dir, 'k.json');
writeFileSync(rf, JSON.stringify(rev));
const r = spawnSync('node', ['tools/build-knowledge.mjs'], { env: { ...process.env, REVIEWS_FILE: rf, KNOWLEDGE_OUT: out, REPAIR_OUT: join(dir, 'repair.md') }, encoding: 'utf8' });
let fail = 0;
const ok = (c, m) => { if (!c) { fail++; console.log('✗ ' + m); } };
ok(r.status === 0, '构建失败 ' + r.stderr);
ok(/f9999/.test(r.stderr), '不存在的 id 应报警');
const got = new Map(JSON.parse(readFileSync(out, 'utf8')).facts.map(f => [f.id, f]));
ok(got.get(hi[0].id).status === 'expert-verified', '通过 → expert-verified');
ok(got.get(hi[1].id).status === 'expert-flagged' && got.get(hi[1].id).note === '应为 X', '有误 → expert-flagged 带 note');
ok(got.get(hi[2].id).status === 'expert-flagged' && got.get(hi[2].id).note === '资料不一致', '存疑 → expert-flagged 带 note');
ok(got.get(fic.id).status === 'fiction', '虚构条目不被审核改变');
// 待修清单：城市人口、地貌高度各 1 例的字段定位
{
  const cityPop = base.find(f => f.kind === 'city' && f.topic === '人口');
  const lfStat = base.find(f => f.kind === 'landform' && f.topic === '关键数据');
  const rv2 = { [cityPop.id]: { verdict: 'wrong', note: '人口过时', reviewer: '张三', date: '2026-12-13' }, [lfStat.id]: { verdict: 'doubt', note: '高度有争议', reviewer: '李四', date: '2026-12-13' }, [hi[0].id]: { verdict: 'pass', note: '', reviewer: 't', date: '2026-12-13' } };
  const rf2 = join(dir, 'reviews2.json'), rp2 = join(dir, 'repair2.md');
  writeFileSync(rf2, JSON.stringify(rv2));
  const r2 = spawnSync('node', ['tools/build-knowledge.mjs'], { env: { ...process.env, REVIEWS_FILE: rf2, KNOWLEDGE_OUT: join(dir, 'k2.json'), REPAIR_OUT: rp2 }, encoding: 'utf8' });
  ok(r2.status === 0, '第二次构建失败');
  const md = readFileSync(rp2, 'utf8');
  const rowOf = (id) => md.split('\n').find(l => l.startsWith('| ' + id + ' '));
  ok(/共 2 条/.test(md), '清单应有 2 条');
  ok(rowOf(cityPop.id)?.includes('`data/cities.js`') && rowOf(cityPop.id).includes('| pop |') && rowOf(cityPop.id).includes('人口过时') && rowOf(cityPop.id).includes('张三') && rowOf(cityPop.id).includes('2026-12-13'), '城市人口应定位到 cities.js pop');
  ok(rowOf(lfStat.id)?.includes('`data/landforms.js`') && rowOf(lfStat.id).includes('| stat |') && rowOf(lfStat.id).includes('存疑：高度有争议'), '地貌高度应定位到 landforms.js stat');
  ok(!rowOf(hi[0].id), '通过的条目不应在清单里');
  // 无标记时为"暂无"
  const rp3 = join(dir, 'repair3.md');
  spawnSync('node', ['tools/build-knowledge.mjs'], { env: { ...process.env, REVIEWS_FILE: join(dir, 'none.json'), KNOWLEDGE_OUT: join(dir, 'k3.json'), REPAIR_OUT: rp3 }, encoding: 'utf8' });
  ok(/暂无/.test(readFileSync(rp3, 'utf8')), '无标记时应写"暂无"');
}
// 合并规则与统计口径（Q53）
{
  const { mergeReviews, countReviews } = await import('./review-merge.js');
  const R = (verdict, date, note = '') => ({ verdict, note, reviewer: 't', date });
  const a = { x1: R('pass', '2026-12-01'), x2: R('wrong', '2026-12-05', '甲'), x3: R('pass', '2026-12-01') };
  const b = { x1: R('wrong', '2026-12-03', '乙'), x2: R('pass', '2026-12-02'), x3: R('pass', '2026-12-09'), x4: R('doubt', '2026-12-01') };
  const { merged, conflicts } = mergeReviews(a, b);
  ok(merged.x1.verdict === 'wrong', '合并：较新的导入应覆盖本地');
  ok(merged.x2.verdict === 'wrong', '合并：较新的本地应保留');
  ok(merged.x3.date === '2026-12-09' && !conflicts.includes('x3'), '合并：相同结论不算冲突');
  ok(merged.x4 && conflicts.length === 2 && conflicts.includes('x1') && conflicts.includes('x2'), '合并：新增并标出 2 处冲突');
  ok(mergeReviews(a, a).conflicts.length === 0, '合并：自身合并无冲突');
  const { sanitizeReviews } = await import('./review-merge.js');
  const z = sanitizeReviews({ f0001: 'x', f0002: { verdict: 'pas', date: '2026-12-01' }, f0003: { verdict: 'pass', date: '12/01/2026' }, f0004: R('wrong', '2026-12-01', 'n') });
  ok(z.dropped === 3 && Object.keys(z.clean).join() === 'f0004', '校验：丢弃非对象 / 未知 verdict / 坏日期，保留正常条目');
  ok(sanitizeReviews([1]).dropped === 0 && Object.keys(sanitizeReviews('x').clean).length === 0, '校验：顶层非对象返回空');
  const hf = base.filter(f => f.risk === 'high');
  const c = countReviews(base, { [hf[0].id]: R('pass', 'd'), [hf[1].id]: R('wrong', 'd', 'n'), [hf[2].id]: R('doubt', 'd') });
  ok(c.total === hf.length && c.pass === 1 && c.wrong === 1 && c.doubt === 1 && c.todo === hf.length - 3, '统计：通过 / 有误 / 存疑 / 未审');
}
// 其余字段不变
for (const f of base) {
  const g = got.get(f.id), { status, note, ...a } = g, { status: _s, note: _n, ...b } = f;
  ok(JSON.stringify(a) === JSON.stringify(b), '内容被改动：' + f.id);
  if (fail > 5) break;
}
// 检索：expert-flagged 条目不能被小星引用
const { KnowledgeBase } = await import('../js/knowledge.js');
const kb = new KnowledgeBase([...got.values()]);
ok(!kb.facts.some(f => f.status === 'expert-flagged'), 'expert-flagged 条目不应进入检索');
ok(kb.facts.some(f => f.id === hi[0].id), 'expert-verified 条目应保留在检索中');
const flagged = got.get(hi[1].id);
ok(!kb.search(flagged.name + flagged.topic).hits.some(h => h.f.id === flagged.id), 'expert-flagged 条目不应出现在检索结果');
// 仓库里的 reviews.json 必须能被识别：所有 id 存在
const real = JSON.parse(readFileSync('data/reviews.json', 'utf8'));
for (const id of Object.keys(real)) ok(got.has(id), 'data/reviews.json 里有未知 id ' + id);
console.log(fail ? `check-review 失败 ${fail} 项` : `check-review 通过（${base.length} 条，状态映射正确）`);
process.exit(fail ? 1 : 0);
