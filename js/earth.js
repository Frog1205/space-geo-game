// 地球场景：卡通地球仪 + 地标 + 城市 + 标签 + 交互
import * as THREE from 'three';
import { OrbitControls } from '../lib/OrbitControls.js';
import { paintEarth, regionAt, loadShapes, loadRegions } from './texture.js';
import { isReduced, flyDur } from './motion.js';
import { buildCity, buildLandform } from './models.js';
import { CONTINENTS, OCEANS } from '../data/world.js';
import { CITIES } from '../data/cities.js';
import { LANDFORMS, LANDFORM_TYPES } from '../data/landforms.js';
import { progress } from './progress.js';

const R = 1;
export function lonLatToVec(lon, lat, r = R) {
  const phi = (lon + 180) * Math.PI / 180, theta = (90 - lat) * Math.PI / 180;
  return new THREE.Vector3(-r * Math.cos(phi) * Math.sin(theta), r * Math.cos(theta), r * Math.sin(phi) * Math.sin(theta));
}
export function vecToLonLat(v) {
  const n = v.clone().normalize();
  const lat = Math.asin(n.y) * 180 / Math.PI;
  let lon = Math.atan2(n.z, -n.x) * 180 / Math.PI - 180;
  if (lon < -180) lon += 360;
  return { lon, lat };
}

