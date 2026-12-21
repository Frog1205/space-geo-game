import { MAX_OUTPUT_TOKENS } from './limits.mjs';
// 小星大模型供应商适配层：DeepSeek、Kimi、Claude、Grok + 模拟供应商
// 每个供应商都实现 stream(system, messages, signal)，以异步生成器的形式逐段返回文本；最后可能返回一个 { usage } 对象（token 用量）。

const env = process.env;

// DeepSeek、Kimi、Grok 都提供 OpenAI 兼容的 Chat Completions 接口
const COMPAT = {
  deepseek: {
    label: 'DeepSeek', keyEnv: 'DEEPSEEK_API_KEY',
    base: () => env.DEEPSEEK_BASE_URL || 'https://api.deepseek.com',
    model: () => env.DEEPSEEK_MODEL || 'deepseek-chat',
  },
  kimi: {
    label: 'Kimi', keyEnv: 'MOONSHOT_API_KEY',
    base: () => env.KIMI_BASE_URL || 'https://api.moonshot.cn/v1',
    model: () => env.KIMI_MODEL || 'kimi-k2-turbo-preview',
  },
  grok: {
    label: 'Grok', keyEnv: 'XAI_API_KEY',
    base: () => env.GROK_BASE_URL || 'https://api.x.ai/v1',
    model: () => env.GROK_MODEL || 'grok-4',
  },
};

async function* streamCompat(cfg, system, messages, signal) {
  const res = await fetch(`${cfg.base()}/chat/completions`, {
    method: 'POST', signal,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${env[cfg.keyEnv]}` },
    body: JSON.stringify({ model: cfg.model(), stream: true, stream_options: { include_usage: true }, max_tokens: MAX_OUTPUT_TOKENS, messages: [{ role: 'system', content: system }, ...messages] }),
  });
  if (!res.ok || !res.body) {
    const detail = (await res.text().catch(() => '')).slice(0, 200);
    throw new Error(`${cfg.label} HTTP ${res.status} ${detail}`);
  }
  const decoder = new TextDecoder();
  let buf = '';
  for await (const chunk of res.body) {
    buf += decoder.decode(chunk, { stream: true });
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).trim();
      buf = buf.slice(i + 1);
      if (!line.startsWith('data:')) continue;
      const data = line.slice(5).trim();
      if (data === '[DONE]') return;
      try {
        const obj = JSON.parse(data);
        const delta = obj.choices?.[0]?.delta?.content;
        if (delta) yield delta;
        if (obj.usage) yield { usage: { input: obj.usage.prompt_tokens, output: obj.usage.completion_tokens, cached: obj.usage.prompt_cache_hit_tokens || 0 } };
      } catch { /* 忽略无法解析的心跳行 */ }
    }
  }
}

// Claude：使用 Anthropic 官方 SDK。默认 Claude Haiku 5.5（成本低，适合聊天）
const CLAUDE_MODEL = () => env.CLAUDE_MODEL || 'claude-haiku-5-5';
let anthropic = null;
async function* streamClaude(system, messages, signal) {
  if (!anthropic) {
    let mod;
    try { mod = await import('@anthropic-ai/sdk'); } catch { throw new Error('未安装 @anthropic-ai/sdk（可选依赖），Claude 供应商不可用，自动切换下一家'); }
    anthropic = new mod.default();
  }
  // 惰性加载：未使用 Claude 时无需安装 SDK；从 ANTHROPIC_API_KEY 读取凭据
  const model = CLAUDE_MODEL();
  const params = {
    model,
    max_tokens: MAX_OUTPUT_TOKENS,
    system,
    messages,
    output_config: { effort: env.CLAUDE_EFFORT || 'low' }, // 聊天场景用 low，降低延迟和成本
  };
  // Haiku 不支持服务端拒答回退；换成 Opus / Sonnet / Fable 时自动开启
  const fallback = /opus-5|sonnet-5-5|fable-5/.test(model);
  const stream = fallback
    ? anthropic.beta.messages.stream({ ...params, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' }, { signal })
    : anthropic.messages.stream(params, { signal });
  for await (const event of stream) {
    if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') yield event.delta.text;
  }
  const final = await stream.finalMessage();
  if (final.usage) yield { usage: { input: final.usage.input_tokens, output: final.usage.output_tokens, cached: final.usage.cache_read_input_tokens || 0 } };
  if (final.stop_reason === 'refusal') yield '\n这个问题小星不能回答，换个地理问题考考我吧！\n【来源 无】';
}

export const PROVIDERS = {
  deepseek: { label: 'DeepSeek', configured: () => !!env.DEEPSEEK_API_KEY, model: COMPAT.deepseek.model, stream: (s, m, sig) => streamCompat(COMPAT.deepseek, s, m, sig) },
  kimi: { label: 'Kimi', configured: () => !!env.MOONSHOT_API_KEY, model: COMPAT.kimi.model, stream: (s, m, sig) => streamCompat(COMPAT.kimi, s, m, sig) },
  claude: { label: 'Claude', configured: () => !!env.ANTHROPIC_API_KEY, model: CLAUDE_MODEL, stream: streamClaude },
  grok: { label: 'Grok', configured: () => !!env.XAI_API_KEY, model: COMPAT.grok.model, stream: (s, m, sig) => streamCompat(COMPAT.grok, s, m, sig) },
};

// 供应商优先级：请求指定的 → XIAOXING_PROVIDERS 环境变量顺序 → 默认顺序；只保留已配置 Key 的
export function providerChain(requested) {
  const order = (env.XIAOXING_PROVIDERS || 'deepseek,kimi,claude,grok').split(',').map(s => s.trim()).filter(Boolean);
  if (requested && PROVIDERS[requested]) order.unshift(requested);
  return [...new Set(order)].filter(id => PROVIDERS[id]?.configured());
}

export function providerStatus() {
  return Object.entries(PROVIDERS).map(([id, p]) => ({ id, label: p.label, model: p.model(), configured: p.configured() }));
}
