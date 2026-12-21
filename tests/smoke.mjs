import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, devices } from './lib/pw.mjs';

// --base=<目录>：改为托管该目录（如 --base=dist 验证静态发布包），默认仓库根目录
const baseArg = process.argv.find((a) => a.startsWith('--base='));
const ROOT = baseArg ? resolve(baseArg.slice(7)) : resolve(fileURLToPath(new URL('..', import.meta.url)));
// --prefix=/space-geo-game/：把 ROOT 挂在该前缀下（模拟 GitHub Pages 项目页），前缀外一律 404
const prefixArg = process.argv.find((a) => a.startsWith('--prefix='));
const PREFIX = prefixArg ? '/' + prefixArg.slice(9).replace(/^\/+|\/+$/g, '') + '/' : '/';
const MIME = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webp': 'image/webp',
};

function startStaticServer() {
  const server = createServer((request, response) => {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      response.writeHead(405, { Allow: 'GET, HEAD' });
      response.end();
      return;
    }

    let pathname;
    try {
      pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    } catch {
      response.writeHead(400);
      response.end('Bad request');
      return;
    }
    if (pathname === '/favicon.ico') {
      response.writeHead(204);
      response.end();
      return;
    }
    if (!pathname.startsWith(PREFIX)) {
      response.writeHead(404);
      response.end('Not found');
      return;
    }
    pathname = '/' + pathname.slice(PREFIX.length);
    const relative = pathname === '/' ? 'index.html' : pathname.slice(1);
    const file = normalize(resolve(ROOT, relative));
    if (file !== ROOT && !file.startsWith(ROOT + sep)) {
      response.writeHead(403);
      response.end('Forbidden');
      return;
    }

    let size;
    try {
      size = statSync(file).size;
    } catch {
      response.writeHead(404);
      response.end('Not found');
      return;
    }
    response.writeHead(200, {
      'Cache-Control': 'no-store',
      'Content-Length': size,
      'Content-Type': MIME[extname(file).toLowerCase()] || 'application/octet-stream',
    });
    if (request.method === 'HEAD') response.end();
    else createReadStream(file).pipe(response);
  });

  return new Promise((resolveServer, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      server.removeListener('error', reject);
      resolveServer({
        server,
        url: `http://127.0.0.1:${server.address().port}`,
      });
    });
  });
}

