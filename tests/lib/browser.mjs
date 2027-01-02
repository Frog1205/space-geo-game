// 浏览器检查脚本统一入口（T-检查脚本稳定性）：
// ① 统一启动参数（软件 WebGL）与浏览器路径回退（预装 chromium → playwright 自带 → 系统 chrome）
// ② 默认屏蔽 Service Worker（否则缓存里的知识库会让"失败重试"之类用例不稳定）；需要 SW 的脚本显式传 serviceWorkers: 'allow'（如 check-offline）
// ③ enterEarth：进入地球的等待放宽到 120 秒并失败后重试 1 次（云端软件渲染偶发很慢）
import { existsSync } from 'node:fs';
import { chromium, devices } from './pw.mjs';
export { chromium, devices };

export const BROWSER_PATHS = ['/opt/pw-browsers/chromium', '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome'];
export const WEBGL_ARGS = ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
const safeExists = (p) => { try { return !!p && existsSync(p); } catch { return false; } };
export const browserPath = () => BROWSER_PATHS.find(safeExists) || [chromium.executablePath()].find(safeExists);

export async function launchBrowser({ args = WEBGL_ARGS, extraArgs = [], ...rest } = {}) {
  const exe = browserPath();
  const browser = await chromium.launch({ ...(exe ? { executablePath: exe } : {}), args: [...args, ...extraArgs], ...rest });
  const withSW = (opts = {}) => ({ serviceWorkers: 'block', ...opts });
  const newContext = browser.newContext.bind(browser), newPage = browser.newPage.bind(browser);
  browser.newContext = (opts) => newContext(withSW(opts));
  browser.newPage = (opts) => newPage(withSW(opts));
  return browser;
}

// 从标题页点"开始探索"→ 枢纽 → 进入地球；失败重试 1 次（刷新页面后再来）
export async function enterEarth(page, { timeout = 120000, url } = {}) {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      if (attempt && url) await page.goto(url);
      if (await page.evaluate(() => window.__game?.earth?.built === true)) return;
      await page.waitForSelector('#btn-start', { state: 'visible', timeout });
      if (await page.locator('#btn-start').isVisible()) await page.click('#btn-start');
      await page.waitForFunction(() => window.__game?.hub, null, { timeout });
      await page.evaluate(() => window.__game.enterEarth());
      await page.waitForFunction(() => window.__game?.earth?.built === true, null, { timeout });
      return;
    } catch (e) { if (attempt) throw e; }
  }
}

// 等画面稳定：加载层消失，且 sel 内没有正在播放的有限动画（弹层 pop 播到一半时尺寸会偏小，造成误报）。超时不抛错，由后续断言判断
export async function settled(page, sel = 'body', timeout = 30000) {
  await page.waitForFunction((sel) => {
    if (document.querySelector('#loading:not(.hidden)')) return false;
    const e = document.querySelector(sel); if (!e) return false;
    return ![e, ...e.querySelectorAll('.modal-box')].some((x) => x.getAnimations().some((a) => a.playState === 'running' && a.effect.getComputedTiming().iterations !== Infinity));
  }, sel, { timeout }).catch(() => {});
}
