// 银河系 Lite 场景：程序化旋臂星系（点云）+ 10 个天体 / 位置标记 + 标签。数据见 data/galaxy.js
import * as THREE from 'three';
import { isReduced } from './motion.js';
import { OrbitControls } from '../lib/OrbitControls.js';
import { GALAXY, GALAXY_TYPES } from '../data/galaxy.js';
import { progress } from './progress.js';

function galaxyPoints(n = 16000) {
  let seed = 3; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const gauss = () => (rnd() + rnd() + rnd() + rnd() - 2) / 2;
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    let x, y, z, mix;
    if (i < n * 0.22) {                      // 中心核球
      const r = Math.abs(gauss()) * 0.32, a = rnd() * Math.PI * 2;
      x = Math.cos(a) * r; z = Math.sin(a) * r; y = gauss() * 0.12 * (1 - r); mix = 0;
    } else {                                 // 两条主旋臂 + 棒
      const arm = i % 2, t = Math.pow(rnd(), 0.9) * 3.2 + 0.1, r = 0.18 * Math.exp(0.5 * t) + 0.04;
      const a = t * 1.35 + arm * Math.PI, spread = 0.03 + r * 0.07;
      x = Math.cos(a) * r + gauss() * spread; z = Math.sin(a) * r + gauss() * spread; y = gauss() * 0.03; mix = Math.min(1, r);
    }
    pos.set([x, y, z], i * 3);
    c.setRGB(1, 0.85 - mix * 0.05, 0.6 + mix * 0.4).lerp(new THREE.Color(0x7fb2ff), mix * 0.7);
    col.set([c.r * 0.55, c.g * 0.55, c.b * 0.6], i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return new THREE.Points(g, new THREE.PointsMaterial({ size: 0.018, vertexColors: true, transparent: true, opacity: 0.7, depthWrite: false, blending: THREE.AdditiveBlending }));
}

export class GalaxyScene {
  constructor(renderer, { labelRoot, onPick }) {
    this.renderer = renderer; this.labelRoot = labelRoot; this.onPick = onPick;
    this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(45, 1, 0.01, 200); this.camera.position.set(0, 2.4, 3.6);
    this.items = new Map(); this.markers = []; this.selected = null; this.idleTimer = 0; this.time = 0; this.built = false; this.active = false;
  }
  build() {
    if (this.built) return; this.built = true;
    const { scene } = this;
    const sp = []; for (let i = 0; i < 1500; i++) { const v = new THREE.Vector3().randomDirection().multiplyScalar(40 + Math.random() * 30); sp.push(v.x, v.y, v.z); }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
    scene.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 0.15 })));
    this.disk = new THREE.Group(); this.disk.rotation.x = 0.35; scene.add(this.disk);
    this.disk.add(galaxyPoints(this.small() ? 14000 : 26000));
    const glow = new THREE.Mesh(new THREE.SphereGeometry(0.22, 24, 16), new THREE.MeshBasicMaterial({ color: 0xffd9a0, transparent: true, opacity: 0.18, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.disk.add(glow);
    for (const g of GALAXY) {
      const t = GALAXY_TYPES[g.type];
      const obj = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), new THREE.MeshBasicMaterial({ color: t.color }));
      obj.position.set(g.pos[0], 0, g.pos[1]); obj.userData.base = g.type === 'galaxy' ? 0.05 : 0.032; obj.scale.setScalar(obj.userData.base);
      const ring = new THREE.Mesh(new THREE.RingGeometry(1.5, 1.9, 24), new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, transparent: true, opacity: 0.8 }));
      ring.rotation.x = -Math.PI / 2; obj.add(ring);
      this.disk.add(obj);
      const item = { ...g, kind: 'galaxy', icon: t.icon };
      const el = document.createElement('div'); el.className = 'lbl lbl-land';
      el.innerHTML = `<span class="i">${item.icon}</span><span class="t">${g.name}</span><span class="s"></span>`; this.labelRoot.appendChild(el);
      const entry = { item, obj, el, w: 0, h: 0, shown: false }; this.items.set(g.id, entry); this.markers.push(entry);
      el.addEventListener('click', (e) => { e.stopPropagation(); this.pickItem(entry); });
      this.refreshLabel(entry);
    }
    const controls = this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    Object.assign(controls, { enablePan: false, enableDamping: true, dampingFactor: 0.08, minDistance: 1.4, maxDistance: 9, autoRotate: !isReduced(), autoRotateSpeed: 0.5, enabled: false });
    controls.addEventListener('start', () => { this.idleTimer = 0; controls.autoRotate = false; });
    const dom = this.renderer.domElement; let down = null;
    dom.addEventListener('pointerdown', (e) => { if (this.active) down = { x: e.clientX, y: e.clientY, t: performance.now() }; });
    dom.addEventListener('pointerup', (e) => {
      if (!this.active || !down) return;
      if (Math.hypot(e.clientX - down.x, e.clientY - down.y) < 7 && performance.now() - down.t < 600) { const m = this.nearest(e.clientX, e.clientY, e.pointerType === 'touch' ? 36 : 26); if (m) this.pickItem(m); }
      down = null;
    });
  }
  small() { return Math.min(window.innerWidth, window.innerHeight) < 700 || /Mobi|Android/i.test(navigator.userAgent); }
  worldPos(m) { return m.obj.getWorldPosition(new THREE.Vector3()); }
  screenPos(v) { const p = v.clone().project(this.camera); return { x: (p.x + 1) / 2 * this.w, y: (1 - p.y) / 2 * this.h, z: p.z }; }
  nearest(x, y, radius) {
    let best = null, bd = radius;
    for (const m of this.markers) { const s = this.screenPos(this.worldPos(m)), d = Math.hypot(s.x - x, s.y - y); if (d < bd) { bd = d; best = m; } }
    return best;
  }
  refreshLabel(e) { const f = progress.isFound(e.item.id); e.el.classList.toggle('found', f); e.el.querySelector('.s').textContent = f ? '✓' : '✦'; }
  refreshAllLabels() { this.items.forEach(e => this.refreshLabel(e)); }
  pickItem(entry) { this.idleTimer = 0; this.controls.autoRotate = false; this.onPick && this.onPick(entry.item, {}); }
  select(id) {
    if (this.selected) this.selected.el.classList.remove('active');
    this.selected = id ? this.items.get(id) || null : null;
    if (this.selected) this.selected.el.classList.add('active');
  }
  flyTo() {}
  enter() {
    this.build(); this.active = true; this.controls.enabled = true; this.labelRoot.style.display = 'block';
    this.camera.position.set(0, 2.2, this.w / this.h < 0.8 ? 4.4 : 3.0); this.controls.update();
    this.refreshAllLabels(); requestAnimationFrame(() => this.measure());
  }
  exit() { this.active = false; if (this.controls) this.controls.enabled = false; this.labelRoot.style.display = 'none'; }
  measure() { this.items.forEach(e => { e.w = e.el.offsetWidth || 60; e.h = e.el.offsetHeight || 20; }); }
  resize(w, h) { this.w = w; this.h = h; this.camera.aspect = w / h; this.camera.fov = w / h < 0.8 ? 58 : 45; this.camera.updateProjectionMatrix(); }
  update(dt) {
    if (!this.built) return;
    this.time += dt; this.idleTimer += dt; if (this.idleTimer > 10 && !this.selected && !isReduced()) this.controls.autoRotate = true;
    if (isReduced() && this.controls.autoRotate) this.controls.autoRotate = false;
    this.controls.update();
    const dist = this.camera.position.length(), k = THREE.MathUtils.clamp(Math.sqrt(dist / 3), 0.7, 2);
    const placed = [], overlaps = (x, y, w, h) => placed.some(r => x < r.x + r.w && x + w > r.x && y < r.y + r.h && y + h > r.y);
    for (const e of this.markers) {
      e.obj.scale.setScalar(e.obj.userData.base * k * (e === this.selected ? 1.3 + Math.sin(this.time * 6) * 0.12 : 1));
      const s = this.screenPos(this.worldPos(e)), x = s.x - e.w / 2, y = s.y - e.h - 12;
      let want = s.z < 1;
      if (want && e !== this.selected && (x < -e.w || x > this.w || y < -e.h || y > this.h || overlaps(x, y, e.w, e.h))) want = false;
      if (want) { placed.push({ x: x - 3, y: y - 2, w: e.w + 6, h: e.h + 4 }); e.el.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`; }
      if (want !== e.shown) { e.el.classList.toggle('on', want); e.shown = want; }
    }
  }
  render() { this.renderer.render(this.scene, this.camera); }
}
