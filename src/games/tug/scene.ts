/**
 * «Arqon tortish» 3D sahnasi: maktab maydoni, ikki jamoa va haqiqiy arqon (Three.js).
 * GSAP faqat kuch, siljish va kayfiyat qiymatlarini boshqaradi; pozalar har kadrda kid.ts da hisoblanadi.
 */
import * as THREE from 'three';
import gsap from 'gsap';
import { canvasTexture } from '../common/canvas';
import { grassField } from '../common/grass';
import { isShared, skyEnvironment } from '../common/models';
import { steady } from '../common/steady';
import { WIN_LEAD } from './engine';
import { Kid, type KidLook } from './kid';
import { models } from './models';

/** Bir qadam ustunlik arqonni shuncha metr siljitadi */
const STEP = 0.27;
const WIN_X = WIN_LEAD * STEP;
const ROPE_Y = 0.8;
const ROPE_HALF = 5.3;
const RINGS = 130;
const SIDES = 8;
const ROPE_R = 0.026;
/** Kamera arqon ortidan qancha ergashadi: chetdagi bola ekrandan chiqib ketmasin */
const FOLLOW = 0.75;
const KID_AT = [1.75, 2.65, 3.55];

export const TEAM_COLORS = { left: '#1F3A93', right: '#B4501E' } as const;

/** Takrorlanadigan tasodif: sahna har ochilganda bir xil */
const random = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

interface Team { kids: Kid[]; effort: number; cheer: number; sad: number }

export class TugScene {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(32, 1, 0.1, 160);
  private teams: [Team, Team];
  /** shift — arqon siljishi (m, chapga musbat), drop — arqon yerga tushgani, tremor — taranglik titrashi */
  private rope = { shift: 0, drop: 0, tremor: 0.25 };
  private look = { x: 0 };
  private ropeGeo = new THREE.BufferGeometry();
  private ribbon!: THREE.Mesh;
  private knot!: THREE.Mesh;
  private dust!: { mesh: THREE.Points; life: Float32Array; vel: Float32Array; next: number };
  private trees: THREE.Object3D[] = [];
  private raf = 0;
  private last = 0;
  private time = 0;
  private disposed = false;
  private reduced: boolean;
  private p = new THREE.Vector3();
  private g1 = new THREE.Vector3();
  private g2 = new THREE.Vector3();
  private timeline?: gsap.core.Timeline;

  constructor(canvas: HTMLCanvasElement, opts: { reducedMotion: boolean }) {
    this.reduced = opts.reducedMotion;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.buildWorld();
    this.buildRope();
    this.buildDust();
    this.teams = [this.buildTeam(0), this.buildTeam(1)];
    this.reset();
    const even = steady(this.renderer);
    const loop = (now: number) => {
      even(now);
      if (this.disposed) return;
      const dt = Math.min(0.05, (now - (this.last || now)) / 1000);
      this.last = now;
      this.frame(dt);
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  // ── Qurish ───────────────────────────────────────────────

  private buildWorld() {
    const s = this.scene;
    const rnd = random(11);
    s.background = canvasTexture(1024, 512, g => {
      const grd = g.createLinearGradient(0, 0, 0, 512);
      grd.addColorStop(0, '#3F86CC'); grd.addColorStop(0.5, '#9CCAEC'); grd.addColorStop(0.8, '#F1ECDD');
      g.fillStyle = grd; g.fillRect(0, 0, 1024, 512);
      // Yengil bulutlar: ustma-ust yumshoq dog'lar
      for (const [cx, cy, w] of [[150, 70, 150], [470, 38, 120], [800, 92, 190], [990, 30, 110], [330, 128, 110]]) for (let i = 0; i < 34; i++) {
        const x = cx + (rnd() + rnd() - 1) * w, y = cy + (rnd() - 0.6) * w * 0.17, r = w * (0.09 + rnd() * 0.11) * (1.15 - Math.abs(x - cx) / w);
        const c = g.createRadialGradient(x, y, 0, x, y, r);
        c.addColorStop(0, 'rgba(255,255,255,.34)'); c.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = c; g.beginPath(); g.ellipse(x, y, r, r * 0.62, 0, 0, Math.PI * 2); g.fill();
      }
    });
    s.environment = skyEnvironment(this.renderer, 0x6fa8dc, 0xe9eef0, 0x6d7d44);
    s.environmentIntensity = 0.6;
    s.fog = new THREE.Fog(0xcfe0ea, 22, 75);
    s.add(new THREE.HemisphereLight(0xdcecff, 0x6f7f45, 0.55));
    const sun = new THREE.DirectionalLight(0xfff0d2, 3.1);
    sun.position.set(-6, 11, 8);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 1024);
    sun.shadow.radius = 4;
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.035;
    Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 4, bottom: -4, near: 1, far: 30 });
    s.add(sun);

