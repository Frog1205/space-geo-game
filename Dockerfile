# 星图旅人：静态游戏 + 小星服务端（Node 20+）
FROM node:20-slim
WORKDIR /app
COPY . .
# Claude 供应商需要 SDK；其余供应商不需要，安装失败也不影响启动
RUN cd server && npm ci --omit=dev || true
ENV PORT=8787 NODE_ENV=production
# 部署在反向代理（Nginx / 云平台入口）后请设置 TRUST_PROXY=1；API Key 一律通过运行时环境变量传入，不要写进镜像
EXPOSE 8787
USER node
HEALTHCHECK --interval=30s --timeout=3s CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server/index.mjs"]
