# 星图旅人 · AI 开发交接说明

宇宙与太空地理科普游戏（卡通风格，9–65 岁，网页优先，兼容 PC 与手机）。当前处于 **V1.0 四周冲刺**，计划见 `docs/V1冲刺计划.md`，进度见 `docs/任务看板.md`。

## 开始工作前
1. 先读 `docs/任务看板.md`，从"下一步"里取任务。
2. 不要重读整个数据文件（`data/continent-shapes.js` 有 800KB），需要时用 grep。
3. 每完成一项任务，更新任务看板。

## 运行与测试
- 启动：`python3 -m http.server 8000`（在项目根目录），打开 http://localhost:8000
- 检索评测：`node tools/build-knowledge.mjs && node tools/build-eval.mjs && node tools/eval-retrieval.mjs`
- 重新烘焙贴图（修改了 `js/texture.js` 的绘制逻辑后）：先启动服务器，再运行 `node tools/bake-textures.cjs`
- 浏览器测试：系统已预装 Playwright 和 Chromium；WebGL 需要加启动参数 `--use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader`。调试入口是 `window.__game`（包含 progress、earth、hub、openCard、enterEarth）。

## 架构
- 纯前端 ES 模块 + Three.js r187（`lib/`），通过 importmap 引入，无需构建工具。
- `js/main.js` 界面与流程 · `js/earth.js` 地球场景 · `js/hub.js` 星际枢纽 · `js/texture.js` 程序化贴图 · `js/models.js` 卡通模型 · `js/progress.js` 成长系统 · `js/knowledge.js` 小星知识检索
- 数据：`data/cities.js`（91 城）、`data/landforms.js`（53 处地貌）、`data/world.js`（大洲、大洋、等级）、`data/knowledge.json`（由脚本生成，不要手改）

## 规则
- 事实性内容只能来自知识库；虚构内容必须标注"虚构剧情"。
- 不绘制国界线（地图合规）。
- 风格遵循 `docs/风格指南.md`。
- 线上预览版本：claude.ai 页面（slug `8df8c14a-5703-46a8-ba00-3f01dadca1af`），使用 publish_files 增量更新。
- 节省额度：内容用脚本批量生成；少截图、少读图；一次写完整个文件。

## 自动开发（定时任务）
- 每天太平洋时间 10:05 和 15:20 自动开启新会话，从任务看板取 1 个任务，完成后推送到 **dev 分支**。用户确认没问题后再合并到 main。
- 代码仓库：https://github.com/frog1205/space-geo-game
