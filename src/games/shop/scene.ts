/**
 * «Do'koncha» 3D sahnasi: sotuvchi ko'zi bilan peshtaxta, orqada javonlar, eshikdan kiradigan xaridorlar.
 * Har lahza GSAP timeline; metodlar harakat tugaganda bajariladigan Promise qaytaradi.
 */
import * as THREE from 'three';
import gsap from 'gsap';
import { som, type Order } from './engine';
import { MONEY_STYLE } from './money';
import { ProductStore, canvasTexture } from './products';
import { Customer, LOOKS } from './customer';

const TOP = 0.95;
const BUY_Z = 0.12;
const CASH = new THREE.Vector3(0.02, TOP + 0.008, 0.43);
const STAND_Z = -0.42;
const SLOTS = [[0], [-0.3, 0.3], [-0.5, 0, 0.5]];
/** Bir xil mahsulotdan 2–3 ta bo'lsa — yonma-yon */
const COPIES = [[0, 0.04], [-0.11, -0.09], [0.11, -0.09]];

export class ShopScene {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(34, 1, 0.1, 60);
  private store = new ProductStore();
  private customers: Customer[];
  private current: Customer | null = null;
  private goods: THREE.Object3D[] = [];
  private tags: THREE.Mesh[] = [];
  private notes: THREE.Mesh[] = [];
  private noteTex = new Map<number, THREE.Texture>();
  private bag: THREE.Group;
  private bagHeld = false;
  private timelines = new Set<gsap.core.Timeline>();
  private raf = 0;
  private last = 0;
  private time = 0;
  private disposed = false;
  private sp: number;
  private reduced: boolean;
  private v = new THREE.Vector3();

