// 预渲染默认地球贴图：先在项目根目录启动静态服务器，再运行 node tools/bake-textures.cjs
const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const browser = await chromium.launch({ executablePath: fs.existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined, args: ['--no-sandbox'] });
  const page = await browser.newPage();
  await page.goto(process.env.URL || 'http://localhost:8000/index.html');
  for (const size of [4096, 2048]) {
    const data = await page.evaluate(async (size) => {
      const { paintEarth, loadShapes } = await import('/js/texture.js');
      await loadShapes();
      const c = paintEarth({ size, style: 'continent', oceans: true });
      return c.toDataURL('image/webp', 0.88);
    }, size);
    const buf = Buffer.from(data.split(',')[1], 'base64');
    fs.writeFileSync(`${__dirname}/../assets/earth-continent-${size}.webp`, buf);
    console.log(size, (buf.length / 1024).toFixed(0) + 'KB');
  }
  await browser.close();
})();
