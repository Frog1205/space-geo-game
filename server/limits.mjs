// 成本相关上限：全部集中在这里（Q55）。环境变量可覆盖每日上限。
export const MAX_OUTPUT_TOKENS = 1024;      // 每次请求的输出 token 上限（回答本身限制在 150 字内，留余量）
export const MAX_HISTORY_TURNS = 6;         // 发送给模型的历史消息条数
export const MAX_HISTORY_CHARS = 2400;      // 历史消息总字符数
// 环境变量写错（非正整数）时回退默认值，避免 NaN 让上限失效（n >= NaN 恒为 false）
const posInt = (v, d) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? Math.floor(n) : d; };
export const DAILY_LIMIT_PER_IP = posInt(process.env.DAILY_LIMIT_PER_IP, 100);
export const DAILY_LIMIT_TOTAL = posInt(process.env.DAILY_LIMIT_TOTAL, 5000);

// 按 UTC 日期归零的每日计数器；now 可注入，便于测试"次日归零"
export function createDailyLimiter({ perIp = DAILY_LIMIT_PER_IP, total = DAILY_LIMIT_TOTAL, now = () => Date.now() } = {}) {
  let day = '', all = 0, byIp = new Map();
  const roll = () => {
    const d = new Date(now()).toISOString().slice(0, 10);
    if (d !== day) { day = d; all = 0; byIp = new Map(); }
  };
  return {
    // 返回 'ok' | 'ip' | 'total'；只有 'ok' 才计数
    take(ip) {
      roll();
      if (all >= total) return 'total';
      const n = byIp.get(ip) || 0;
      if (n >= perIp) return 'ip';
      byIp.set(ip, n + 1); all++;
      return 'ok';
    },
  };
}

// 历史裁剪：保留最近 MAX_HISTORY_TURNS 条，总字符超限时从最早的开始丢，并保证以 user 开头
export function capHistory(history) {
  let out = history.slice(-MAX_HISTORY_TURNS);
  const size = h => h.reduce((s, m) => s + m.content.length, 0);
  while (out.length && size(out) > MAX_HISTORY_CHARS) out = out.slice(1);
  while (out.length && out[0].role !== 'user') out = out.slice(1);
  return out;
}

// 客户端 IP：仅当 TRUST_PROXY=1（部署在一层可信反向代理后）时取 X-Forwarded-For **最右侧**——那一项是可信代理追加的真实对端地址；
// 最左侧由客户端自己填写，取它会让玩家每次换一个伪造值就绕过限流（2026-12-19 Opus 审查修复）。未设置时忽略该头。
// CLIENT_IP_HEADER（如 fly-client-ip、cf-connecting-ip）：平台边缘代理写入的专用真实 IP 头，设置后优先读它（值 ≤ 64 字符且只含 IP 字符），无效则回到下面的逻辑。
export function clientIp(req, env = process.env) {
  const hn = String(env.CLIENT_IP_HEADER || '').trim().toLowerCase();
  if (/^[a-z0-9-]{1,40}$/.test(hn)) {
    const v = String(req.headers[hn] || '').trim();
    if (v && v.length <= 64 && /^[0-9a-fA-F:.]+$/.test(v)) return v;
  }
  if (env.TRUST_PROXY === '1') {
    const xff = String(req.headers['x-forwarded-for'] || '').split(',').map(x => x.trim()).filter(Boolean).at(-1);
    if (xff) return xff.slice(0, 64);
  }
  return req.socket.remoteAddress || '?';
}
