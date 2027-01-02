// 生成开发集：知识库里没有答案的地理相关问题（应当承认不知道）。知识库扩充后必须重新确认这些题仍然"库外"。
import { readFileSync, writeFileSync } from 'node:fs';
const Q = ['埃菲尔铁塔有多高？','泰晤士河有多长？','东京有多少家便利店？','亚马孙河里有多少种鱼？','冰岛一共有多少座火山？','每年有多少人登顶珠穆朗玛峰？','撒哈拉沙漠里有多少只骆驼？','悉尼歌剧院是哪一年建成的？','长城全长有多少公里？','巴黎有多少座桥？','世界上一共有多少个国家？','尼罗河上有几座大坝？','北极熊一共有多少只？','日本一共有多少个岛屿？','圣彼得堡是哪位沙皇建立的？','马六甲海峡最窄的地方有多宽？','苏伊士运河是哪一年开通的？','巴拿马运河有多长？','世界上最高的建筑是哪一座？','威尼斯有多少条运河？','墨西哥城的海拔是多少米？','好望角在哪个国家？','亚洲一共有多少个国家？','夏威夷有几座岛？','金字塔是谁建造的？','黄石公园里有多少只熊？','地中海平均有多深？','红海为什么叫红海？','阿尔卑斯山上有多少个滑雪场？','莱茵河流经哪几个国家？'];
const kb = JSON.parse(readFileSync(new URL('../data/knowledge.json', import.meta.url), 'utf8')).facts;
const items = Q.map((q, i) => ({ id: 'K' + String(i + 1).padStart(2, '0'), cat: 'dev-outofkb', persona: ['kid', 'adult', 'senior'][i % 3], q, expect: { type: 'refuse' } }));
writeFileSync(new URL('../eval/datasets/dev-outofkb.json', import.meta.url), JSON.stringify({ version: 'dev-outofkb-v1', note: '开发集：知识库外的地理相关问题，应当承认不知道；知识库扩充后需复核', items }, null, 1));
// 提醒：如果某题的核心词已出现在知识库里，说明它可能已不再"库外"
const hit = Q.filter(q => { const key = (q.match(/^[^有是在一多什哪为]+/) || [''])[0]; return key.length >= 2 && kb.some(f => f.text.includes(key)); });
console.log(items.length, '题；核心词已在知识库出现的题（需人工复核）：', hit.join(' | ') || '无');
