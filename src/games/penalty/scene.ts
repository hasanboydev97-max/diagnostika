/**
 * «Penalti» 3D sahnasi: kechki mahalla stadioni (Three.js) va zarba lahzasi (GSAP).
 * Faqat shu o'yin ochilganda yuklanadi. Harakatni kamaytirish yoqilgan bo'lsa — animatsiyalar deyarli bir zumda.
 */
import * as THREE from 'three';
import gsap from 'gsap';
import type { Corner } from './engine';
import { canvasTexture } from '../common/canvas';
import { grassField } from '../common/grass';
import { isShared, skyEnvironment } from '../common/models';
import { steady } from '../common/steady';
import { Keeper } from './keeper';
import { models } from './models';

import { GOAL_W, GOAL_H, cornerPoint } from './geometry';
export { GOAL_W, GOAL_H, cornerPoint };
const SPOT_Z = 11;
const NET_DEPTH = 1.6;

const COLORS = { skyTop: '#16294A', skyHorizon: '#E9A86B', grassA: '#2C7436', grassB: '#378A43', chalk: '#F4F7F2' };

export class PenaltyScene {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(50, 1, 0.1, 200);
  private ball = new THREE.Group();
  private keeper!: Keeper;
  private reduced: boolean;
  private net = new THREE.Group();
  private raf = 0;
  private disposed = false;
  private speed: number;
  private canvas: HTMLCanvasElement;

