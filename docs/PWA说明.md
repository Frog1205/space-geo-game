# PWA 离线与安装

- 文件：`manifest.webmanifest`、`sw.js`、`assets/icon*.{svg,png}`；`js/boot.js` 在 http(s) 下注册 Service Worker。
- 策略：`/api/` 和非 GET 请求一律走网络（小星对话不会被缓存）；`data/`、`assets/`、`lib/` 缓存优先；html / css / js 网络优先，断网时回退缓存。
- **更新缓存**：改了任何前端文件后、部署前运行 `node tools/build-sw.mjs`。它按文件内容哈希生成新的 `VERSION` 和预缓存清单；用户下次访问时新 SW 激活，并自动删除旧版本缓存（已验证：版本变化后旧缓存被清除）。忘记运行也不会白屏——html / css / js 是网络优先，只是离线时可能拿到旧版本。
- 检查：`node tools/check-offline.mjs`（先起静态服务器；验证预缓存、断网刷新能进地球、`/api/` 不入缓存）。
- 注意：新增 `data/*.js|json` 后需要重新运行 build-sw 才会进入预缓存清单（未进清单的文件首次访问时仍会被运行时缓存）。
