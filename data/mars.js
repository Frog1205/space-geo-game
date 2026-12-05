// 火星 Lite：概况 + 15 个地标 + 与地球的对比。事实由 tools/build-knowledge.mjs 写入知识库（状态 ai-draft，待专家审核）。
// 字段同 data/moon.js；坐标为火星面坐标（东经为正）
export const MARS_TYPES = {
  volcano: { label: '火山', icon: '🌋', color: 0xe5487a },
  canyon: { label: '峡谷', icon: '🏞️', color: 0x6c5ce7 },
  basin: { label: '撞击盆地', icon: '🥣', color: 0x1f8fd6 },
  crater: { label: '撞击坑', icon: '🕳️', color: 0xff9f43 },
  ice: { label: '极冠', icon: '🧊', color: 0x4fc3f7 },
  plain: { label: '平原', icon: '🏜️', color: 0xc9a227 },
  region: { label: '暗色区域', icon: '🌑', color: 0x546e7a },
  lander: { label: '着陆点', icon: '🚩', color: 0x2e9e6a, flag: true },
};

export const MARS_BODY = [
  ['直径', '约 6779 公里，大约是地球直径的一半多'],
  ['平均距离', '离太阳平均约 2.28 亿公里'],
  ['一天', '约 24 小时 37 分，和地球的一天差不多长'],
  ['一年', '约 687 个地球日'],
  ['引力', '约为地球的 38%'],
  ['大气层', '大气稀薄，主要成分是二氧化碳'],
  ['颜色', '火星表面的岩石和尘土含有氧化铁（铁锈），所以看起来是红色的'],
  ['卫星', '有两颗很小的卫星，叫火卫一和火卫二'],
];

export const MARS = [
  { id: 'mars-0', name: '奥林帕斯山', en: 'Olympus Mons', lat: 18.65, lon: -133.8, type: 'volcano', stat: '高约 21.9 公里 · 太阳系最高的火山', short: '比珠穆朗玛峰高得多的巨大火山。', detail: '奥林帕斯山是一座盾状火山，底部宽约 600 公里。它是目前已知太阳系中最高的火山。' },
  { id: 'mars-1', name: '塔尔西斯火山群', en: 'Tharsis Montes', lat: 1.0, lon: -113.0, type: 'volcano', stat: '三座大火山排成一线', short: '一排三座巨大的火山，就像三个大馒头。', detail: '塔尔西斯高原上有一排三座巨大的盾状火山，奥林帕斯山就在它们的附近。' },
  { id: 'mars-2', name: '水手谷', en: 'Valles Marineris', lat: -13.9, lon: -59.0, type: 'canyon', stat: '长约 4000 公里 · 最深约 7 公里', short: '火星上长长的大峡谷，像一道巨大的伤疤。', detail: '水手谷是太阳系中最大的峡谷之一，以首次拍到它的水手9号探测器命名。' },
  { id: 'mars-3', name: '希腊平原', en: 'Hellas Planitia', lat: -42.4, lon: 70.5, type: 'basin', stat: '直径约 2300 公里 · 深约 7 公里', short: '火星上最大、最深的撞击盆地之一。', detail: '希腊平原是一个巨大的撞击盆地，位于火星南半球，盆地底部常常覆盖着明亮的尘雾或霜。' },
  { id: 'mars-4', name: '火星北极冰盖', en: 'Planum Boreum', lat: 85.0, lon: 0, type: 'ice', stat: '主要由水冰构成', short: '火星北极戴着一顶白色的"冰帽子"。', detail: '火星北极有一个明亮的冰盖，主要由水冰组成，冬天还会被干冰覆盖。' },
  { id: 'mars-5', name: '火星南极冰盖', en: 'Planum Australe', lat: -87.0, lon: 0, type: 'ice', stat: '含水冰和干冰', short: '火星南极的冰盖，里面既有水冰，也有干冰。', detail: '火星南极冰盖由水冰和干冰（固态二氧化碳）组成，夏天会缩小一些。' },
  { id: 'mars-6', name: '盖尔撞击坑', en: 'Gale crater', lat: -5.4, lon: 137.8, type: 'crater', stat: '直径约 154 公里 · 好奇号 2012年8月着陆', short: '好奇号火星车的家。', detail: '盖尔撞击坑中央有一座高高的山。好奇号火星车于2012年8月在这里着陆，研究这里的岩石。' },
  { id: 'mars-7', name: '杰泽罗撞击坑', en: 'Jezero crater', lat: 18.4, lon: 77.5, type: 'crater', stat: '直径约 45 公里 · 毅力号 2021年2月着陆', short: '毅力号在这里寻找古老的生命痕迹。', detail: '杰泽罗撞击坑里有一个古老的三角洲，科学家认为这里很久以前有过湖水。毅力号火星车于2021年2月着陆。' },
  { id: 'mars-8', name: '祝融号着陆点', en: 'Zhurong landing site', lat: 25.1, lon: 109.9, type: 'lander', stat: '2021年5月 · 中国首次火星着陆', short: '中国的祝融号火星车从这里出发探索火星。', detail: '天问一号的着陆巡视器于2021年5月在乌托邦平原南部着陆，祝融号火星车驶上了火星表面。' },
  { id: 'mars-9', name: '海盗1号着陆点', en: 'Viking 1 landing site', lat: 22.5, lon: -48.0, type: 'lander', stat: '1976年7月 · 海盗1号着陆', short: '最早成功降落火星的探测器之一。', detail: '海盗1号于1976年7月在克律塞平原着陆，拍下了火星地面的照片。' },
  { id: 'mars-10', name: '埃律西昂山', en: 'Elysium Mons', lat: 25.0, lon: 147.0, type: 'volcano', stat: '火星上的另一座大火山', short: '火星上的另一座大火山，远离塔尔西斯火山群。', detail: '埃律西昂山位于火星的埃律西昂火山区，和塔尔西斯火山群隔着很远的距离。' },
  { id: 'mars-11', name: '乌托邦平原', en: 'Utopia Planitia', lat: 46.7, lon: 117.5, type: 'plain', stat: '火星北半球的大平原', short: '火星北半球的一大片平原。', detail: '乌托邦平原是火星北半球的大平原，海盗2号曾在1976年在这里着陆。' },
  { id: 'mars-12', name: '阿尔吉尔平原', en: 'Argyre Planitia', lat: -49.0, lon: -43.0, type: 'basin', stat: '直径约 1800 公里', short: '火星南半球的另一个大盆地。', detail: '阿尔吉尔平原是火星南半球的撞击盆地，直径约 1800 公里，边缘常有明亮的霜。' },
  { id: 'mars-13', name: '大瑟提斯', en: 'Syrtis Major', lat: 8.4, lon: 69.5, type: 'region', stat: '用小望远镜就能看到的深色区域', short: '火星表面一块显眼的深色"三角形"。', detail: '大瑟提斯是火星上的一大片深色区域，十七世纪起就被天文学家用望远镜观察到。' },
  { id: 'mars-14', name: '凤凰号着陆点', en: 'Phoenix landing site', lat: 68.2, lon: -125.7, type: 'lander', stat: '2008年5月 · 在北极附近着陆', short: '凤凰号在这里挖到了水冰。', detail: '凤凰号于2008年5月在火星北极附近着陆，挖开土壤后发现了水冰。' },
];

