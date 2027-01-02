// Q89：改动文件 → 相关检查脚本映射（npm run check:fast 使用）。
// 规则：每个 tools/check-*.mjs 必须出现在 MAP / CORE 之一，或在 FULL_ONLY（只在 check:all 里跑）里；`node tools/fast-checks.mjs --verify` 会断言这一点（已放进 npm test）。
// CORE 约 6–7 分钟（a11y 15s、hit-test ≈130s、layout 99s、toast 42s、settings 18s、offline 53s、keyboard 48s、其余 <1s；save 156s 只在 progress/save 改动时跑）
export const CORE = ['check-sw-fresh', 'check-budget', 'check-a11y', 'check-hit-test', 'check-layout', 'check-toast', 'check-settings', 'check-offline', 'check-keyboard'];
// 每项 [正则, 默认运行的快脚本, --thorough 才加跑的慢脚本]
export const MAP = [
  [/^js\/(ceremony|stamps|audio|ui-card|ui-passport|main)/, ['check-ceremony']],
  [/^js\/(icons|ui-passport|craft|ui-daily|ui-card)|^index\.html/, ['check-icons']],
  [/^css\//, ['check-contrast', 'check-bigtext', 'check-hud-fit', 'check-safe-area', 'check-overscroll'], ['check-elder', 'check-overlay-stack', 'check-touch', 'check-orientation', 'check-css-snapshot']],
  [/^js\/(ui-|overlays|guess|daily|craft|postcard)/, ['check-a11y', 'check-hit-test', 'check-overlay-stack', 'check-overlay-classes', 'check-elder', 'check-craft-book', 'check-daily-share', 'check-guess', 'check-postcard', 'check-search', 'check-hint', 'check-focus', 'check-review-ui']],
  [/^js\/(xiaoxing|knowledge)|^server\//, ['check-chat', 'check-chat-limit', 'check-chat-layout', 'check-chat-latency', 'check-a11y-chat', 'check-static-xiaoxing', 'check-cost-cap']],
  [/^js\/(earth|hub|planet|models|texture|moon|mars|galaxy|motion)/, ['check-perf', 'check-planet-lazy', 'check-planets', 'check-keyboard', 'check-resize', 'check-leak', 'check-hit-test', 'check-stress-click', 'check-reduce-motion', 'check-motion', 'check-zoom', 'check-visibility', 'check-shapes-fail', 'check-slow-start', 'check-memory']],
  [/^js\/(progress|save|state-normalize)/, ['check-save', 'check-badges', 'check-storage-fail', 'check-daily-share', 'check-age-picker', 'check-onboard']],
  [/^js\/(audio|tts)/, ['check-tts', 'check-settings']],
  [/^(sw\.js|manifest\.webmanifest|js\/boot|index\.html)/, ['check-offline', 'check-fallback', 'check-sw-fresh', 'check-lazy-fail', 'check-preload', 'check-title', 'check-failures', 'check-error-guard', 'check-budget']],
  [/^js\/(main|feedback|help|back)/, ['check-back-button', 'check-help', 'check-feedback', 'check-error-guard', 'check-stress-click', 'check-toast']],
  [/^data\/(quests|mascots|quizbank|recipes|routes|region-grid|moon|mars|galaxy|knowledge)/, ['check-quests', 'check-mascots', 'check-quizbank', 'check-recipes', 'check-planets', 'check-routes', 'check-region-grid', 'check-region-grid-fresh', 'check-review', 'check-fiction-label', 'check-map-compliance']],
  [/^(tools\/check-|tests\/)/, []],   // 改了检查脚本本身：由 fast-checks 额外只跑被改动的那个脚本
];
// 只在 check:all 里跑（体积大 / 与具体文件无关 / 需要额外环境）：
export const FULL_ONLY = ['check-manual-checklist'];
