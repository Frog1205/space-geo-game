// 主题探险路线：把已有地标串成 5 站的路线。站点必须是 allItems() 里存在的地貌 / 城市 id（tools/check-routes.mjs 校验）。
// 简介只写站点名和概括，不写新的数字或事实性数据；站点的事实一律来自各自的知识卡。
export const ROUTES = [
  { id: 'roof', name: '世界屋脊之旅', icon: '🏔️', desc: '从世界最高峰出发，看高原、峡谷和两条大河', stops: ['land-0', 'land-14', 'land-34', 'land-41', 'land-42'] },
  { id: 'fire-ice', name: '火与冰之旅', icon: '🔥', desc: '火山喷火的地方，和被冰雪覆盖的地方', stops: ['land-11', 'land-12', 'land-13', 'land-30', 'land-31'] },
  { id: 'desert', name: '沙漠大冒险', icon: '🐪', desc: '穿过五片风格不同的沙漠和戈壁', stops: ['land-22', 'land-23', 'land-24', 'land-26', 'land-29'] },
  { id: 'water', name: '江河湖海之旅', icon: '💧', desc: '大河、深湖、瀑布和最深的海沟', stops: ['land-39', 'land-40', 'land-44', 'land-50', 'land-52'] },
  { id: 'wonders', name: '奇观大巡游', icon: '✨', desc: '大峡谷、峡湾、山水、巨石和盐沼', stops: ['land-33', 'land-35', 'land-36', 'land-37', 'land-38'] },
];
