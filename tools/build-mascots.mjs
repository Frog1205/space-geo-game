// 批量生成 91 张吉祥物人设卡 → data/mascots.json（审核状态 ai-draft；全部为虚构角色）
// 用法：NODE_USE_ENV_PROXY=1 DEEPSEEK_API_KEY=proxy-injected node tools/build-mascots.mjs [--limit 5] [--dry]
import { readFileSync, writeFileSync } from 'node:fs';
import { CITIES } from '../data/cities.js';

const args = process.argv.slice(2);
const LIMIT = Number(args[args.indexOf('--limit') + 1]) || CITIES.length;
const kb = JSON.parse(readFileSync(new URL('../data/knowledge.json', import.meta.url), 'utf8')).facts;
const BANNED = /总统|主席|政府|政党|宗教|耶稣|安拉|佛祖|杀|血|死|酒|烟|赌|毒|枪|炸|恨|滚|傻|笨蛋/;
const geoFact = (id) => kb.find(f => f.entity === id && f.topic === '地理' && f.status !== 'fiction');

const SYSTEM = `你是儿童地理科普游戏《星图旅人》的角色设计师。请为一座城市设计一位卡通吉祥物的"人设卡"，面向 9–65 岁玩家，友好、有趣、安全。
只输出 JSON：{"name":"吉祥物名字（2–4个汉字，不要用真实人物或品牌名）","personality":"性格，不超过20字","speech":"说话风格，不超过30字，例如'爱用叠词、结尾带小感叹'","catchphrase":"口头禅，不超过15字","hobby":"虚构的小爱好，不超过20字"}。
规则：全部是虚构角色设定；不涉及政治、宗教、暴力、酒烟赌、讽刺或贬低任何人群；不要写任何地理数字或"之最"；口头禅要积极向上。`;

async function ask(city, banned) {
  const geo = geoFact(city.id)?.text || '';
  const user = `城市：${city.name}（${city.en}）\n卡通形象：${city.m}\n这座城市的真实地理特点：${geo}\n${banned.length ? `不要使用这些已有的名字：${banned.join('、')}\n` : ''}请设计吉祥物人设卡。`;
  const res = await fetch('https://api.deepseek.com/chat/completions', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.DEEPSEEK_API_KEY || 'proxy-injected'}` },
    body: JSON.stringify({ model: 'deepseek-chat', temperature: 0.9, max_tokens: 400, response_format: { type: 'json_object' }, messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: user }] }),
    signal: AbortSignal.timeout(60000),
  });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  return JSON.parse((await res.json()).choices[0].message.content);
}
function problems(c, names) {
  const e = [];
  if (!c || typeof c.name !== 'string' || !/^[一-龥]{2,4}$/.test(c.name)) e.push('名字必须 2–4 个汉字');
  else if (names.has(c.name)) e.push('名字重复');
  for (const [k, max] of [['personality', 20], ['speech', 30], ['catchphrase', 15], ['hobby', 20]]) if (typeof c?.[k] !== 'string' || !c[k].length || c[k].length > max) e.push(`${k} 长度不合格`);
  if (BANNED.test(JSON.stringify(c || {}))) e.push('含不适当词汇');
  return e;
}

const out = [], used = new Set(), todo = CITIES.slice(0, LIMIT), failed = [];
let next = 0;
async function worker() {
  while (next < todo.length) {
    const city = todo[next++];
    let card, errs = ['未生成'];
    for (let t = 0; t < 4 && errs.length; t++) {
      try { card = await ask(city, [...used].slice(-40)); errs = problems(card, used); } catch (e) { errs = [String(e.message).slice(0, 60)]; }
    }
    if (errs.length) { failed.push({ city: city.id, errs }); continue; }
    used.add(card.name);
    out.push({ city: city.id, cityName: city.name, emoji: city.m, name: card.name, personality: card.personality, speech: card.speech, catchphrase: card.catchphrase, hobby: card.hobby, factIds: [geoFact(city.id).id], status: 'ai-draft', fiction: true });
  }
}
await Promise.all(Array.from({ length: 4 }, worker));
out.sort((a, b) => Number(a.city.split('-')[1]) - Number(b.city.split('-')[1]));
if (!args.includes('--dry')) writeFileSync(new URL('../data/mascots.json', import.meta.url), JSON.stringify({ version: 1, generated: new Date().toISOString().slice(0, 10), status: 'ai-draft', note: '吉祥物均为虚构角色（ai-draft，待人工抽审）；事实只来自知识库', mascots: out }, null, 1));
console.log(`生成 ${out.length}/${todo.length} 张，失败 ${failed.length}`, failed.slice(0, 5));
