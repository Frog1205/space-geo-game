// 月球 Lite 场景：程序化卡通月球 + 15 个地标 + 标签 + 交互（旋转 / 点击 / 飞过去）。数据见 data/moon.js
import * as THREE from 'three';
import { OrbitControls } from '../lib/OrbitControls.js';
import { lonLatToVec } from './earth.js';
import { MOON, MOON_TYPES } from '../data/moon.js';
import { progress } from './progress.js';

const R = 1;
// 月海（卡通示意位置与大小）：[纬度, 经度, 半径（度）]
const MARIA = [[18, -57, 24], [32.8, -15.6, 13], [28, 17.5, 8], [8.5, 31.4, 9], [17, 59, 6], [-21, -16, 10], [-4, 52, 8], [-15, 34, 5], [-53, -169, 22]];

export function paintMoon(size = 2048) {
  const W = size, H = size / 2, c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  ctx.fillStyle = '#d9d7e2'; ctx.fillRect(0, 0, W, H);
  const px = (lon) => (lon + 180) / 360 * W, py = (lat) => (90 - lat) / 180 * H;
  // 月海：深色柔和斑块（经度方向按纬度拉伸）
  for (const [lat, lon, r] of MARIA) {
    ctx.save();
    ctx.translate(px(lon), py(lat));
    ctx.scale(1 / Math.max(0.25, Math.cos(lat * Math.PI / 180)), 1);
    const rr = r / 180 * H;
    const g = ctx.createRadialGradient(0, 0, rr * 0.2, 0, 0, rr);
    g.addColorStop(0, '#8f8ca3'); g.addColorStop(0.8, '#9b98ad'); g.addColorStop(1, 'rgba(155,152,173,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, rr, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  // 环形山：圆圈 + 内部阴影
  const crater = (lat, lon, r, bold) => {
    const s = 1 / Math.max(0.25, Math.cos(lat * Math.PI / 180)), rr = r / 180 * H;
    ctx.save(); ctx.translate(px(lon), py(lat)); ctx.scale(s, 1);
    ctx.fillStyle = 'rgba(120,116,140,0.35)'; ctx.beginPath(); ctx.arc(0, 0, rr, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = bold ? '#fff' : 'rgba(255,255,255,0.7)'; ctx.lineWidth = bold ? 3 : 2; ctx.stroke();
    ctx.restore();
  };
  for (let i = 0; i < 260; i++) crater(rnd() * 170 - 85, rnd() * 360 - 180, 0.6 + rnd() * rnd() * 4.5, false);
  for (const m of MOON) if (m.type === 'crater') crater(m.lat, m.lon, 2.2, true);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

function marker(type) {
  const g = new THREE.Group(), col = MOON_TYPES[type].color;
  const mat = new THREE.MeshLambertMaterial({ color: col });
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.4, 8), new THREE.MeshLambertMaterial({ color: 0x1b2552 })); pole.position.y = 0.7;
  const top = new THREE.Mesh(new THREE.SphereGeometry(0.34, 14, 10), mat); top.position.y = 1.55;
  if (type === 'landing') { const flag = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.5, 0.05), mat); flag.position.set(0.42, 1.2, 0); g.add(pole, flag); }
  else g.add(pole, top);
  return g;
}