// 火星与地球对比：value 必须逐字出现在对应实体的「关键数据」事实里；m（换算成米的数值）必须和 value 里的数字一致；
// 倍数由 m 计算（compareRatio），note 里用 {ratio} 占位，不手写数字。tools/build-knowledge.mjs 会把这组对比写进知识库（主题「地球对比」），
// tools/check-planets.mjs 校验：value 在知识库里、m 与 value 一致、知识库里有对应的对比事实且倍数相同。
export const MARS_COMPARE = {
  'mars-0': { title: '谁更高？', a: { entity: 'mars-0', label: '奥林帕斯山', value: '高约 21.9 公里', m: 21900 }, b: { entity: 'land-0', label: '珠穆朗玛峰', value: '海拔 8848.86 米', m: 8848.86 }, note: '把两个数字相除，{big}{dim}大约是{small}的 {ratio} 倍（计算结果）。' },
  'mars-2': { title: '谁更深？', a: { entity: 'mars-2', label: '水手谷', value: '最深约 7 公里', m: 7000 }, b: { entity: 'land-52', label: '马里亚纳海沟', value: '最深约 11000 米', m: 11000 }, note: '把两个数字相除，{big}{dim}大约是{small}的 {ratio} 倍（计算结果）。' },
};
// 倍数（大 / 小，保留 1 位小数）和说明文字
export const compareRatio = (c) => (Math.max(c.a.m, c.b.m) / Math.min(c.a.m, c.b.m)).toFixed(1);
export const compareNote = (c) => {
  const [big, small] = c.a.m >= c.b.m ? [c.a, c.b] : [c.b, c.a];
  return c.note.replace('{big}', big.label).replace('{dim}', c.title.includes('高') ? '的高度' : '的深度').replace('{small}', small.label).replace('{ratio}', compareRatio(c));
};