async function assertPage(viewportName, contextOptions, baseUrl) {
  const browserCandidates = [
    chromium.executablePath(),
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    '/opt/pw-browsers/chromium',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ];
  const executablePath = browserCandidates.find((candidate) => candidate && existsSync(candidate));
  const launchOptions = {
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  };
  if (executablePath) launchOptions.executablePath = executablePath;
  const browser = await chromium.launch(launchOptions);
  const context = await browser.newContext(contextOptions);
  const page = await context.newPage();
  const consoleErrors = [];
  const pageErrors = [];
  const failedResponses = [];
  const kbRequests = [];
  const allPaths = [];
  page.on('request', (r) => { const u = new URL(r.url()); if (u.origin === new URL(baseUrl).origin) allPaths.push(u.pathname); });
  page.on('request', (r) => { if (r.url().includes('data/knowledge.json')) kbRequests.push(r.url()); });
  page.on('console', (message) => {
    // 小星 POST 在静态服务器上得到 405 / 501 时浏览器会打一条通用的资源加载错误，属预期
    if (message.type() === 'error' && !/status of (405|501)/.test(message.text())) consoleErrors.push(message.text());
  });
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('response', (response) => {
    // 静态服务器没有 /api：小星 POST 会得到 405 / 501，属于允许的响应（客户端会走离线作答）
    if (response.status() >= 400 && !(response.request().method() === 'POST' && response.url().includes('/api/'))) failedResponses.push(`${response.status()} ${response.url()}`);
  });

  try {
    await page.goto(`${baseUrl}${PREFIX}`, { waitUntil: 'load' });
    await page.locator('#btn-start').waitFor({ state: 'visible' });
    await page.locator('#btn-start').click();

    await page.waitForFunction(
      () => document.querySelector('#hub-tip')?.classList.contains('hidden') === false,
      null,
      { timeout: 5000 },
    );
    await page.evaluate(() => window.__game.enterEarth());
    await page.waitForFunction(
      () => document.querySelector('#layers')?.classList.contains('hidden') === false,
      null,
      { timeout: 15000 },
    );
    await page.waitForFunction(() => window.__game?.earth?.built === true, null, { timeout: 15000 });
    await page.evaluate(() => {
      const entry = [...window.__game.earth.items.values()].find(({ item }) => item.kind === 'continent');
      if (!entry) throw new Error('地球场景没有可打开的洲标签');
      window.__game.openCard(entry.item);
    });
    await page.locator('#card:not(.hidden)').waitFor({ state: 'visible' });
    const title = await page.locator('#card-title').textContent();
    if (!title?.trim()) throw new Error('信息卡片标题为空');


    // 小星：打开面板 → 点第一个预设问题 → 15 秒内出现带"知识来源"的回答 → Esc 关闭
    await page.evaluate(() => document.querySelector('#guide-chat').click());
    await page.locator('#chat:not(.hidden)').waitFor({ state: 'visible', timeout: 5000 });
    await page.locator('#chat .qchip').first().click();
    await page.waitForFunction(() => /知识来源/.test(document.querySelector('#chat .chat-log')?.textContent || ''), null, { timeout: 15000 });
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => document.querySelector('#chat')?.classList.contains('hidden'), null, { timeout: 3000 });
    if (kbRequests.length !== 1) throw new Error(`data/knowledge.json 应只请求 1 次，实际 ${kbRequests.length} 次`);

    if (PREFIX !== '/') {
      const stray = allPaths.filter((p) => !p.startsWith(PREFIX) && p !== '/favicon.ico');
      if (stray.length) throw new Error(`有请求没带前缀 ${PREFIX}：${[...new Set(stray)].join(', ')}`);
      const scope = await page.evaluate(async () => {
        const reg = await Promise.race([navigator.serviceWorker.ready, new Promise((r) => setTimeout(() => r(null), 10000))]);
        return reg ? reg.scope : null;
      });
      if (!scope || !scope.endsWith(PREFIX)) throw new Error(`Service Worker scope 不以 ${PREFIX} 结尾：${scope}`);
      // 第二次加载：断网 reload 仍能进入标题页
      await page.evaluate(async () => { if (!navigator.serviceWorker.controller) await new Promise((r) => { navigator.serviceWorker.addEventListener('controllerchange', r, { once: true }); setTimeout(r, 5000); }); });
      await page.reload({ waitUntil: 'load' }).catch(() => {});
      await context.setOffline(true);
      await page.reload({ waitUntil: 'load' });
      await page.locator('#btn-start').waitFor({ state: 'visible', timeout: 10000 });
      await context.setOffline(false);
    }

    if (consoleErrors.length || pageErrors.length || failedResponses.length) {
      throw new Error([
        ...consoleErrors.map((message) => `console.error: ${message}`),
        ...pageErrors.map((message) => `pageerror: ${message}`),
        ...failedResponses.map((message) => `response: ${message}`),
      ].join('\n'));
    }
    console.log(`smoke ${viewportName}: 通过${PREFIX !== '/' ? `（子路径 ${PREFIX}，SW 离线重载）` : ''}（进入地球、打开卡片、小星回答带来源并可 Esc 关闭、知识库只请求 1 次、无控制台错误）`);
  } finally {
    await context.close();
    await browser.close();
  }
}

const { server, url } = await startStaticServer();
try {
  await assertPage('PC 1400x860', { viewport: { width: 1400, height: 860 } }, url);
  await assertPage('iPhone 13', { ...devices['iPhone 13'] }, url);
} finally {
  await new Promise((resolveClose) => server.close(resolveClose));
}