export class MoonScene {
  constructor(renderer, { labelRoot, onPick }) {
    this.renderer = renderer; this.labelRoot = labelRoot; this.onPick = onPick;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(40, 1, 0.01, 100);
    this.camera.position.set(0, 0.6, 3.4);
    this.items = new Map(); this.markers = []; this.selected = null; this.hovered = null;
    this.fly = null; this.idleTimer = 0; this.time = 0; this.built = false; this.active = false;
  }
  build() {
    if (this.built) return; this.built = true;
    const { scene, camera } = this;
    scene.add(new THREE.AmbientLight(0xffffff, 1.5));
    const sun = new THREE.DirectionalLight(0xffffff, 1.9); sun.position.set(-2, 2.5, 3); camera.add(sun); scene.add(camera);
    const pts = [];
    for (let i = 0; i < 1600; i++) { const v = new THREE.Vector3().randomDirection().multiplyScalar(30 + Math.random() * 20); pts.push(v.x, v.y, v.z); }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    scene.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 0.12 })));
    this.globe = new THREE.Mesh(new THREE.SphereGeometry(R, 96, 72), new THREE.MeshLambertMaterial({ map: paintMoon(this.small() ? 1024 : 2048) }));
    scene.add(this.globe);
    scene.add(new THREE.Mesh(new THREE.SphereGeometry(R * 1.012, 64, 48), new THREE.MeshBasicMaterial({ color: 0x1b2552, side: THREE.BackSide })));
    const up = new THREE.Vector3(0, 1, 0);
    this.markerGroup = new THREE.Group(); scene.add(this.markerGroup);
    for (const m of MOON) {
      const obj = marker(m.type), n = lonLatToVec(m.lon, m.lat).normalize();
      obj.position.copy(n.clone().multiplyScalar(R + 0.002)); obj.quaternion.setFromUnitVectors(up, n);
      obj.userData.base = 0.045; this.markerGroup.add(obj);
      const item = { ...m, kind: 'moon', icon: MOON_TYPES[m.type].icon };
      const el = document.createElement('div'); el.className = 'lbl lbl-land';
      el.innerHTML = `<span class="i">${item.icon}</span><span class="t">${m.name}</span><span class="s"></span>`; this.labelRoot.appendChild(el);
      const entry = { item, obj, el, pos: lonLatToVec(m.lon, m.lat, R * 1.01), w: 0, h: 0, shown: false };
      this.items.set(m.id, entry); this.markers.push(entry);
      el.addEventListener('click', (e) => { e.stopPropagation(); this.pickItem(entry); });
      this.refreshLabel(entry);
    }
    const controls = this.controls = new OrbitControls(camera, this.renderer.domElement);
    Object.assign(controls, { enablePan: false, enableDamping: true, dampingFactor: 0.08, minDistance: 1.22, maxDistance: 6, zoomSpeed: 0.8, autoRotate: true, autoRotateSpeed: 0.35, enabled: false });
    controls.addEventListener('start', () => { this.idleTimer = 0; controls.autoRotate = false; this.fly = null; });
    this.bindPointer();
  }
  small() { return Math.min(window.innerWidth, window.innerHeight) < 700 || /Mobi|Android/i.test(navigator.userAgent); }
  refreshLabel(e) { const f = progress.isFound(e.item.id); e.el.classList.toggle('found', f); e.el.querySelector('.s').textContent = f ? '✓' : '✦'; }
  refreshAllLabels() { this.items.forEach(e => this.refreshLabel(e)); }
  bindPointer() {
    const dom = this.renderer.domElement; let down = null;
    dom.addEventListener('pointerdown', (e) => { if (this.active) down = { x: e.clientX, y: e.clientY, t: performance.now() }; });
    dom.addEventListener('pointerup', (e) => {
      if (!this.active || !down) return;
      if (Math.hypot(e.clientX - down.x, e.clientY - down.y) < 7 && performance.now() - down.t < 600) {
        const m = this.nearest(e.clientX, e.clientY, e.pointerType === 'touch' ? 34 : 24); if (m) this.pickItem(m);
      }
      down = null;
    });
  }
  screenPos(v) { const p = v.clone().project(this.camera); return { x: (p.x + 1) / 2 * this.w, y: (1 - p.y) / 2 * this.h }; }
  facing(v) { return this.camera.position.dot(v) > v.lengthSq() * 1.01; }
  nearest(x, y, radius) {
    let best = null, bd = radius;
    for (const m of this.markers) { if (!this.facing(m.pos)) continue; const s = this.screenPos(m.pos), d = Math.hypot(s.x - x, s.y - y); if (d < bd) { bd = d; best = m; } }
    return best;
  }
  pickItem(entry) { this.idleTimer = 0; this.controls.autoRotate = false; this.onPick && this.onPick(entry.item, { lon: entry.item.lon, lat: entry.item.lat }); }
  select(id) {
    if (this.selected) this.selected.el.classList.remove('active');
    this.selected = id ? this.items.get(id) || null : null;
    if (this.selected) this.selected.el.classList.add('active');
  }
  flyTo(lon, lat, dist) {
    const from = this.camera.position.clone(), d0 = from.length();
    this.fly = { q0: from.clone().normalize(), q1: lonLatToVec(lon, lat).normalize(), d0, d1: dist ?? Math.min(d0, 2.1), t: 0, dur: 1.3 };
    this.controls.autoRotate = false; this.idleTimer = 0;
  }
  enter() {
    this.build(); this.active = true; this.controls.enabled = true; this.labelRoot.style.display = 'block';
    this.camera.position.setLength(5.8);
    this.fly = { q0: this.camera.position.clone().normalize(), q1: lonLatToVec(10, 15).normalize(), d0: 5.8, d1: this.w / this.h < 0.8 ? 4.0 : 3.1, t: 0, dur: 2.0 };
    this.refreshAllLabels(); requestAnimationFrame(() => this.measure());
  }
  exit() { this.active = false; if (this.controls) this.controls.enabled = false; this.labelRoot.style.display = 'none'; }
  measure() { this.items.forEach(e => { e.w = e.el.offsetWidth || 60; e.h = e.el.offsetHeight || 20; }); }
  resize(w, h) { this.w = w; this.h = h; this.camera.aspect = w / h; this.camera.fov = w / h < 0.8 ? 52 : 40; this.camera.updateProjectionMatrix(); }
  update(dt) {
    if (!this.built) return;
    this.time += dt; const cam = this.camera, controls = this.controls;
    if (this.fly) {
      const f = this.fly; f.t = Math.min(1, f.t + Math.min(dt, 0.12) / f.dur);
      const e = f.t < 0.5 ? 4 * f.t ** 3 : 1 - (-2 * f.t + 2) ** 3 / 2;
      const q = new THREE.Quaternion().setFromUnitVectors(f.q0, f.q1);
      const dir = f.q0.clone().applyQuaternion(new THREE.Quaternion().slerp(q, e));
      cam.position.copy(dir.multiplyScalar(f.d0 + (f.d1 - f.d0) * e + Math.sin(e * Math.PI) * Math.min(0.8, f.q0.angleTo(f.q1) * 0.5)));
      cam.lookAt(0, 0, 0); if (f.t >= 1) this.fly = null;
    }
    const dist = cam.position.length(); controls.rotateSpeed = 0.18 + (dist - 1) * 0.22;
    this.idleTimer += dt; if (this.idleTimer > 10 && !this.selected && !this.fly) controls.autoRotate = true;
    controls.update();
    const k = THREE.MathUtils.clamp(Math.sqrt(dist / 3), 0.62, 1.2);
    for (const m of this.markers) {
      let s = m.obj.userData.base * k; if (m === this.selected) s *= 1.25 + Math.sin(this.time * 6) * 0.12; m.obj.scale.setScalar(s);
    }
    const placed = [], overlaps = (x, y, w, h) => placed.some(r => x < r.x + r.w && x + w > r.x && y < r.y + r.h && y + h > r.y);
    for (const e of this.markers) {
      let want = this.facing(e.pos);
      if (want) {
        const s = this.screenPos(e.pos), x = s.x - e.w / 2, y = s.y - e.h - 10;
        if (e !== this.selected && (x < -e.w || x > this.w || y < -e.h || y > this.h || overlaps(x, y, e.w, e.h))) want = false;
        else { placed.push({ x: x - 3, y: y - 2, w: e.w + 6, h: e.h + 4 }); e.el.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`; }
      }
      if (want !== e.shown) { e.el.classList.toggle('on', want); e.shown = want; }
    }
  }
  render() { this.renderer.render(this.scene, this.camera); }
}
