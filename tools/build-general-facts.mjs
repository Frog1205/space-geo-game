// 批量生成通用地理 / 天文知识点（D4）→ data/general-facts.json（ai-draft）
// 流程：① 每个主题让 DeepSeek 写 11 条教科书级事实 → ② 同一模型逐条独立核对（只保留判为"准确"的）→ ③ 为保留的事实生成评测用问题与关键词（关键词必须逐字出现在事实里）
// 用法：NODE_USE_ENV_PROXY=1 DEEPSEEK_API_KEY=proxy-injected node tools/build-general-facts.mjs [--limit 3]
import { writeFileSync, readFileSync } from 'node:fs';

export const TOPICS = ['四季的成因', '昼夜交替', '地球自转与公转', '经线与纬线', '时区与日界线', '潮汐', '板块构造', '地震', '火山', '岩石的类型', '水循环', '气候带', '季风', '洋流', '台风与飓风', '天气与气候的区别', '云与降水', '风的形成', '大气层', '臭氧层', '温室效应与气候变化', '河流的形成与特点', '湖泊的类型', '冰川', '沙漠的成因', '热带雨林', '草原与森林', '海洋的基本知识', '海岸与岛屿', '山地的形成', '高原与平原', '地图的基本要素', '比例尺与方向', '等高线与地形图', '人口分布', '城市的形成与发展', '农业与气候', '能源与资源', '极昼与极夜', '极光', '月相', '日食与月食', '太阳系的行星', '太阳', '恒星与星座', '宇宙的尺度', '地球的内部结构', '地球的年龄与演化'];
const args = process.argv.slice(2);
const LIMIT = Number(args[args.indexOf('--limit') + 1]) || TOPICS.length;
const KEY = process.env.DEEPSEEK_API_KEY || 'proxy-injected';

