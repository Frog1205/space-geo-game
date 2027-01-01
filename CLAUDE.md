# 星图旅人 · AI 开发交接说明

宇宙与太空地理科普游戏（卡通风格，9–65 岁，网页优先，兼容 PC 与手机）。当前处于 **V1.0 四周冲刺**，计划见 `docs/V1冲刺计划.md`，进度见 `docs/任务看板.md`。

**协作规则见 `AGENTS.md`（Claude 与 Codex 共用，必读）。**

## 开始工作前
1. 先读 `docs/任务看板.md`，从"下一步"里取任务。
2. 不要重读整个数据文件（`data/continent-shapes.js` 有 800KB），需要时用 grep。
3. 每完成一项任务，更新任务看板。

## 运行与测试
- 启动：`python3 -m http.server 8000`（在项目根目录），打开 http://localhost:8000
- 检索评测：`node tools/build-knowledge.mjs && node tools/build-eval.mjs && node tools/eval-retrieval.mjs`
- 离线小星前后对比：改 `js/xiaoxing-core.js`、`js/knowledge.js` 或知识库后必跑 `node tools/diff-offline.mjs`（默认 origin/dev → 工作区，约 15 秒），变化要逐条看；`--dump=文件` 导出全部回答
- 重新烘焙区域图（修改了 `data/continent-shapes.js` 或 `buildIdMap` 后；npm test 会检查是否过期）：先启动服务器，再运行 `node tools/bake-region-grid.cjs`
- 重新烘焙贴图（修改了 `js/texture.js` 的绘制逻辑后）：先启动服务器，再运行 `node tools/bake-textures.cjs`
- 浏览器测试：系统已预装 Playwright 和 Chromium；WebGL 需要加启动参数 `--use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader`。调试入口是 `window.__game`（包含 progress、earth、hub、openCard、enterEarth）。

## 小星 AI 服务
- 启动（带 AI）：`cd server && npm install && node index.mjs` → http://localhost:8787（同时托管游戏页面）
- API Key 写在环境变量里（参考 `server/.env.example`）；支持 DeepSeek、Kimi、Claude、Grok，按 `XIAOXING_PROVIDERS` 的顺序自动切换，全部失败或都没配置时用模拟模式
- 前端调用：`import { askXiaoxing } from './js/xiaoxing-client.js'`；连不上服务端时自动改用本地知识库（离线模式）
- 共用逻辑：`js/xiaoxing-core.js`（系统提示词、安全检查、上下文拼接、模拟作答）
- 端到端评测（会产生费用）：`node tools/eval-llm.mjs [供应商] [题数]`，逐题结果保存在 `eval/results/`
- **云端会话已配置 DeepSeek**：Key 由网络代理自动注入，环境变量里没有真实 Key。启动服务端用 `cd server && npm run start:cloud`（会设置 `NODE_USE_ENV_PROXY=1`，否则 Node 的 fetch 不走代理；`DEEPSEEK_API_KEY` 只需占位值 `proxy-injected`）。脚本直接调用 DeepSeek 时同理：`NODE_USE_ENV_PROXY=1 DEEPSEEK_API_KEY=proxy-injected node 脚本`
- 基线（2026-12-03，DeepSeek deepseek-chat）：知识题 96.4%（186/193，其余为表述差异），陷阱题拒答 20/20（加入"不预测未来"规则后）

## 架构
- 纯前端 ES 模块 + Three.js r187（`lib/`），通过 importmap 引入，无需构建工具。
- `js/main.js` 界面与流程 · `js/earth.js` 地球场景 · `js/hub.js` 星际枢纽 · `js/texture.js` 程序化贴图（大洲轮廓按需 `loadShapes()`）· `js/models.js` 卡通模型 · `js/progress.js` 成长系统（经验、发现、答题、掌握度、每日挑战、城市任务、炼成存档）· `js/knowledge.js` 小星知识检索
- 星球与玩法：`js/planet.js` 通用行星场景（`js/moon.js`、`js/mars.js` 只提供贴图与配置）· `js/galaxy.js` 银河系 · `js/craft.js` 地貌炼成 · `js/daily.js` 每日挑战选题 · `js/postcard.js` 明信片 · `js/tts.js` 朗读 · `js/xiaoxing-core.js`（提示词、输入过滤、检索查询）· `js/xiaoxing-client.js` / `js/xiaoxing-chat.js` 小星对话
- 体验与设置：`js/motion.js` 动态效果开关（`isReduced` / `flyDur` / `fadeMs`，新增动画请走它）· `js/save.js` 存档导出 / 导入（`sanitizeSave` 白名单校验；**新增存档字段要同步加白名单**）· `js/tts.js` 分句排队朗读（`stop()` 会触发 `onend`，界面按钮靠它复位）
- 数据：`data/cities.js`（91 城）、`data/landforms.js`（53 处地貌）、`data/world.js`（大洲、大洋、等级、XP）、`data/moon.js` / `mars.js` / `galaxy.js`（星球地标）、`data/recipes.js`（炼成配方）、`data/routes.js`（主题探险路线）、`data/landform-en.js`（地貌英文名，搜索用）；由脚本生成、不要手改：`data/knowledge.json`（`tools/build-knowledge.mjs`，**只能在末尾追加，保证旧事实 id 不变**）、`data/quests.json`、`data/mascots.json`、`data/general-facts.json`、`data/quizbank.json`
- 校验脚本（改了对应数据后运行）：`node tools/check-quests.mjs` · `check-mascots.mjs` · `check-recipes.mjs` · `check-planets.mjs` · `check-quizbank.mjs` · `measure-startup.mjs`（启动体积）
- 前端检查脚本（`tools/check-*.mjs`，单独运行某个脚本时先起 8000 端口静态服务器（check:fast / check:all 会自动起），PC 1400×860 + iPhone 13）：layout（可加尺寸参数，如 `667x375`）· a11y · keyboard · settings · chat · offline · tts · save · motion · routes · hint · search · badges · age-picker · onboard · shapes-fail。写新脚本的约定：① 点 `#btn-start` 前先 `waitForFunction(() => window.__game?.earth)`（否则点击会早于监听器）；② 首次启动的年龄选择层在 `navigator.webdriver` 下默认不弹，测试它加 `?agepick=1`；③ 云端软件渲染很慢，整套约 10 分钟，建议逐个运行；④ 需要停掉渲染循环时在页面里 `window.requestAnimationFrame = () => 0`
- 评测：`eval/`（见 `eval/README.md`）。开发集在 `eval/datasets/dev-*.json`，运行 `node eval/run.mjs --set dev-xxx --provider deepseek --k 3`；服务端要用 `RATE_LIMIT=100000 npm run start:cloud` 启动（否则默认限流会拦掉大部分样本）。**锁定集不得查看逐题结果**

## 规则
- 事实性内容只能来自知识库；虚构内容必须标注"虚构剧情"。
- 不绘制国界线（地图合规）。
- 风格遵循 `docs/风格指南.md`。
- 线上预览版本：claude.ai 页面（slug `8df8c14a-5703-46a8-ba00-3f01dadca1af`），使用 publish_files 增量更新。
- 节省额度：内容用脚本批量生成；少截图、少读图；一次写完整个文件。

## 自动开发（定时任务）
- 排班见 `AGENTS.md` 第 0 节：Claude 每天 4 轮 Sonnet 开发 + 1 轮 Opus 审查（Codex 12-18 起暂停，全部赛道由 Claude 负责），每轮连续干活直到没任务、碰到额度上限或满约 4 小时。全部推送到 **dev 分支**，main 只由用户合并。
- 代码仓库：https://github.com/frog1205/space-geo-game
