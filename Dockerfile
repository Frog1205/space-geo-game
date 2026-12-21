# 星图旅人：静态游戏 + 小星服务端（Node 20+）
FROM node:20-slim
WORKDIR /app
COPY . .
# Claude SDK 在 server/package.json 里是 optionalDependencies：可选包装不上时 npm 自己跳过，其余错误（锁文件损坏、网络失败）会让构建失败；没有 SDK 时只是 Claude 供应商不可用
RUN cd server && npm ci --omit=dev
ENV PORT=8787 NODE_ENV=production
# 部署在反向代理（Nginx / 云平台入口）后请设置 TRUST_PROXY=1；API Key 一律通过运行时环境变量传入，不要写进镜像
EXPOSE 8787
USER node
HEALTHCHECK --interval=30s --timeout=3s CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server/index.mjs"]
