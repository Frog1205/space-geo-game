// Q18 减弱动效与静音回归。先起静态服务器（8000）。
// ① prefers-reduced-motion: reduce 下：html.reduce-motion、CSS 动画 / 过渡时长收敛、地球不自转、进入枢纽 / 地球无报错；
// ② 对照：正常模式下有自转；③ 设置里关闭音效后点按钮 / 开卡片不创建任何发声节点；开启时会创建（保证检测有效）。
import { chromium } from '../tests/lib/pw.mjs';
import { existsSync } from 'node:fs';
const url = process.argv.find(a => a.startsWith('http')) || 'http://localhost:8000/';
const exe = ['/opt/pw-browsers/chromium', chromium.executablePath()].find(p => existsSync(p));
const b = await chromium.launch({ ...(exe ? { executablePath: exe } : {}), args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
let bad = 0, n = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log('  ✗', m); } };
const probe = () => { window.__osc = 0; for (const k of ['AudioContext', 'webkitAudioContext']) { const A = window[k]; if (!A) continue; const o = A.prototype.createOscillator; A.prototype.createOscillator = function () { window.__osc++; return o.apply(this, arguments); }; } };

async function session(label, { reducedMotion, sound, motion }) {
  console.log('【' + label + '】');
  const ctx = await b.newContext({ viewport: { width: 1200, height: 800 }, reducedMotion, serviceWorkers: 'block' });
  await ctx.addInitScript(probe);
  await ctx.addInitScript(([s, m]) => { try { if (!localStorage.getItem('xingtu-progress-v1')) localStorage.setItem('xingtu-progress-v1', JSON.stringify({ xp: 100000, ageAsked: true, onboarded: true, settings: { sound: s, ...(m ? { motion: m } : {}) } })); } catch {} }, [sound, motion]);
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && !/501/.test(m.text()) && errs.push(m.text()));
  await p.goto(url); await p.waitForSelector('#btn-start'); await p.waitForFunction(() => window.__game?.hub);
  await p.click('#btn-start'); await p.waitForTimeout(800);
  await p.evaluate(() => window.__game.enterEarth());
  await p.waitForFunction(() => window.__game.earth.active && !window.__game.earth.fly, null, { timeout: 90000 }); await p.waitForTimeout(500);
  await p.evaluate(() => { const e = window.__game.earth; window.__game.openCard([...e.items.values()].find(x => x.item.kind === 'city').item); }); await p.waitForTimeout(600);
  await p.click('#card-close').catch(() => {}); await p.waitForTimeout(300);
  const r = await p.evaluate(async () => {
    const css = [...document.styleSheets].flatMap(s => { try { return [...s.cssRules]; } catch { return []; } });
    const els = [...document.querySelectorAll('body *')];
    const long = els.filter(e => { const s = getComputedStyle(e); const d = (v) => Math.max(...v.split(',').map(x => parseFloat(x) * (x.includes('ms') ? 1 : 1000))); return (s.animationName !== 'none' && d(s.animationDuration) > 600) || d(s.transitionDuration) > 600; }).map(e => (e.id || e.className || e.tagName) + '').slice(0, 5);
    const ctl = window.__game.earth.controls;
    return { cls: document.documentElement.classList.contains('reduce-motion'), long, osc: window.__osc, auto: ctl.autoRotate };
  });
  await p.waitForTimeout(11500);   // 超过空闲 10 秒阈值后再看自转
  r.autoLater = await p.evaluate(() => window.__game.earth.controls.autoRotate);
  ok(!errs.length, `${label}：控制台错误 ${errs.slice(0, 2).join(' | ')}`);
  await ctx.close(); return r;
}
const a = await session('系统减弱动效', { reducedMotion: 'reduce', sound: false });
ok(a.cls, '应加 html.reduce-motion'); ok(!a.long.length, '仍有 >0.6 秒的动画 / 过渡：' + a.long.join(','));
ok(!a.auto && !a.autoLater, '减弱动效时地球不应自转'); ok(a.osc === 0, `静音时创建了 ${a.osc} 个发声节点`);
const c = await session('设置强制减少（系统正常）', { reducedMotion: 'no-preference', sound: false, motion: 'reduce' });
ok(c.cls && !c.autoLater, '设置为"减少"时应生效');
const d = await session('正常动效 + 声音开启', { reducedMotion: 'no-preference', sound: true });
ok(!d.cls, '正常模式不应有 reduce-motion'); ok(d.autoLater, '正常模式空闲后应自转（对照）'); ok(d.osc > 0, '开启音效时应创建发声节点（检测有效性对照）');
console.log(`${n - bad}/${n} 项通过`);
await b.close(); process.exit(bad ? 1 : 0);
