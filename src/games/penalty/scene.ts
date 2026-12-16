/**
 * «Penalti» 3D sahnasi: kechki mahalla stadioni (Three.js) va zarba lahzasi (GSAP).
 * Faqat shu o'yin ochilganda yuklanadi. Harakatni kamaytirish yoqilgan bo'lsa — animatsiyalar deyarli bir zumda.
 */
import * as THREE from 'three';
import gsap from 'gsap';
import type { Corner } from './engine';

import { GOAL_W, GOAL_H, cornerPoint } from './geometry';
export { GOAL_W, GOAL_H, cornerPoint };
const SPOT_Z = 11;
const NET_DEPTH = 1.6;

const COLORS = {
  skyTop: '#1C3557', skyHorizon: '#E9A86B',
  grassA: '#2F7D3A', grassB: '#378A43', chalk: '#F4F7F2',
  ink: 0x1f3a93, pen: 0xc8312b, skin: 0xc68e62, shorts: 0x1b1f24,
};

function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  draw(cv.getContext('2d')!);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export class PenaltyScene {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(50, 1, 0.1, 200);
  private ball = new THREE.Group();
  private keeper = new THREE.Group();
  private armL = new THREE.Group();
  private armR = new THREE.Group();
  private net = new THREE.Group();
  private raf = 0;
  private disposed = false;
  private idle?: gsap.core.Tween;
  private speed: number;
  private canvas: HTMLCanvasElement;

  constructor(canvas: HTMLCanvasElement, opts: { reducedMotion: boolean }) {
    this.canvas = canvas;
    this.speed = opts.reducedMotion ? 0.02 : 1;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.build();
    if (!opts.reducedMotion) {
      this.idle = gsap.to(this.keeper.position, { x: 0.35, duration: 1.1, yoyo: true, repeat: -1, ease: 'sine.inOut' });
    }
    const loop = () => {
      if (this.disposed) return;
      this.renderer.render(this.scene, this.camera);
      this.raf = requestAnimationFrame(loop);
    };
    loop();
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

    s.add(new THREE.HemisphereLight(0xdfe8ff, 0x2a4a2a, 1.4));
    const flood = new THREE.DirectionalLight(0xfff1dc, 2.2);
    flood.position.set(-12, 22, 18);
    flood.castShadow = true;
    flood.shadow.mapSize.set(1024, 1024);
    Object.assign(flood.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12, near: 1, far: 70 });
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
    const W = 1024, H = 1024, X0 = -30, X1 = 30, Z0 = -12, Z1 = 28;
    const px = (x: number) => ((x - X0) / (X1 - X0)) * W;
    const pz = (z: number) => ((z - Z0) / (Z1 - Z0)) * H;
    const tex = canvasTexture(W, H, g => {
      for (let i = 0; i < 16; i++) {
        g.fillStyle = i % 2 ? COLORS.grassA : COLORS.grassB;
        g.fillRect(0, (i * H) / 16, W, H / 16 + 1);
      }
      g.strokeStyle = COLORS.chalk; g.lineWidth = 3.2; g.globalAlpha = 0.92;
      const rect = (x0: number, z0: number, x1: number, z1: number) => g.strokeRect(px(x0), pz(z0), px(x1) - px(x0), pz(z1) - pz(z0));
      g.beginPath(); g.moveTo(0, pz(0)); g.lineTo(W, pz(0)); g.stroke();      // darvoza chizig'i
      rect(-9.16, 0, 9.16, 5.5);                                              // darvoza maydoni
      rect(-20.16, 0, 20.16, 16.5);                                           // jarima maydoni
      g.fillStyle = COLORS.chalk;
      g.beginPath(); g.arc(px(0), pz(SPOT_Z), 5, 0, Math.PI * 2); g.fill();  // penalti nuqtasi
      g.beginPath();
      g.ellipse(px(0), pz(SPOT_Z), (9.15 / (X1 - X0)) * W, (9.15 / (Z1 - Z0)) * H, 0, Math.asin(5.5 / 9.15), Math.PI - Math.asin(5.5 / 9.15));
      g.stroke();
    });
    const pitch = new THREE.Mesh(new THREE.PlaneGeometry(X1 - X0, Z1 - Z0), new THREE.MeshLambertMaterial({ map: tex }));
    pitch.rotation.x = -Math.PI / 2;
    pitch.position.set(0, 0, (Z0 + Z1) / 2);
    pitch.receiveShadow = true;
    this.scene.add(pitch);
  }

  /** Tribuna, muxlislar (bitta InstancedMesh) va projektor minoralari */
  private buildStands() {
    const ROWS = 9;
    const stepMat = [new THREE.MeshLambertMaterial({ color: 0x343c52 }), new THREE.MeshLambertMaterial({ color: 0x2b3245 })];
    for (let r = 0; r < ROWS; r++) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(72, 0.72 * (r + 1), 0.95), stepMat[r % 2]);
      step.position.set(0, (0.72 * (r + 1)) / 2, -15 - r * 0.95);
      this.scene.add(step);
    }
    // Reklama bortigi: maydon va tribuna orasidagi chiziq
    const board = new THREE.Mesh(new THREE.BoxGeometry(60, 0.8, 0.15), new THREE.MeshLambertMaterial({ color: COLORS.ink }));
    board.position.set(0, 0.4, -9);
    this.scene.add(board);

    const palette = [COLORS.ink, COLORS.pen, 0xf4f7f2, 0xe9a86b, 0x2f7d3a, 0x6b7bb3, 0xd9d9d9];
    const count = 900;
    const crowd = new THREE.InstancedMesh(new THREE.BoxGeometry(0.42, 0.62, 0.3), new THREE.MeshLambertMaterial(), count);
    const m = new THREE.Matrix4(); const c = new THREE.Color();
    for (let i = 0; i < count; i++) {
      const row = i % ROWS, col = Math.floor(i / ROWS);
      const x = -32 + col * 0.64 + (row % 2) * 0.3;
      const y = 0.72 * (row + 1) + 0.31;
      const z = -15 - row * 0.95;
      m.makeTranslation(x, y, z);
      crowd.setMatrixAt(i, m);
      crowd.setColorAt(i, c.setHex(palette[(i * 7 + row * 3) % palette.length]));
    }
    crowd.instanceMatrix.needsUpdate = true;
    this.scene.add(crowd);

    for (const side of [-1, 1]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.25, 22), new THREE.MeshLambertMaterial({ color: 0x3a3f4d }));
      pole.position.set(side * 26, 11, -16);
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.6, 0.4), new THREE.MeshBasicMaterial({ color: 0xfff3d6 }));
      lamp.position.set(side * 26, 22, -15.8);
      this.scene.add(pole, lamp);
    }
  }

  private buildGoal() {
    const white = new THREE.MeshLambertMaterial({ color: 0xffffff });
    const post = (len: number) => new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, len, 12), white);
    const l = post(GOAL_H); l.position.set(-GOAL_W / 2, GOAL_H / 2, 0);
    const r = post(GOAL_H); r.position.set(GOAL_W / 2, GOAL_H / 2, 0);
    const bar = post(GOAL_W + 0.12); bar.rotation.z = Math.PI / 2; bar.position.set(0, GOAL_H, 0);
    for (const p of [l, r, bar]) p.castShadow = true;
    this.scene.add(l, r, bar);

    // To'r: chiziqlar to'ri (orqa, ikki yon, tepa)
    const pts: number[] = [];
    const seg = (a: number[], b: number[]) => pts.push(...a, ...b);
    const step = 0.3;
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
    this.net.add(new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0xe8ecf2, transparent: true, opacity: 0.55 })));
    this.scene.add(this.net);
  }

  /** Darvozabon: qizil qalam rangidagi forma, past poligonli figura */
  private buildKeeper() {
    const kit = new THREE.MeshLambertMaterial({ color: COLORS.pen });
    const dark = new THREE.MeshLambertMaterial({ color: COLORS.shorts });
    const skin = new THREE.MeshLambertMaterial({ color: COLORS.skin });
    const glove = new THREE.MeshLambertMaterial({ color: 0xf4f7f2 });
    const add = (mesh: THREE.Mesh, parent: THREE.Object3D, x: number, y: number, z = 0) => { mesh.position.set(x, y, z); mesh.castShadow = true; parent.add(mesh); return mesh; };

    add(new THREE.Mesh(new THREE.CapsuleGeometry(0.27, 0.55, 4, 10), kit), this.keeper, 0, 1.25);
    add(new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.3, 0.3, 10), dark), this.keeper, 0, 0.82);
    for (const sx of [-1, 1]) add(new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.55, 4, 8), dark), this.keeper, sx * 0.13, 0.4);
    add(new THREE.Mesh(new THREE.SphereGeometry(0.17, 16, 12), skin), this.keeper, 0, 1.82);

    for (const [arm, sx] of [[this.armL, -1], [this.armR, 1]] as const) {
      arm.position.set(sx * 0.33, 1.5, 0);
      add(new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.5, 4, 8), kit), arm, 0, -0.3);
      add(new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 10), glove), arm, 0, -0.62);
      arm.rotation.z = sx * 0.55;
      this.keeper.add(arm);
    }
    this.scene.add(this.keeper);
  }

  private buildBall() {
    const tex = canvasTexture(256, 128, g => {
      g.fillStyle = '#ffffff'; g.fillRect(0, 0, 256, 128);
      g.fillStyle = '#1F3A93';
      const spots = [[20, 30], [84, 64], [148, 30], [212, 64], [52, 100], [180, 100], [116, 100], [244, 20]];
      for (const [x, y] of spots) { g.beginPath(); g.arc(x, y, 13, 0, Math.PI * 2); g.fill(); }
    });
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.11, 24, 16), new THREE.MeshLambertMaterial({ map: tex }));
    mesh.castShadow = true;
    this.ball.add(mesh);
    this.scene.add(this.ball);
  }

  private resetPositions() {
    this.ball.position.set(0, 0.11, SPOT_Z);
    this.ball.rotation.set(0, 0, 0);
    this.keeper.position.set(0, 0, 0.35);
    this.keeper.rotation.set(0, 0, 0);
    this.armL.rotation.z = -0.55;
    this.armR.rotation.z = 0.55;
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
    this.idle?.pause();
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
      // Darvozabon: tanlangan tomonga sakrash, qo'llar yuqoriga
      if (dive !== 'center') {
        const dir = k.x < 0 ? -1 : 1;
        tl.to(this.keeper.position, { x: k.x * 0.78, y: k.y > 1.2 ? 0.55 : 0.05, duration: 0.42 * sp, ease: 'power2.out' }, 0.1 * sp)
          .to(this.keeper.rotation, { z: -dir * (k.y > 1.2 ? 1.05 : 1.35), duration: 0.42 * sp, ease: 'power2.out' }, 0.1 * sp)
          .to(this.armL.rotation, { z: dir > 0 ? -2.7 : -2.2, duration: 0.3 * sp }, 0.12 * sp)
          .to(this.armR.rotation, { z: dir > 0 ? 2.2 : 2.7, duration: 0.3 * sp }, 0.12 * sp);
      } else {
        tl.to([this.armL.rotation, this.armR.rotation], { z: (i: number) => (i === 0 ? -2.4 : 2.4), duration: 0.3 * sp }, 0.15 * sp);
      }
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
    gsap.killTweensOf([this.ball.position, this.keeper.position, this.keeper.rotation, this.armL.rotation, this.armR.rotation, this.net.scale]);
    this.resetPositions();
    this.idle?.restart();
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.idle?.kill();
    gsap.killTweensOf([this.ball.position, this.keeper.position, this.keeper.rotation, this.armL.rotation, this.armR.rotation, this.net.scale, this.camera.position]);
    this.scene.traverse(o => {
      const mesh = o as THREE.Mesh;
      mesh.geometry?.dispose?.();
      const mat = mesh.material as THREE.Material | THREE.Material[] | undefined;
      (Array.isArray(mat) ? mat : mat ? [mat] : []).forEach(m => { (m as THREE.MeshLambertMaterial).map?.dispose(); m.dispose(); });
    });
    (this.scene.background as THREE.Texture | null)?.dispose?.();
    this.renderer.dispose();
  }
}
