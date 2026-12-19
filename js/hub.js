// 星际枢纽：地球、月球、火星、银河系四个入口
import * as THREE from 'three';
import { isReduced } from './motion.js';
import { paintEarth, paintMoon, paintMars, loadShapes } from './texture.js';
import { BODIES } from '../data/world.js';
import { progress } from './progress.js';

function galaxy() {
  const g = new THREE.Group();
  const n = 7000, pos = [], col = [];
  const cIn = new THREE.Color('#FFE6A8'), cOut = new THREE.Color('#8EC5FF'), cPink = new THREE.Color('#FF9BD2');
  for (let i = 0; i < n; i++) {
    const arm = i % 2, t = Math.pow(Math.random(), 0.7);
    const r = 0.08 + t * 1.0;
    const a = arm * Math.PI + t * 7.5 + (Math.random() - 0.5) * 0.5 / (0.3 + t);
    const spread = (Math.random() - 0.5) * 0.12 * (1.2 - t);
    pos.push(Math.cos(a) * r + spread, (Math.random() - 0.5) * 0.05 * (1.2 - t), Math.sin(a) * r + spread);
    const c = cIn.clone().lerp(Math.random() > 0.85 ? cPink : cOut, t);
    col.push(c.r, c.g, c.b);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.022, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  g.add(pts);
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const ctx = c.getContext('2d'), grd = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, 'rgba(255,240,200,1)'); grd.addColorStop(0.3, 'rgba(255,200,120,0.5)'); grd.addColorStop(1, 'rgba(255,200,120,0)');
  ctx.fillStyle = grd; ctx.fillRect(0, 0, 128, 128);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), blending: THREE.AdditiveBlending, depthWrite: false }));
  glow.scale.set(0.9, 0.9, 1);
  g.add(glow);
  // 不可见的点击球
  const hit = new THREE.Mesh(new THREE.SphereGeometry(0.85, 16, 12), new THREE.MeshBasicMaterial({ visible: false }));
  g.add(hit);
  g.rotation.x = 0.9;
  g.userData.hit = hit;
  return g;
}

export class HubScene {
  constructor(renderer, { labelRoot, onSelect }) {
    this.renderer = renderer;
    this.labelRoot = labelRoot;
    this.onSelect = onSelect;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
    this.camera.position.set(0, 0, 7);
    this.bodies = [];
    this.time = 0;
    this.hover = null;
    this.zoom = null;
    this.build();
  }

