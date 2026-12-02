// 卡通风格的地标 3D 小模型
import * as THREE from 'three';

let gradientMap = null;
function toonGradient() {
  if (gradientMap) return gradientMap;
  const data = new Uint8Array([90, 170, 255]);
  gradientMap = new THREE.DataTexture(data, 3, 1, THREE.RedFormat);
  gradientMap.minFilter = gradientMap.magFilter = THREE.NearestFilter;
  gradientMap.needsUpdate = true;
  return gradientMap;
}
const matCache = new Map();
export function toon(color, opts = {}) {
  const key = color + JSON.stringify(opts);
  if (!matCache.has(key)) {
    matCache.set(key, new THREE.MeshToonMaterial({ color, gradientMap: toonGradient(), ...opts }));
  }
  return matCache.get(key);
}

const G = {
  cone5: new THREE.ConeGeometry(1, 1, 5),
  cone8: new THREE.ConeGeometry(1, 1, 8),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 10),
  cylTop: new THREE.CylinderGeometry(0.55, 1, 1, 10),
  sphere: new THREE.SphereGeometry(1, 12, 10),
  box: new THREE.BoxGeometry(1, 1, 1),
  ico: new THREE.IcosahedronGeometry(1, 0),
  oct: new THREE.OctahedronGeometry(1, 0),
  disc: new THREE.CylinderGeometry(1, 1, 0.12, 20),
  torus: new THREE.TorusGeometry(1, 0.25, 8, 20, Math.PI),
};

function mesh(geo, color, sx, sy, sz, x = 0, y = 0, z = 0, opts) {
  const m = new THREE.Mesh(geo, toon(color, opts));
  m.scale.set(sx, sy, sz);
  m.position.set(x, y, z);
  return m;
}

function mountain(g, h = 1, x = 0, z = 0) {
  g.add(mesh(G.cone5, '#8D6E63', 0.45 * h, 1 * h, 0.45 * h, x, 0.5 * h, z));
  g.add(mesh(G.cone5, '#FFFFFF', 0.19 * h, 0.42 * h, 0.19 * h, x, 0.79 * h, z));
}
function tree(g, x, z, s = 1, color = '#2E9E4F') {
  g.add(mesh(G.cyl, '#8B5A2B', 0.05 * s, 0.25 * s, 0.05 * s, x, 0.12 * s, z));
  g.add(mesh(G.cone8, color, 0.22 * s, 0.5 * s, 0.22 * s, x, 0.45 * s, z));
}
function palm(g, x, z, s = 1) {
  g.add(mesh(G.cyl, '#8B5A2B', 0.04 * s, 0.4 * s, 0.04 * s, x, 0.2 * s, z));
  g.add(mesh(G.sphere, '#2DB14A', 0.24 * s, 0.14 * s, 0.24 * s, x, 0.45 * s, z));
}