function makeCloudTexture() {
  const W = 2048, H = 1024, c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  let s = 99; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  for (let i = 0; i < 70; i++) {
    const x = r() * W, y = H * 0.12 + r() * H * 0.76, n = 3 + Math.floor(r() * 4), base = 14 + r() * 22;
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    for (let j = 0; j < n; j++) {
      ctx.beginPath();
      ctx.arc(x + j * base * 1.1, y + (j % 2 ? -base * 0.35 : 0), base * (j === 1 || j === 2 ? 1.25 : 0.9), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class EarthScene {
  constructor(renderer, { labelRoot, onPick, onReady, onNotice }) {
    this.renderer = renderer;
    this.labelRoot = labelRoot;
    this.onPick = onPick;
    this.onReady = onReady;
    this.onNotice = onNotice;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(40, 1, 0.01, 100);
    this.camera.position.set(0, 0.9, 3.4);
    this.layers = { style: 'continent', oceans: true, landforms: true, cities: true, clouds: true, grid: false, labels: true };
    this.items = new Map();
    this.markers = [];
    this.selected = null;
    this.hovered = null;
    this.detective = false;
    this.fly = null;
    this.idleTimer = 0;
    this.time = 0;
    this.built = false;
    this.texCache = {};
  }

  build() {
    if (this.built) return;
    this.built = true;
    const { scene, camera } = this;

    scene.add(new THREE.AmbientLight(0xffffff, 1.6));
    const sun = new THREE.DirectionalLight(0xffffff, 1.9);
    sun.position.set(-2, 2.5, 3);
    camera.add(sun);
    scene.add(camera);

    // 星空
    const starGeo = new THREE.BufferGeometry();
    const pts = [];
    for (let i = 0; i < 1600; i++) {
      const v = new THREE.Vector3().randomDirection().multiplyScalar(30 + Math.random() * 20);
      pts.push(v.x, v.y, v.z);
    }
    starGeo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    scene.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.12, sizeAttenuation: true })));

    // 地球
    this.globeMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    this.globe = new THREE.Mesh(new THREE.SphereGeometry(R, 128, 96), this.globeMat);
    scene.add(this.globe);
    // 卡通描边
    const outline = new THREE.Mesh(new THREE.SphereGeometry(R * 1.012, 96, 64), new THREE.MeshBasicMaterial({ color: 0x1b2552, side: THREE.BackSide }));
    scene.add(outline);
    // 大气光晕
    const atmo = new THREE.Mesh(new THREE.SphereGeometry(R * 1.16, 64, 48), new THREE.ShaderMaterial({
      side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'varying vec3 vN; void main(){ vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'varying vec3 vN; void main(){ float i = pow(max(0.0, 0.62 - dot(vN, vec3(0.0,0.0,1.0))), 2.2); gl_FragColor = vec4(0.45,0.8,1.0,1.0) * i * 1.6; }',
    }));
    scene.add(atmo);
    // 云层
    this.clouds = new THREE.Mesh(new THREE.SphereGeometry(R * 1.035, 64, 48), new THREE.MeshLambertMaterial({ map: makeCloudTexture(), transparent: true, opacity: 0.55, depthWrite: false }));
    scene.add(this.clouds);
    // 经纬线（赤道、回归线、极圈）
    this.grid = new THREE.Group();
    const lines = [[0, '#FF5252', '赤道'], [23.44, '#FFA726', '北回归线'], [-23.44, '#FFA726', '南回归线'], [66.56, '#80D8FF', '北极圈'], [-66.56, '#80D8FF', '南极圈']];
    this.gridLabels = [];
    for (const [lat, col, name] of lines) {
      const p = [];
      for (let i = 0; i <= 256; i++) p.push(lonLatToVec(i / 256 * 360 - 180, lat, R * 1.004));
      const geo = new THREE.BufferGeometry().setFromPoints(p);
      const line = new THREE.Line(geo, new THREE.LineDashedMaterial({ color: col, dashSize: 0.025, gapSize: 0.018 }));
      line.computeLineDistances();
      this.grid.add(line);
      const el = this.makeLabel({ id: 'grid-' + name, name, kind: 'grid' }, 'lbl lbl-grid');
      el.style.setProperty('--c', col);
      this.gridLabels.push({ lat, el });
    }
    for (let lon = -180; lon < 180; lon += 30) {
      const p = [];
      for (let i = 0; i <= 128; i++) p.push(lonLatToVec(lon, i / 128 * 180 - 90, R * 1.003));
      this.grid.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(p), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: lon === 0 ? 0.5 : 0.18 })));
    }
    for (let lat = -60; lat <= 60; lat += 30) {
      if (lat === 0) continue;
      const p = [];
      for (let i = 0; i <= 256; i++) p.push(lonLatToVec(i / 256 * 360 - 180, lat, R * 1.003));
      this.grid.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(p), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.18 })));
    }
    this.grid.visible = this.layers.grid;
    scene.add(this.grid);

    // 地标 / 城市
    this.markerGroup = new THREE.Group();
    scene.add(this.markerGroup);
    const up = new THREE.Vector3(0, 1, 0);
    const place = (obj, lon, lat, lift = 0) => {
      const n = lonLatToVec(lon, lat).normalize();
      obj.position.copy(n.clone().multiplyScalar(R + lift));
      obj.quaternion.setFromUnitVectors(up, n);
      obj.rotateY(Math.random() * Math.PI * 2);
    };
    LANDFORMS.forEach((l) => {
      const obj = buildLandform(l.type);
      place(obj, l.lon, l.lat, 0.002);
      obj.userData.base = 0.05;
      this.markerGroup.add(obj);
      this.addItem({ ...l, icon: LANDFORM_TYPES[l.type].icon }, obj, 'lbl lbl-land', 2500);
    });
    CITIES.forEach((c, i) => {
      const obj = buildCity(c.pop, i);
      place(obj, c.lon, c.lat, 0.002);
      obj.userData.base = 0.042;
      this.markerGroup.add(obj);
      this.addItem({ ...c, icon: c.m }, obj, 'lbl lbl-city', c.pop);
    });
    for (const [k, c] of Object.entries(CONTINENTS)) {
      this.addItem({ id: 'cont-' + k, kind: 'continent', key: k, name: c.name, icon: c.icon, lon: c.label[0], lat: c.label[1] }, null, 'lbl lbl-big lbl-cont', 1e7);
    }
    for (const [k, o] of Object.entries(OCEANS)) {
      this.addItem({ id: 'ocean-' + k, kind: 'ocean', key: k, name: o.name, icon: o.icon, lon: o.label[0], lat: o.label[1], hidden: o.hidden }, null, 'lbl lbl-big lbl-ocean', 9e6);
    }
    this.labelOrder = [...this.items.values()].sort((a, b) => b.pri - a.pri);

    // 控制器
    const controls = this.controls = new OrbitControls(camera, this.renderer.domElement);
    controls.enablePan = false;
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = 1.22;
    controls.maxDistance = 6;
    controls.zoomSpeed = 0.8;
    controls.autoRotate = !isReduced();
    controls.autoRotateSpeed = 0.35;
    controls.addEventListener('start', () => { this.idleTimer = 0; controls.autoRotate = false; this.fly = null; });
    controls.enabled = false;

    this.raycaster = new THREE.Raycaster();
    this.bindPointer();
    loadRegions().catch(() => {});   // 后台加载预烘焙区域图，用于点击识别（失败时点击会重试）
    this.applyTexture();
  }

  addItem(item, obj, cls, pri) {
    const el = this.makeLabel(item, cls);
    const pos = lonLatToVec(item.lon, item.lat, R * 1.01);
    const entry = { item, obj, el, pri, pos, w: 0, h: 0, shown: false };
    if (item.kind === 'continent') el.style.setProperty('--c', CONTINENTS[item.key].color);
    this.items.set(item.id, entry);
    if (obj) this.markers.push(entry);
    el.addEventListener('click', (e) => { e.stopPropagation(); if (item.kind !== 'grid') this.pickItem(entry); });
    this.refreshLabel(entry);
  }

  makeLabel(item, cls) {
    const el = document.createElement('div');
    el.className = cls;
    el.innerHTML = `<span class="i">${item.icon || ''}</span><span class="t">${item.name}</span><span class="s"></span>`;
    this.labelRoot.appendChild(el);
    return el;
  }

  refreshLabel(entry) {
    const found = progress.isFound(entry.item.id);
    entry.el.classList.toggle('found', found);
    entry.el.querySelector('.s').textContent = found ? '✓' : '✦';
  }
  refreshAllLabels() { this.items.forEach(e => this.refreshLabel(e)); }

  // 返回 Promise：贴图就绪时 resolve，加载 / 绘制失败时 reject
  applyTexture() {
    const key = this.layers.style + (this.layers.oceans ? '1' : '0');
    const max = this.renderer.capabilities.maxTextureSize;
    const small = Math.min(window.innerWidth, window.innerHeight) < 700 || /Mobi|Android/i.test(navigator.userAgent);
    const size = Math.min(max, small ? 2048 : 4096);
    const finish = (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
      this.texCache[key] = tex;
      if (this.layers.style + (this.layers.oceans ? '1' : '0') === key) { this.globeMat.map = tex; this.globeMat.needsUpdate = true; }
    };
    const paint = () => loadShapes().then(() => finish(new THREE.CanvasTexture(paintEarth({ size, style: this.layers.style, oceans: this.layers.oceans }))));
    if (this.texCache[key]) { finish(this.texCache[key]); return Promise.resolve(); }
    // 默认风格使用预渲染贴图（tools/bake 生成），加载失败再现场绘制
    if (key === 'continent1') {
      return new Promise((resolve, reject) => {
        new THREE.TextureLoader().load(`assets/earth-continent-${size >= 4096 ? 4096 : 2048}.webp`,
          (t) => { finish(t); resolve(); }, undefined, () => paint().then(resolve, reject));
      });
    }
    return paint();
  }

  setLayer(k, v) {
    const old = this.layers[k];
    this.layers[k] = v;
    if (k === 'style' || k === 'oceans') {
      // 贴图失败时恢复原设置，并把失败告诉调用方
      return this.applyTexture().catch((err) => { this.layers[k] = old; throw err; });
    }
    if (k === 'clouds') this.clouds.visible = v;
    if (k === 'grid') this.grid.visible = v;
    if (k === 'landforms' || k === 'cities') {
      for (const m of this.markers) m.obj.visible = !this.hideMarkers && this.markerVisible(m);
    }
  }
  markerVisible(m) {
    return m.item.kind === 'city' ? this.layers.cities : this.layers.landforms;
  }

  // ---------- 交互 ----------
  bindPointer() {
    const dom = this.renderer.domElement;
    let down = null;
    dom.addEventListener('pointerdown', (e) => { if (this.active) down = { x: e.clientX, y: e.clientY, t: performance.now() }; });
    dom.addEventListener('pointerup', (e) => {
      if (!this.active || !down) return;
      const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
      if (moved < 7 && performance.now() - down.t < 600) this.tap(e.clientX, e.clientY, e.pointerType);
      down = null;
    });
    dom.addEventListener('pointermove', (e) => {
      if (!this.active || e.pointerType !== 'mouse') return;
      const m = this.nearestMarker(e.clientX, e.clientY, 22);
      if (m !== this.hovered) {
        if (this.hovered) this.hovered.el.classList.remove('hover');
        this.hovered = m;
        if (m) m.el.classList.add('hover');
      }
      dom.style.cursor = m ? 'pointer' : 'grab';
    });
  }

  screenPos(v) {
    const p = v.clone().project(this.camera);
    return { x: (p.x + 1) / 2 * this.w, y: (1 - p.y) / 2 * this.h };
  }
  facing(v) { return this.camera.position.dot(v) > v.lengthSq() * 1.01; }

  nearestMarker(x, y, radius) {
    if (this.guessMode) return null;   // 猜地点：点哪算哪，不吸附到地标
    let best = null, bd = radius;
    for (const m of this.markers) {
      if (!this.markerVisible(m) || !this.facing(m.pos)) continue;
      const s = this.screenPos(m.pos);
      const d = Math.hypot(s.x - x, s.y - y);
      if (d < bd) { bd = d; best = m; }
    }
    return best;
  }

  tap(x, y, pointerType) {
    const m = this.nearestMarker(x, y, pointerType === 'touch' ? 34 : 24);
    if (m) return this.pickItem(m);
    const ndc = new THREE.Vector2(x / this.w * 2 - 1, -(y / this.h) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    const hit = this.raycaster.intersectObject(this.globe)[0];
    if (!hit) return;
    const { lon, lat } = vecToLonLat(hit.point);
    const reg = regionAt(lon, lat);
    if (reg.kind === 'unknown') {   // 大洲轮廓尚未加载完（或上次加载失败：这里会重新尝试）
      loadRegions().catch(() => {});
      this.onNotice && this.onNotice('🗺️ 大洲地图还在加载，请稍候再试');
      return;
    }
    if (reg.kind === 'continent') this.pickItem(this.items.get('cont-' + reg.key), { lon, lat });
    else if (reg.kind === 'ocean') this.pickItem(this.items.get('ocean-' + reg.key), { lon, lat, parent: reg.parent });
    else this.onPick && this.onPick({ kind: 'lake', name: '内陆湖泊', id: 'lake' }, { lon, lat });
  }

  pickItem(entry, at) {
    if (!entry) return;
    this.idleTimer = 0;
    this.controls.autoRotate = false;
    this.onPick && this.onPick(entry.item, at || { lon: entry.item.lon, lat: entry.item.lat });
  }

  select(id) {
    if (this.selected) this.selected.el.classList.remove('active');
    this.selected = id ? this.items.get(id) : null;
    if (this.selected) this.selected.el.classList.add('active');
  }

  flyTo(lon, lat, dist) {
    const from = this.camera.position.clone();
    const d0 = from.length();
    const d1 = dist ?? Math.min(d0, 2.1);
    this.fly = { q0: from.clone().normalize(), q1: lonLatToVec(lon, lat).normalize(), d0, d1, t: 0, dur: flyDur(1.3) };
    this.controls.autoRotate = false;
    this.idleTimer = 0;
  }

  setDetective(on) {
    this.detective = on;
    this.labelRoot.classList.toggle('detective', on);
  }

  // ---------- 生命周期 ----------
  enter() {
    this.build();
    this.active = true;
    this.controls.enabled = true;
    this.labelRoot.style.display = 'block';
    this.camera.position.setLength(5.8);
    const d1 = this.w / this.h < 0.8 ? 4.0 : 3.1;
    this.fly = { q0: this.camera.position.clone().normalize(), q1: lonLatToVec(105, 25).normalize(), d0: 5.8, d1, t: 0, dur: flyDur(2.0) };
    requestAnimationFrame(() => this.measure());
  }
  exit() {
    this.active = false;
    if (this.controls) this.controls.enabled = false;
    this.labelRoot.style.display = 'none';
  }
  measure() {
    this._labelSig = null;
    this.items.forEach((e) => { e.w = e.el.offsetWidth || 60; e.h = e.el.offsetHeight || 20; });
    this.gridLabels?.forEach((g) => { g.w = g.el.offsetWidth; });
  }
  resize(w, h) {
    this.w = w; this.h = h;
    this.camera.aspect = w / h;
    this.camera.fov = w / h < 0.8 ? 52 : 40;
    this.camera.updateProjectionMatrix();
  }

  update(dt) {
    if (!this.built) return;
    this.time += dt;
    const cam = this.camera, controls = this.controls;

    if (this.fly) {
      const f = this.fly;
      f.t = Math.min(1, f.t + Math.min(dt, 0.12) / f.dur);
      const e = f.t < 0.5 ? 4 * f.t ** 3 : 1 - (-2 * f.t + 2) ** 3 / 2;
      const q = new THREE.Quaternion().setFromUnitVectors(f.q0, f.q1);
      const dir = f.q0.clone().applyQuaternion(new THREE.Quaternion().slerp(q, e));
      const hop = isReduced() ? 0 : Math.sin(e * Math.PI) * Math.min(0.8, f.q0.angleTo(f.q1) * 0.5);
      cam.position.copy(dir.multiplyScalar(f.d0 + (f.d1 - f.d0) * e + hop));
      cam.lookAt(0, 0, 0);
      if (f.t >= 1) this.fly = null;
    }
    const dist = cam.position.length();
    controls.rotateSpeed = 0.18 + (dist - 1) * 0.22;
    this.idleTimer += dt;
    if (this.idleTimer > 10 && !this.selected && !this.fly && !this.detective && !isReduced()) controls.autoRotate = true;
    if (isReduced() && controls.autoRotate) controls.autoRotate = false;
    controls.update();

    this.clouds.rotation.y += dt * 0.01;
    this.clouds.material.opacity = this.layers.clouds ? THREE.MathUtils.clamp((dist - 1.9) * 0.7, 0, 0.55) : 0;

    // 地标缩放与动画
    const k = THREE.MathUtils.clamp(Math.sqrt(dist / 3), 0.62, 1.2);
    // 背面地标不提交绘制（1300+ 次绘制调用的大头，Q6）；留一点余量避免边缘闪现
    const cp = this.camera.position;
    for (const m of this.markers) {
      const vis = !this.hideMarkers && this.markerVisible(m) && cp.dot(m.pos) > m.pos.lengthSq() * 0.9;   // hideMarkers：猜地点时隐藏小旗（ui-guess）
      m.obj.visible = vis;
      if (!vis) continue;
      let s = m.obj.userData.base * k;
      if (m === this.hovered) s *= 1.35;
      if (m === this.selected) s *= 1.25 + Math.sin(this.time * 6) * 0.12;
      m.obj.scale.setScalar(s);
      const spin = m.obj.getObjectByName('spin');
      if (spin) spin.rotation.y += dt * 2;
      const smoke = m.obj.getObjectByName('smoke');
      if (smoke) smoke.position.y = Math.sin(this.time * 2) * 0.05;
    }
    this.updateLabels(dist);
  }

  updateLabels(dist) {
    // 相机、视口、图层、选中项都没变时跳过全部标签投影与 DOM 写入（Q6）
    const c = this.camera.position, L = this.layers;
    const sig = `${c.x.toFixed(4)},${c.y.toFixed(4)},${c.z.toFixed(4)}|${this.w}x${this.h}|${L.style}${+L.oceans}${+L.landforms}${+L.cities}${+L.labels}${+L.grid}|${this.selected?.id || ''}|${+this.detective}|${progress.foundCount()}`;
    if (sig === this._labelSig) return;
    this._labelSig = sig;
    const placed = [];
    const W = this.w, H = this.h;
    const overlaps = (x, y, w, h) => placed.some(r => x < r.x + r.w && x + w > r.x && y < r.y + r.h && y + h > r.y);
    const showLabels = this.layers.labels && !this.detective;
    const markerFade = dist < 3.6;
    for (const e of this.labelOrder) {
      const it = e.item;
      let want = showLabels;
      if (want) {
        if (it.kind === 'continent') want = this.layers.style === 'continent' ? dist > 1.75 : dist > 2.2;
        else if (it.kind === 'ocean') want = this.layers.oceans && dist > 1.75 && (!it.hidden || progress.isFound(it.id));
        else if (it.kind === 'city') want = this.layers.cities && (it.pop >= 1900 || (dist < 3.0 && it.pop >= 1000) || dist < 2.35);
        else want = this.layers.landforms && markerFade;
      }
      if (want && !this.facing(e.pos)) want = false;
      if (want || (e === this.selected && this.facing(e.pos) && this.layers.labels)) {
        const s = this.screenPos(e.pos);
        const big = it.kind === 'continent' || it.kind === 'ocean';
        const x = s.x - e.w / 2, y = big ? s.y - e.h / 2 : s.y - e.h - 10;
        if (e !== this.selected && (x < -e.w || x > W || y < -e.h || y > H || overlaps(x, y, e.w, e.h))) want = false;
        else {
          placed.push({ x: x - 3, y: y - 2, w: e.w + 6, h: e.h + 4 });
          e.el.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`;
          want = true;
        }
      }
      if (want !== e.shown) { e.el.classList.toggle('on', want); e.shown = want; }
    }
    // 经纬线标签放在当前视角附近
    if (this.gridLabels) {
      const camLL = vecToLonLat(this.camera.position);
      for (const g of this.gridLabels) {
        const v = lonLatToVec(camLL.lon + 18, g.lat, R * 1.005);
        const on = this.layers.grid && this.facing(v) && !this.detective;
        g.el.classList.toggle('on', on);
        if (on) {
          const s = this.screenPos(v);
          g.el.style.transform = `translate3d(${(s.x - (g.w || 40) / 2).toFixed(1)}px,${(s.y - 9).toFixed(1)}px,0)`;
        }
      }
    }
  }

  render() { this.renderer.render(this.scene, this.camera); }
}
