/**
 * 3D o'simliklar. Har biri egiluvchan poyalar va ularga yopishgan barg/gulbarglardan iborat:
 * o'sish (g: 0..1), so'lish (wilt: 0..1) va shamol shu poyalar orqali butun o'simlikka tarqaladi.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { canvasTexture } from '../shop/products';
import type { PlantKind } from './engine';

const clamp = THREE.MathUtils.clamp;
const smooth = (x: number, a: number, b: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const Y = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0);

// ── Poya ───────────────────────────────────────────────────

interface StemOpts { length: number; r0: number; r1: number; az?: number; lean?: number; curve?: number; tip?: number; from?: number; to?: number; x?: number; z?: number; curl?: number }
const SEG = 16, RAD = 7;

class Stem {
  mesh: THREE.Mesh;
  o: Required<StemOpts>;
  private pts = Array.from({ length: SEG + 1 }, () => new THREE.Vector3());
  private ang = new Float32Array(SEG + 1);
  private axis: THREE.Vector3;
  private ca: number;
  private sa: number;

  constructor(opts: StemOpts, mat: THREE.Material) {
    this.o = { az: 0, lean: 0, curve: 0, tip: 0, from: 0, to: 1, x: 0, z: 0, curl: 0, ...opts };
    this.ca = Math.cos(this.o.az); this.sa = Math.sin(this.o.az);
    this.axis = new THREE.Vector3(this.sa, 0, -this.ca);
    const geo = new THREE.BufferGeometry();
    const n = (SEG + 1) * (RAD + 1);
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    const idx: number[] = [];
    for (let i = 0; i < SEG; i++) for (let j = 0; j < RAD; j++) { const a = i * (RAD + 1) + j, b = a + RAD + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    geo.setIndex(idx);
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
  }

  update(g: number, bend: number) {
    const o = this.o, k = clamp((g - o.from) / (o.to - o.from), 0, 1);
    const grow = Math.pow(k, 0.68), len = o.length * grow, thick = 0.35 + 0.65 * grow;
    const p = this.mesh.geometry.attributes.position as THREE.BufferAttribute, nn = this.mesh.geometry.attributes.normal as THREE.BufferAttribute;
    this.mesh.visible = k > 0;
    let h = 0, y = 0;
    for (let i = 0; i <= SEG; i++) {
      const t = i / SEG;
      const a = o.lean + o.curve * t + o.tip * smooth(t, 0.72, 1) + o.curl * (1 - k) * t * t + bend * t * (0.4 + 0.6 * t);
      if (i) { h += Math.sin(a) * len / SEG; y += Math.cos(a) * len / SEG; }
      this.ang[i] = a;
      this.pts[i].set(o.x + h * this.ca, y, o.z + h * this.sa);
      const r = (o.r0 + (o.r1 - o.r0) * t) * thick, sin = Math.sin(a), cos = Math.cos(a);
      for (let j = 0; j <= RAD; j++) {
        const f = (j / RAD) * Math.PI * 2, u = Math.cos(f), v = Math.sin(f);
        // Kesim tekisligi: u — egilish tomoni, v — yon tomon
        const nx = u * cos * this.ca + v * this.sa, ny = -u * sin, nz = u * cos * this.sa - v * this.ca, q = i * (RAD + 1) + j;
        nn.setXYZ(q, nx, ny, nz);
        p.setXYZ(q, this.pts[i].x + nx * r, this.pts[i].y + ny * r, this.pts[i].z + nz * r);
      }
    }
    p.needsUpdate = nn.needsUpdate = true;
  }

  at(t: number, pos: THREE.Vector3, quat: THREE.Quaternion) {
    const f = clamp(t, 0, 1) * SEG, i = Math.min(SEG - 1, Math.floor(f)), k = f - i;
    pos.lerpVectors(this.pts[i], this.pts[i + 1], k);
    quat.setFromAxisAngle(this.axis, this.ang[i] + (this.ang[i + 1] - this.ang[i]) * k);
  }
}

// ── Barg shakllari ─────────────────────────────────────────

/** Tekis barg: +Y bo'ylab o'sadi, arc — uchi egilishi, cup — chetlari ko'tarilishi */
function leafGeo(len: number, width: number, profile: (u: number) => number, arc = 0, cup = 0, nu = 9, nv = 4) {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  let y = 0, z = 0;
  for (let i = 0; i <= nu; i++) {
    const u = i / nu, a = arc * u;
    if (i) { y += Math.cos(a) * len / nu; z += Math.sin(a) * len / nu; }
    const w = profile(u) * width / 2;
    for (let j = 0; j <= nv; j++) {
      const v = (j / nv) * 2 - 1;
      pos.push(v * w, y + v * v * w * cup * Math.sin(a), z - v * v * w * cup * Math.cos(a));
      uv.push(j / nv, u);
    }
  }
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * (nv + 1) + j, b = a + nv + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}
const oval = (u: number) => Math.pow(Math.sin(Math.PI * Math.pow(u, 0.75)), 0.8) + 0.02;
const heart = (u: number) => (u < 0.03 ? 0.35 : Math.pow(1 - u, 0.65) * Math.pow(Math.min(1, u * 5 + 0.35), 0.6) * 1.25);
const lance = (u: number) => Math.pow(1 - u, 0.6) * (0.55 + 0.75 * Math.sin(Math.min(1, u * 1.6) * Math.PI * 0.6));
const round = (u: number) => Math.sqrt(Math.max(0, 1 - Math.pow(u * 1.62 - 0.62, 2))) * (0.35 + 0.65 * smooth(u, 0, 0.45));

