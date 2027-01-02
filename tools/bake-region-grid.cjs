// 烘焙点击识别用区域图 → data/region-grid.js（行程编码）。先启动静态服务器，再运行 node tools/bake-region-grid.cjs
const { chromium } = require('playwright');
const fs = require('fs');
const regionSrc = require('./lib/region-src.cjs');
(async () => {
  const browser = await chromium.launch({ executablePath: require('fs').existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined, args: ['--no-sandbox'] });
  const page = await browser.newPage();
  await page.goto(process.env.URL || 'http://localhost:8000/index.html');
  const g = await page.evaluate(async () => {
    const t = await import('/js/texture.js');
    await t.loadShapes();
    const m = t.buildIdMap();
    return { w: m.w, h: m.h, ids: Array.from(m.ids) };
  });
  const out = [];
  let i = 0;
  while (i < g.ids.length) {
    let j = i; while (j < g.ids.length && g.ids[j] === g.ids[i] && j - i < 8192) j++;
    const v = ((j - i - 1) << 3) | g.ids[i]; out.push(v & 255, v >> 8); i = j;
  }
  const b64 = Buffer.from(out).toString('base64');
  fs.writeFileSync(`${__dirname}/../data/region-grid.js`,
    `// 点击识别区域图（0=水体，1–7=大洲序号），由 tools/bake-region-grid.cjs 生成，请勿手改\nexport const REGION_GRID = { w: ${g.w}, h: ${g.h}, src: '${regionSrc()}', runs: '${b64}' };\n`);
  console.log('runs', out.length / 2, (b64.length / 1024).toFixed(1) + 'KB');
  await browser.close();
})();