  constructor(canvas: HTMLCanvasElement, opts: { reducedMotion: boolean }) {
    this.reduced = opts.reducedMotion;
    this.sp = opts.reducedMotion ? 0.01 : 1;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.buildRoom();
    this.buildCounter();
    this.bag = this.buildBag();
    this.customers = LOOKS.map(l => { const c = new Customer(l); c.root.position.z = STAND_Z; this.scene.add(c.root); return c; });
    const loop = (now: number) => {
      if (this.disposed) return;
      const dt = Math.min(0.05, (now - (this.last || now)) / 1000);
      this.last = now;
      if (!this.reduced) this.time += dt;
      this.customers.forEach(c => c.update(this.time, dt));
      if (this.bagHeld && this.current) this.bag.position.copy(this.current.hand).add(this.v.set(0, -0.31, 0.02));
      this.renderer.render(this.scene, this.camera);
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  // ── Do'kon ───────────────────────────────────────────────

  private box(w: number, h: number, d: number, m: THREE.Material | THREE.Material[], x: number, y: number, z: number, parent: THREE.Object3D = this.scene) {
    const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    o.position.set(x, y, z);
    o.castShadow = o.receiveShadow = true;
    parent.add(o);
    return o;
  }

  private wood(base: string, dark: string, rx: number, ry: number) {
    const t = canvasTexture(512, 256, g => {
      g.fillStyle = base; g.fillRect(0, 0, 512, 256);
      g.strokeStyle = dark;
      for (let i = 0; i < 70; i++) {
        const y = (i * 37) % 256; g.globalAlpha = 0.1 + (i % 5) * 0.05; g.lineWidth = 1 + (i % 3);
        g.beginPath(); g.moveTo(0, y);
        for (let x = 0; x <= 512; x += 32) g.lineTo(x, y + Math.sin(x * 0.0123 + i) * 5);
        g.stroke();
      }
      g.globalAlpha = 0.55; g.lineWidth = 2;
      for (const y of [0, 128]) { g.beginPath(); g.moveTo(0, y); g.lineTo(512, y); g.stroke(); }
    });
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(rx, ry);
    return t;
  }

  private buildRoom() {
    const s = this.scene;
    const std = (color: number, roughness = 0.9) => new THREE.MeshStandardMaterial({ color, roughness });
    s.background = new THREE.Color(0xf1e4cb);
    s.add(new THREE.HemisphereLight(0xfff6e6, 0x9a7a58, 1.55));
    const key = new THREE.DirectionalLight(0xfff0d6, 2.3);
    key.position.set(-2.6, 4.4, 3.4);
    key.target.position.set(0, 0.9, -0.4);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.radius = 5; key.shadow.bias = -0.0005; key.shadow.normalBias = 0.015;
    Object.assign(key.shadow.camera, { left: -4, right: 4, top: 2.6, bottom: -2.6, near: 0.5, far: 11 });
    s.add(key, key.target);

    // Pol va devor
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(16, 7), new THREE.MeshStandardMaterial({ map: this.wood('#B98A58', '#7C5430', 7, 7), roughness: 0.75 }));
    floor.rotation.x = -Math.PI / 2; floor.position.z = -1.2; floor.receiveShadow = true;
    s.add(floor);
    this.box(16, 4.2, 0.1, std(0xf3e6cd), 0, 2.1, -2.75).castShadow = false;
    this.box(16, 0.14, 0.14, std(0xfffaf0), 0, 0.07, -2.66);

    // Eshik (o'ngda) va deraza (chapda): ko'cha yorug'i
    const street = canvasTexture(256, 256, g => {
      const sky = g.createLinearGradient(0, 0, 0, 256);
      sky.addColorStop(0, '#8FC6EC'); sky.addColorStop(0.6, '#DDEFF6'); sky.addColorStop(0.61, '#9DB87A'); sky.addColorStop(1, '#C9BC9C');
      g.fillStyle = sky; g.fillRect(0, 0, 256, 256);
      for (const [x, r] of [[50, 40], [120, 30], [205, 46]]) { g.fillStyle = '#6E4B30'; g.fillRect(x - 4, 130, 8, 50); g.fillStyle = '#5E9445'; g.beginPath(); g.arc(x, 120, r, 0, 7); g.fill(); g.fillStyle = '#79AE58'; g.beginPath(); g.arc(x - r * 0.25, 108, r * 0.6, 0, 7); g.fill(); }
    });
    const view = new THREE.MeshBasicMaterial({ map: street });
    const frame = std(0x7a4f2e, 0.6);
    for (const [x, y, w, h] of [[-3.55, 1.55, 1.5, 1.35], [3.55, 1.12, 1.1, 2.24]]) {
      this.box(w, h, 0.02, view, x, y, -2.68).castShadow = false;
      for (const k of [-1, 1]) { this.box(0.08, h + 0.08, 0.1, frame, x + (k * w) / 2, y, -2.64); this.box(w + 0.16, 0.08, 0.1, frame, x, y + (k * h) / 2, -2.64); }
      this.box(0.045, h, 0.05, frame, x, y, -2.65);
      this.box(w, 0.045, 0.05, frame, x, y + h * 0.12, -2.65);
    }

    // Javonlar va ulardagi mollar
    const shelfWood = new THREE.MeshStandardMaterial({ map: this.wood('#A8713F', '#6B4221', 2, 0.4), roughness: 0.65 });
    const back = std(0xe2c79c);
    let seed = 7;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const palette = [0xc8403a, 0x2f7fc4, 0xf0b73a, 0x3f8f5b, 0xe9e2d2, 0x8a4f9b, 0xe57e33, 0x4bb0a8];
    const cans: { x: number; y: number; z: number; c: number }[] = [], packs: { x: number; y: number; z: number; w: number; h: number; c: number }[] = [], jars: { x: number; y: number; z: number; c: number }[] = [];
    for (const cx of [-1.72, 0, 1.72]) {
      this.box(1.66, 2.3, 0.03, back, cx, 1.2, -2.66);
      for (const k of [-1, 1]) this.box(0.045, 2.36, 0.36, shelfWood, cx + k * 0.83, 1.2, -2.5);
      for (let r = 0; r < 5; r++) {
        const y = 0.32 + r * 0.49;
        this.box(1.64, 0.035, 0.36, shelfWood, cx, y, -2.5);
        // Har tokcha 3 bo'lak: bir xil mollar qatori — haqiqiy do'kondagidek
        for (let b = 0; b < 3; b++) {
          const x0 = cx - 0.75 + b * 0.51, kind = Math.floor(rnd() * 3), c = palette[Math.floor(rnd() * palette.length)];
          if (r === 4) continue;
          if (kind === 0) for (let i = 0; i < 5; i++) cans.push({ x: x0 + 0.05 + i * 0.093, y: y + 0.083, z: -2.42, c });
          else if (kind === 1) { const w = 0.115, h = 0.19 + rnd() * 0.09; for (let i = 0; i < 4; i++) packs.push({ x: x0 + 0.06 + i * 0.122, y: y + 0.018 + h / 2, z: -2.44, w, h, c }); }
          else for (let i = 0; i < 4; i++) jars.push({ x: x0 + 0.06 + i * 0.118, y: y + 0.018, z: -2.43, c });
        }
      }
    }
    const o = new THREE.Object3D(); const col = new THREE.Color();
    const instanced = <T extends { x: number; y: number; z: number; c: number }>(geo: THREE.BufferGeometry, m: THREE.Material, list: T[], scale?: (t: T) => [number, number, number], tint = true) => {
      const mesh = new THREE.InstancedMesh(geo, m, list.length);
      list.forEach((t, i) => {
        o.position.set(t.x, t.y, t.z); o.scale.set(...(scale?.(t) ?? [1, 1, 1])); o.updateMatrix();
        mesh.setMatrixAt(i, o.matrix);
        if (tint) mesh.setColorAt(i, col.setHex(t.c));
      });
      mesh.castShadow = mesh.receiveShadow = true;
      s.add(mesh);
    };
    const strip = canvasTexture(64, 64, g => { g.fillStyle = '#fff'; g.fillRect(0, 0, 64, 64); g.fillStyle = 'rgba(255,255,255,1)'; g.fillRect(0, 0, 64, 64); g.fillStyle = 'rgba(40,30,20,.28)'; g.fillRect(0, 22, 64, 3); g.fillRect(0, 44, 64, 3); g.fillStyle = 'rgba(40,30,20,.4)'; g.fillRect(14, 30, 36, 6); });
    instanced(new THREE.CylinderGeometry(0.041, 0.041, 0.13, 18), new THREE.MeshStandardMaterial({ map: strip, roughness: 0.35 }), cans);
    instanced(new THREE.BoxGeometry(1, 1, 0.09), new THREE.MeshStandardMaterial({ map: strip, roughness: 0.7 }), packs, p => [p.w, p.h, 1]);
    instanced(new THREE.LatheGeometry([[0.001, 0], [0.047, 0], [0.05, 0.01], [0.05, 0.12], [0.038, 0.145], [0.001, 0.145]].map(p => new THREE.Vector2(p[0], p[1])), 20), std(0xffffff, 0.2), jars);
    instanced(new THREE.CylinderGeometry(0.041, 0.041, 0.025, 18), std(0xd6d2c8, 0.4), jars.map(j => ({ ...j, y: j.y + 0.157 })), undefined, false);

    // Peshlavha
    const sign = canvasTexture(1024, 160, g => {
      g.fillStyle = '#1E6B52'; g.fillRect(0, 0, 1024, 160); g.strokeStyle = '#F2D48B'; g.lineWidth = 6; g.strokeRect(12, 12, 1000, 136);
      g.fillStyle = '#FFF6DF'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '800 88px system-ui, sans-serif'; g.fillText("DO'KONCHA", 512, 84);
    });
    const plain = std(0x1e6b52);
    this.box(2.3, 0.36, 0.06, [plain, plain, plain, plain, new THREE.MeshStandardMaterial({ map: sign, roughness: 0.6 }), plain], 0, 2.62, -2.44);
    // Osma chiroqlar
    for (const x of [-2.4, 0, 2.4]) {
      this.box(0.012, 1, 0.012, std(0x2b2b2b), x, 3.25, -1.3).castShadow = false;
      const shade = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.17, 28, 1, true), new THREE.MeshStandardMaterial({ color: 0x1e6b52, side: THREE.DoubleSide, roughness: 0.5 }));
      shade.position.set(x, 2.75, -1.3);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.055, 16, 12), new THREE.MeshBasicMaterial({ color: 0xfff1c4 }));
      bulb.position.set(x, 2.69, -1.3);
      s.add(shade, bulb);
    }
  }

  private buildCounter() {
    const std = (color: number, roughness = 0.6, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
    const top = new THREE.MeshStandardMaterial({ map: this.wood('#C98F55', '#8A5A2E', 5, 1), roughness: 0.42 });
    this.box(12, 0.06, 1.15, top, 0, TOP - 0.03, 0.32);
    this.box(12, 0.9, 0.9, std(0x8b5a34, 0.8), 0, 0.45, 0.32);
    // Yashil gilamcha: pul qo'yiladigan joy
    const mat = this.box(0.52, 0.006, 0.2, std(0x2c6e57, 0.95), CASH.x, TOP + 0.003, CASH.z);
    mat.castShadow = false;

    // Kassa apparati
    const till = new THREE.Group();
    const body = std(0x39414f, 0.45), light = std(0xdfe3e8, 0.5);
    this.box(0.34, 0.11, 0.3, body, 0, 0.055, 0, till);
    const slope = this.box(0.32, 0.06, 0.24, light, 0, 0.14, 0.01, till); slope.rotation.x = 0.35;
    const keys = new THREE.InstancedMesh(new THREE.BoxGeometry(0.032, 0.014, 0.028), std(0xf6f4ee), 15);
    const o = new THREE.Object3D();
    for (let i = 0; i < 15; i++) { const z = -0.035 + Math.floor(i / 5) * 0.042; o.position.set(-0.1 + (i % 5) * 0.045, 0.176 - z * 0.36, z + 0.02); o.rotation.x = 0.35; o.updateMatrix(); keys.setMatrixAt(i, o.matrix); }
    till.add(keys);
    this.box(0.24, 0.1, 0.03, body, 0, 0.27, -0.12, till);
    this.box(0.03, 0.12, 0.03, body, 0, 0.18, -0.12, till);
    this.box(0.2, 0.065, 0.004, new THREE.MeshStandardMaterial({ color: 0x0f2a22, emissive: 0x1d8f63, emissiveIntensity: 0.55 }), 0, 0.27, -0.103, till);
    till.position.set(1.12, TOP, 0.3); till.rotation.y = -0.45;
    this.scene.add(till);

    // Tarozi
    const scale = new THREE.Group();
    this.box(0.27, 0.07, 0.25, light, 0, 0.035, 0, scale);
    const pan = new THREE.Mesh(new THREE.LatheGeometry([[0.001, 0.012], [0.12, 0.012], [0.148, 0.034], [0.151, 0.03], [0.123, 0], [0.001, 0]].map(p => new THREE.Vector2(p[0], p[1])), 40), new THREE.MeshStandardMaterial({ color: 0xc9ced6, metalness: 0.75, roughness: 0.28, side: THREE.DoubleSide }));
    pan.position.y = 0.085; pan.castShadow = pan.receiveShadow = true;
    scale.add(pan);
    scale.position.set(-1.14, TOP, 0.22); scale.rotation.y = 0.4;
    this.scene.add(scale);
  }

  private buildBag() {
    const g = new THREE.Group();
    const kraft = new THREE.MeshStandardMaterial({ color: 0xc89b66, roughness: 0.95, side: THREE.DoubleSide });
    const w = 0.24, h = 0.27, d = 0.14;
    for (const k of [-1, 1]) {
      const f = new THREE.Mesh(new THREE.PlaneGeometry(w, h), kraft); f.position.set(0, h / 2, (k * d) / 2);
      const e = new THREE.Mesh(new THREE.PlaneGeometry(d, h), kraft); e.position.set((k * w) / 2, h / 2, 0); e.rotation.y = Math.PI / 2;
      const handle = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.005, 8, 20, Math.PI), new THREE.MeshStandardMaterial({ color: 0x8a5f34, roughness: 0.9 })); handle.position.set(0, h, (k * d) / 2);
      for (const m of [f, e, handle]) { m.castShadow = m.receiveShadow = true; g.add(m); }
    }
    g.visible = false;
    this.scene.add(g);
    return g;
  }

  private priceTag(price: number) {
    const t = canvasTexture(256, 112, g => {
      g.fillStyle = '#FFFDF5'; g.fillRect(0, 0, 256, 112); g.strokeStyle = '#D23B33'; g.lineWidth = 9; g.strokeRect(5, 5, 246, 102);
      g.fillStyle = '#1D2430'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '800 64px system-ui, sans-serif'; g.fillText(som(price), 128, 60, 226);
    });
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.083, 0.004), new THREE.MeshStandardMaterial({ map: t, roughness: 0.8 }));
    m.rotation.x = -0.45;
    m.castShadow = true;
    return m;
  }

  private note(value: number) {
    let t = this.noteTex.get(value);
    const st = MONEY_STYLE[value];
    if (!t) {
      // O'yin puli: haqiqiy pul nusxasi emas, faqat rangi va soni
      t = canvasTexture(420, 200, g => {
        const grd = g.createLinearGradient(0, 0, 420, 200); grd.addColorStop(0, st.light); grd.addColorStop(1, st.color);
        g.fillStyle = grd; g.fillRect(0, 0, 420, 200);
        g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 6; g.strokeRect(12, 12, 396, 176);
        g.globalAlpha = 0.25; g.lineWidth = 3; for (let i = 1; i < 6; i++) { g.beginPath(); g.arc(340, 100, i * 14, 0, 7); g.stroke(); } g.globalAlpha = 1;
        g.fillStyle = '#fff'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.font = '800 78px system-ui, sans-serif'; g.fillText(som(value), 34, 92, 290);
        g.font = '700 34px system-ui, sans-serif'; g.fillText("so'm", 36, 152);
      });
      this.noteTex.set(value, t);
    }
    const mat = new THREE.MeshStandardMaterial({ map: t, roughness: 0.8, side: THREE.DoubleSide });
    const coin = value < 1000;
    const m = new THREE.Mesh(coin ? new THREE.CylinderGeometry(0.03, 0.03, 0.006, 32) : new THREE.PlaneGeometry(0.25, 0.119, 8, 1), coin ? new THREE.MeshStandardMaterial({ color: 0xc9ced6, metalness: 0.8, roughness: 0.3 }) : mat);
    if (!coin) {
      // Yengil egilgan qog'oz
      const p = m.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) p.setZ(i, 0.007 * Math.cos(p.getX(i) * 22));
      m.geometry.computeVertexNormals();
      m.rotation.order = 'YXZ';
      m.rotation.x = -Math.PI / 2;
    }
    m.castShadow = m.receiveShadow = true;
    this.scene.add(m);
    this.notes.push(m);
    return m;
  }

  // ── Harakatlar ───────────────────────────────────────────

  private run(fill: (tl: gsap.core.Timeline) => void): Promise<void> {
    return new Promise(resolve => {
      const tl = gsap.timeline({ onComplete: () => { this.timelines.delete(tl); resolve(); } });
      this.timelines.add(tl);
      fill(tl);
      tl.timeScale(1 / this.sp);
    });
  }

  private drop(o: THREE.Object3D) {
    this.scene.remove(o);
  }
  private freeOwn(m: THREE.Mesh) {
    this.scene.remove(m);
    m.geometry.dispose();
    const mat = m.material as THREE.MeshStandardMaterial;
    if (!this.tags.includes(m)) mat.dispose(); else { mat.map?.dispose(); mat.dispose(); }
  }
  private clearCounter() {
    this.goods.forEach(o => this.drop(o)); this.goods = [];
    this.tags.forEach(m => this.freeOwn(m)); this.tags = [];
    this.notes.forEach(m => this.freeOwn(m)); this.notes = [];
    this.bag.visible = false; this.bagHeld = false;
  }

  /** Yangi o'yin: hamma narsa boshlang'ich holatga */
  reset() {
    this.timelines.forEach(t => t.kill()); this.timelines.clear();
    this.clearCounter();
    this.customers.forEach(c => { gsap.killTweensOf(c.state); c.root.visible = false; });
    this.current = null;
  }

  /** Xaridor kiradi va mollarini peshtaxtaga qo'yadi */
  enter(who: number, order: Order) {
    this.clearCounter();
    const c = this.current = this.customers[who % this.customers.length];
    Object.assign(c.state, { x: 4.4, turn: -Math.PI / 2, reach: 0, mood: 0.35, walk: 1, nod: 0 });
    c.root.visible = true;
    const slots = SLOTS[order.lines.length - 1];
    return this.run(tl => {
      tl.to(c.state, { x: 0, duration: 1.9, ease: 'sine.out' }, 0)
        .to(c.state, { walk: 0, duration: 0.4 }, 1.5)
        .to(c.state, { turn: 0, duration: 0.45, ease: 'sine.inOut' }, 1.55)
        .to(c.state, { nod: 0.5, mood: 0.85, duration: 0.5, ease: 'none' }, 1.95);
      let at = 2.0;
      order.lines.forEach((l, li) => {
        const x = slots[li];
        const place = this.v.set(x, TOP + 0.13, BUY_Z).clone();
        tl.to(c.target, { x: place.x, y: place.y, z: place.z, duration: li ? 0.3 : 0.01 }, at).to(c.state, { reach: 1, duration: 0.3, ease: 'power2.out' }, at);
        for (let i = 0; i < l.qty; i++) {
          const g = this.store.get(l.product);
          const [ox, oz] = l.qty === 1 ? [0, 0] : COPIES[i];
          g.position.set(x * 0.6, TOP + 0.24, -0.2);
          g.scale.setScalar(0.001);
          this.scene.add(g); this.goods.push(g);
          const t = at + 0.14 + i * 0.13;
          tl.to(g.scale, { x: 1, y: 1, z: 1, duration: 0.22, ease: 'power2.out' }, t)
            .to(g.position, { x: x + ox, z: BUY_Z + oz, duration: 0.32, ease: 'power2.out' }, t)
            .to(g.position, { y: TOP, duration: 0.36, ease: 'bounce.out' }, t + 0.12);
        }
        const tag = this.priceTag(l.price);
        tag.position.set(x, TOP + 0.045, BUY_Z + 0.19); tag.scale.setScalar(0.001);
        this.scene.add(tag); this.tags.push(tag);
        at += 0.42 + (l.qty - 1) * 0.13;
        tl.to(tag.scale, { x: 1, y: 1, z: 1, duration: 0.3, ease: 'back.out(1.8)' }, at);
      });
      tl.to(c.state, { reach: 0, mood: 0.35, duration: 0.4 }, at + 0.1);
    });
  }

  /** Xaridor pulni gilamchaga qo'yadi */
  pay(amount: number) {
    const c = this.current;
    if (!c) return Promise.resolve();
    // 100 000 — bitta qog'oz
    const n = this.note(amount);
    c.target.set(CASH.x - 0.02, TOP + 0.05, 0.3);
    n.visible = false;
    n.rotation.y = 0.5;
    return this.run(tl => {
      tl.to(c.state, { reach: 1, duration: 0.45, ease: 'power2.inOut' }, 0)
        .set(n, { visible: true }, 0.2)
        .fromTo(n.position, { x: -0.12, y: TOP + 0.14, z: 0.0 }, { x: CASH.x, y: CASH.y + 0.006, z: CASH.z, duration: 0.5, ease: 'power2.out' }, 0.22)
        .to(n.rotation, { y: 0.06, duration: 0.5 }, 0.22)
        .to(c.state, { reach: 0, duration: 0.45, ease: 'power2.inOut' }, 0.75);
    });
  }

  /** Noto'g'ri javob: xaridor bosh chayqaydi */
  puzzled() {
    const c = this.current;
    if (!c) return;
    gsap.killTweensOf(c.state, 'mood,turn');
    void this.run(tl => {
      tl.to(c.state, { mood: -0.7, duration: 0.25 }, 0)
        .to(c.state, { turn: 0.1, duration: 0.13, ease: 'sine.inOut', yoyo: true, repeat: 3 }, 0.1)
        .to(c.state, { turn: 0, duration: 0.1 }, 0.72)
        .to(c.state, { mood: 0.1, duration: 0.6 }, 1.3);
    });
  }

  pleased() {
    const c = this.current;
    if (!c) return;
    gsap.killTweensOf(c.state, 'mood,nod');
    void this.run(tl => { tl.set(c.state, { nod: 0 }, 0).to(c.state, { mood: 1, nod: 0.5, duration: 0.5, ease: 'none' }, 0).to(c.state, { mood: 0.5, duration: 0.6 }, 0.9); });
  }

  /** Qaytim beriladi, xaridlar qog'oz xaltaga solinadi va xaridor xursand chiqib ketadi */
  serve(change: number[]) {
    const c = this.current;
    if (!c) return Promise.resolve();
    const paid = this.notes[0];
    const back = change.slice(0, 6).map(v => this.note(v));
    return this.run(tl => {
      // Mijoz puli kassaga
      if (paid) tl.to(paid.position, { x: 1.0, y: TOP + 0.12, z: 0.42, duration: 0.4, ease: 'power2.in' }, 0).to(paid.scale, { x: 0.01, y: 0.01, z: 0.01, duration: 0.12 }, 0.32);
      back.forEach((n, i) => {
        const x = CASH.x + (i - (back.length - 1) / 2) * 0.09;
        n.visible = false;
        tl.set(n, { visible: true }, 0.3 + i * 0.07)
          .fromTo(n.position, { x: 1.0, y: TOP + 0.12, z: 0.42 }, { x, y: CASH.y + 0.008 + i * 0.002, z: CASH.z, duration: 0.42, ease: 'power2.out' }, 0.3 + i * 0.07);
      });
      let at = 0.85 + back.length * 0.07;
      tl.call(() => { c.target.set(CASH.x, TOP + 0.04, 0.32); }, [], at - 0.01)
        .to(c.state, { reach: 1, mood: 1, duration: 0.35, ease: 'power2.out' }, at);
      at += 0.3;
      for (const n of back) tl.to(n.position, { x: -0.1, y: TOP + 0.12, z: 0.02, duration: 0.35, ease: 'power2.in' }, at).to(n.scale, { x: 0.01, y: 0.01, z: 0.01, duration: 0.12 }, at + 0.27);
      tl.to(c.state, { reach: 0, duration: 0.35 }, at + 0.1);

      // Xalta: mollar yoy bo'ylab ichiga tushadi
      at += 0.3;
      const bx = -0.2, bz = -0.08;
      tl.call(() => { this.bag.visible = true; this.bag.rotation.y = 0; this.bag.position.set(bx, TOP, bz); }, [], at)
        .fromTo(this.bag.scale, { x: 0.01, y: 0.01, z: 0.01 }, { x: 1, y: 1, z: 1, duration: 0.25, ease: 'back.out(1.5)' }, at);
      this.tags.forEach(t => tl.to(t.scale, { x: 0.001, y: 0.001, z: 0.001, duration: 0.15 }, at));
      at += 0.2;
      this.goods.forEach((g, i) => {
        const t = at + i * 0.13;
        tl.to(g.position, { x: bx, z: bz, duration: 0.42, ease: 'sine.inOut' }, t)
          .to(g.position, { y: TOP + 0.44, duration: 0.23, ease: 'power2.out' }, t)
          .to(g.position, { y: TOP + 0.06, duration: 0.2, ease: 'power2.in' }, t + 0.23)
          .to(g.scale, { x: 0.45, y: 0.45, z: 0.45, duration: 0.2 }, t + 0.2)
          .set(g, { visible: false }, t + 0.43);
      });
      at += this.goods.length * 0.13 + 0.38;
      // Xaltani oladi, bosh irg'aydi va chiqadi
      tl.call(() => { c.target.set(bx, TOP + 0.31, bz); }, [], at)
        .to(c.state, { reach: 1, duration: 0.28, ease: 'power2.out' }, at + 0.01)
        .call(() => { this.bagHeld = true; }, [], at + 0.3)
        .set(c.state, { nod: 0 }, at + 0.3)
        .to(c.state, { nod: 0.5, duration: 0.5, ease: 'none' }, at + 0.31)
        .to(c.target, { x: -0.36, y: TOP + 0.36, z: -0.34, duration: 0.4 }, at + 0.32)
        .to(c.state, { turn: -Math.PI / 2, duration: 0.45, ease: 'sine.inOut' }, at + 0.85)
        .to(c.state, { walk: 1, duration: 0.25 }, at + 0.95)
        .to(c.target, { x: -4.7, duration: 1.7, ease: 'sine.in' }, at + 1.0)
        .to(c.state, { x: -4.4, duration: 1.7, ease: 'sine.in' }, at + 1.0)
        .set(c.root, { visible: false }, at + 2.7)
        .call(() => { this.bagHeld = false; this.bag.visible = false; }, [], at + 2.7);
    });
  }

  resize(width: number, height: number) {
    if (!width || !height) return;
    this.renderer.setSize(width, height, false);
    const aspect = width / height;
    this.camera.aspect = aspect;
    const tan = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    // Peshtaxtadagi mollar kenglik bo'yicha, xaridorning boshi balandlik bo'yicha sig'adi
    const dist = Math.max(0.74 / (tan * aspect), 0.56 / tan) + 0.12;
    this.camera.position.set(0, 1.27 + dist * 0.2, dist);
    this.camera.lookAt(0, 1.28, -0.1);
    this.camera.updateProjectionMatrix();
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.reset();
    const free = (root: THREE.Object3D) => root.traverse(o => {
      const mesh = o as THREE.Mesh;
      mesh.geometry?.dispose?.();
      const mat = mesh.material as THREE.Material | THREE.Material[] | undefined;
      (Array.isArray(mat) ? mat : mat ? [mat] : []).forEach(m => { (m as THREE.MeshStandardMaterial).map?.dispose(); m.dispose(); });
    });
    free(this.scene);
    this.store.all().forEach(free);
    this.noteTex.forEach(t => t.dispose());
    this.renderer.dispose();
  }
}
