/**
 * «Do'koncha» 3D sahnasi: sotuvchi ko'zi bilan peshtaxta, orqada javonlar, eshikdan kiradigan xaridorlar.
 * Har lahza GSAP timeline; metodlar harakat tugaganda bajariladigan Promise qaytaradi.
 */
import * as THREE from 'three';
import gsap from 'gsap';
import { som, type Order } from './engine';
import { MONEY_STYLE } from './money';
import { canvasTexture } from '../common/canvas';
import { isShared, skyEnvironment } from '../common/models';
import { steady } from '../common/steady';
import { models, people } from './models';
import { product } from './products';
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
    this.bag = models.get('Bag');
    this.bag.visible = false;
    this.scene.add(this.bag);
    this.customers = LOOKS.map(l => { const c = new Customer(l); c.root.position.z = STAND_Z; this.scene.add(c.root); return c; });
    const even = steady(this.renderer);
    const loop = (now: number) => {
      even(now);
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
    s.add(new THREE.HemisphereLight(0xfff6e6, 0x9a7a58, 0.55));
    s.environment = skyEnvironment(this.renderer, 0xfff1d8, 0xf0e0c4, 0x8a6238);
    s.environmentIntensity = 0.45;
    const key = new THREE.DirectionalLight(0xffedd0, 2.5);
    key.position.set(-2.6, 4.4, 3.4);
    key.target.position.set(0, 0.9, -0.4);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.radius = 5; key.shadow.bias = -0.0005; key.shadow.normalBias = 0.02;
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
      g.filter = 'blur(2.5px)'; // ko'cha fokusdan tashqarida
      const sky = g.createLinearGradient(0, 0, 0, 256);
      sky.addColorStop(0, '#8FC6EC'); sky.addColorStop(0.6, '#DDEFF6'); sky.addColorStop(0.61, '#9DB87A'); sky.addColorStop(1, '#C9BC9C');
      g.fillStyle = sky; g.fillRect(0, 0, 256, 256);
      for (const [x, r] of [[50, 40], [120, 30], [205, 46]]) { g.fillStyle = '#6E4B30'; g.fillRect(x - 4, 130, 8, 50); g.fillStyle = '#5E9445'; g.beginPath(); g.arc(x, 120, r, 0, 7); g.fill(); g.fillStyle = '#79AE58'; g.beginPath(); g.arc(x - r * 0.25, 108, r * 0.6, 0, 7); g.fill(); }
    });
    const view = new THREE.MeshBasicMaterial({ map: street });
    for (const [name, x, y, w, h] of [['Window', -3.55, 1.55, 1.5, 1.35], ['Door', 3.55, 1.12, 1.1, 2.24]] as const) {
      this.box(w, h, 0.02, view, x, y, -2.69).castShadow = false;
      const m = models.get(name);
      m.position.set(x, y, -2.67);
      s.add(m);
    }

    // Javonlar va ulardagi mollar: har tokcha uch bo'lak, bir xil mollar qatori — haqiqiy do'kondagidek
    let seed = 7;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const palette = [0xc8403a, 0x2f7fc4, 0xf0b73a, 0x3f8f5b, 0xf3ead6, 0x8a4f9b, 0xe57e33, 0x4bb0a8], jams = [0xb3202a, 0xe08a1e, 0x6b1f3a, 0xd9a92c];
    /** Model nomi, qatordagi soni, oraligi */
    const kinds = [['ShCan', 5, 0.093], ['ShBox', 4, 0.122], ['ShJar', 4, 0.115], ['ShBottle', 5, 0.092], ['ShBag', 3, 0.155], ['ShTea', 4, 0.12]] as const;
    const stock = new Map<string, { x: number; y: number; z: number; turn: number; c: number }[]>();
    for (const cx of [-1.72, 0, 1.72]) {
      const bay = models.get('ShelfBay');
      bay.position.set(cx, 0, -2.5);
      bay.traverse(o => { o.castShadow = false; });
      s.add(bay);
      for (let r = 0; r < 4; r++) for (let b = 0; b < 3; b++) {
        const [name, n, gap] = kinds[Math.floor(rnd() * kinds.length)], list = stock.get(name) ?? [];
        const c = name === 'ShJar' ? jams[Math.floor(rnd() * jams.length)] : palette[Math.floor(rnd() * palette.length)];
        const x0 = cx - 0.52 + b * 0.52 - ((n - 1) * gap) / 2;
        for (let i = 0; i < n; i++) list.push({ x: x0 + i * gap, y: 0.338 + r * 0.49, z: -2.44, turn: (rnd() - 0.5) * 0.16, c });
        stock.set(name, list);
      }
    }
    // Soyasi modelga singdirilgan: soya xaritasiga qayta chizilmaydi
    stock.forEach((list, name) => models.instanced(name, list.length, (i, o) => { const t = list[i]; o.position.set(t.x, t.y, t.z); o.rotation.y = t.turn; return t.c; })
      .forEach(m => { m.castShadow = false; s.add(m); }));

    // Peshlavha va osma chiroqlar
    const sign = models.get('Sign');
    sign.position.set(0, 2.62, -2.44);
    s.add(sign);
    for (const x of [-2.4, 0, 2.4]) {
      const lamp = models.get('Lamp'), glow = new THREE.PointLight(0xffd9a0, 1.1, 3.2, 1.6);
      lamp.position.set(x, 3.75, -1.3);
      glow.position.set(x, 2.55, -1.4);
      s.add(lamp, glow);
    }
  }

  private buildCounter() {
    const s = this.scene;
    models.instanced('Counter', 8, (i, o) => { o.position.set(i - 3.5, TOP, 0.32); }).forEach(m => { m.castShadow = false; s.add(m); });
    // Yashil gilamcha: pul qo'yiladigan joy
    const mat = this.box(0.52, 0.006, 0.2, new THREE.MeshStandardMaterial({ color: 0x2c6e57, roughness: 0.95 }), CASH.x, TOP + 0.003, CASH.z);
    mat.castShadow = false;

    for (const [name, x, z, turn] of [['Till', 1.12, 0.3, -0.45], ['Scale', -1.14, 0.22, 0.4], ['Crate', -1.85, 0.1, 0.25]] as const) {
      const m = models.get(name);
      m.position.set(x, TOP, z); m.rotation.y = turn;
      s.add(m);
    }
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
          const g = product(l.product);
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
      if (mesh.geometry && !isShared(mesh.geometry)) mesh.geometry.dispose();
      if (mesh instanceof THREE.InstancedMesh) mesh.dispose();
      const mat = mesh.material as THREE.Material | THREE.Material[] | undefined;
      (Array.isArray(mat) ? mat : mat ? [mat] : []).forEach(m => { if (!isShared(m)) { (m as THREE.MeshStandardMaterial).map?.dispose(); m.dispose(); } });
    });
    free(this.scene);
    models.release(); people.release();
    this.scene.environment?.dispose();
    this.noteTex.forEach(t => t.dispose());
    this.renderer.dispose();
  }
}