    // Maysa: rang-barang dog'lar, o'rtasi tepalgan tuproq yo'lak
    const grass = canvasTexture(1024, 512, g => {
      g.fillStyle = '#6E9A42'; g.fillRect(0, 0, 1024, 512);
      const tones = ['#7FAE4B', '#5E8A38', '#8BB557', '#547E33'];
      for (let i = 0; i < 9000; i++) {
        g.globalAlpha = 0.16 + rnd() * 0.2; g.fillStyle = tones[Math.floor(rnd() * 4)];
        g.fillRect(rnd() * 1024, rnd() * 512, 1 + rnd() * 5, 1 + rnd() * 4);
      }
      for (let i = 0; i < 1500; i++) {
        g.globalAlpha = 0.05 + rnd() * 0.07; g.fillStyle = rnd() > 0.5 ? '#C2A06B' : '#A98855';
        const y = 256 + (rnd() + rnd() + rnd() - 1.5) * 46;
        g.beginPath(); g.ellipse(210 + rnd() * 604, y, 4 + rnd() * 15, 2 + rnd() * 5, 0, 0, Math.PI * 2); g.fill();
      }
    });
    const field = new THREE.Mesh(new THREE.PlaneGeometry(26, 13), new THREE.MeshStandardMaterial({ map: grass, color: 0xc4cdb4, roughness: 1 }));
    field.rotation.x = -Math.PI / 2;
    field.receiveShadow = true;
    s.add(field);
    const far = new THREE.Mesh(new THREE.PlaneGeometry(160, 90), new THREE.MeshStandardMaterial({ color: 0x587d36, roughness: 1 }));
    far.rotation.x = -Math.PI / 2;
    far.position.set(0, -0.02, -22);
    s.add(far);

