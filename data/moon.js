// 月球 Lite：概况 + 15 个地标。事实由 tools/build-knowledge.mjs 写入知识库（状态 ai-draft，待专家审核）。
// 字段：id、name、en、lat、lon（月面坐标，东经为正）、type（mare 月海 / crater 环形山 / landing 着陆点 / basin 盆地）、stat、short、detail
export const MOON_TYPES = {
  mare: { label: '月海', icon: '🌑', color: 0x6c5ce7 },
  crater: { label: '环形山', icon: '🕳️', color: 0xff9f43 },
  landing: { label: '着陆点', icon: '🚩', color: 0xe5487a, flag: true },
  basin: { label: '撞击盆地', icon: '🥣', color: 0x1f8fd6 },
};

export const MOON_BODY = [
  ['直径', '约 3474 公里，大约是地球直径的四分之一'],
  ['平均距离', '离地球平均约 38.4 万公里远'],
  ['引力', '约为地球的六分之一'],
  ['朝向', '月球总是同一面朝向地球，所以从地球上看不到月球的背面'],
  ['大气层', '几乎没有大气层，白天和夜晚的温差非常大'],
];

export const MOON = [
  { id: 'moon-0', name: '阿波罗11号着陆点', en: 'Apollo 11 landing site', lat: 0.67, lon: 23.47, type: 'landing', stat: '1969年7月20日 · 人类首次登月', short: '1969年，人类第一次踏上月球，就是在这里。', detail: '阿波罗11号于1969年7月20日在静海着陆。宇航员阿姆斯特朗和奥尔德林在月面行走，柯林斯留在轨道上等他们回来。' },
  { id: 'moon-1', name: '阿波罗17号着陆点', en: 'Apollo 17 landing site', lat: 20.19, lon: 30.77, type: 'landing', stat: '1972年12月 · 最后一次载人登月', short: '人类最近一次登上月球的地方。', detail: '阿波罗17号于1972年12月在金牛—利特罗谷着陆。到目前为止，这是最后一次有人登上月球的任务。' },
  { id: 'moon-2', name: '嫦娥四号着陆点', en: 'Chang\'e-4 landing site', lat: -45.46, lon: 177.59, type: 'landing', stat: '2019年1月3日 · 首次月球背面软着陆', short: '探测器第一次在月球背面平稳着陆。', detail: '嫦娥四号于2019年1月3日在月球背面的冯·卡门撞击坑着陆，这是人类探测器首次在月球背面软着陆。' },
  { id: 'moon-3', name: '嫦娥五号着陆点', en: 'Chang\'e-5 landing site', lat: 43.06, lon: -51.92, type: 'landing', stat: '2020年12月 · 采样返回', short: '这里的月壤被带回了地球。', detail: '嫦娥五号于2020年12月在风暴洋北部着陆，采集了月球样品并带回地球。' },
  { id: 'moon-4', name: '风暴洋', en: 'Oceanus Procellarum', lat: 18.4, lon: -57.4, type: 'mare', stat: '面积约 400 万平方公里 · 最大的月海', short: '月球上最大的月海，其实是一大片深色的平原。', detail: '风暴洋是月球上最大的月海。月海是古老的火山熔岩淹没低洼地后形成的深色平原，里面并没有水。' },
  { id: 'moon-5', name: '雨海', en: 'Mare Imbrium', lat: 32.8, lon: -15.6, type: 'mare', stat: '直径约 1100 公里', short: '又大又圆的月海，是一次巨大撞击留下的盆地。', detail: '雨海是一个巨大的撞击盆地，后来被熔岩填平，成了圆形的深色平原。肉眼可以在月面上看到它。' },
  { id: 'moon-6', name: '静海', en: 'Mare Tranquillitatis', lat: 8.5, lon: 31.4, type: 'mare', stat: '阿波罗11号的着陆区域', short: '名字叫"静海"，其实一滴水也没有。', detail: '静海是月球正面的一片月海，阿波罗11号就降落在它的西南部。月海里没有水，名字是古代人起的。' },
  { id: 'moon-7', name: '澄海', en: 'Mare Serenitatis', lat: 28.0, lon: 17.5, type: 'mare', stat: '位于雨海东侧', short: '雨海旁边的另一片圆形月海。', detail: '澄海位于月球正面，在雨海的东边，同样是被深色熔岩填平的古老盆地。' },
  { id: 'moon-8', name: '危海', en: 'Mare Crisium', lat: 17.0, lon: 59.1, type: 'mare', stat: '靠近月面东边缘', short: '一片几乎被高地围住的圆形月海。', detail: '危海靠近月球正面的东边缘，从地球上看形状被压扁了，实际上是一片近似圆形的月海。' },
  { id: 'moon-9', name: '哥白尼环形山', en: 'Copernicus', lat: 9.62, lon: -20.08, type: 'crater', stat: '直径约 93 公里 · 深约 3.8 公里', short: '年轻又明亮的大环形山，周围有长长的"光芒"。', detail: '哥白尼环形山是一个比较年轻的撞击坑，周围有明亮的溅射物形成的射线。用小望远镜就能看到它。' },
  { id: 'moon-10', name: '第谷环形山', en: 'Tycho', lat: -43.31, lon: -11.36, type: 'crater', stat: '直径约 85 公里', short: '满月时，从它身上射出一道道明亮的"光芒"。', detail: '第谷环形山是月球南部的年轻撞击坑，约形成于一亿年前。满月时能看到从它向四周延伸的长长射线。' },
  { id: 'moon-11', name: '开普勒环形山', en: 'Kepler', lat: 8.12, lon: -38.01, type: 'crater', stat: '直径约 32 公里', short: '风暴洋上一个明亮的小环形山。', detail: '开普勒环形山位于风暴洋，直径约 32 公里，周围也有明亮的射线。' },
  { id: 'moon-12', name: '阿里斯塔克环形山', en: 'Aristarchus', lat: 23.73, lon: -47.49, type: 'crater', stat: '直径约 40 公里', short: '月面上最明亮的环形山之一。', detail: '阿里斯塔克环形山直径约 40 公里，是月球正面最明亮的大环形山之一，用望远镜很容易找到。' },
  { id: 'moon-13', name: '南极—艾特肯盆地', en: 'South Pole–Aitken basin', lat: -53.0, lon: -169.0, type: 'basin', stat: '直径约 2500 公里', short: '月球上最大、最古老的撞击盆地之一。', detail: '南极—艾特肯盆地位于月球背面，直径约 2500 公里，是月球上最大、最古老的撞击盆地之一。' },
  { id: 'moon-14', name: '沙克尔顿环形山', en: 'Shackleton', lat: -89.9, lon: 0, type: 'crater', stat: '直径约 21 公里 · 永久阴影', short: '月球南极的深坑，坑底一直照不到太阳。', detail: '沙克尔顿环形山在月球南极，坑底长期照不到阳光，科学家认为那里可能藏着水冰。' },
];