  constructor(canvas: HTMLCanvasElement, opts: { reducedMotion: boolean }) {
    this.canvas = canvas;
    this.speed = opts.reducedMotion ? 0.02 : 1;
    this.reduced = opts.reducedMotion;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.build();
    if (!opts.reducedMotion) this.keeper.startIdle();
    const even = steady(this.renderer);
    const loop = (now: number) => {
      even(now);
      if (this.disposed) return;
      this.keeper.update();
      this.renderer.render(this.scene, this.camera);
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  private build() {
    const s = this.scene;
    // Osmon: kun botishidagi Toshkent osmoni
    s.background = canvasTexture(4, 256, g => {
      const grd = g.createLinearGradient(0, 0, 0, 256);
      grd.addColorStop(0, COLORS.skyTop);
      grd.addColorStop(0.62, '#4A5D86');
      grd.addColorStop(1, COLORS.skyHorizon);
      g.fillStyle = grd; g.fillRect(0, 0, 4, 256);
    });
    s.fog = new THREE.Fog(0x6f6f8f, 40, 95);

    s.environment = skyEnvironment(this.renderer, 0x3c5a8c, 0xf0c79a, 0x35603a);
    s.environmentIntensity = 0.75;
    s.add(new THREE.HemisphereLight(0xdfe8ff, 0x2a4a2a, 0.45));
    // Projektorlar: asosiysi chapdan, ikkinchisi qarshi tomondan qirrani ajratadi
    const rim = new THREE.DirectionalLight(0xbcd2ff, 0.9);
    rim.position.set(14, 16, -10);
    s.add(rim);
    const flood = new THREE.DirectionalLight(0xfff1dc, 2.6);
    flood.position.set(-10, 20, 16);
    flood.castShadow = true;
    flood.shadow.mapSize.set(2048, 2048);
    flood.shadow.bias = -0.0005; flood.shadow.normalBias = 0.03;
    Object.assign(flood.shadow.camera, { left: -8, right: 8, top: 10, bottom: -9, near: 1, far: 50 });
    s.add(flood);

    this.buildPitch();
    this.buildStands();
    this.buildGoal();
    this.buildKeeper();
    this.buildBall();
    this.resetPositions();
  }

  /** Maydon: o'rilgan chiziqlar va bo'r chiziqlari (jarima maydoni haqiqiy o'lchamda) */
  private buildPitch() {
    const W = 2048, H = 2048, X0 = -30, X1 = 30, Z0 = -12, Z1 = 28;
    const px = (x: number) => ((x - X0) / (X1 - X0)) * W;
    const pz = (z: number) => ((z - Z0) / (Z1 - Z0)) * H;
    const tex = canvasTexture(W, H, g => {
      for (let i = 0; i < 16; i++) {
        g.fillStyle = i % 2 ? COLORS.grassA : COLORS.grassB;
        g.fillRect(0, (i * H) / 16, W, H / 16 + 1);
      }
      // O't tolalari va biroz tepalgan darvoza oldi
      let seed = 5;
      const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
      for (let i = 0; i < 26000; i++) { g.globalAlpha = 0.1 + rnd() * 0.16; g.fillStyle = ['#23602C', '#4B9E50', '#6BB55B', '#2C7436'][i % 4]; g.fillRect(rnd() * W, rnd() * H, 1 + rnd(), 2 + rnd() * 4); }
      for (let i = 0; i < 500; i++) { g.globalAlpha = 0.05; g.fillStyle = '#A98F5A'; g.beginPath(); g.ellipse(px((rnd() + rnd() - 1) * 3), pz(0.5 + rnd() * rnd() * 1.6), 5 + rnd() * 9, 2 + rnd() * 4, 0, 0, 7); g.fill(); }
      g.globalAlpha = 1;
      g.strokeStyle = COLORS.chalk; g.lineWidth = 5; g.globalAlpha = 0.92;
      const rect = (x0: number, z0: number, x1: number, z1: number) => g.strokeRect(px(x0), pz(z0), px(x1) - px(x0), pz(z1) - pz(z0));
      g.beginPath(); g.moveTo(0, pz(0)); g.lineTo(W, pz(0)); g.stroke();      // darvoza chizig'i
      rect(-9.16, 0, 9.16, 5.5);                                              // darvoza maydoni
      rect(-20.16, 0, 20.16, 16.5);                                           // jarima maydoni
      g.fillStyle = COLORS.chalk;
      g.beginPath(); g.arc(px(0), pz(SPOT_Z), 8, 0, Math.PI * 2); g.fill();  // penalti nuqtasi
      g.beginPath();
      g.ellipse(px(0), pz(SPOT_Z), (9.15 / (X1 - X0)) * W, (9.15 / (Z1 - Z0)) * H, 0, Math.asin(5.5 / 9.15), Math.PI - Math.asin(5.5 / 9.15));
      g.stroke();
    });
    const pitch = new THREE.Mesh(new THREE.PlaneGeometry(X1 - X0, Z1 - Z0), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95 }));
    pitch.rotation.x = -Math.PI / 2;
    pitch.position.set(0, 0, (Z0 + Z1) / 2);
    pitch.receiveShadow = true;
    this.scene.add(pitch);
    // Yaqin o'tlar: chiziqlar ustini yopmaydi
    let seed = 9;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    this.scene.add(grassField(7000, (o, c) => {
      const z = -4 + rnd() * 17, band = Math.floor(((z - Z0) / (Z1 - Z0)) * 16) % 2;
      o.position.set((rnd() - 0.5) * 17, -0.012, z); o.rotation.y = rnd() * 6.28; o.scale.setScalar(0.35 + rnd() * 0.35);
      if (Math.abs(z) < 0.12 || Math.abs(z - 5.5) < 0.12 || Math.hypot(o.position.x, z - SPOT_Z) < 0.3) o.scale.setScalar(0.0001);
      c.setHSL(0.32 + rnd() * 0.03, 0.5, (band ? 0.19 : 0.23) + rnd() * 0.05);
    }));
  }