    // Chiziqlar: o'rtada oq, yutish chegaralari jamoa rangida
    const line = (x: number, color: string, w: number) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, 2.5), new THREE.MeshStandardMaterial({ color, roughness: 1, transparent: true, opacity: 0.85 }));
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, 0.006, 0);
      m.receiveShadow = true;
      s.add(m);
    };
    line(0, '#F7F5EC', 0.05);
    line(-WIN_X, TEAM_COLORS.left, 0.08);
    line(WIN_X, TEAM_COLORS.right, 0.08);

    // O't tolalari: yo'lakdan chetda qalinroq
    s.add(grassField(5200, (o, c) => {
      const front = rnd() > 0.5;
      o.position.set((rnd() - 0.5) * 20, 0, front ? 0.85 + rnd() * 2.8 : -0.85 - rnd() * 5);
      o.rotation.set(0, rnd() * 6.28, 0);
      o.scale.setScalar(0.55 + rnd() * 0.85);
      c.setHSL(0.225 + rnd() * 0.05, 0.62, 0.17 + rnd() * 0.1);
    }));

    this.buildBackdrop(rnd);
  }

  /** Orqa fon: maktab binosi, daraxtlar va uzoqdagi tog'lar */
  private buildBackdrop(rnd: () => number) {
    const s = this.scene;
    for (const [color, z, h, seed] of [[0xa7bccb, -62, 11, 1], [0x8fa9b0, -52, 7, 5]] as const) {
      const shape = new THREE.Shape().moveTo(-80, 0);
      for (let x = -80; x <= 80; x += 4) shape.lineTo(x, h * (0.55 + 0.3 * Math.sin(x * 0.09 + seed) + 0.17 * Math.sin(x * 0.27 + seed * 2)) + rnd() * 0.5);
      shape.lineTo(80, 0);
      const ridge = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshBasicMaterial({ color, fog: false }));
      ridge.position.z = z;
      s.add(ridge);
    }

    const put = (name: string, x: number, z: number, scale = 1, turn = 0) => {
      const m = models.get(name);
      m.position.set(x, 0, z); m.scale.setScalar(scale); m.rotation.y = turn;
      s.add(m);
      return m;
    };
    put('School', 1.5, -20);
    ([['TreeA', -10.5, -9, 1.05], ['TreeB', -6.8, -12.5, 0.95], ['TreeC', -14, -14, 1.2], ['TreeB', 7.8, -10.5, 1], ['TreeA', 11.8, -9, 1.12], ['TreeC', 15.5, -14, 1.15], ['TreeC', -4.4, -15.5, 0.72]] as const)
      .forEach(([name, x, z, k], i) => this.trees.push(put(name, x, z, k, i * 1.7)));
    ([['BushA', -8.4, -8.2, 1.1], ['BushC', -4.9, -10.8, 1.2], ['BushA', 5.6, -9.4, 1.15], ['BushC', 9.6, -8.4, 1.2], ['BushC', -12.6, -9.2, 1.3], ['BushA', 13.6, -8.6, 1.2]] as const)
      .forEach(([name, x, z, k], i) => put(name, x, z, k, i * 2.3));
    put('Bench', -3.1, -5.4, 1, 0.12);
    put('Bench', 3.4, -5.6, 1, -0.1);

    // Bayram bayroqchalari: ustunlar orasida osilgan ip
    const posts = [-7.2, -2.4, 2.4, 7.2], colors = [0xd8433b, 0xf2b632, 0x2f6fc4, 0x3f9a5a, 0xf6f1e4];
    const flags: { p: THREE.Vector3; turn: number }[] = [], cord: THREE.Vector3[] = [];
    posts.forEach(x => put('Post', x, -6.6));
    for (let k = 0; k < 3; k++) for (let i = 0; i <= 16; i++) {
      const t = i / 16, p = new THREE.Vector3(THREE.MathUtils.lerp(posts[k], posts[k + 1], t), 2.72 - 0.62 * 4 * t * (1 - t), -6.6);
      cord.push(p);
      if (i > 0 && i < 16) flags.push({ p, turn: Math.cos(Math.PI * t) * 0.32 });
    }
    s.add(...models.instanced('Bunting', flags.length, (i, o) => { o.position.copy(flags[i].p); o.rotation.set(0, (i % 3 - 1) * 0.25, -flags[i].turn); return colors[i % colors.length]; }));
    s.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(cord), new THREE.LineBasicMaterial({ color: 0xf3eee0 })));
  }

  private buildTeam(side: 0 | 1): Team {
    const shirt = side === 0 ? 0x2747b8 : 0xd8602a;
    const looks: Omit<KidLook, 'shirt'>[] = side === 0 ? [
      { shorts: 0x2b3140, skin: 0xd9a47c, hair: 0x1d1410, shoe: 0xc8433b, hairstyle: 'Short', number: 7, scale: 1.02 },
      { shorts: 0x3a4766, skin: 0xe3b48e, hair: 0x3a2216, shoe: 0x4a7fc1, hairstyle: 'Pony', number: 10, scale: 0.97 },
      { shorts: 0x2b3140, skin: 0xc48c62, hair: 0x15100d, shoe: 0x37474f, hairstyle: 'Side', number: 9, scale: 1.1 },
    ] : [
      { shorts: 0x33363f, skin: 0xe0ae86, hair: 0x2c1a11, shoe: 0x3c78a8, hairstyle: 'Pony', number: 8, scale: 0.99 },
      { shorts: 0x4b3a33, skin: 0xcf986e, hair: 0x17100c, shoe: 0x3f8f5b, hairstyle: 'Side', number: 11, scale: 1.03 },
      { shorts: 0x33363f, skin: 0xdba67d, hair: 0x241712, shoe: 0x37474f, hairstyle: 'Short', number: 4, scale: 1.09 },
    ];
    const kids = looks.map((l, i) => {
      const kid = new Kid({ ...l, shirt }, side === 0 ? 1 : -1, (i + side) % 2 ? 0.17 : -0.17, i * 2.1 + side * 1.3);
      kid.onStep = (x, z) => this.puff(x, z);
      this.scene.add(kid.root);
      return kid;
    });
    return { kids, effort: 0.4, cheer: 0, sad: 0 };
  }

  private buildRope() {
    const n = (RINGS + 1) * (SIDES + 1);
    const uv = new Float32Array(n * 2);
    const index: number[] = [];
    for (let i = 0; i <= RINGS; i++) for (let j = 0; j <= SIDES; j++) {
      const k = i * (SIDES + 1) + j;
      uv[k * 2] = (i / RINGS) * 95; uv[k * 2 + 1] = j / SIDES;
      if (i < RINGS && j < SIDES) index.push(k, k + 1, k + SIDES + 1, k + 1, k + SIDES + 2, k + SIDES + 1);
    }
    this.ropeGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
    this.ropeGeo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
    this.ropeGeo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    this.ropeGeo.setIndex(index);
    // Eshilgan tolalar: qiya yo'llar
    const twist = canvasTexture(64, 64, g => {
      g.fillStyle = '#C9A56B'; g.fillRect(0, 0, 64, 64);
      g.lineWidth = 9; g.strokeStyle = '#8A6637';
      for (const x of [-64, 0, 64]) { g.beginPath(); g.moveTo(x, 64); g.lineTo(x + 64, 0); g.stroke(); }
      g.lineWidth = 5; g.strokeStyle = '#E6CA95';
      for (const x of [-96, -32, 32]) { g.beginPath(); g.moveTo(x, 64); g.lineTo(x + 64, 0); g.stroke(); }
    });
    twist.wrapS = twist.wrapT = THREE.RepeatWrapping;
    twist.repeat.set(1, 1);
    const rope = new THREE.Mesh(this.ropeGeo, new THREE.MeshStandardMaterial({ map: twist, roughness: 1, side: THREE.DoubleSide }));
    rope.castShadow = true;
    rope.frustumCulled = false;
    this.scene.add(rope);

    const red = new THREE.MeshStandardMaterial({ color: 0xd22f2a, roughness: 0.85, side: THREE.DoubleSide });
    this.knot = new THREE.Mesh(new THREE.SphereGeometry(0.052, 14, 10), red);
    this.ribbon = new THREE.Mesh(new THREE.PlaneGeometry(0.17, 0.42, 4, 10), red);
    this.ribbon.geometry.translate(0, -0.21, 0);
    this.ribbon.userData.base = (this.ribbon.geometry.attributes.position.array as Float32Array).slice();
    this.knot.castShadow = this.ribbon.castShadow = true;
    this.scene.add(this.knot, this.ribbon);
  }

  private buildDust() {
    const N = 90;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3).fill(-5), 3));
    const dot = canvasTexture(64, 64, g => {
      const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      grd.addColorStop(0, 'rgba(214,190,146,.55)'); grd.addColorStop(1, 'rgba(214,190,146,0)');
      g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
    });
    const mesh = new THREE.Points(geo, new THREE.PointsMaterial({ map: dot, size: 0.26, transparent: true, depthWrite: false }));
    mesh.frustumCulled = false;
    this.scene.add(mesh);
    this.dust = { mesh, life: new Float32Array(N), vel: new Float32Array(N * 3), next: 0 };
  }

  private puff(x: number, z: number) {
    if (this.reduced) return;
    const { mesh, life, vel } = this.dust;
    const pos = mesh.geometry.attributes.position as THREE.BufferAttribute;
    for (let n = 0; n < 4; n++) {
      const i = this.dust.next = (this.dust.next + 1) % life.length;
      life[i] = 0.7;
      pos.setXYZ(i, x + (Math.random() - 0.5) * 0.14, 0.03, z + (Math.random() - 0.5) * 0.1);
      vel.set([(Math.random() - 0.5) * 0.5, 0.18 + Math.random() * 0.25, (Math.random() - 0.5) * 0.4], i * 3);
    }
  }

  // ── Har kadr ─────────────────────────────────────────────

  /** Arqonning s nuqtasi (s — arqon bo'ylab masofa, markazdan) */
  private ropePoint(s: number, out: THREE.Vector3) {
    const { shift, drop, tremor } = this.rope;
    const a = Math.abs(s);
    // Oxirgi boladan keyin arqon yerga tushadi va yotadi
    const t = THREE.MathUtils.smoothstep(a, KID_AT[2] + 0.36, KID_AT[2] + 1.1);
    const sag = a < KID_AT[0] ? -0.025 * (1 - (a / KID_AT[0]) ** 2) : 0;
    const shake = this.reduced ? 0 : Math.sin(s * 5 + this.time * 46) * 0.006 * tremor * (1 - t);
    const air = THREE.MathUtils.lerp(ROPE_Y + sag + shake, 0.03, t);
    out.set(s - shift, THREE.MathUtils.lerp(air, 0.03, drop), Math.sin(s * 3.1) * 0.13 * t + Math.sin(s * 1.9) * 0.1 * drop);
    return out;
  }

  private frame(dt: number) {
    if (!this.reduced) this.time += dt;
    const { shift } = this.rope;

    // Arqon halqalari
    const pos = this.ropeGeo.attributes.position as THREE.BufferAttribute;
    const nor = this.ropeGeo.attributes.normal as THREE.BufferAttribute;
    for (let i = 0; i <= RINGS; i++) {
      const s = (i / RINGS) * 2 * ROPE_HALF - ROPE_HALF;
      this.ropePoint(s - 0.02, this.g1); this.ropePoint(s + 0.02, this.g2);
      const tx = this.g2.x - this.g1.x, ty = this.g2.y - this.g1.y, l = Math.hypot(tx, ty) || 1;
      this.ropePoint(s, this.p);
      for (let j = 0; j <= SIDES; j++) {
        const a = (j / SIDES) * Math.PI * 2, u = Math.cos(a), nz = Math.sin(a);
        const nx = (-ty / l) * u, ny = (tx / l) * u, k = i * (SIDES + 1) + j;
        pos.setXYZ(k, this.p.x + nx * ROPE_R, this.p.y + ny * ROPE_R, this.p.z + nz * ROPE_R);
        nor.setXYZ(k, nx, ny, nz);
      }
    }
    pos.needsUpdate = nor.needsUpdate = true;

    // Bolalar
    this.teams.forEach((team, side) => {
      const dir = side === 0 ? 1 : -1;
      team.kids.forEach((kid, i) => {
        const s = -dir * KID_AT[i];
        // Qo'l yetadigan joy: kuch bilan orqaga og'ganda qo'llar deyarli to'g'rilanadi
        this.ropePoint(s - dir * 0.02, this.g1);
        this.ropePoint(s - dir * 0.17, this.g2);
        const heave = this.reduced ? 0 : Math.sin(this.time * 2.6 + i * 0.35 + side * 1.6) * 0.09;
        kid.update({
          x: s - shift - dir * 0.16, effort: THREE.MathUtils.clamp(team.effort + heave, 0, 1), cheer: team.cheer, sad: team.sad,
          gripFront: this.g1, gripBack: this.g2, time: this.time, dt: this.reduced ? 1 : dt,
        });
      });
    });

    // Qizil lenta: siljishga teskari tomonga og'adi va shabadada to'lqinlanadi
    this.ropePoint(0, this.p);
    this.knot.position.copy(this.p);
    this.ribbon.position.copy(this.p);
    this.ribbon.rotation.z = THREE.MathUtils.clamp((this.p.x - (this.ribbon.userData.x ?? this.p.x)) / Math.max(dt, 0.008) * -0.5, -0.8, 0.8) * 0.2 + this.ribbon.rotation.z * 0.8;
    this.ribbon.userData.x = this.p.x;
    this.ribbon.visible = this.rope.drop < 0.6;
    const base = this.ribbon.userData.base as Float32Array;
    const cloth = this.ribbon.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < cloth.count; i++) {
      const x = base[i * 3], y = base[i * 3 + 1];
      cloth.setZ(i, 0.05 + Math.sin(y * 13 + this.time * 5 + x * 6) * 0.05 * -y * 2);
      cloth.setX(i, x * (0.45 - y * 1.4));
    }
    cloth.needsUpdate = true;
    this.ribbon.geometry.computeVertexNormals();

    // Chang va daraxtlar
    const { mesh, life, vel } = this.dust;
    const dp = mesh.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < life.length; i++) {
      if (life[i] <= 0) continue;
      life[i] -= dt;
      if (life[i] <= 0) dp.setY(i, -5);
      else dp.setXYZ(i, dp.getX(i) + vel[i * 3] * dt, dp.getY(i) + vel[i * 3 + 1] * dt * life[i], dp.getZ(i) + vel[i * 3 + 2] * dt);
    }
    dp.needsUpdate = true;
    this.trees.forEach((t, i) => { t.rotation.z = Math.sin(this.time * 0.8 + i) * 0.007; });

    this.camera.position.x = this.look.x + Math.sin(this.time * 0.25) * 0.12;
    this.camera.lookAt(this.look.x, this.camera.userData.aimY ?? 0.75, 0);
    this.renderer.render(this.scene, this.camera);
  }

  // ── Boshqaruv ────────────────────────────────────────────

  private targets() { return [this.rope, this.look, ...this.teams]; }
  private restart() {
    this.timeline?.kill();
    gsap.killTweensOf(this.targets());
    this.timeline = gsap.timeline();
    return this.timeline;
  }

  /** lead — chap jamoaning ustunligi (qadam). puller — hozir tortgan jamoa */
  pull(lead: number, puller: 0 | 1 | null) {
    const shift = THREE.MathUtils.clamp(lead, -WIN_LEAD, WIN_LEAD) * STEP;
    if (this.reduced || puller === null) { this.restart(); this.rope.shift = shift; this.look.x = -shift * FOLLOW; return; }
    const win = this.teams[puller], lose = this.teams[1 - puller];
    const tl = this.restart();
    // Kuch yig'ish → keskin tortish → raqib oldinga sudraladi → muvozanat
    tl.to(win, { effort: 1, duration: 0.16, ease: 'power2.out' }, 0)
      .to(this.rope, { tremor: 1, duration: 0.12 }, 0)
      .to(this.rope, { shift, duration: 0.6, ease: 'back.out(1.25)' }, 0.09)
      .to(lose, { effort: 0.06, duration: 0.24, ease: 'power2.out' }, 0.14)
      .to(this.look, { x: -shift * FOLLOW, duration: 0.9, ease: 'sine.inOut' }, 0.1)
      .to(lose, { effort: 0.62, duration: 0.5, ease: 'power1.inOut' }, 0.5)
      .to(win, { effort: 0.48, duration: 0.7, ease: 'sine.inOut' }, 0.62)
      .to(this.rope, { tremor: 0.3, duration: 0.6 }, 0.6);
  }

  finish(winner: 0 | 1 | null) {
    const tl = this.restart();
    const sp = this.reduced ? 0.001 : 1;
    if (winner === null) {
      tl.to(this.teams, { effort: 0, sad: 0.35, duration: 0.8 * sp }, 0).to(this.rope, { drop: 1, tremor: 0, duration: 0.5 * sp, ease: 'power2.in' }, 0.1 * sp);
      return;
    }
    const win = this.teams[winner], lose = this.teams[1 - winner];
    const sign = winner === 0 ? 1 : -1;
    // Oxirgi kuchli tortish, keyin arqon tashlanadi: g'oliblar sakraydi, yutqazganlar nafas rostlaydi
    tl.to(win, { effort: 1, duration: 0.18 * sp }, 0)
      .to(lose, { effort: 0, duration: 0.3 * sp }, 0)
      .to(this.rope, { shift: `+=${sign * 0.45}`, tremor: 1, duration: 0.75 * sp, ease: 'power2.out' }, 0.05 * sp)
      .to(this.look, { x: -sign * 1.35, duration: 1.4 * sp, ease: 'sine.inOut' }, 0.2 * sp)
      .to(this.rope, { drop: 1, tremor: 0, duration: 0.42 * sp, ease: 'power2.in' }, 0.85 * sp)
      .to(lose, { sad: 1, duration: 0.6 * sp, ease: 'power2.out' }, 0.8 * sp)
      .to(win, { cheer: 1, effort: 0, duration: 0.45 * sp, ease: 'back.out(1.6)' }, 0.95 * sp);
  }

  reset() {
    this.restart();
    Object.assign(this.rope, { shift: 0, drop: 0, tremor: 0.25 });
    this.look.x = 0;
    this.teams.forEach((t, side) => {
      Object.assign(t, { effort: 0.42, cheer: 0, sad: 0 });
      const dir = side === 0 ? 1 : -1;
      t.kids.forEach((k, i) => k.plant(-dir * KID_AT[i] - dir * 0.16));
    });
  }

  /** Ikkala jamoa har qanday ekranda to'liq ko'rinadi */
  resize(width: number, height: number) {
    if (!width || !height) return;
    this.renderer.setSize(width, height, false);
    const aspect = width / height;
    this.camera.aspect = aspect;
    const tan = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    // Kenglik bo'yicha 9.2 m, balandlik bo'yicha kamida 2.7 m sig'adi
    const dist = Math.max(4.6 / (tan * aspect), 1.35 / tan) + 0.3;
    this.camera.position.set(0, 0.95 + dist * 0.12, dist);
    this.camera.userData.aimY = aspect < 1.6 ? 1.5 : aspect < 2.4 ? 1 : 0.8;
    this.camera.updateProjectionMatrix();
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.timeline?.kill();
    gsap.killTweensOf(this.targets());
    this.scene.traverse(o => {
      const mesh = o as THREE.Mesh;
      if (mesh.geometry && !isShared(mesh.geometry)) mesh.geometry.dispose();
      if (mesh instanceof THREE.InstancedMesh) mesh.dispose();
      const mat = mesh.material as THREE.Material | THREE.Material[] | undefined;
      (Array.isArray(mat) ? mat : mat ? [mat] : []).forEach(m => { if (!isShared(m)) { (m as THREE.MeshStandardMaterial).map?.dispose(); m.dispose(); } });
    });
    models.release();
    this.scene.environment?.dispose();
    (this.scene.background as THREE.Texture | null)?.dispose?.();
    this.renderer.dispose();
  }
}
