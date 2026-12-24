/** Bog' anjomlari: yashik, leyka, soyabon, begona o't, qurt va xonqizi */
import * as THREE from 'three';
import { canvasTexture } from '../shop/products';

export const SOIL_Y = 0.33;
export const CRATE_W = 1.04;
const CRATE_D = 0.78;

const std = (color: number, roughness = 0.8, extra: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...extra });
const add = (g: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) => {
  const o = new THREE.Mesh(geo, m);
  o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; g.add(o);
  return o;
};

const plank = () => canvasTexture(512, 64, g => {
  g.fillStyle = '#b98a57'; g.fillRect(0, 0, 512, 64);
  for (let i = 0; i < 26; i++) { g.strokeStyle = `rgba(88,54,26,${0.1 + (i % 4) * 0.06})`; g.lineWidth = 1 + (i % 2); g.beginPath(); const y = (i * 19) % 64; g.moveTo(0, y); for (let x = 0; x <= 512; x += 32) g.lineTo(x, y + Math.sin(x * 0.02 + i) * 3); g.stroke(); }
  for (const [x, y] of [[130, 30], [370, 42]]) { g.fillStyle = 'rgba(80,46,20,.45)'; g.beginPath(); g.ellipse(x, y, 11, 5, 0, 0, 7); g.fill(); }
});

export function makeCrate() {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ map: plank(), roughness: 0.8 });
  for (let r = 0; r < 3; r++) {
    const y = 0.065 + r * 0.125;
    for (const k of [-1, 1]) { add(g, new THREE.BoxGeometry(CRATE_W, 0.115, 0.035), wood, 0, y, k * CRATE_D / 2); add(g, new THREE.BoxGeometry(0.035, 0.115, CRATE_D), wood, k * CRATE_W / 2, y, 0); }
  }
  for (const x of [-1, 1]) for (const z of [-1, 1]) add(g, new THREE.BoxGeometry(0.07, 0.42, 0.07), wood, x * (CRATE_W / 2 - 0.01), 0.21, z * (CRATE_D / 2 - 0.01));
  // Kesakli tuproq yuzasi, o'rtasi biroz do'ng
  const geo = new THREE.PlaneGeometry(CRATE_W - 0.03, CRATE_D - 0.03, 44, 32);
  geo.rotateX(-Math.PI / 2);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    const n = Math.sin(x * 41 + z * 17) * Math.sin(z * 53 - x * 11) * 0.009 + Math.sin(x * 97 + 1) * Math.sin(z * 89) * 0.006;
    p.setY(i, n + 0.045 * Math.exp(-(x * x + z * z) * 14));
  }
  geo.computeVertexNormals();
  const soil = std(0x9a7048, 0.95);
  const top = add(g, geo, soil, 0, SOIL_Y, 0); top.castShadow = false;
  const crumbs = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.014), soil, 70);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  for (let i = 0; i < 70; i++) {
    const x = (((i * 0.618) % 1) - 0.5) * (CRATE_W - 0.12), z = (((i * 0.383 + 0.1) % 1) - 0.5) * (CRATE_D - 0.12), s = 0.5 + ((i * 7) % 10) / 9;
    crumbs.setMatrixAt(i, m.compose(new THREE.Vector3(x, SOIL_Y + 0.004 + 0.045 * Math.exp(-(x * x + z * z) * 14), z), q.setFromEuler(e.set(i, i * 2, 0)), new THREE.Vector3(s, s * 0.7, s)));
  }
  crumbs.castShadow = crumbs.receiveShadow = true;
  g.add(crumbs);
  return { root: g, soil };
}

/** Leyka: jo'mrak uchi `nose` guruhida — tomchilar shu yerdan tushadi */
export function makeCan() {
  const root = new THREE.Group();
  const metal = std(0x2f8f86, 0.32, { metalness: 0.35, side: THREE.DoubleSide }), brass = std(0xd9a441, 0.3, { metalness: 0.6 });
  add(root, new THREE.CylinderGeometry(0.115, 0.135, 0.24, 28), metal);
  add(root, new THREE.TorusGeometry(0.117, 0.008, 8, 28).rotateX(Math.PI / 2), brass, 0, 0.12, 0);
  add(root, new THREE.TorusGeometry(0.136, 0.008, 8, 28).rotateX(Math.PI / 2), brass, 0, -0.115, 0);
  const tube = (pts: number[][], r: number) => add(root, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p[0], p[1], 0))), 24, r, 10), metal);
  tube([[0.11, -0.06], [0.2, -0.01], [0.28, 0.12], [0.35, 0.19]], 0.02);
  tube([[-0.12, -0.07], [-0.23, 0.0], [-0.21, 0.15], [-0.1, 0.19], [0.04, 0.2], [0.1, 0.12]], 0.013);
  add(root, new THREE.CylinderGeometry(0.05, 0.02, 0.05, 20).rotateZ(-0.85), brass, 0.37, 0.21, 0);
  const nose = new THREE.Object3D(); nose.position.set(0.395, 0.23, 0); root.add(nose);
  return { root, nose };
}

