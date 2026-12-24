/**
 * «Bog'bon» 3D sahnasi: yashiklardagi o'simliklar, leyka, soyabon, ob-havo va kun-tun almashinuvi.
 * Harakatlar GSAP bilan; uzoq harakatlar tugaganda bajariladigan Promise qaytaradi.
 */
import * as THREE from 'three';
import gsap from 'gsap';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { canvasTexture } from '../shop/products';
import type { Bug, Day, PlantKind, Weather } from './engine';
import { PlantModel } from './plants';
import { SOIL_Y, makeButterfly, makeCan, makeCaterpillar, makeCrate, makeLadybug, makeParasol, makeWeed } from './props';

export type Hit = { type: 'weed' | 'bug' | 'plot'; index: number };

const GAP = 1.38;
const RIM = new THREE.Vector3(0, 0.375, 0.39);
const DRY = new THREE.Color(0xa87e54), WET = new THREE.Color(0x4a2e1b);
type Mood = Weather | 'tun';
const SKY: Record<Mood, { top: number; low: number; sun: number; light: number; hemi: number; cloud: number; disc: number }> = {
  quyosh: { top: 0x4a9fe0, low: 0xd9effb, sun: 0xfff0d2, light: 2.7, hemi: 1.25, cloud: 0.35, disc: 1 },
  bulut: { top: 0x93a9bb, low: 0xdfe7ec, sun: 0xf2f5f8, light: 1.1, hemi: 1.75, cloud: 1, disc: 0 },
  yomgir: { top: 0x66798a, low: 0xb4c1ca, sun: 0xdfe8f0, light: 0.8, hemi: 1.45, cloud: 1, disc: 0 },
  jazirama: { top: 0x5aa6d8, low: 0xffe2a8, sun: 0xffd694, light: 3.3, hemi: 1.3, cloud: 0, disc: 1.5 },
  tun: { top: 0x0c1836, low: 0x2b4775, sun: 0x9db8ff, light: 0.5, hemi: 0.5, cloud: 0.15, disc: 0 },
};

interface Weed { root: THREE.Object3D; hit: THREE.Mesh }
interface Critter { kind: Bug; root: THREE.Group; hit: THREE.Mesh; segs?: THREE.Mesh[]; wings?: THREE.Group[]; busy: boolean }
interface Bed {
  root: THREE.Group;
  soil: THREE.MeshStandardMaterial;
  plant: PlantModel;
  parasol: ReturnType<typeof makeParasol>;
  shade: boolean;
  open: { v: number };
  weeds: Weed[];
  bug: Critter | null;
  wet: { v: number };
  hit: THREE.Mesh;
}

export class GardenScene {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(30, 1, 0.1, 90);
  private beds: Bed[] = [];
  private key = new THREE.DirectionalLight(0xffffff, 2.5);
  private fill = new THREE.DirectionalLight(0xffffff, 0.7);
  private hemi = new THREE.HemisphereLight(0xeaf5ff, 0x7a8a50, 1.3);
  private skyTop = { value: new THREE.Color() };
  private skyLow = { value: new THREE.Color() };
  private st = { light: 2.7, hemi: 1.25, cloud: 0.35, disc: 1, rain: 0, sunT: 0.3, flutter: 0 };
  private disc!: THREE.Sprite;
  private clouds: THREE.Sprite[] = [];
  private rain!: THREE.LineSegments;
  private drops: THREE.InstancedMesh;
  private dropState = Array.from({ length: 70 }, () => ({ on: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 }));
  private can = makeCan();
  private canState = { x: 0, y: 0.12, z: 0.8, tilt: 0 };
  private pouring: number | null = null;
  private dropClock = 0;
  private butterflies = [0xf59a2e, 0x6db5ef, 0xf4e04d].map(makeButterfly);
  private tweens = new Set<gsap.core.Animation>();
  private ray = new THREE.Raycaster();
  private hitGeo = new THREE.SphereGeometry(0.2, 8, 6);
  private boxGeo = new THREE.BoxGeometry(1.2, 1.9, 0.9);
  private hitMat = new THREE.MeshBasicMaterial();
  private raf = 0;
  private last = 0;
  private time = 0;
  private disposed = false;
  private sp: number;
  private reduced: boolean;
  private size = { w: 0, h: 0 };
  private m = new THREE.Matrix4(); private v = new THREE.Vector3(); private v2 = new THREE.Vector3(); private q = new THREE.Quaternion();

