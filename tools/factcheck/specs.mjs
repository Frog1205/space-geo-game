// 高风险事实溯源：数值核对规格（人工逐条编写，便于复查）
// entity：知识库实体 id；match：用于定位知识库事实的原文片段；wd：Wikidata 英文标签；prop：Wikidata 属性
// ours：知识库中的数值（统一换算成国际单位：米、平方米）；tol：允许误差 { abs } 绝对值 / { rel } 相对值 / { min, max } 区间
// scope：已知的统计口径差异（例如教材数据与 Wikidata 的定义不同），出现不一致时归为"口径差异"而非"错误"
const km = 1000, km2 = 1e6, wan = 1e4;
const P = { elev: 'P2044', area: 'P2046', length: 'P2043', depth: 'P4511', height: 'P2048', width: 'P2049' };

export const NUMERIC = [
  // —— 山峰与山脉 ——
  { entity: 'land-0', match: '8848.86', claim: '珠穆朗玛峰海拔', wd: 'Mount Everest', prop: P.elev, ours: 8848.86, tol: { abs: 1 } },
  { entity: 'cont-AS', match: '8848.86', claim: '亚洲最高峰海拔', wd: 'Mount Everest', prop: P.elev, ours: 8848.86, tol: { abs: 1 } },
  { entity: 'land-1', match: '8900', claim: '安第斯山脉长度', wd: 'Andes', prop: P.length, ours: 8900 * km, tol: { rel: 0.05 }, scope: '安第斯山脉长度常见说法有约 7000 公里与约 8900 公里两种，中国教材多用后者' },
  { entity: 'land-1', match: '6961', claim: '阿空加瓜山海拔', wd: 'Aconcagua', prop: P.elev, ours: 6961, tol: { abs: 5 } },
  { entity: 'cont-SA', match: '6961', claim: '南美洲最高峰海拔', wd: 'Aconcagua', prop: P.elev, ours: 6961, tol: { abs: 5 } },
  { entity: 'land-2', match: '4800', claim: '落基山脉长度', wd: 'Rocky Mountains', prop: P.length, ours: 4800 * km, tol: { rel: 0.05 } },
  { entity: 'land-3', match: '4806', claim: '勃朗峰海拔', wd: 'Mont Blanc', prop: P.elev, ours: 4806, tol: { abs: 5 } },
  { entity: 'land-4', match: '5895', claim: '乞力马扎罗山海拔', wd: 'Mount Kilimanjaro', prop: P.elev, ours: 5895, tol: { abs: 5 } },
  { entity: 'cont-AF', match: '5895', claim: '非洲最高峰海拔', wd: 'Mount Kilimanjaro', prop: P.elev, ours: 5895, tol: { abs: 5 } },
  { entity: 'land-5', match: '2500', claim: '乌拉尔山脉南北长度', wd: 'Ural Mountains', prop: P.length, ours: 2500 * km, tol: { rel: 0.1 } },
  { entity: 'land-6', match: '4167', claim: '图卜卡勒峰海拔', wd: ['Toubkal', 'Jbel Toubkal', 'Mount Toubkal'], prop: P.elev, ours: 4167, tol: { abs: 5 } },
  { entity: 'land-7', match: '6190', claim: '德纳里峰海拔', wd: 'Denali', prop: P.elev, ours: 6190, tol: { abs: 5 } },
  { entity: 'cont-NA', match: '6190', claim: '北美洲最高峰海拔', wd: 'Denali', prop: P.elev, ours: 6190, tol: { abs: 5 } },
  { entity: 'land-8', match: '5642', claim: '厄尔布鲁士峰海拔', wd: 'Mount Elbrus', prop: P.elev, ours: 5642, tol: { abs: 5 } },
  { entity: 'cont-EU', match: '5642', claim: '欧洲最高峰海拔', wd: 'Mount Elbrus', prop: P.elev, ours: 5642, tol: { abs: 5 } },
  { entity: 'land-9', match: '4892', claim: '文森峰海拔', wd: 'Vinson Massif', prop: P.elev, ours: 4892, tol: { abs: 5 } },
  { entity: 'cont-AN', match: '4892', claim: '南极洲最高峰海拔', wd: 'Vinson Massif', prop: P.elev, ours: 4892, tol: { abs: 5 } },
  { entity: 'land-10', match: '3500', claim: '大分水岭长度', wd: 'Great Dividing Range', prop: P.length, ours: 3500 * km, tol: { rel: 0.1 } },
  { entity: 'land-10', match: '2228', claim: '科修斯科山海拔', wd: 'Mount Kosciuszko', prop: P.elev, ours: 2228, tol: { abs: 3 } },
  { entity: 'land-11', match: '3776', claim: '富士山海拔', wd: 'Mount Fuji', prop: P.elev, ours: 3776, tol: { abs: 3 } },
  { entity: 'cont-OC', match: '4884', claim: '大洋洲最高峰（查亚峰）海拔', wd: 'Puncak Jaya', prop: P.elev, ours: 4884, tol: { abs: 5 } },
  // —— 高原、裂谷、雨林 ——
  { entity: 'land-14', match: '250万', claim: '青藏高原面积', wd: 'Tibetan Plateau', prop: P.area, ours: 250 * wan * km2, tol: { rel: 0.1 } },
  { entity: 'land-15', match: '500 多万', claim: '巴西高原面积', wd: 'Brazilian Highlands', prop: P.area, ours: 500 * wan * km2, tol: { min: 500 * wan * km2, max: 600 * wan * km2 } },
  { entity: 'land-16', match: '6000', claim: '东非大裂谷长度', wd: 'East African Rift', prop: P.length, ours: 6000 * km, tol: { min: 6000 * km, max: 7000 * km } },
  { entity: 'land-17', match: '550 万', claim: '亚马孙雨林面积', wd: 'Amazon rainforest', prop: P.area, ours: 550 * wan * km2, tol: { rel: 0.05 } },
  // —— 沙漠、冰盖 ——
  { entity: 'land-22', match: '900 多万', claim: '撒哈拉沙漠面积', wd: 'Sahara', prop: P.area, ours: 900 * wan * km2, tol: { min: 900 * wan * km2, max: 1000 * wan * km2 } },
  { entity: 'land-23', match: '65万', claim: '鲁卜哈利沙漠面积', wd: "Rub' al Khali", prop: P.area, ours: 65 * wan * km2, tol: { rel: 0.05 } },
  { entity: 'land-24', match: '130 万', claim: '戈壁面积', wd: 'Gobi Desert', prop: P.area, ours: 130 * wan * km2, tol: { rel: 0.1 } },
  { entity: 'land-25', match: '33', claim: '塔克拉玛干沙漠面积', wd: ['Taklamakan Desert', 'Taklimakan Desert', 'Taklamakan'], prop: P.area, ours: 33 * wan * km2, tol: { rel: 0.05 } },
  { entity: 'land-28', match: '90 万', claim: '卡拉哈里沙漠面积', wd: 'Kalahari Desert', prop: P.area, ours: 90 * wan * km2, tol: { rel: 0.1 } },
  { entity: 'land-30', match: '170万', claim: '格陵兰冰盖面积', wd: 'Greenland ice sheet', prop: P.area, ours: 170 * wan * km2, tol: { rel: 0.05 } },
  // —— 峡谷、峡湾、奇观 ——
  { entity: 'land-33', match: '446', claim: '科罗拉多大峡谷长度', wd: 'Grand Canyon', prop: P.length, ours: 446 * km, tol: { rel: 0.02 } },
  { entity: 'land-33', match: '1800', claim: '科罗拉多大峡谷深度', wd: 'Grand Canyon', prop: P.depth, ours: 1800, tol: { rel: 0.05 } },
  { entity: 'land-34', match: '6009', claim: '雅鲁藏布大峡谷最深处', wd: 'Yarlung Tsangpo Grand Canyon', prop: P.depth, ours: 6009, tol: { abs: 10 } },
  { entity: 'land-34', match: '505', claim: '雅鲁藏布大峡谷长度', wd: 'Yarlung Tsangpo Grand Canyon', prop: P.length, ours: 504.6 * km, tol: { rel: 0.02 } },
  { entity: 'land-35', match: '200', claim: '松恩峡湾长度', wd: 'Sognefjord', prop: P.length, ours: 200 * km, tol: { rel: 0.05 } },
  { entity: 'land-37', match: '348', claim: '乌鲁鲁巨石高度', wd: 'Uluru', prop: P.height, ours: 348, tol: { abs: 5 } },
  { entity: 'land-38', match: '3650', claim: '乌尤尼盐沼海拔', wd: 'Salar de Uyuni', prop: P.elev, ours: 3650, tol: { abs: 30 } },
  { entity: 'land-38', match: '1万平方公里', claim: '乌尤尼盐沼面积', wd: 'Salar de Uyuni', prop: P.area, ours: 1 * wan * km2, tol: { rel: 0.1 } },
  // —— 河流 ——
  { entity: 'land-39', match: '6670', claim: '尼罗河长度', wd: 'Nile', prop: P.length, ours: 6670 * km, tol: { rel: 0.02 } },
  { entity: 'cont-AF', match: '6670', claim: '非洲最长河（尼罗河）长度', wd: 'Nile', prop: P.length, ours: 6670 * km, tol: { rel: 0.02 } },
  { entity: 'land-40', match: '6400', claim: '亚马孙河长度', wd: 'Amazon River', prop: P.length, ours: 6400 * km, tol: { rel: 0.05 } },
  { entity: 'cont-SA', match: '6400', claim: '南美洲最长河（亚马孙河）长度', wd: 'Amazon River', prop: P.length, ours: 6400 * km, tol: { rel: 0.05 } },
  { entity: 'land-41', match: '6300', claim: '长江长度', wd: ['Yangtze', 'Yangtze River', 'Chang Jiang'], prop: P.length, ours: 6300 * km, tol: { rel: 0.02 } },
  { entity: 'cont-AS', match: '6300', claim: '亚洲最长河（长江）长度', wd: ['Yangtze', 'Yangtze River', 'Chang Jiang'], prop: P.length, ours: 6300 * km, tol: { rel: 0.02 } },
  { entity: 'land-42', match: '5464', claim: '黄河长度', wd: 'Yellow River', prop: P.length, ours: 5464 * km, tol: { abs: 10 * km } },
  { entity: 'land-43', match: '6020', claim: '密西西比河长度（含密苏里河）', wd: 'Mississippi River', prop: P.length, ours: 6020 * km, tol: { rel: 0.03 }, scope: '知识库数值为密西西比河—密苏里河水系总长；Wikidata 的"密西西比河"条目通常只记干流' },
  { entity: 'cont-NA', match: '6020', claim: '北美洲最长河长度（含密苏里河）', wd: 'Mississippi River', prop: P.length, ours: 6020 * km, tol: { rel: 0.03 }, scope: '同上：水系总长与干流长度口径不同' },
  { entity: 'cont-EU', match: '3530', claim: '伏尔加河长度', wd: ['Volga', 'Volga River'], prop: P.length, ours: 3530 * km, tol: { rel: 0.02 } },
  // —— 湖泊 ——
  { entity: 'land-44', match: '1642', claim: '贝加尔湖最深处', wd: 'Lake Baikal', prop: P.depth, ours: 1642, tol: { abs: 2 } },
  { entity: 'land-45', match: '37 万', claim: '里海面积', wd: 'Caspian Sea', prop: P.area, ours: 37 * wan * km2, tol: { rel: 0.03 } },
  { entity: 'land-47', match: '6.9万', claim: '维多利亚湖面积', wd: 'Lake Victoria', prop: P.area, ours: 6.9 * wan * km2, tol: { rel: 0.03 } },
  { entity: 'land-48', match: '430', claim: '死海湖面海拔', wd: 'Dead Sea', prop: P.elev, ours: -430, tol: { abs: 10 }, scope: '死海湖面逐年下降约 1 米，知识库的 -430 米已过时，建议按最新测量值更新（审核时确认年份与来源）' },
  { entity: 'cont-AS', match: '-430', claim: '亚洲最低点（死海）海拔', wd: 'Dead Sea', prop: P.elev, ours: -430, tol: { abs: 10 }, scope: '同上：湖面逐年下降，-430 米已过时，建议更新' },
  // —— 瀑布、珊瑚礁、海沟 ——
  { entity: 'land-49', match: '979', claim: '安赫尔瀑布落差', wd: 'Angel Falls', prop: P.height, ours: 979, tol: { abs: 3 } },
  { entity: 'land-50', match: '1700', claim: '维多利亚瀑布宽度', wd: 'Victoria Falls', prop: P.width, ours: 1700, tol: { rel: 0.05 } },
  { entity: 'land-50', match: '108', claim: '维多利亚瀑布落差', wd: 'Victoria Falls', prop: P.height, ours: 108, tol: { abs: 5 } },
  { entity: 'land-51', match: '2300', claim: '大堡礁长度', wd: 'Great Barrier Reef', prop: P.length, ours: 2300 * km, tol: { rel: 0.05 } },
  { entity: 'land-52', match: '11000', claim: '马里亚纳海沟最深处', wd: ['Mariana Trench', 'Challenger Deep'], prop: P.depth, ours: 11000, tol: { rel: 0.02 } },
  // —— 大洲面积 ——
  { entity: 'cont-AS', match: '4400', claim: '亚洲面积', wd: 'Asia', prop: P.area, ours: 4400 * wan * km2, tol: { rel: 0.03 } },
  { entity: 'cont-EU', match: '1016', claim: '欧洲面积', wd: 'Europe', prop: P.area, ours: 1016 * wan * km2, tol: { rel: 0.03 } },
  { entity: 'cont-AF', match: '3020', claim: '非洲面积', wd: 'Africa', prop: P.area, ours: 3020 * wan * km2, tol: { rel: 0.03 } },
  { entity: 'cont-NA', match: '2422', claim: '北美洲面积', wd: 'North America', prop: P.area, ours: 2422 * wan * km2, tol: { rel: 0.03 } },
  { entity: 'cont-SA', match: '1797', claim: '南美洲面积', wd: 'South America', prop: P.area, ours: 1797 * wan * km2, tol: { rel: 0.03 } },
  { entity: 'cont-OC', match: '897', claim: '大洋洲面积', wd: 'Oceania', prop: P.area, ours: 897 * wan * km2, tol: { rel: 0.05 }, scope: '"大洋洲"的范围有多种划分（是否包括新西兰、太平洋岛屿等）' },
  { entity: 'cont-AN', match: '1400', claim: '南极洲面积', wd: 'Antarctica', prop: P.area, ours: 1400 * wan * km2, tol: { rel: 0.05 } },
  // —— 大洋面积 ——
  { entity: 'ocean-PAC', match: '1.8 亿', claim: '太平洋面积', wd: 'Pacific Ocean', prop: P.area, ours: 1.8e8 * km2, tol: { rel: 0.05 }, scope: '中国教材采用四大洋划分（含南大洋所在海域与边缘海）；国际上采用五大洋划分时面积更小' },
  { entity: 'ocean-ATL', match: '9300', claim: '大西洋面积', wd: 'Atlantic Ocean', prop: P.area, ours: 9300 * wan * km2, tol: { rel: 0.05 }, scope: '同上：四大洋 / 五大洋划分、是否含边缘海' },
  { entity: 'ocean-IND', match: '7500', claim: '印度洋面积', wd: 'Indian Ocean', prop: P.area, ours: 7500 * wan * km2, tol: { rel: 0.05 }, scope: '同上' },
  { entity: 'ocean-ARC', match: '1300', claim: '北冰洋面积', wd: 'Arctic Ocean', prop: P.area, ours: 1300 * wan * km2, tol: { rel: 0.05 }, scope: '同上' },
];