async function chat(system, user, max = 1800, temperature = 0.4) {
  for (let t = 0; t < 3; t++) {
    try {
      const res = await fetch('https://api.deepseek.com/chat/completions', {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${KEY}` },
        body: JSON.stringify({ model: 'deepseek-chat', temperature, max_tokens: max, response_format: { type: 'json_object' }, messages: [{ role: 'system', content: system }, { role: 'user', content: user }] }),
        signal: AbortSignal.timeout(90000),
      });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return JSON.parse((await res.json()).choices[0].message.content);
    } catch (e) { if (t === 2) throw e; await new Promise(r => setTimeout(r, 1000)); }
  }
}

const GEN = `你是中小学地理与天文科普的资深编辑。请围绕给定主题，写 11 条彼此不重复、教科书级的科普事实。
要求：每条 1–2 句、40–90 个汉字，面向 9–65 岁读者，用词准确；只写学界公认、课本里常见的内容；涉及数字时用"约"并保守；不要写"最/第一/唯一"等最高级，除非是公认无争议的；不写预测，不涉及政治宗教。每条必须能独立成立（不依赖上下文，主语写清楚）。
只输出 JSON：{"facts":["…","…"]}`;
const CHECK = `你是严谨的地理 / 天文审稿人。逐条判断下面每条表述是否准确（以中学教材和主流科学共识为准）。只输出 JSON：{"verdicts":[{"i":0,"v":"准确|有误|不确定"}, …]}，数量必须与输入一致；稍有疑问就判"不确定"。`;
const QGEN = `为下面每条事实各写一个用户可能会问的口语化问题 q，以及一个关键词 key。要求：① q 必须足够具体，只有这一条事实能回答它——要带上这条事实独有的限定词（例如具体的对象、数值类型、现象名称），不能是"怎么回事 / 是什么 / 有多大"这类泛泛的问法；② 同一主题的几个问题之间要能互相区分；③ key 必须是事实原文里逐字出现的 2–8 个汉字（或数字），并且是该问题的答案核心。只输出 JSON：{"qs":[{"i":0,"q":"…","key":"…"}, …]}`;

// --requestions：只用现有事实重新生成评测问题（不改事实）
if (args.includes('--requestions')) {
  const g = JSON.parse(readFileSync(new URL('../data/general-facts.json', import.meta.url), 'utf8'));
  let k = 0;
  await Promise.all(Array.from({ length: 5 }, async (_, w) => {
    for (let ti = w; ti < g.topics.length; ti += 5) {
      const t = g.topics[ti]; if (!t.facts.length) continue;
      const qs = (await chat(QGEN, JSON.stringify(t.facts.map((f, i) => ({ i, text: f.text }))), 2800, 0.3)).qs || [];
      t.facts = t.facts.map((f, i) => { const q = qs.find(x => x.i === i); return q && typeof q.q === 'string' && typeof q.key === 'string' && f.text.includes(q.key) ? { text: f.text, q: q.q, key: q.key } : { text: f.text }; });
      k += t.facts.filter(f => f.q).length;
    }
  }));
  writeFileSync(new URL('../data/general-facts.json', import.meta.url), JSON.stringify(g, null, 1));
  console.log(`已重新生成评测问题 ${k} 条`); process.exit(0);
}
// --append "主题1,主题2"：只为新主题生成事实，追加在 general-facts.json 末尾（旧主题和旧事实原样保留，知识库 id 不变）
const appendIdx = args.indexOf('--append');
const APPEND = appendIdx >= 0 ? String(args[appendIdx + 1] || '').split(/[,，]/).map(s => s.trim()).filter(Boolean) : null;
const todo = APPEND || TOPICS.slice(0, LIMIT), out = [];
let next = 0, dropped = 0;
async function worker() {
  while (next < todo.length) {
    const idx = next++, name = todo[idx];
    try {
      const raw = (await chat(GEN, `主题：${name}`)).facts?.filter(x => typeof x === 'string' && x.length >= 20 && x.length <= 140) || [];
      const verdicts = (await chat(CHECK, JSON.stringify(raw.map((t, i) => ({ i, text: t }))), 1200, 0)).verdicts || [];
      const keep = raw.filter((_, i) => verdicts.find(v => v.i === i)?.v === '准确');
      dropped += raw.length - keep.length;
      const qs = (await chat(QGEN, JSON.stringify(keep.map((t, i) => ({ i, text: t }))), 2400, 0.3)).qs || [];
      const facts = keep.map((text, i) => { const q = qs.find(x => x.i === i); return q && typeof q.q === 'string' && typeof q.key === 'string' && text.includes(q.key) ? { text, q: q.q, key: q.key } : { text }; });
      out[idx] = { name, facts };
    } catch (e) { console.error('主题失败', name, String(e.message).slice(0, 60)); out[idx] = { name, facts: [] }; }
  }
}
await Promise.all(Array.from({ length: 5 }, worker));
if (APPEND) {
  const file = new URL('../data/general-facts.json', import.meta.url), g = JSON.parse(readFileSync(file, 'utf8'));
  const fresh = out.filter(t => t && t.facts.length && !g.topics.some(x => x.name === t.name));
  if (!args.includes('--dry')) writeFileSync(file, JSON.stringify({ ...g, topics: [...g.topics, ...fresh] }, null, 1));
  console.log(`追加主题 ${fresh.length} 个：${fresh.map(t => `${t.name}（${t.facts.length} 条）`).join('、')}；核对后丢弃 ${dropped} 条`);
  process.exit(0);
}
const topics = out.filter(Boolean), total = topics.reduce((s, t) => s + t.facts.length, 0);
if (!args.includes('--dry')) writeFileSync(new URL('../data/general-facts.json', import.meta.url), JSON.stringify({ version: 1, generated: new Date().toISOString().slice(0, 10), status: 'ai-draft', note: 'AI 起草 + AI 独立核对（只保留判为准确的），尚无专家审核', topics }, null, 1));
console.log(`主题 ${topics.length} 个，事实 ${total} 条（核对后丢弃 ${dropped} 条），带评测问题 ${topics.reduce((s, t) => s + t.facts.filter(f => f.q).length, 0)} 条`);