  /** Tribuna, muxlislar (InstancedMesh qatlamlari), tom va projektor minoralari */
  private buildStands() {
    const s = this.scene, BAYS = 7, SEATS = 14, ROWS = 9;
    const add = (list: THREE.InstancedMesh[]) => list.forEach(m => { m.castShadow = m.receiveShadow = false; s.add(m); });
    add(models.instanced('StandBay', BAYS, (i, o) => { o.position.set((i - 3) * 8, 0, -15); }));
    add(models.instanced('RoofBay', BAYS, (i, o) => { o.position.set((i - 3) * 8, 9.6, -14.6); }));
    const boards = ['BoardA', 'BoardB', 'BoardC'];
    for (let i = 0; i < 9; i++) {
      const b = models.get(boards[i % 3]);
      b.position.set((i - 4) * 6.05, 0, -9);
      s.add(b);
    }
    for (const side of [-1, 1]) {
      const mast = models.get('Mast');
      mast.position.set(side * 27, 0, -17);
      mast.rotation.y = -side * 0.5;
      s.add(mast);
    }

    // O'rindiqlar va muxlislar: har uchinchi o'rindiq atrofida bo'sh joy, kimdir qo'lini ko'targan
    let seed = 21;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const pick = (list: number[]) => list[Math.floor(rnd() * list.length)];
    interface Fan { x: number; y: number; z: number; turn: number; k: number; shirt: number; skin: number; hair: number }
    const seats: THREE.Vector3[] = [], calm: Fan[] = [], wild: Fan[] = [];
    for (let b = 0; b < BAYS; b++) for (let r = 0; r < ROWS; r++) for (let c = 0; c < SEATS; c++) {
      const x = (b - 3) * 8 - 3.72 + c * 0.51, y = 0.72 * (r + 1), z = -15 - r * 0.95 + 0.05;
      seats.push(new THREE.Vector3(x, y, z));
      if (rnd() < 0.2) continue;
      (rnd() < 0.24 ? wild : calm).push({
        x: x + (rnd() - 0.5) * 0.06, y: y + 0.3 + rnd() * 0.04, z: z + 0.06, turn: -x * 0.012 + (rnd() - 0.5) * 0.4, k: 0.9 + rnd() * 0.2,
        shirt: pick([0x1f3a93, 0x1f3a93, 0xc8312b, 0xc8312b, 0xd9d6cb, 0xc98a1f, 0x2f7d3a, 0x6b7bb3, 0x39414f]),
        skin: pick([0xd9a47c, 0xe3b48e, 0xc48c62, 0xcf986e]), hair: pick([0x1d1410, 0x2c1a11, 0x15100d, 0x4a2f1d, 0x8d867c]),
      });
    }
    // Tribuna maydondan qorong'iroq: ko'z avval darvozabon va to'pga tushadi
    const dusk = (hex: number) => new THREE.Color(hex).multiplyScalar(0.55);
    add(models.instanced('Seat', seats.length, (i, o) => { o.position.copy(seats[i]); return i % SEATS < SEATS / 2 ? dusk(0x2b4aa8) : dusk(0x31539f); }));
    for (const [name, list] of [['FanA', calm], ['FanB', wild]] as const) for (const [layer, key] of [['Shirt', 'shirt'], ['Skin', 'skin'], ['Hair', 'hair']] as const)
      add(models.instanced(name + layer, list.length, (i, o) => { const f = list[i]; o.position.set(f.x, f.y, f.z); o.rotation.y = f.turn; o.scale.setScalar(f.k); return dusk(f[key]); }));
  }

