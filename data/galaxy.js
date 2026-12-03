// 银河系 Lite：概况 + 10 张天体 / 位置知识卡。事实由 tools/build-knowledge.mjs 写入知识库（状态 ai-draft，待专家审核）。
// 位置 pos = [x, z]（单位：银河系半径的比例，示意位置，不按真实比例）；远处的星系为示意位置
export const GALAXY_TYPES = {
  home: { label: '我们的家', icon: '☀️', color: 0xffd54a },
  core: { label: '银河中心', icon: '🕳️', color: 0xff7043 },
  arm: { label: '旋臂', icon: '🌀', color: 0x4fc3f7 },
  star: { label: '恒星', icon: '⭐', color: 0xfff59d },
  nebula: { label: '星云', icon: '🌫️', color: 0xf48fb1 },
  galaxy: { label: '其他星系', icon: '🌌', color: 0xb39ddb },
};

export const GALAXY_BODY = [
  ['类型', '银河系是一个棒旋星系，中间有一根"棒"，周围伸出旋臂'],
  ['直径', '约 10 万光年'],
  ['恒星数量', '约有一千亿到四千亿颗恒星'],
  ['太阳的位置', '太阳系离银河系中心约 2.6 万光年'],
  ['公转', '太阳绕银河系中心转一圈，大约需要 2.3 亿年'],
];

export const GALAXY = [
  { id: 'gal-0', name: '太阳系', en: 'Solar System', pos: [0.52, 0.1], type: 'home', stat: '离银河系中心约 2.6 万光年', short: '我们的家，在银河系的一条旋臂边缘附近。', detail: '太阳系位于银河系的一条小旋臂上，离银河系中心约 2.6 万光年。太阳带着八大行星绕银河系中心转动。' },
  { id: 'gal-1', name: '银河系中心', en: 'Galactic Center', pos: [0, 0], type: 'core', stat: '中心有一个约 400 万倍太阳质量的黑洞', short: '银河系最亮、星星最密的地方，中心藏着一个大黑洞。', detail: '银河系中心在人马座方向，那里恒星非常密集。中心有一个超大质量黑洞，质量约为太阳的 400 万倍。' },
  { id: 'gal-2', name: '猎户臂', en: 'Orion Arm', pos: [0.5, -0.12], type: 'arm', stat: '太阳系所在的旋臂', short: '太阳系住在这条旋臂上。', detail: '猎户臂是银河系的一条较小的旋臂，太阳系就在它的内侧边缘附近。' },
  { id: 'gal-3', name: '英仙臂', en: 'Perseus Arm', pos: [0.78, -0.3], type: 'arm', stat: '银河系的主要旋臂之一', short: '银河系的一条主要旋臂，在猎户臂的外侧。', detail: '英仙臂是银河系的主要旋臂之一，位于太阳系所在的猎户臂的外侧。' },
  { id: 'gal-4', name: '人马臂', en: 'Sagittarius Arm', pos: [0.32, 0.22], type: 'arm', stat: '在猎户臂的内侧', short: '比猎户臂更靠近银河系中心的旋臂。', detail: '人马臂比猎户臂更靠近银河系中心，那里有许多明亮的星云。' },
  { id: 'gal-5', name: '比邻星', en: 'Proxima Centauri', pos: [0.53, 0.07], type: 'star', stat: '距离太阳约 4.2 光年', short: '离太阳最近的一颗恒星。', detail: '比邻星是离太阳最近的恒星，在半人马座方向，距离约 4.2 光年。它是一颗红矮星，肉眼看不到。' },
  { id: 'gal-6', name: '猎户座大星云', en: 'Orion Nebula', pos: [0.5, -0.2], type: 'nebula', stat: '距离地球约 1300 光年', short: '一个正在"生"新恒星的大星云。', detail: '猎户座大星云距离地球约 1300 光年，那里正在诞生新的恒星。在晴朗的冬夜，肉眼就能看到它像一小团模糊的光。' },
  { id: 'gal-7', name: '银河系的"棒"', en: 'Galactic Bar', pos: [-0.14, 0.05], type: 'core', stat: '横穿银河系中心的恒星长条', short: '银河系中间那根横着的星星长棒。', detail: '银河系中心有一条由恒星组成的长条形结构，叫做"棒"，旋臂从棒的两头伸出来，所以银河系叫棒旋星系。' },
  { id: 'gal-8', name: '大麦哲伦云', en: 'Large Magellanic Cloud', pos: [-1.35, 0.7], type: 'galaxy', stat: '距离地球约 16 万光年（图中为示意位置）', short: '绕着银河系转的一个小星系，南半球能看到。', detail: '大麦哲伦云是银河系的卫星星系，距离地球约 16 万光年。在南半球的夜空，肉眼就能看到它。' },
  { id: 'gal-9', name: '仙女星系', en: 'Andromeda Galaxy', pos: [1.9, -1.1], type: 'galaxy', stat: '距离地球约 250 万光年（图中为示意位置）', short: '离我们最近的大星系，肉眼能看到的最远天体之一。', detail: '仙女星系距离地球约 250 万光年，是离银河系最近的大型旋涡星系。在黑暗的夜空，肉眼能看到它是一小团模糊的光。' },
];