const veins = () => canvasTexture(128, 256, g => {
  g.fillStyle = '#dfe6d6'; g.fillRect(0, 0, 128, 256);
  g.strokeStyle = '#ffffff'; g.lineWidth = 5; g.beginPath(); g.moveTo(64, 256); g.lineTo(64, 0); g.stroke();
  for (let i = 0; i < 9; i++) for (const s of [-1, 1]) {
    g.lineWidth = 2.4; g.strokeStyle = 'rgba(255,255,255,.8)';
    g.beginPath(); g.moveTo(64, 240 - i * 27); g.quadraticCurveTo(64 + s * 32, 222 - i * 27, 64 + s * 64, 186 - i * 27); g.stroke();
    g.strokeStyle = 'rgba(40,70,20,.14)'; g.beginPath(); g.moveTo(64, 246 - i * 27); g.quadraticCurveTo(64 + s * 32, 228 - i * 27, 64 + s * 64, 192 - i * 27); g.stroke();
  }
});
const petalTex = () => canvasTexture(64, 128, g => {
  const l = g.createLinearGradient(0, 128, 0, 0); l.addColorStop(0, '#c9b9a6'); l.addColorStop(0.35, '#f3efe8'); l.addColorStop(1, '#ffffff');
  g.fillStyle = l; g.fillRect(0, 0, 64, 128);
  g.strokeStyle = 'rgba(90,40,10,.10)'; for (let i = 1; i < 8; i++) { g.beginPath(); g.moveTo(32, 128); g.lineTo(i * 8, 0); g.stroke(); }
});

// ── O'simlik ───────────────────────────────────────────────

interface Part {
  stem: number; t: number; az: number;
  /** Tashqariga qiyalik: yopiq → ochiq */
  tilt: number; closed?: number;
  size: number; from: number; to: number;
  roll?: number; r?: number; y?: number; until?: number; droop?: number; color?: number;
}
interface PartSet { mesh: THREE.InstancedMesh; parts: Part[] }
interface Tint { mat: THREE.MeshStandardMaterial; fresh: THREE.Color; dry: THREE.Color; ripe?: THREE.Color }

export class PlantModel {
  root = new THREE.Group();
  g = 0;
  wilt = 0;
  readonly kind: PlantKind;
  private stems: Stem[] = [];
  private sets: PartSet[] = [];
  private tints: Tint[] = [];
  private body: THREE.Group | null = null;
  private phase: number;
  private p = new THREE.Vector3(); private s = new THREE.Vector3(); private o = new THREE.Vector3();
  private q = new THREE.Quaternion(); private r = new THREE.Quaternion(); private m = new THREE.Matrix4(); private c = new THREE.Color();

  constructor(kind: PlantKind, phase: number) {
    this.kind = kind; this.phase = phase;
    ({ kungaboqar: () => this.sunflower(), lola: () => this.tulip(), pomidor: () => this.tomato(), kaktus: () => this.cactus(), paporotnik: () => this.fern(), binafsha: () => this.violet() })[kind]();
    this.update(0);
  }

