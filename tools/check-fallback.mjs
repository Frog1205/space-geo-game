import { chromium, devices } from '../tests/lib/pw.mjs';
import { existsSync } from 'node:fs';
// 兜底页检查：先起静态服务器（8000）。模拟方法：--disable-gpu --disable-3d-apis 关闭 WebGL；route.abort 拦截 data/cities.js 模拟资源失败
const exe=['/opt/pw-browsers/chromium', chromium.executablePath()].find(p=>existsSync(p));
for (const mode of ['nowebgl','loadfail']) {
  const b = await chromium.launch({ executablePath: exe, args: mode==='nowebgl' ? ['--no-sandbox','--disable-gpu','--disable-3d-apis','--disable-software-rasterizer'] : ['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 900, height: 700 } });
  const errs=[]; p.on('pageerror',e=>errs.push(String(e)));
  if (mode==='loadfail') await p.route('**/data/cities.js', r=>r.abort());
  await p.goto('http://localhost:8000/'); await p.waitForTimeout(2500);
  const vis = await p.evaluate(()=>({fb:!document.querySelector('#fallback').classList.contains('hidden'), msg:document.querySelector('#fb-title').textContent}));
  await p.click('#fb-chat'); await p.waitForTimeout(1200);
  const chat = await p.evaluate(()=>!document.querySelector('#chat').classList.contains('hidden'));
  console.log(mode, vis, 'chat', chat, 'pageerrors', errs.length, errs[0]||'');
  await b.close();
}