// 地貌坐标核对：Wikidata 标签 + 允许偏差（公里）。点状地物用小半径，大范围地物（沙漠、山脉、雨林）用大半径，判定为"大致位置"
export const LANDFORM_WD = [
  ['Mount Everest', 30], ['Aconcagua', 150], ['Rocky Mountains', 1500], ['Mont Blanc', 30], ['Mount Kilimanjaro', 30],
  ['Ural Mountains', 800], ['Toubkal', 50], ['Denali', 30], ['Mount Elbrus', 30], ['Vinson Massif', 30],
  ['Great Dividing Range', 800], ['Mount Fuji', 30], ['Kīlauea', 30], ['Eyjafjallajökull', 30], ['Tibetan Plateau', 600],
  ['Brazilian Highlands', 800], ['East African Rift', 800], ['Amazon rainforest', 800], ['Congo Basin', 800], [['taiga', 'Taiga', 'boreal forest'], 3000],
  ['Serengeti', 150], [['Pampas', 'Pampas (South America)'], 500], ['Sahara', 1200], ["Rub' al Khali", 500], ['Gobi Desert', 600],
  [['Taklamakan Desert', 'Taklimakan Desert', 'Taklamakan'], 400], ['Atacama Desert', 400], ['Great Victoria Desert', 500], ['Kalahari Desert', 500], ['Namib', 500],
  ['Greenland ice sheet', 800], ['Antarctic ice sheet', 1500], ['Perito Moreno Glacier', 30], ['Grand Canyon', 100], ['Yarlung Tsangpo Grand Canyon', 150],
  ['Sognefjord', 150], ['Li River', 100], ['Uluru', 20], ['Salar de Uyuni', 80], ['Nile', 3500],
  ['Amazon River', 3500], [['Yangtze', 'Yangtze River', 'Chang Jiang'], 3500], ['Yellow River', 3000], ['Mississippi River', 2500], ['Lake Baikal', 300],
  ['Caspian Sea', 400], ['Great Lakes', 600], ['Lake Victoria', 150], ['Dead Sea', 50], ['Angel Falls', 20],
  ['Victoria Falls', 20], ['Great Barrier Reef', 800], ['Mariana Trench', 400],
];
// 标签可以是数组（备选英文名）。查坐标时在候选条目中取离知识库标注点最近的一个，避免同名条目匹配错误。
// 说明：第 0 项对应 land-0（珠穆朗玛峰），依次类推；第 1 项"阿空加瓜山"为安第斯山脉知识库标注点所在的最高峰。
// 河流允许偏差按河流长度的一半左右设置。河流、山脉等线状地物的 Wikidata 坐标往往是源头、河口或某个代表点，偏差较大属正常，结果只作参考。