  private mat(color: number, dry: number, extra: THREE.MeshStandardMaterialParameters = {}, ripe?: number) {
    const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.62, side: THREE.DoubleSide, ...extra });
    this.tints.push({ mat, fresh: new THREE.Color(color), dry: new THREE.Color(dry), ripe: ripe === undefined ? undefined : new THREE.Color(ripe) });
    return mat;
  }
  private stem(opts: StemOpts, mat: THREE.Material) {
    const s = new Stem(opts, mat);
    this.root.add(s.mesh);
    return this.stems.push(s) - 1;
  }
  private set(geo: THREE.BufferGeometry, mat: THREE.Material, parts: Part[]) {
    const mesh = new THREE.InstancedMesh(geo, mat, parts.length);
    mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false;
    if (parts.some(p => p.color !== undefined)) parts.forEach((p, i) => mesh.setColorAt(i, this.c.setHex(p.color ?? 0xffffff)));
    this.root.add(mesh);
    this.sets.push({ mesh, parts });
  }
  /** Poya egilgan tomonga qaragan burchak */
  private out(stem: number) { return Math.PI / 2 - this.stems[stem].o.az; }

  private sunflower() {
    const green = this.mat(0x74a843, 0xa89850), leafM = this.mat(0x69b345, 0xb09a48, { map: veins() });
    const s = this.stem({ length: 1.18, r0: 0.028, r1: 0.017, az: Math.PI / 2, lean: -0.05, curve: 0.08, tip: 1.05 }, green);
    this.set(leafGeo(0.36, 0.3, heart, 0.9, 0.35), leafM, Array.from({ length: 9 }, (_, i) => ({ stem: s, t: 0.12 + i * 0.083, az: i * 2.4 + 0.5, tilt: 1.15, closed: 0.3, size: 1 - Math.abs(i - 3) * 0.07, from: 0.08 + i * 0.05, to: 0.45 + i * 0.05, r: 0.02, droop: 1.3 })));
    this.set(leafGeo(0.13, 0.07, oval, 0.3), leafM, [0, Math.PI].map(a => ({ stem: s, t: 0.6, az: a + Math.PI / 2, tilt: 1.1, closed: 0.2, size: 1, from: 0.04, to: 0.2, until: 0.5, droop: 0.8 })));
    this.set(leafGeo(0.14, 0.09, oval, 0.4), green, Array.from({ length: 12 }, (_, i) => ({ stem: s, t: 1, az: i * 0.5236, tilt: 1.35, closed: -0.25, size: 1, from: 0.5, to: 0.72, r: 0.1, y: -0.02 })));
    const pet = this.mat(0xffc21a, 0xa9802f, { map: petalTex(), roughness: 0.55 });
    const ring = (n: number, off: number, tilt: number, size: number, y: number): Part[] => Array.from({ length: n }, (_, i) => ({ stem: s, t: 1, az: (i / n) * Math.PI * 2 + off, tilt: tilt + ((i * 7) % 5) * 0.03, closed: -0.5, size: size * (0.93 + ((i * 5) % 4) * 0.035), from: 0.7, to: 0.98, r: 0.12, y, droop: 0.5 }));
    this.set(leafGeo(0.21, 0.075, lance, 0.35, 0.3), pet, [...ring(21, 0, 1.5, 1, 0), ...ring(18, 0.1, 1.25, 0.86, 0.012)]);
    const seeds = canvasTexture(256, 256, g => {
      g.fillStyle = '#4a2a12'; g.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 420; i++) { const r = 6.2 * Math.sqrt(i), a = i * 2.39996; g.fillStyle = i < 90 ? '#8c7a2c' : i > 330 ? '#c98a24' : i % 2 ? '#2f190a' : '#6a3f1b'; g.beginPath(); g.arc(128 + r * Math.cos(a), 128 + r * Math.sin(a), 3.3, 0, 7); g.fill(); }
    });
    const disc = new THREE.SphereGeometry(0.145, 32, 16);
    disc.scale(1, 0.32, 1);
    // Tekstura yuqoridan tushiriladi — urug'lar spirali gul yuzida ko'rinadi
    const dp = disc.attributes.position, du = disc.attributes.uv;
    for (let i = 0; i < dp.count; i++) du.setXY(i, 0.5 + dp.getX(i) / 0.29, 0.5 + dp.getZ(i) / 0.29);
    this.set(disc, this.mat(0xffffff, 0x8a7a60, { map: seeds, roughness: 0.9 }), [{ stem: s, t: 1, az: 0, tilt: 0, size: 1, from: 0.45, to: 0.95 }]);
  }

  private tulip() {
    const green = this.mat(0x86b864, 0xb0a060), leafM = this.mat(0x74b56c, 0xb5a566, { map: veins() });
    const colors = [0xe0322f, 0xffc928, 0xe85a9c];
    const spots = [[-0.02, 0.06, 1.6, 0.8], [-0.2, -0.06, 2.9, 0.7], [0.2, -0.05, 0.3, 0.64]];
    const ids = spots.map(([x, z, az, length], i) => this.stem({ length, r0: 0.015, r1: 0.011, az, lean: 0.05 + i * 0.02, curve: 0.12, x, z, from: i * 0.05 }, green));
    this.set(leafGeo(0.52, 0.13, lance, 0.85, 0.6), leafM, ids.flatMap((s, i) => [0, 1, 2].map(k => ({ stem: s, t: 0.02 + k * 0.06, az: k * 2.1 + i * 1.3, tilt: 0.32 + k * 0.06, closed: 0.05, size: 1 - k * 0.13 - i * 0.05, from: 0.02 + k * 0.08, to: 0.55 + k * 0.1, r: 0.012, droop: 0.9 }))));
    this.set(leafGeo(0.23, 0.16, u => oval(u) * 0.95, -0.95, 0.55), this.mat(0xffffff, 0x9a7a5a, { map: petalTex(), roughness: 0.45 }),
      ids.flatMap((s, i) => Array.from({ length: 6 }, (_, k) => ({ stem: s, t: 1, az: k * 1.0472, tilt: k % 2 ? 0.62 : 0.52, closed: 0.3, size: k % 2 ? 1 : 0.94, from: 0.6, to: 0.97, r: 0.004, color: colors[i], droop: 0.4 }))));
    this.set(new THREE.SphereGeometry(0.018, 10, 8), green, ids.map(s => ({ stem: s, t: 1, az: 0, tilt: 0, size: 1, from: 0.5, to: 0.7 })));
  }

  private tomato() {
    const green = this.mat(0x78aa4c, 0xa89655), leafM = this.mat(0x5da547, 0xac9a4a, { map: veins() });
    const s = this.stem({ length: 1.15, r0: 0.026, r1: 0.012, az: 0.4, lean: 0.03, curve: 0.08 }, green);
    const lf = (len: number, x: number, y: number, a: number) => leafGeo(len, len * 0.55, u => oval(u) * (1 + 0.14 * Math.sin(u * 28)), 0.5, 0.25).rotateZ(a).translate(x, y, 0);
    const rib = new THREE.CylinderGeometry(0.004, 0.007, 0.26, 5).translate(0, 0.13, 0);
    const compound = mergeGeometries([rib, lf(0.18, 0, 0.24, 0), lf(0.14, 0, 0.19, 1.1), lf(0.14, 0, 0.19, -1.1), lf(0.11, 0, 0.1, 1.25), lf(0.11, 0, 0.1, -1.25)])!;
    this.set(compound, leafM, Array.from({ length: 13 }, (_, i) => ({ stem: s, t: 0.1 + i * 0.072, az: i * 2.4, tilt: 1.05 - i * 0.03, closed: 0.3, size: 1.02 - i * 0.035, from: 0.04 + i * 0.045, to: 0.4 + i * 0.045, r: 0.012, droop: 1.15 })));
    const trusses = [[0.38, 1.2], [0.52, 2.35], [0.62, 0.55], [0.76, 1.6], [0.45, 3.4]];
    const spots = trusses.flatMap(([t, az], i) => [-0.42, 0.42, 0].map((d, k) => ({ stem: s, t: t - k * 0.02, az: Math.PI / 2 - az + d, i, k })));
    const fruit = new THREE.SphereGeometry(0.06, 20, 14); fruit.scale(1, 0.88, 1); fruit.translate(0, 0.17, 0);
    this.set(fruit, this.mat(0x9cbf55, 0x8a6a3a, { roughness: 0.22 }, 0xe03420), spots.map(p => ({ stem: p.stem, t: p.t, az: p.az, tilt: 2.05 + p.k * 0.12, size: 1 - p.k * 0.07, from: 0.62, to: 0.93, r: 0.01, droop: 0.3 })));
    const calyx = mergeGeometries([new THREE.CylinderGeometry(0.005, 0.005, 0.12, 5).translate(0, 0.06, 0).toNonIndexed(), ...Array.from({ length: 5 }, (_, i) => leafGeo(0.05, 0.02, lance, 0.7, 0, 4, 2).rotateX(1.2).rotateY(i * 1.2566).translate(0, 0.115, 0).toNonIndexed())])!;
    this.set(calyx, green, spots.map(p => ({ stem: p.stem, t: p.t, az: p.az, tilt: 2.05 + p.k * 0.12, size: 1 - p.k * 0.07, from: 0.45, to: 0.75, r: 0.01, droop: 0.3 })));
    // Mevadan oldin sariq gullar ochiladi va to'kiladi
    const star = mergeGeometries(Array.from({ length: 5 }, (_, i) => leafGeo(0.055, 0.03, lance, 0.3, 0, 4, 2).rotateX(1.2).rotateY(i * 1.2566).translate(0, 0.12, 0)))!;
    this.set(star, this.mat(0xffd83a, 0xa98a40), spots.map(p => ({ stem: p.stem, t: p.t, az: p.az, tilt: 1.7 + p.k * 0.1, size: 1, from: 0.42, to: 0.55, until: 0.72, r: 0.01 })));
    const stake = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.016, 1.2, 8), new THREE.MeshStandardMaterial({ color: 0xa97c4c, roughness: 0.85 }));
    stake.position.set(-0.05, 0.55, -0.07); stake.castShadow = true;
    this.root.add(stake);
  }

  private cactus() {
    const skin = this.mat(0x4f8f56, 0xb0a452, { roughness: 0.7, side: THREE.FrontSide });
    this.body = new THREE.Group();
    this.root.add(this.body);
    const spines: THREE.Matrix4[] = [];
    const ribbed = (path: THREE.Vector3[], radius: number, ribs: number) => {
      const curve = new THREE.CatmullRomCurve3(path), nu = 40, nv = ribs * 6, fr = curve.computeFrenetFrames(nu), L = curve.getLength();
      const pos: number[] = [], idx: number[] = [], n = new THREE.Vector3();
      for (let i = 0; i <= nu; i++) {
        const u = i / nu, c = curve.getPointAt(u), fromTop = (1 - u) * L;
        const cap = fromTop < radius ? Math.sqrt(Math.max(0.0004, 1 - Math.pow(1 - fromTop / radius, 2))) : 1;
        const r = radius * cap * (0.82 + 0.18 * smooth(u, 0, 0.3));
        for (let j = 0; j <= nv; j++) {
          const f = (j / nv) * Math.PI * 2, w = r * (1 + 0.13 * Math.cos(f * ribs));
          n.copy(fr.normals[i]).multiplyScalar(Math.cos(f)).addScaledVector(fr.binormals[i], Math.sin(f));
          pos.push(c.x + n.x * w, c.y + n.y * w, c.z + n.z * w);
          if (j % 6 === 0 && j < nv && i % 4 === 2) for (const d of [-0.5, 0, 0.5]) {
            const dir = n.clone().addScaledVector(fr.tangents[i], d).normalize();
            spines.push(new THREE.Matrix4().compose(c.clone().addScaledVector(n, w), new THREE.Quaternion().setFromUnitVectors(Y, dir), new THREE.Vector3(1, 1, 1)));
          }
        }
      }
      for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * (nv + 1) + j, b = a + nv + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
      return g;
    };
    const v = (x: number, y: number, z = 0) => new THREE.Vector3(x, y, z);
    const geo = mergeGeometries([
      ribbed([v(0, -0.02), v(0, 0.3), v(0.01, 0.6), v(0, 0.86)], 0.15, 11),
      ribbed([v(0.08, 0.3, 0.02), v(0.24, 0.33, 0.04), v(0.31, 0.44, 0.05), v(0.31, 0.68, 0.05)], 0.075, 8),
      ribbed([v(-0.08, 0.42, 0.02), v(-0.22, 0.44, 0.04), v(-0.28, 0.53, 0.05), v(-0.28, 0.72, 0.05)], 0.065, 8),
    ])!;
    const mesh = new THREE.Mesh(geo, skin); mesh.castShadow = mesh.receiveShadow = true;
    const sp = new THREE.InstancedMesh(new THREE.ConeGeometry(0.0028, 0.045, 4).translate(0, 0.022, 0), new THREE.MeshStandardMaterial({ color: 0xf6ecd0, roughness: 0.6 }), spines.length);
    spines.forEach((m, i) => sp.setMatrixAt(i, m));
    sp.frustumCulled = false;
    this.body.add(mesh, sp);
    const pet = this.mat(0xff7db8, 0xa0705a, { map: petalTex(), roughness: 0.45 }), core = this.mat(0xffdf5e, 0xa98a50);
    // Gullar tanasi va shoxlari uchida: ko'rinmas poyalarga yopishadi
    const tops = [[0, 0.845, 0], [0.31, 0.675, 0.05], [-0.28, 0.715, 0.05]].map(([x, y, z]) => { const id = this.stem({ length: y, r0: 0.004, r1: 0.004, x, z, az: Math.PI / 2, from: -0.01, to: 0.001 }, skin); this.stems[id].mesh.scale.setScalar(0); return id; });
    this.set(leafGeo(0.13, 0.055, oval, 0.5, 0.4), pet, tops.flatMap((s, n) => Array.from({ length: 16 }, (_, k) => ({ stem: s, t: 1, az: k * 0.3927 + (k % 2) * 0.1, tilt: k % 2 ? 1.05 : 0.65, closed: 0.05, size: (n ? 0.68 : 1) * (k % 2 ? 1 : 0.85), from: 0.76, to: 1, r: 0.008 }))));
    this.set(new THREE.SphereGeometry(0.022, 12, 8), core, tops.map((s, n) => ({ stem: s, t: 1, az: 0, tilt: 0, size: n ? 0.7 : 1, y: 0.02, from: 0.85, to: 1 })));
  }

  private fern() {
    const rib = this.mat(0x6f8f3c, 0x9c8547), leafM = this.mat(0x5cb552, 0xbba44e, { roughness: 0.7 });
    const parts: Part[] = [];
    const n = 15;
    for (let i = 0; i < n; i++) {
      const inner = i >= 9, az = i * 2.4 + 0.3, from = i * 0.035;
      const s = this.stem({ length: inner ? 0.72 : 0.86, r0: 0.009, r1: 0.002, az, lean: inner ? 0.12 : 0.4, curve: inner ? 0.95 : 1.35, x: Math.cos(az) * 0.03, z: Math.sin(az) * 0.03, from, to: 0.72 + i * 0.018, curl: 5 }, rib);
      const pairs = 17;
      for (let k = 0; k < pairs; k++) for (const side of [0, Math.PI]) {
        const t = 0.14 + (k / (pairs - 1)) * 0.85;
        parts.push({ stem: s, t, az: -az + side, tilt: 1.2, closed: 0.5, roll: Math.PI / 2, size: (0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, 0.25 + t * 0.3))) * Math.pow(1 - t * 0.93, 0.62) * 1.25, from: from + 0.05 + t * 0.12, to: 0.62 + i * 0.015 + t * 0.12, droop: 0.35 });
      }
    }
    this.set(leafGeo(0.17, 0.052, u => lance(u) * (1 + 0.16 * Math.sin(u * 30)), 0.25, 0, 7, 2), leafM, parts);
  }

  private violet() {
    const green = this.mat(0x80b058, 0xa89855), leafM = this.mat(0x5caa58, 0xb09f50, { map: veins() });
    const leaves = Array.from({ length: 13 }, (_, i) => { const az = i * 2.4; return this.stem({ length: 0.2 + (i % 3) * 0.05, r0: 0.007, r1: 0.005, az, lean: i < 8 ? 0.85 : 0.4, curve: 0.3, x: Math.cos(az) * 0.04, z: Math.sin(az) * 0.04, from: i * 0.02, to: 0.5 + i * 0.02 }, green); });
    this.set(leafGeo(0.21, 0.21, heart, 0.7, 0.3), leafM, leaves.map((s, i) => ({ stem: s, t: 1, az: this.out(s), tilt: 0.25, closed: -0.3, size: 1 - i * 0.018, from: 0.03 + i * 0.02, to: 0.6 + i * 0.02, droop: 0.9 })));
    const stalks = Array.from({ length: 9 }, (_, i) => { const az = Math.PI / 2 + (i - 4) * 0.62, front = Math.abs(i - 4); return this.stem({ length: 0.5 - front * 0.02 + (i % 2) * 0.07, r0: 0.006, r1: 0.005, az, lean: 0.12 + (i % 3) * 0.12, curve: 0.25, tip: 1.1, x: (i - 4) * 0.02, from: 0.3 + i * 0.015, to: 0.85 }, green); });
    const flower = [[0, 1], [0.95, 1], [-0.95, 1], [2.35, 0.95], [-2.35, 0.95]];
    // Pastki gulbargi kattaroq — haqiqiy binafshadagidek
    this.set(leafGeo(0.1, 0.1, round, 0.35, 0.2, 7, 4), this.mat(0xffffff, 0x8f7a78, { map: petalTex(), roughness: 0.5 }),
      stalks.flatMap((s, i) => flower.map(([a, size], k) => ({ stem: s, t: 1, az: this.out(s) + a, tilt: 1.35, closed: 0.1, size: k === 0 ? 1.18 : size, from: 0.68 + i * 0.012, to: 0.92 + i * 0.008, r: 0.006, color: k > 2 ? 0x6f42d8 : 0x9a6ff2, droop: 0.5 }))));
    this.set(new THREE.SphereGeometry(0.015, 10, 8), this.mat(0xffc93a, 0xa98a50), stalks.map(s => ({ stem: s, t: 1, az: 0, tilt: 0, size: 1, y: 0.008, from: 0.75, to: 0.95 })));
  }

  update(time: number) {
    const g = this.g, w = this.wilt;
    const sway = Math.sin(time * 1.25 + this.phase) * 0.045 + Math.sin(time * 2.7 + this.phase * 2) * 0.018;
    this.stems.forEach((s, i) => s.update(g, this.body ? 0 : sway * (1 + (i % 3) * 0.25) + w * (s.o.length > 0.6 ? 1.5 : 0.9)));
    if (this.body) {
      const k = 0.12 + 0.88 * Math.pow(g, 0.8);
      this.body.visible = g > 0;
      this.root.scale.setScalar(Math.max(0.001, g > 0 ? k * Math.min(1, g * 8) : 0));
      this.root.rotation.z = w * 0.22;
    }
    for (const t of this.tints) {
      t.mat.color.copy(t.fresh);
      if (t.ripe) t.mat.color.lerp(t.ripe, smooth(g, 0.78, 1));
      t.mat.color.lerp(t.dry, w * 0.8);
      // Yupqa barg yorug'likni o'tkazadi: soya tomoni qorayib qolmaydi
      t.mat.emissive.copy(t.mat.color).multiplyScalar(t.fresh.getHex() === 0xffffff ? 0 : 0.2);
    }
    for (const { mesh, parts } of this.sets) {
      parts.forEach((p, i) => {
        const k = smooth(g, p.from, p.to) * (p.until ? 1 - smooth(g, p.until - 0.12, p.until) : 1);
        this.stems[p.stem].at(p.t, this.p, this.q);
        this.q.multiply(this.r.setFromAxisAngle(Y, p.az));
        this.p.add(this.o.set(0, (p.y ?? 0) * k, (p.r ?? 0) * k).applyQuaternion(this.q));
        const tilt = (p.closed ?? p.tilt) + (p.tilt - (p.closed ?? p.tilt)) * k + w * (p.droop ?? 0) + sway * 0.6 * Math.sin(i * 1.7);
        this.q.multiply(this.r.setFromAxisAngle(X, tilt));
        if (p.roll) this.q.multiply(this.r.setFromAxisAngle(Y, p.roll));
        mesh.setMatrixAt(i, this.m.compose(this.p, this.q, this.s.setScalar(Math.max(0.0001, p.size * k))));
      });
      mesh.instanceMatrix.needsUpdate = true;
    }
  }
}
