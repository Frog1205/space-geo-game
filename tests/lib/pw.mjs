// Playwright 统一入口：ESM 的 import 不读 NODE_PATH，本地 node_modules 没装 playwright 时
// 回退到 createRequire（会读 NODE_PATH，云端预装的全局 playwright 在那里）。
import { createRequire } from 'node:module';
let pw;
try { pw = await import('playwright'); } catch { pw = createRequire(import.meta.url)('playwright'); }
const m = pw.default?.chromium ? pw.default : pw;
export const chromium = m.chromium;
export const devices = m.devices;