const BUILDERS = {
  mountain(g) { mountain(g, 1, 0, 0); mountain(g, 0.65, 0.35, 0.15); mountain(g, 0.55, -0.3, 0.2); },
  volcano(g) {
    g.add(mesh(G.cylTop, '#7B5B4C', 0.5, 0.75, 0.5, 0, 0.375, 0));
    g.add(mesh(G.cyl, '#FF5722', 0.26, 0.04, 0.26, 0, 0.76, 0, { emissive: '#ff3d00', emissiveIntensity: 0.6 }));
    const smoke = new THREE.Group(); smoke.name = 'smoke';
    [[0, 1.0, 0, 0.16], [0.1, 1.25, 0.05, 0.2], [-0.05, 1.5, 0, 0.24]].forEach(([x, y, z, s]) =>
      smoke.add(mesh(G.sphere, '#ECEFF1', s, s, s, x, y, z, { transparent: true, opacity: 0.85 })));
    g.add(smoke);
  },
  plateau(g) {
    g.add(mesh(G.cylTop, '#B08455', 0.6, 0.35, 0.6, 0, 0.175, 0));
    g.add(mesh(G.cyl, '#9CCC65', 0.34, 0.03, 0.34, 0, 0.36, 0));
  },
  rift(g) {
    g.add(mesh(G.box, '#A1887F', 0.32, 0.25, 0.8, -0.25, 0.125, 0));
    g.add(mesh(G.box, '#A1887F', 0.32, 0.25, 0.8, 0.25, 0.125, 0));
    g.add(mesh(G.box, '#4FC3F7', 0.14, 0.05, 0.6, 0, 0.03, 0));
  },
  desert(g) {
    g.add(mesh(G.sphere, '#F6C66B', 0.5, 0.2, 0.35, 0, 0, 0));
    g.add(mesh(G.sphere, '#F2B652', 0.35, 0.16, 0.28, 0.35, 0, 0.2));
    g.add(mesh(G.cyl, '#43A047', 0.05, 0.38, 0.05, -0.2, 0.3, 0.05));
    g.add(mesh(G.cyl, '#43A047', 0.035, 0.14, 0.035, -0.27, 0.32, 0.05));
    g.add(mesh(G.cyl, '#43A047', 0.035, 0.14, 0.035, -0.13, 0.38, 0.05));
  },
  rainforest(g) { palm(g, 0, 0, 1.2); palm(g, 0.3, 0.15, 0.9); palm(g, -0.28, 0.12, 1); tree(g, 0.05, -0.3, 0.9, '#1B8A3A'); },
  forest(g) { tree(g, 0, 0, 1.1, '#2E7D32'); tree(g, 0.3, 0.1, 0.85, '#388E3C'); tree(g, -0.28, 0.15, 0.9, '#1B5E20'); tree(g, 0.05, -0.3, 0.8, '#2E7D32'); },
  grassland(g) {
    g.add(mesh(G.disc, '#C5E17A', 0.55, 1, 0.55, 0, 0.02, 0));
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * Math.PI * 2;
      g.add(mesh(G.cone5, '#7CB342', 0.06, 0.25, 0.06, Math.cos(a) * 0.32, 0.14, Math.sin(a) * 0.32));
    }
    g.add(mesh(G.sphere, '#5D4037', 0.12, 0.08, 0.18, 0, 0.1, 0));
  },
  glacier(g) {
    g.add(mesh(G.oct, '#E1F5FE', 0.3, 0.5, 0.3, 0, 0.3, 0));
    g.add(mesh(G.oct, '#B3E5FC', 0.2, 0.34, 0.2, 0.3, 0.2, 0.1));
    g.add(mesh(G.oct, '#81D4FA', 0.18, 0.3, 0.18, -0.28, 0.18, 0.12));
  },
  river(g) {
    g.add(mesh(G.sphere, '#29B6F6', 0.22, 0.22, 0.22, 0, 0.25, 0));
    g.add(mesh(G.cone8, '#29B6F6', 0.19, 0.3, 0.19, 0, 0.5, 0));
    g.add(mesh(G.sphere, '#E1F5FE', 0.06, 0.06, 0.06, -0.08, 0.32, 0.17));
  },
  lake(g) {
    g.add(mesh(G.disc, '#4FC3F7', 0.5, 1, 0.4, 0, 0.02, 0));
    g.add(mesh(G.sphere, '#E1F5FE', 0.06, 0.03, 0.06, 0.15, 0.05, 0.1));
    tree(g, -0.48, 0.2, 0.6);
  },
  waterfall(g) {
    g.add(mesh(G.box, '#8D6E63', 0.6, 0.6, 0.25, 0, 0.3, -0.1));
    g.add(mesh(G.box, '#4FC3F7', 0.26, 0.6, 0.06, 0, 0.3, 0.05));
    g.add(mesh(G.sphere, '#E1F5FE', 0.2, 0.1, 0.2, 0, 0.02, 0.15));
  },
  canyon(g) {
    g.add(mesh(G.box, '#D2691E', 0.35, 0.45, 0.9, -0.25, 0.225, 0));
    g.add(mesh(G.box, '#E07B39', 0.35, 0.38, 0.9, 0.25, 0.19, 0));
    g.add(mesh(G.box, '#4FC3F7', 0.14, 0.04, 0.9, 0, 0.02, 0));
  },
  fjord(g) {
    g.add(mesh(G.box, '#78909C', 0.3, 0.5, 0.9, -0.25, 0.25, 0));
    g.add(mesh(G.box, '#90A4AE', 0.3, 0.45, 0.9, 0.25, 0.225, 0));
    g.add(mesh(G.box, '#29B6F6', 0.2, 0.04, 0.9, 0, 0.02, 0));
    g.add(mesh(G.cone5, '#FFFFFF', 0.1, 0.12, 0.1, -0.25, 0.56, 0));
  },
  karst(g) {
    [[0, 0, 0.75], [0.25, 0.15, 0.55], [-0.25, 0.1, 0.6], [0.05, -0.25, 0.5]].forEach(([x, z, h]) => {
      g.add(mesh(G.cyl, '#66BB6A', 0.12, h, 0.12, x, h / 2, z));
      g.add(mesh(G.sphere, '#43A047', 0.12, 0.1, 0.12, x, h, z));
    });
    g.add(mesh(G.disc, '#4FC3F7', 0.5, 0.5, 0.25, 0, 0.01, 0.35));
  },
  rock(g) {
    g.add(mesh(G.sphere, '#E2572B', 0.55, 0.3, 0.32, 0, 0.12, 0));
  },
  salt(g) {
    g.add(mesh(G.disc, '#F5FBFF', 0.32, 1, 0.32, 0, 0.02, 0, { emissive: '#bbdefb', emissiveIntensity: 0.2 }));
    g.add(mesh(G.oct, '#E3F2FD', 0.08, 0.14, 0.08, 0.2, 0.12, 0.1));
  },
  reef(g) {
    [['#FF7043', 0, 0], ['#EC407A', 0.22, 0.12], ['#FFCA28', -0.2, 0.15], ['#AB47BC', 0.05, -0.22]].forEach(([c, x, z]) => {
      g.add(mesh(G.cyl, c, 0.05, 0.3, 0.05, x, 0.15, z));
      g.add(mesh(G.sphere, c, 0.1, 0.1, 0.1, x, 0.32, z));
    });
    g.add(mesh(G.sphere, '#FFA726', 0.08, 0.06, 0.12, 0.35, 0.3, -0.05));
  },
  trench(g) {
    const ring = mesh(G.torus, '#1565C0', 0.4, 0.4, 0.4, 0, 0.02, 0);
    ring.rotation.x = -Math.PI / 2;
    g.add(ring);
    g.add(mesh(G.disc, '#0D47A1', 0.38, 1, 0.38, 0, 0.0, 0));
    g.add(mesh(G.sphere, '#FFEB3B', 0.08, 0.08, 0.08, 0, 0.25, 0, { emissive: '#FFEB3B', emissiveIntensity: 0.8 }));
  },
};