  build() {
    const s = this.scene;
    s.add(new THREE.AmbientLight(0xffffff, 1.3));
    const sun = new THREE.DirectionalLight(0xffffff, 2.2);
    sun.position.set(-4, 3, 5);
    s.add(sun);
    const starGeo = new THREE.BufferGeometry(), pts = [];
    for (let i = 0; i < 2500; i++) {
      const v = new THREE.Vector3().randomDirection().multiplyScalar(25 + Math.random() * 25);
      pts.push(v.x, v.y, v.z);
    }
    starGeo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    this.stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.12 }));
    s.add(this.stars);

    const mk = (src, r) => {
      let tex;
      if (typeof src === 'string') {
        tex = new THREE.TextureLoader().load(src, undefined, undefined, () => {
          loadShapes().then(() => {   // 预渲染贴图加载失败时才现场绘制
            m.material.map = new THREE.CanvasTexture(paintEarth({ size: 2048, style: 'continent', oceans: true }));
            m.material.map.colorSpace = THREE.SRGBColorSpace; m.material.needsUpdate = true;
          }).catch(() => {});
        });
      } else tex = new THREE.CanvasTexture(src);
      tex.colorSpace = THREE.SRGBColorSpace;
      const g = new THREE.Group();
      const m = new THREE.Mesh(new THREE.SphereGeometry(r, 64, 48), new THREE.MeshLambertMaterial({ map: tex }));
      g.add(m);
      g.add(new THREE.Mesh(new THREE.SphereGeometry(r * 1.025, 48, 32), new THREE.MeshBasicMaterial({ color: 0x1b2552, side: THREE.BackSide })));
      g.userData.hit = m; g.userData.spin = m;
      return g;
    };
    const bodyTex = (typeof innerWidth === 'number' && innerWidth <= 820) ? 512 : 1024;   // 手机上月球 / 火星只有几十像素，减半省首屏纹理上传（Q60）
    const objs = {
      earth: mk('assets/earth-continent-2048.webp', 0.95),
      moon: mk(paintMoon(bodyTex), 0.6),
      mars: mk(paintMars(bodyTex), 0.72),
      galaxy: galaxy(),
    };
    // 地球大气
    objs.earth.add(new THREE.Mesh(new THREE.SphereGeometry(1.1, 48, 32), new THREE.ShaderMaterial({
      side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'varying vec3 vN; void main(){ vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'varying vec3 vN; void main(){ float i = pow(max(0.0, 0.62 - dot(vN, vec3(0.0,0.0,1.0))), 2.2); gl_FragColor = vec4(0.45,0.8,1.0,1.0) * i * 1.1; }',
    })));
    objs.earth.rotation.z = 0.41;

    for (const b of BODIES) {
      const obj = objs[b.id];
      s.add(obj);
      const el = document.createElement('div');
      el.className = 'hub-label';
      this.labelRoot.appendChild(el);
      el.addEventListener('click', () => this.onSelect(b));
      this.bodies.push({ ...b, obj, el, phase: Math.random() * 6 });
    }
    this.refresh();
    this.raycaster = new THREE.Raycaster();
    const dom = this.renderer.domElement;
    let down = null;
    dom.addEventListener('pointerdown', (e) => { if (this.active) down = { x: e.clientX, y: e.clientY }; });
    dom.addEventListener('pointerup', (e) => {
      if (!this.active || !down) return;
      if (Math.hypot(e.clientX - down.x, e.clientY - down.y) < 8) {
        const b = this.pick(e.clientX, e.clientY);
        if (b) this.onSelect(b);
      }
      down = null;
    });
    dom.addEventListener('pointermove', (e) => {
      if (!this.active) return;
      this.hover = this.pick(e.clientX, e.clientY);
      dom.style.cursor = this.hover ? 'pointer' : 'default';
    });
  }

  pick(x, y) {
    const ndc = new THREE.Vector2(x / this.w * 2 - 1, -(y / this.h) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    const hits = this.raycaster.intersectObjects(this.bodies.map(b => b.obj.userData.hit), false);
    if (!hits.length) return null;
    return this.bodies.find(b => b.obj.userData.hit === hits[0].object);
  }

  refresh() {
    const lv = progress.level;
    for (const b of this.bodies) {
      const unlocked = lv >= b.unlock;
      b.unlocked = unlocked;
      b.el.classList.toggle('locked', !unlocked);
      b.el.innerHTML = `<b>${b.name}</b><small>${unlocked ? (b.ready ? b.desc : '🚧 建设中 · ' + b.desc) : `🔒 Lv${b.unlock} 解锁`}</small>`;
      b.obj.traverse((o) => {
        if (o.material && o.material.color && o.material.map) o.material.color.set(unlocked ? 0xffffff : 0x8a92b4);
        if (o.isPoints) o.material.opacity = unlocked ? 1 : 0.35;
      });
    }
  }

  layout() {
    const portrait = this.w / this.h < 0.85;
    const spots = portrait
      ? [[-0.95, 1.75], [0.95, 1.75], [-0.95, -0.75], [0.95, -0.75]]
      : [[-3.1, 0], [-1.05, 0], [1.05, 0], [3.1, 0]];
    this.bodies.forEach((b, i) => { b.home = new THREE.Vector3(spots[i][0], spots[i][1], 0); });
    this.camera.position.set(0, 0, portrait ? 7.6 : 7);
    this.camera.fov = portrait ? 60 : 45;
    this.camera.updateProjectionMatrix();
    this.baseCam = this.camera.position.clone();
    this.portrait = portrait;
  }

  resize(w, h) {
    this.w = w; this.h = h;
    this.camera.aspect = w / h;
    this.layout();
  }

  enter() {
    this.active = true;
    this.labelRoot.style.display = 'block';
    this.zoom = null;
    this.camera.position.copy(this.baseCam);
    this.camera.lookAt(0, 0, 0);
    this.refresh();
  }
  exit() { this.active = false; this.labelRoot.style.display = 'none'; }

  zoomTo(body, done) {
    this.zoom = { from: this.camera.position.clone(), to: body.obj.position.clone().add(new THREE.Vector3(0, 0, 1.6)), t: 0, done };
  }

  update(dt) {
    this.time += dt;
    if (!isReduced()) this.stars.rotation.y += dt * 0.004;
    for (const b of this.bodies) {
      const hov = this.hover === b ? 1.12 : 1;
      const sc = b.obj.scale.x + (hov * (this.portrait ? 0.9 : 1) - b.obj.scale.x) * Math.min(1, dt * 8);
      b.obj.scale.setScalar(sc);
      b.obj.position.copy(b.home).add(new THREE.Vector3(0, isReduced() ? 0 : Math.sin(this.time * 0.9 + b.phase) * 0.08, 0));
      if (!isReduced()) { if (b.obj.userData.spin) b.obj.userData.spin.rotation.y += dt * (b.id === 'earth' ? 0.25 : 0.15); else b.obj.rotation.z += dt * 0.05; }
      const p = b.obj.position.clone().add(new THREE.Vector3(0, this.portrait ? -1.05 : -1.25, 0)).project(this.camera);
      b.el.style.transform = `translate3d(${((p.x + 1) / 2 * this.w).toFixed(1)}px,${((1 - p.y) / 2 * this.h).toFixed(1)}px,0) translate(-50%,0)`;
      b.el.classList.toggle('hover', this.hover === b);
    }
    if (this.zoom) {
      const z = this.zoom;
      z.t = Math.min(1, z.t + dt / 0.9);
      const e = z.t * z.t * (3 - 2 * z.t);
      this.camera.position.lerpVectors(z.from, z.to, e);
      if (z.t >= 1) { const d = z.done; this.zoom = null; d && d(); }
    }
  }

  render() { this.renderer.render(this.scene, this.camera); }
}