export function makeParasol() {
  const root = new THREE.Group(), canopy = new THREE.Group();
  add(root, new THREE.CylinderGeometry(0.018, 0.018, 1.95, 10), std(0xe9dcc0, 0.6), 0, 0.975, 0);
  const n = 8, R = 0.66, H = 0.3;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, b = ((i + 1) / n) * Math.PI * 2, pos: number[] = [], idx: number[] = [], U = 8, V = 6;
    for (let u = 0; u <= U; u++) for (let v = 0; v <= V; v++) {
      const t = u / U, f = a + (b - a) * (v / V), sag = 1 - 0.09 * t * Math.sin((v / V) * Math.PI);
      pos.push(Math.cos(f) * R * t * sag, H * (1 - t * t * 0.85 - t * 0.15), Math.sin(f) * R * t * sag);
    }
    for (let u = 0; u < U; u++) for (let v = 0; v < V; v++) { const p = u * (V + 1) + v, q = p + V + 1; idx.push(p, p + 1, q, q, p + 1, q + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    add(canopy, g, std(i % 2 ? 0xfff4dc : 0xe4572e, 0.75, { side: THREE.DoubleSide }));
  }
  add(canopy, new THREE.SphereGeometry(0.03, 12, 10), std(0xd9a441, 0.4), 0, H + 0.02, 0);
  canopy.position.y = 1.68;
  root.add(canopy);
  root.visible = false;
  return { root, canopy };
}

export function makeWeed(seed: number) {
  const g = new THREE.Group(), m = std(0x9aa83a, 0.8, { side: THREE.DoubleSide });
  for (let i = 0; i < 11; i++) {
    const h = 0.12 + ((i * 7 + seed * 3) % 5) * 0.022, bend = 0.3 + ((i * 3) % 4) * 0.16, pos: number[] = [], idx: number[] = [];
    for (let k = 0; k <= 5; k++) { const t = k / 5, w = 0.012 * (1 - t); pos.push(-w, h * t * Math.cos(bend * t), h * t * Math.sin(bend * t) * 1.3, w, h * t * Math.cos(bend * t), h * t * Math.sin(bend * t) * 1.3); if (k < 5) { const a = k * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
    add(g, geo, m).rotation.y = i * 2.4;
  }
  // Ildizi: yulib olinganda ko'rinadi
  add(g, new THREE.ConeGeometry(0.02, 0.09, 6).rotateX(Math.PI), std(0xcdb58c, 0.9), 0, -0.045, 0);
  return g;
}

export function makeCaterpillar() {
  const g = new THREE.Group(), segs: THREE.Mesh[] = [];
  for (let i = 0; i < 7; i++) segs.push(add(g, new THREE.SphereGeometry(i === 0 ? 0.037 : 0.033 - i * 0.0012, 16, 12), std(i === 0 ? 0xd9812f : i % 2 ? 0x8fc93a : 0x6fae2c, 0.55), -i * 0.042, 0.033, 0));
  const black = std(0x1a1a1a, 0.3);
  for (const k of [-1, 1]) {
    add(segs[0], new THREE.SphereGeometry(0.008, 8, 8), black, 0.026, 0.012, k * 0.017);
    add(segs[0], new THREE.CylinderGeometry(0.002, 0.002, 0.04, 5), black, 0.01, 0.044, k * 0.014).rotation.z = -0.4;
  }
  return { root: g, segs };
}

export function makeLadybug() {
  const g = new THREE.Group(), black = std(0x1c1c1c, 0.4), wings: THREE.Group[] = [];
  const belly = add(g, new THREE.SphereGeometry(0.048, 18, 12), black, 0, 0.018, 0); belly.scale.set(1.1, 0.5, 0.9);
  add(g, new THREE.SphereGeometry(0.026, 14, 10), black, 0.055, 0.026, 0);
  for (const k of [-1, 1]) {
    const w = new THREE.Group();
    const shell = add(w, new THREE.SphereGeometry(0.055, 20, 12, 0, Math.PI, 0, Math.PI / 2), std(0xd6251f, 0.22), 0, 0.02, 0);
    shell.rotation.y = k === 1 ? Math.PI : 0; shell.scale.set(1.12, 0.95, 1);
    for (const [x, z, s] of [[0.022, 0.02, 1], [-0.025, 0.02, 1.1], [0, 0.038, 0.8]]) {
      const y = Math.sqrt(Math.max(0, 0.055 ** 2 - (x / 1.12) ** 2 - z * z)) * 0.95 + 0.02;
      add(w, new THREE.SphereGeometry(0.0095 * s, 10, 8), black, x, y, k * z).scale.y = 0.5;
    }
    // Yarim sfera −z tomonda chiqadi, shuning uchun qanotlar almashtiriladi
    g.add(w); wings.push(w);
    add(g, new THREE.SphereGeometry(0.006, 8, 6), std(0xffffff, 0.4), 0.07, 0.036, k * 0.014);
  }
  g.scale.setScalar(1.25);
  return { root: g, wings };
}

export function makeButterfly(color: number) {
  const g = new THREE.Group(), wings: THREE.Group[] = [];
  const m = std(color, 0.6, { side: THREE.DoubleSide }), body = add(g, new THREE.CapsuleGeometry(0.007, 0.05, 4, 8).rotateX(Math.PI / 2), std(0x2a1d14, 0.6));
  body.castShadow = false;
  for (const k of [-1, 1]) {
    const w = new THREE.Group();
    const s = new THREE.Shape(); s.moveTo(0, 0); s.bezierCurveTo(0.03, 0.07, 0.1, 0.08, 0.09, 0.02); s.bezierCurveTo(0.085, 0, 0.05, 0, 0.045, -0.005); s.bezierCurveTo(0.08, -0.02, 0.06, -0.07, 0.03, -0.055); s.bezierCurveTo(0.01, -0.045, 0, -0.02, 0, 0);
    const geo = new THREE.ShapeGeometry(s, 8).rotateX(-Math.PI / 2);
    add(w, geo, m).castShadow = false;
    w.scale.x = k; g.add(w); wings.push(w);
  }
  return { root: g, wings };
}