  constructor(canvas: HTMLCanvasElement, opts: { reducedMotion: boolean }) {
    this.reduced = opts.reducedMotion;
    this.sp = opts.reducedMotion ? 0.01 : 1;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.buildGarden();
    this.drops = new THREE.InstancedMesh(new THREE.SphereGeometry(0.0095, 8, 6), new THREE.MeshStandardMaterial({ color: 0x9fd6f5, roughness: 0.05, transparent: true, opacity: 0.85 }), this.dropState.length);
    this.drops.frustumCulled = false;
    this.scene.add(this.drops, this.can.root);
    this.butterflies.forEach(b => this.scene.add(b.root));
    const loop = (now: number) => {
      if (this.disposed) return;
      const dt = Math.min(0.05, (now - (this.last || now)) / 1000);
      this.last = now;
      if (!this.reduced) this.time += dt;
      this.frame(dt);
      this.renderer.render(this.scene, this.camera);
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  // ── Atrof ────────────────────────────────────────────────

  private buildGarden() {
    const s = this.scene;
    const std = (color: number, roughness = 0.9) => new THREE.MeshStandardMaterial({ color, roughness });
    this.key.position.set(-1.7, 6, 2.6);
    this.key.castShadow = true;
    this.key.shadow.mapSize.set(2048, 2048);
    this.key.shadow.radius = 4; this.key.shadow.bias = -0.0004; this.key.shadow.normalBias = 0.012;
    Object.assign(this.key.shadow.camera, { left: -4.2, right: 4.2, top: 3, bottom: -3, near: 0.5, far: 12 });
    // Old tomondan yumshoq to'ldiruvchi yorug'lik
    this.fill.position.set(1.5, 2, 6);
    s.add(this.key, this.key.target, this.hemi, this.fill);

    const sky = new THREE.Mesh(new THREE.SphereGeometry(60, 24, 16), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, uniforms: { top: this.skyTop, low: this.skyLow },
      vertexShader: 'varying vec3 p; void main(){ p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying vec3 p; uniform vec3 top; uniform vec3 low; void main(){ float h = clamp(normalize(p).y * 3.2, 0.0, 1.0); gl_FragColor = vec4(mix(low, top, h), 1.0);\n#include <colorspace_fragment>\n}',
    }));
    s.add(sky);

    const glow = canvasTexture(128, 128, g => { const r = g.createRadialGradient(64, 64, 4, 64, 64, 64); r.addColorStop(0, '#fffdf0'); r.addColorStop(0.26, '#fff3b8'); r.addColorStop(0.34, 'rgba(255,232,150,.45)'); r.addColorStop(1, 'rgba(255,225,140,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
    this.disc = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, transparent: true, depthWrite: false, toneMapped: false }));
    this.disc.scale.setScalar(5.5);
    s.add(this.disc);
    const puff = canvasTexture(256, 128, g => { for (const [x, y, r] of [[70, 82, 34], [112, 58, 44], [158, 66, 40], [196, 86, 28], [128, 90, 36]]) { const c = g.createRadialGradient(x, y, r * 0.2, x, y, r); c.addColorStop(0, 'rgba(255,255,255,.95)'); c.addColorStop(0.6, 'rgba(255,255,255,.6)'); c.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = c; g.fillRect(0, 0, 256, 128); } });
    for (let i = 0; i < 9; i++) {
      const c = new THREE.Sprite(new THREE.SpriteMaterial({ map: puff, transparent: true, depthWrite: false }));
      c.position.set(-20 + i * 5, 4.4 + (i * 1.7) % 2.4, -21); c.scale.set(7 + (i % 3) * 2, 3 + (i % 3) * 0.7, 1);
      s.add(c); this.clouds.push(c);
    }

    // Tepaliklar, maysazor va yo'lak
    for (const [x, z, r, c] of [[-13, -24, 13, 0x86ad63], [9, -27, 16, 0x7aa35c], [26, -23, 12, 0x90b56c], [-30, -25, 13, 0x7ea55f]]) {
      const h = new THREE.Mesh(new THREE.SphereGeometry(r, 32, 16), std(c)); h.scale.y = 0.24; h.position.set(x, -0.6, z); s.add(h);
    }
    const lawnTex = canvasTexture(256, 256, g => { g.fillStyle = '#6fa045'; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 2600; i++) { const x = (i * 97.3) % 256, y = (i * 57.7 + (i % 13) * 9) % 256; g.strokeStyle = ['#5b8c37', '#82b554', '#699a40', '#93c060'][i % 4]; g.globalAlpha = 0.55; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (i % 5) - 2, y - 7); g.stroke(); } });
    lawnTex.wrapS = lawnTex.wrapT = THREE.RepeatWrapping; lawnTex.repeat.set(60, 24);
    const lawn = new THREE.Mesh(new THREE.PlaneGeometry(90, 36), new THREE.MeshStandardMaterial({ map: lawnTex, roughness: 1 }));
    lawn.rotation.x = -Math.PI / 2; lawn.position.z = -10; lawn.receiveShadow = true; s.add(lawn);
    const o = new THREE.Object3D(), col = new THREE.Color();
    const blade = new THREE.BufferGeometry();
    blade.setAttribute('position', new THREE.Float32BufferAttribute([-0.008, 0, 0, 0.008, 0, 0, 0.006, 0.06, 0.012, -0.008, 0, 0, 0.006, 0.06, 0.012, 0.004, 0.11, 0.035], 3));
    blade.setAttribute('normal', new THREE.Float32BufferAttribute(Array.from({ length: 18 }, (_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    const N = 5200, grassMat = new THREE.MeshStandardMaterial({ roughness: 0.9, side: THREE.DoubleSide });
    // Maysa ikkala tomondan ham osmondagidek yoritiladi
    grassMat.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;'); };
    const grass = new THREE.InstancedMesh(blade, grassMat, N);
    let seed = 11;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (let i = 0; i < N; i++) {
      o.position.set((rnd() - 0.5) * 15, 0, -2 + rnd() * 4.2); o.rotation.set(0, rnd() * 6.28, 0); o.scale.setScalar(0.5 + rnd() * 0.75); o.updateMatrix();
      grass.setMatrixAt(i, o.matrix); grass.setColorAt(i, col.setHSL(0.25 + rnd() * 0.05, 0.46, 0.3 + rnd() * 0.16));
    }
    grass.receiveShadow = true; s.add(grass);

    // Oq panjara
    const pick = new THREE.Shape([[-0.055, 0], [0.055, 0], [0.055, 0.72], [0, 0.82], [-0.055, 0.72]].map(p => new THREE.Vector2(p[0], p[1])));
    const picket = new THREE.InstancedMesh(new THREE.ExtrudeGeometry(pick, { depth: 0.025, bevelEnabled: false }), std(0xfbf7ee, 0.7), 130);
    for (let i = 0; i < 130; i++) { o.position.set(-14.4 + i * 0.222, 0.05, -2.3); o.rotation.set(0, 0, Math.sin(i * 5) * 0.012); o.scale.set(1, 0.97 + ((i * 7) % 5) * 0.012, 1); o.updateMatrix(); picket.setMatrixAt(i, o.matrix); }
    picket.castShadow = picket.receiveShadow = true; s.add(picket);
    for (const y of [0.27, 0.6]) { const r = new THREE.Mesh(new THREE.BoxGeometry(29, 0.07, 0.03), std(0xf2ecdf, 0.7)); r.position.set(0, y, -2.33); s.add(r); }

    // Daraxtlar: tana va ko'p bo'lakli toj
    const ico = new THREE.IcosahedronGeometry(1, 5);
    ico.deleteAttribute('normal'); ico.deleteAttribute('uv');
    const leafGeo = mergeVertices(ico), lp = leafGeo.attributes.position;
    for (let i = 0; i < lp.count; i++) { this.v.fromBufferAttribute(lp, i); const k = 1 + 0.08 * Math.sin(this.v.x * 9 + this.v.y * 6) * Math.sin(this.v.z * 8 + this.v.y * 5) + 0.035 * Math.sin(this.v.x * 23 + 2) * Math.sin(this.v.y * 21) * Math.sin(this.v.z * 22); lp.setXYZ(i, this.v.x * k, this.v.y * k, this.v.z * k); }
    leafGeo.computeVertexNormals();
    const trunk = std(0x7d5a3c), tones = [std(0x5c9240), std(0x6ea64b), std(0x4f8439)];
    [[-7.6, -6.5, 1.15], [-3.7, -8.6, 1], [4.2, -7.4, 1.1], [8.6, -6.3, 1.25], [-12.5, -8, 1.3], [13.4, -8.5, 1.3], [0.6, -11.5, 1]].forEach(([x, z, k], i) => {
      const t = new THREE.Group(); t.position.set(x, 0, z); t.scale.setScalar(k);
      const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.22, 1.7, 10), trunk); tr.position.y = 0.85; t.add(tr);
      for (const [a, b, c, r] of [[0, 2.35, 0, 0.95], [-0.7, 1.95, 0.15, 0.66], [0.72, 2.02, 0.1, 0.7], [0.15, 2.95, -0.1, 0.62], [-0.25, 1.9, 0.55, 0.55]]) { const l = new THREE.Mesh(leafGeo, tones[(i + Math.round(b * 3)) % 3]); l.position.set(a, b, c); l.scale.setScalar(r); l.rotation.y = i + a; t.add(l); }
      s.add(t);
    });

    const pos = new Float32Array(420 * 6);
    for (let i = 0; i < 420; i++) { const x = (rnd() - 0.5) * 12, y = rnd() * 4, z = -2 + rnd() * 3.4; pos.set([x, y, z, x + 0.012, y + 0.17, z], i * 6); }
    const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.rain = new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: 0xe6f3fb, transparent: true, opacity: 0 }));
    this.rain.frustumCulled = false; s.add(this.rain);
    this.mood('quyosh', 0);
  }

  private run<T extends gsap.core.Animation>(a: T) {
    this.tweens.add(a);
    a.then(() => this.tweens.delete(a));
    return a;
  }
  private done(tl: gsap.core.Timeline) { return new Promise<void>(res => { this.run(tl).eventCallback('onComplete', () => res()); }); }

  private mood(kind: Mood, dur: number, tl?: gsap.core.Timeline, at?: string | number) {
    const k = SKY[kind], d = dur * this.sp, t = new THREE.Color(k.top), l = new THREE.Color(k.low), c = new THREE.Color(k.sun);
    if (!d) {
      Object.assign(this.st, { light: k.light, hemi: k.hemi, cloud: k.cloud, disc: k.disc });
      this.skyTop.value.copy(t); this.skyLow.value.copy(l); this.key.color.copy(c);
      return;
    }
    const line = tl ?? this.run(gsap.timeline()), p = at ?? 0;
    line.to(this.st, { light: k.light, hemi: k.hemi, cloud: k.cloud, disc: k.disc, duration: d, ease: 'sine.inOut' }, p)
      .to(this.skyTop.value, { r: t.r, g: t.g, b: t.b, duration: d, ease: 'sine.inOut' }, p)
      .to(this.skyLow.value, { r: l.r, g: l.g, b: l.b, duration: d, ease: 'sine.inOut' }, p)
      .to(this.key.color, { r: c.r, g: c.g, b: c.b, duration: d, ease: 'sine.inOut' }, p);
  }

  // ── Har kadr ─────────────────────────────────────────────

  private frame(dt: number) {
    const st = this.st, time = this.time;
    this.key.intensity = st.light; this.hemi.intensity = st.hemi; this.fill.intensity = st.hemi * 0.6;
    const a = Math.PI * (1 - st.sunT);
    this.disc.position.set(Math.cos(a) * 11, -1 + Math.sin(a) * 7.2, -23);
    (this.disc.material as THREE.SpriteMaterial).opacity = Math.min(1, st.disc);
    this.disc.scale.setScalar(4.6 + st.disc);
    this.clouds.forEach((c, i) => {
      c.position.x += dt * (0.12 + (i % 3) * 0.05); if (c.position.x > 24) c.position.x = -24;
      const m = c.material as THREE.SpriteMaterial; m.opacity = st.cloud * 0.9; m.color.setScalar(0.35 + 0.65 * Math.min(1, st.hemi / 1.3));
    });

    this.beds.forEach(b => {
      b.plant.update(time);
      const w = b.wet.v / 100;
      b.soil.color.copy(DRY).lerp(WET, Math.min(1, w * 1.15)); b.soil.roughness = 1 - 0.6 * Math.max(0, w - 0.55) / 0.45;
      b.parasol.root.visible = b.open.v > 0.01;
      const k = Math.max(0.001, b.open.v);
      b.parasol.canopy.scale.set(0.1 + 0.9 * k, 2.6 - 1.6 * k, 0.1 + 0.9 * k);
      b.parasol.root.position.y = -1.9 * (1 - Math.min(1, k * 1.8));
      const bug = b.bug;
      if (bug && !bug.busy) {
        const x = Math.sin(time * (bug.kind === 'qurt' ? 0.35 : 0.5) + b.root.position.x) * 0.24, dir = Math.cos(time * (bug.kind === 'qurt' ? 0.35 : 0.5) + b.root.position.x);
        bug.root.position.set(x, RIM.y, RIM.z); bug.root.rotation.y = dir >= 0 ? 0 : Math.PI;
      }
      bug?.segs?.forEach((s, i) => { s.position.y = 0.033 + Math.max(0, Math.sin(time * 5 - i * 1.1)) * 0.016; });
    });

    // Leyka va tomchilar
    const c = this.canState;
    this.can.root.position.set(c.x, c.y, c.z); this.can.root.rotation.z = c.tilt;
    this.can.root.updateMatrixWorld();
    this.dropClock += dt;
    if (this.pouring !== null && c.tilt < -0.4) while (this.dropClock > 0.012) {
      this.dropClock -= 0.012;
      const d = this.dropState.find(x => !x.on); if (!d) break;
      this.can.nose.getWorldPosition(this.v);
      Object.assign(d, { on: true, x: this.v.x + (Math.random() - 0.5) * 0.05, y: this.v.y - Math.random() * 0.03, z: this.v.z + (Math.random() - 0.5) * 0.07, vx: 0.32 + Math.random() * 0.4, vy: -0.25, vz: (Math.random() - 0.5) * 0.45 - 0.2 });
    } else this.dropClock = 0;
    this.dropState.forEach((d, i) => {
      if (d.on) { d.vy -= 6.5 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt; if (d.y < SOIL_Y + 0.01) d.on = false; }
      const s = d.on ? 1 : 0.0001;
      this.drops.setMatrixAt(i, this.m.compose(this.v.set(d.x, d.y, d.z), this.q.identity(), this.v2.set(s, s * 1.8, s)));
    });
    this.drops.instanceMatrix.needsUpdate = true;

    // Yomg'ir; soyabon ostiga tushmaydi
    const rm = this.rain.material as THREE.LineBasicMaterial;
    rm.opacity = st.rain * 0.6; this.rain.visible = st.rain > 0.01;
    if (this.rain.visible) {
      const p = this.rain.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i += 2) {
        const x = p.getX(i), z = p.getZ(i);
        let y = p.getY(i) - 6.2 * dt;
        const floor = this.beds.some(b => b.shade && Math.hypot(x - b.root.position.x, z + 0.24) < 0.64) ? 1.85 : 0;
        if (y < floor) y = 3.6 + ((i * 0.37) % 1);
        p.setY(i, y); p.setY(i + 1, y + 0.17);
      }
      p.needsUpdate = true;
    }

    this.butterflies.forEach((b, i) => {
      b.root.visible = st.flutter > 0.02 && this.beds.length > 0;
      if (!b.root.visible) return;
      const t = time * (0.42 + i * 0.07) + i * 2.1, home = this.beds[i % this.beds.length].root.position.x;
      const at = (q: number) => this.v.set(home + Math.sin(q) * 0.62, 1.35 + Math.sin(q * 2.3 + i) * 0.22 + (1 - st.flutter) * 2, 0.35 + Math.cos(q * 1.4) * 0.3);
      b.root.position.copy(at(t)); b.root.lookAt(at(t + 0.05));
      b.wings.forEach((w, k) => { w.rotation.z = (k ? -1 : 1) * (0.25 + Math.sin(time * 17 + i) * 0.85); });
    });
  }

  // ── Buyruqlar ────────────────────────────────────────────

  private proxy(geo: THREE.BufferGeometry, parent: THREE.Object3D, x: number, y: number, z: number) {
    const o = new THREE.Mesh(geo, this.hitMat);
    o.visible = false; o.position.set(x, y, z); parent.add(o);
    return o;
  }

  setup(kinds: PlantKind[]) {
    this.clear();
    this.beds = kinds.map((kind, i) => {
      const crate = makeCrate(), root = crate.root;
      root.position.x = (i - (kinds.length - 1) / 2) * GAP;
      const plant = new PlantModel(kind, i * 1.9);
      const holder = new THREE.Group(); holder.position.y = SOIL_Y + 0.02; holder.add(plant.root); root.add(holder);
      const parasol = makeParasol(); parasol.root.position.z = -0.24; root.add(parasol.root);
      this.scene.add(root);
      return { root, soil: crate.soil, plant, parasol, shade: false, open: { v: 0 }, weeds: [], bug: null, wet: { v: 25 }, hit: this.proxy(this.boxGeo, root, 0, 0.95, 0) };
    });
    this.canState = { ...this.rest(), tilt: 0 };
    this.st.sunT = 0.3; this.st.rain = 0; this.st.flutter = 0;
    this.mood('quyosh', 0);
    this.fit();
  }
  private rest() { const x = this.beds.length ? this.beds[0].root.position.x : 0; return this.beds.length === 1 ? { x: x - 0.95, y: 0.12, z: 0.25 } : { x: x + GAP / 2 - 0.05, y: 0.12, z: 0.72 }; }

  plant(i: number) {
    const b = this.beds[i];
    if (!b) return Promise.resolve();
    const seed = new THREE.Mesh(new THREE.SphereGeometry(b.plant.kind === 'lola' ? 0.055 : 0.032, 16, 12), new THREE.MeshStandardMaterial({ color: b.plant.kind === 'lola' ? 0xb9793f : 0x5a3a20, roughness: 0.6 }));
    seed.scale.set(0.8, 1.3, 0.8); seed.castShadow = true; seed.position.set(0, 1.5, 0.05); b.root.add(seed);
    const tl = gsap.timeline(), sp = this.sp;
    tl.to(seed.position, { y: SOIL_Y + 0.09, duration: 0.55 * sp, ease: 'power2.in' })
      .to(seed.rotation, { x: 5, duration: 0.55 * sp }, 0)
      .to(seed.position, { y: SOIL_Y + 0.16, duration: 0.14 * sp, ease: 'power1.out' })
      .to(seed.position, { y: SOIL_Y - 0.08, duration: 0.45 * sp, ease: 'power2.in' })
      .to(b.plant, { g: 0.07, duration: 0.7 * sp, ease: 'back.out(1.6)' }, '-=0.1')
      .call(() => { b.root.remove(seed); seed.geometry.dispose(); (seed.material as THREE.Material).dispose(); });
    return this.done(tl);
  }

  /** Yangi tong: ob-havo, begona o't va hasharotlar */
  day(day: Day) {
    const sp = this.sp;
    this.st.sunT = 0.12;
    this.run(gsap.to(this.st, { sunT: day.weather === 'jazirama' ? 0.4 : 0.3, duration: 1.4 * sp, ease: 'sine.out' }));
    this.mood(day.weather, 0.9);
    this.beds.forEach((b, i) => {
      const p = day.plots[i];
      this.clearPests(b);
      this.run(gsap.to(b.plant, { wilt: 0, duration: 0.9 * sp }));
      this.run(gsap.to(b.wet, { v: p.moisture, duration: 0.8 * sp }));
      this.shade(i, p.shade);
      for (let k = 0; k < p.weeds; k++) {
        const root = makeWeed(i * 3 + k), x = k ? -0.36 : 0.35, z = k ? 0.2 : 0.23;
        root.position.set(x, SOIL_Y, z); root.scale.setScalar(0.001); b.root.add(root);
        this.run(gsap.to(root.scale, { x: 1.25, y: 1.25, z: 1.25, duration: 0.7 * sp, delay: (0.3 + k * 0.15) * sp, ease: 'back.out(1.7)' }));
        b.weeds.push({ root, hit: this.proxy(this.hitGeo, b.root, x, SOIL_Y + 0.1, z + 0.06) });
      }
      if (p.bug) {
        const made = p.bug === 'qurt' ? makeCaterpillar() : makeLadybug();
        made.root.scale.multiplyScalar(1.15);
        b.root.add(made.root);
        const hit = this.proxy(this.hitGeo, made.root, 0, 0, 0);
        b.bug = { kind: p.bug, root: made.root, hit, segs: 'segs' in made ? made.segs : undefined, wings: 'wings' in made ? made.wings : undefined, busy: false };
      }
    });
  }

  pour(i: number | null) {
    if (i === this.pouring) return;
    this.pouring = i;
    gsap.killTweensOf(this.canState);
    if (i === null || !this.beds[i]) { this.run(gsap.timeline()).to(this.canState, { tilt: 0, duration: 0.25 * this.sp }).to(this.canState, { ...this.rest(), duration: 0.6 * this.sp, ease: 'power2.inOut' }, '+=0.35'); return; }
    // Jo'mrak uchi yashik ustiga keladigan nuqta
    const tilt = -0.62, n = this.can.nose.position, x = this.beds[i].root.position.x - 0.3, y = 1.0, z = 0.42;
    const px = x - (n.x * Math.cos(tilt) - n.y * Math.sin(tilt)), py = y - (n.x * Math.sin(tilt) + n.y * Math.cos(tilt));
    this.run(gsap.timeline()).to(this.canState, { x: px, y: py, z, duration: 0.22 * this.sp, ease: 'power2.out' }).to(this.canState, { tilt, duration: 0.18 * this.sp }, 0.08 * this.sp);
  }
  moisture(i: number, v: number) { const b = this.beds[i]; if (b) { gsap.killTweensOf(b.wet); b.wet.v = v; } }

  shade(i: number, on: boolean) {
    const b = this.beds[i];
    if (!b || (b.shade === on && b.open.v === (on ? 1 : 0))) return;
    b.shade = on;
    gsap.killTweensOf(b.open);
    this.run(gsap.to(b.open, { v: on ? 1 : 0, duration: (on ? 0.75 : 0.4) * this.sp, ease: on ? 'back.out(1.5)' : 'power2.in' }));
  }

  weed(i: number) {
    const b = this.beds[i], w = b?.weeds.pop();
    if (!w) return;
    b.root.remove(w.hit);
    const tl = this.run(gsap.timeline());
    tl.to(w.root.rotation, { z: 0.25, duration: 0.08 * this.sp, yoyo: true, repeat: 3 })
      .to(w.root.position, { y: SOIL_Y + 0.55, z: w.root.position.z + 0.45, duration: 0.45 * this.sp, ease: 'back.out(1.4)' })
      .to(w.root.rotation, { x: 1.6, z: 1.2, duration: 0.5 * this.sp }, '<')
      .to(w.root.scale, { x: 0.001, y: 0.001, z: 0.001, duration: 0.3 * this.sp }, '-=0.12')
      .call(() => this.free(w.root));
  }

  /** Qurt pastga sakraydi, xonqizi uchib ketadi */
  bug(i: number) {
    const b = this.beds[i], bug = b?.bug;
    if (!bug) return;
    b.bug = null; bug.busy = true;
    const tl = this.run(gsap.timeline()), p = bug.root.position, sp = this.sp;
    if (bug.kind === 'qurt') tl.to(p, { y: p.y + 0.35, z: p.z + 0.3, duration: 0.28 * sp, ease: 'power2.out' }).to(p, { y: 0.02, z: p.z + 0.6, duration: 0.32 * sp, ease: 'power2.in' }).to(bug.root.rotation, { x: 6.28, duration: 0.6 * sp }, 0).to(p, { x: p.x + 0.4, duration: 0.6 * sp }).to(bug.root.scale, { x: 0.001, y: 0.001, z: 0.001, duration: 0.3 * sp }, '-=0.3');
    else {
      bug.wings?.forEach((w, k) => tl.to(w.rotation, { x: k ? 1 : -1, duration: 0.14 * sp, yoyo: true, repeat: 7 }, 0));
      tl.to(p, { x: p.x + 1.2, y: 2.6, z: 0.9, duration: 1.1 * sp, ease: 'power1.in' }, 0.1).to(bug.root.scale, { x: 0.001, y: 0.001, z: 0.001, duration: 0.2 * sp });
    }
    tl.call(() => this.free(bug.root));
  }

  /** Kun o'tadi: quyosh botadi, tun keladi, yaxshi parvarish qilingan bog' o'sadi, aks holda so'liydi */
  pass(weather: Weather, after: number[], bad: boolean[], growth: number) {
    this.pour(null);
    const ok = !bad.includes(true), tl = gsap.timeline(), sp = this.sp;
    tl.to(this.st, { sunT: 0.96, duration: 1.7 * sp, ease: 'sine.in' }, 0);
    if (weather === 'yomgir') tl.to(this.st, { rain: 1, duration: 0.3 * sp }, 0).to(this.st, { rain: 0, duration: 0.4 * sp }, 1.7 * sp);
    this.beds.forEach((b, i) => tl.to(b.wet, { v: after[i], duration: 1.3 * sp }, 0.3 * sp));
    this.mood('tun', 0.8, tl, 1.4 * sp);
    if (ok) this.beds.forEach((b, i) => tl.to(b.plant, { g: growth, duration: 1.7 * sp, ease: 'power1.inOut' }, (1.7 + i * 0.12) * sp));
    else this.beds.forEach((b, i) => { if (bad[i]) tl.to(b.plant, { wilt: 1, duration: 1.3 * sp, ease: 'power2.inOut' }, 1.7 * sp); });
    this.mood(ok ? 'quyosh' : 'bulut', 0.8, tl, 2.6 * sp);
    if (ok && growth >= 1) tl.to(this.st, { flutter: 1, duration: 1.2 * sp }, 3 * sp);
    return this.done(tl).then(() => { this.beds.forEach((_, i) => this.shade(i, false)); this.st.sunT = 0.3; });
  }

  pick(clientX: number, clientY: number): Hit | null {
    const r = this.renderer.domElement.getBoundingClientRect();
    this.ray.setFromCamera(new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1), this.camera);
    const test = (o: THREE.Object3D) => this.ray.intersectObject(o, false)[0]?.distance ?? Infinity;
    let best: Hit | null = null, near = Infinity;
    const look = (o: THREE.Object3D, hit: Hit) => { const d = test(o); if (d < near) { near = d; best = hit; } };
    this.beds.forEach((b, index) => { if (b.bug) look(b.bug.hit, { type: 'bug', index }); b.weeds.forEach(w => look(w.hit, { type: 'weed', index })); });
    if (!best) this.beds.forEach((b, index) => look(b.hit, { type: 'plot', index }));
    return best;
  }

  // ── Tozalash ─────────────────────────────────────────────

  private free(root: THREE.Object3D) {
    root.removeFromParent();
    root.traverse(o => {
      const mesh = o as THREE.Mesh;
      if (mesh.material === this.hitMat) return;
      mesh.geometry?.dispose?.();
      const mat = mesh.material as THREE.Material | THREE.Material[] | undefined;
      (Array.isArray(mat) ? mat : mat ? [mat] : []).forEach(m => { (m as THREE.MeshStandardMaterial).map?.dispose(); m.dispose(); });
      if ((o as THREE.InstancedMesh).isInstancedMesh) (o as THREE.InstancedMesh).dispose();
    });
  }
  private clearPests(b: Bed) {
    b.weeds.forEach(w => { gsap.killTweensOf(w.root.scale); b.root.remove(w.hit); this.free(w.root); }); b.weeds = [];
    if (b.bug) { this.free(b.bug.root); b.bug = null; }
  }
  private clear() {
    this.tweens.forEach(t => t.kill()); this.tweens.clear();
    gsap.killTweensOf(this.canState);
    this.pouring = null;
    this.beds.forEach(b => { this.clearPests(b); this.free(b.root); });
    this.beds = [];
  }

  resize(width: number, height: number) {
    if (!width || !height) return;
    this.size = { w: width, h: height };
    this.renderer.setSize(width, height, false);
    this.fit();
  }
  private fit() {
    const { w, h } = this.size;
    if (!w || !h) return;
    const aspect = w / h, tan = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    this.camera.aspect = aspect;
    const n = Math.max(1, this.beds.length), half = ((n - 1) * GAP + 1.5) / 2;
    const dist = Math.max(half / (tan * aspect), 1.04 / tan) + 0.5;
    this.camera.position.set(0, 1.05 + dist * 0.13, dist);
    this.camera.lookAt(0, 1.02, 0);
    this.camera.updateProjectionMatrix();
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.clear();
    this.free(this.scene);
    this.hitGeo.dispose(); this.boxGeo.dispose(); this.hitMat.dispose();
    this.renderer.dispose();
  }
}