  private buildGoal() {
    this.scene.add(models.get('Goal'));

    // To'r: chiziqlar to'ri (orqa, ikki yon, tepa)
    const pts: number[] = [];
    const seg = (a: number[], b: number[]) => pts.push(...a, ...b);
    const step = 0.15;
    for (let x = -GOAL_W / 2; x <= GOAL_W / 2 + 1e-6; x += step) { seg([x, 0, -NET_DEPTH], [x, GOAL_H, -NET_DEPTH]); seg([x, GOAL_H, 0], [x, GOAL_H, -NET_DEPTH]); }
    for (let y = 0; y <= GOAL_H + 1e-6; y += step) {
      seg([-GOAL_W / 2, y, -NET_DEPTH], [GOAL_W / 2, y, -NET_DEPTH]);
      for (const sx of [-1, 1]) seg([sx * GOAL_W / 2, y, 0], [sx * GOAL_W / 2, y, -NET_DEPTH]);
    }
    for (let z = 0; z >= -NET_DEPTH - 1e-6; z -= step) {
      seg([-GOAL_W / 2, GOAL_H, z], [GOAL_W / 2, GOAL_H, z]);
      for (const sx of [-1, 1]) seg([sx * GOAL_W / 2, 0, z], [sx * GOAL_W / 2, GOAL_H, z]);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    this.net.add(new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0xe8ecf2, transparent: true, opacity: 0.42 })));
    this.scene.add(this.net);
  }

  private buildKeeper() {
    this.keeper = new Keeper();
    this.scene.add(this.keeper.root);
  }

  private buildBall() {
    this.ball.add(models.get('Ball'));
    this.scene.add(this.ball);
  }

  private resetPositions() {
    this.ball.position.set(0, 0.11, SPOT_Z);
    this.ball.rotation.set(0, 0, 0);
    this.keeper.reset();
    this.net.scale.set(1, 1, 1);
    this.net.position.set(0, 0, 0);
  }

  /** Kamera darvozani ekranga sig'diradi (tik telefonda ham) */
  resize(width: number, height: number) {
    if (!width || !height) return;
    this.renderer.setSize(width, height, false);
    const aspect = width / height;
    this.camera.aspect = aspect;
    const dist = 6.2 + SPOT_Z;
    // Darvoza ekran kengligining qancha qismini egallaydi: telefonda ~89%, keng ekranda ~60%
    const halfW = GOAL_W / 2 / (aspect < 0.8 ? 0.89 : 0.6);
    const hFov = 2 * Math.atan(halfW / dist);
    const vFovForWidth = 2 * Math.atan(Math.tan(hFov / 2) / aspect);
    this.camera.fov = Math.max(22, Math.min(84, THREE.MathUtils.radToDeg(vFovForWidth)));
    this.camera.position.set(0, aspect < 0.8 ? 1.7 : 2.0, dist);
    this.camera.lookAt(0, aspect < 0.8 ? 2.3 : 1.6, 0);
    this.camera.updateProjectionMatrix();
  }

  /** Darvoza burchagining ekrandagi joyi (javob tugmalarini joylashtirish uchun), canvas pikselida */
  project(c: Corner): { x: number; y: number } {
    const p = cornerPoint(c);
    const v = new THREE.Vector3(p.x, p.y, 0).project(this.camera);
    const r = this.canvas.getBoundingClientRect();
    return { x: ((v.x + 1) / 2) * r.width, y: ((1 - v.y) / 2) * r.height };
  }

  /** Zarba lahzasi: to'p yoyi, darvozabon sakrashi, gol bo'lsa to'r silkinishi */
  shoot(target: Corner | 'center', dive: Corner | 'center', goal: boolean): Promise<void> {
    this.keeper.stopIdle();
    const t = cornerPoint(target);
    const k = cornerPoint(dive);
    const sp = this.speed;
    const start = new THREE.Vector3(0, 0.11, SPOT_Z);
    const end = goal ? new THREE.Vector3(t.x * 1.04, t.y, -NET_DEPTH + 0.25) : new THREE.Vector3(t.x * 0.92, t.y, 0.45);
    const ctrl = new THREE.Vector3(t.x * 0.45, Math.max(t.y, 0.6) + 1.1, SPOT_Z * 0.45);
    const prog = { p: 0 };

    return new Promise(resolve => {
      const tl = gsap.timeline({ onComplete: () => resolve() });
      // To'p: kvadratik Bezier yoyi + aylanish
      tl.to(prog, {
        p: 1, duration: 0.62 * sp, ease: 'power1.in',
        onUpdate: () => {
          const u = prog.p, a = (1 - u) ** 2, b = 2 * (1 - u) * u, c = u ** 2;
          this.ball.position.set(a * start.x + b * ctrl.x + c * end.x, a * start.y + b * ctrl.y + c * end.y, a * start.z + b * ctrl.z + c * end.z);
          this.ball.rotation.x -= 0.45; this.ball.rotation.y += 0.12;
        },
      }, 0);
      // Darvozabon: cho'kish → sakrash → qo'nish (keeper.ts)
      this.keeper.dive(tl, dive === 'center' ? null : k, sp, 0.04 * sp);
      if (goal) {
        // To'r orqaga cho'ziladi, to'p yerga tushadi, kamera biroz silkinadi
        tl.to(this.net.scale, { z: 1.18, duration: 0.12 * sp, yoyo: true, repeat: 1, ease: 'power2.out' }, 0.62 * sp)
          .to(this.ball.position, { y: 0.11, duration: 0.35 * sp, ease: 'bounce.out' }, 0.7 * sp);
        if (sp === 1) tl.to(this.camera.position, { x: '+=0.06', duration: 0.05, yoyo: true, repeat: 3 }, 0.62);
      } else {
        // Ushlandi: to'p qo'ldan oldinga qaytadi
        tl.to(this.ball.position, { z: 2.4, y: 0.11, x: end.x * 0.6, duration: 0.55 * sp, ease: 'power2.out' }, 0.62 * sp);
      }
      tl.to({}, { duration: 0.35 * sp });
    });
  }

  reset() {
    gsap.killTweensOf([this.ball.position, this.net.scale]);
    this.resetPositions();
    if (!this.reduced) this.keeper.startIdle();
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.keeper.dispose();
    gsap.killTweensOf([this.ball.position, this.net.scale, this.camera.position]);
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