const PALETTE = ['#FFFFFF', '#E3F2FD', '#FFF3E0', '#EDE7F6'];
const ROOFS = ['#FF7043', '#42A5F5', '#FFCA28', '#7E57C2'];
export function buildCity(pop, seed) {
  const g = new THREE.Group();
  const s = 0.55 + Math.sqrt(pop / 3700) * 0.75;
  g.add(mesh(G.disc, '#ECEFF1', 0.42 * s, 1, 0.42 * s, 0, 0.01, 0));
  const n = pop >= 2000 ? 5 : pop >= 1000 ? 4 : 3;
  const spots = [[0, 0], [0.2, 0.1], [-0.18, 0.12], [0.05, -0.2], [-0.12, -0.15]];
  for (let i = 0; i < n; i++) {
    const h = (0.35 + ((seed * 7 + i * 13) % 10) / 18) * s * (i === 0 ? 1.4 : 1);
    const [x, z] = spots[i];
    const c = PALETTE[(seed + i) % PALETTE.length];
    g.add(mesh(G.box, c, 0.14 * s, h, 0.14 * s, x * s, h / 2, z * s));
    g.add(mesh(G.box, '#90CAF9', 0.145 * s, h * 0.07, 0.145 * s, x * s, h * 0.72, z * s));
    g.add(mesh(G.box, ROOFS[(seed + i) % ROOFS.length], 0.16 * s, 0.04 * s, 0.16 * s, x * s, h + 0.02 * s, z * s));
  }
  if (pop >= 2000) {
    const star = mesh(G.oct, '#FFD600', 0.08, 0.12, 0.08, 0, (0.35 + 9 / 18) * s * 1.4 + 0.15, 0, { emissive: '#ffab00', emissiveIntensity: 0.5 });
    star.name = 'spin';
    g.add(star);
  }
  return g;
}

export function buildLandform(type) {
  const g = new THREE.Group();
  (BUILDERS[type] || BUILDERS.mountain)(g);
  return g;
}
