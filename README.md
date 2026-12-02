# 星图旅人 · 宇宙地理探索（M0 原型）

卡通风格的 3D 科普游戏：从星际枢纽出发探索地球的七大洲、四大洋、特殊地貌和 500 万人以上的大城市，并在探索中获得经验、升级、收集图鉴和徽章。

完整的游戏规划见 [docs/游戏规划.md](docs/游戏规划.md)。

## 运行

ES 模块不能通过 `file://` 打开，需要用任意静态服务器访问：

```bash
cd space-geo-game
python3 -m http.server 8000
```

然后在浏览器打开 http://localhost:8000 （手机与电脑在同一局域网时，也可以用电脑的局域网 IP 访问）。

## 操作

- 拖动旋转，滚轮或双指缩放
- 点击地标、城市、大洲、大洋，查看卡片并收集印章
- 左侧（手机在底部）工具栏切换图层
- 🕵️ 地理侦探（Lv2 解锁）、📔 图鉴、⚙️ 设置（可切换简明/详细内容和音效）

## 目录

```
index.html            页面与界面结构
css/style.css         卡通风格样式（含手机适配）
js/main.js            场景切换、卡片、侦探、图鉴、设置
js/hub.js             星际枢纽（地球/月球/火星/银河系）
js/earth.js           地球场景：地球仪、地标、标签、拾取、镜头
js/texture.js         程序化生成星球贴图、大洋划分、大洲拾取
js/models.js          卡通地标与城市 3D 模型
js/progress.js        经验、等级、发现、徽章（localStorage）
js/audio.js           WebAudio 合成音效
data/cities.js        91 座城市（地理知识 + 虚构故事）
data/landforms.js     53 处地貌
data/world.js         七大洲、大洋、等级、天体配置
data/continent-shapes.js  由 tools/build-continents.js 生成的大洲轮廓
lib/                  Three.js r187
tools/build-continents.js 从 Natural Earth 数据生成大洲轮廓
```

## 数据说明

- 大洲轮廓：Natural Earth 1:50m（公共领域），按大洲合并，不包含国界
- 城市人口为都市区近似值，城市故事为虚构内容
- 地图为卡通示意，正式发行前需要使用标准地图并通过审图
