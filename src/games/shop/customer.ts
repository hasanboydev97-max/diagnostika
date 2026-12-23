/**
 * Xaridor: bo'g'imli figura (yurish, qo'l uzatish, xursand yoki o'ychan yuz). Yuzi +z tomonga — sotuvchiga qaraydi.
 */
import * as THREE from 'three';
import { solve } from '../common/ik';
import { canvasTexture } from './products';

export interface CustomerLook {
  kind: 'man' | 'woman' | 'boy' | 'girl' | 'grandma' | 'grandpa';
  skin: number; hair: number; top: number; bottom: number; scale: number;
}
export const LOOKS: CustomerLook[] = [
  { kind: 'girl', skin: 0xe6b893, hair: 0x2a1810, top: 0xe0557a, bottom: 0x3b4a78, scale: 0.9 },
  { kind: 'grandpa', skin: 0xd6a37c, hair: 0xe9e6df, top: 0x5a6b52, bottom: 0x33363f, scale: 0.98 },
  { kind: 'woman', skin: 0xe8bd98, hair: 0x20120c, top: 0x2f8f86, bottom: 0x2f8f86, scale: 0.98 },
  { kind: 'boy', skin: 0xd9a57d, hair: 0x18100c, top: 0xf0a428, bottom: 0x2f4a7a, scale: 0.9 },
  { kind: 'grandma', skin: 0xdfb08a, hair: 0xd8d4cc, top: 0x8a3f6b, bottom: 0x8a3f6b, scale: 0.96 },
  { kind: 'man', skin: 0xcf9a70, hair: 0x15100d, top: 0x3566a8, bottom: 0x2b2f38, scale: 1.02 },
];

const UPPER = 0.27, FORE = 0.25, HIP = 0.88, THIGH = 0.42, SHIN = 0.4, SHOULDER = 1.33;
const UP = new THREE.Vector3(0, 1, 0);

export class Customer {
  readonly root = new THREE.Group();
  /** GSAP boshqaradigan holat: reach — o'ng qo'l nishonga uzatilgan (0..1), mood — -1..1, walk — yurish kuchi */
  readonly state = { x: 0, turn: 0, reach: 0, mood: 0.35, walk: 0, nod: 0 };
  /** O'ng qo'l nishoni (dunyo koordinatasida) */
  readonly target = new THREE.Vector3();
  readonly hand = new THREE.Vector3();
  private body = new THREE.Group();
  private head = new THREE.Group();
  private eyes: THREE.Object3D[] = [];
  private brows: THREE.Mesh[] = [];
  private smile: THREE.Mesh;
  private arms: { upper: THREE.Group; fore: THREE.Group; hand: THREE.Mesh }[] = [];
  private legs: { thigh: THREE.Group; shin: THREE.Group; shoe: THREE.Mesh }[] = [];
  private stride = 0;
  private a = new THREE.Vector3(); private b = new THREE.Vector3(); private mid = new THREE.Vector3(); private end = new THREE.Vector3();
  private pole = new THREE.Vector3(); private dir = new THREE.Vector3(); private inv = new THREE.Matrix4();

  constructor(look: CustomerLook) {
    const std = (color: number, roughness = 0.85) => new THREE.MeshStandardMaterial({ color, roughness });
    const skin = std(look.skin, 0.6), hair = std(look.hair, 0.55), top = std(look.top, 0.95), bottom = std(look.bottom, 0.95);
    const white = std(0xfbfaf6, 0.35), iris = std(0x3a2214, 0.25), lip = std(0xa8433f, 0.6), shoe = std(0x2a2523, 0.5);
    const mesh = (geo: THREE.BufferGeometry, m: THREE.Material, parent: THREE.Object3D, x = 0, y = 0, z = 0) => {
      const o = new THREE.Mesh(geo, m);
      o.position.set(x, y, z);
      o.castShadow = o.receiveShadow = true;
      parent.add(o);
      return o;
    };
    const lathe = (pts: number[][]) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), 28);
    const bone = (len: number, r: number, m: THREE.Material) => { const g = new THREE.Group(); mesh(new THREE.CapsuleGeometry(r, len, 6, 14), m, g); this.body.add(g); return g; };
    const elder = look.kind === 'grandma' || look.kind === 'grandpa';
    const lady = look.kind === 'woman' || look.kind === 'grandma';
    const child = look.kind === 'boy' || look.kind === 'girl';

    this.root.add(this.body);
    // Gavda; ayollarda uzun ko'ylak
    const chest = lady
      ? [[0.001, 0.42], [0.25, 0.42], [0.215, 0.62], [0.165, 0.95], [0.15, 1.06], [0.172, 1.2], [0.178, 1.3], [0.15, 1.375], [0.07, 1.415], [0.001, 1.42]]
      : [[0.001, 0.82], [0.165, 0.82], [0.17, 0.95], [0.165, 1.05], [0.18, 1.2], [0.185, 1.3], [0.155, 1.375], [0.07, 1.415], [0.001, 1.42]];
    mesh(lathe(chest), top, this.body).scale.z = 0.68;
    // Yoqa
    const collar = mesh(new THREE.TorusGeometry(0.062, 0.013, 10, 28), look.kind === 'man' || look.kind === 'grandpa' ? white : top, this.body, 0, 1.408, 0.006);
    collar.rotation.x = Math.PI / 2 + 0.16;
    mesh(new THREE.CylinderGeometry(0.047, 0.053, 0.13, 16), skin, this.body, 0, 1.45);
    if (look.kind === 'man' || look.kind === 'grandpa') for (let i = 0; i < 4; i++) mesh(new THREE.SphereGeometry(0.0075, 8, 6), white, this.body, 0, 1.3 - i * 0.09, 0.125).scale.z = 0.5;

    // Bosh
    this.body.add(this.head);
    this.head.position.y = 1.5;
    if (child) this.head.scale.setScalar(1.16);
    mesh(new THREE.SphereGeometry(0.112, 32, 24), skin, this.head, 0, 0.1).scale.set(0.9, 1.14, 0.98);
    const nose = mesh(new THREE.SphereGeometry(0.0165, 14, 10), skin, this.head, 0, 0.082, 0.108);
    nose.scale.set(0.85, 1.05, 0.9);
    for (const s of [-1, 1]) {
      mesh(new THREE.SphereGeometry(0.023, 12, 10), skin, this.head, s * 0.1, 0.092, 0).scale.set(0.5, 1.2, 0.85);
      const eye = new THREE.Group();
      eye.position.set(s * 0.037, 0.115, 0.0965);
      mesh(new THREE.SphereGeometry(0.0165, 16, 12), white, eye).scale.set(1.12, 0.82, 0.5);
      mesh(new THREE.SphereGeometry(0.0092, 14, 10), iris, eye, 0, 0, 0.0052).scale.z = 0.5;
      mesh(new THREE.SphereGeometry(0.0024, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }), eye, 0.003, 0.0035, 0.0098);
      this.head.add(eye);
      this.eyes.push(eye);
      const brow = mesh(new THREE.CapsuleGeometry(0.0038, 0.027, 4, 8), elder ? std(0xbdb7ac) : hair, this.head, s * 0.038, 0.144, 0.0985);
      brow.rotation.z = Math.PI / 2;
      this.brows.push(brow);
      if (child || lady) mesh(new THREE.SphereGeometry(0.018, 12, 10), std(new THREE.Color(look.skin).lerp(new THREE.Color(0xe0705f), 0.35).getHex(), 0.8), this.head, s * 0.056, 0.066, 0.083).scale.set(1, 0.7, 0.25);
    }
    // Lab: yoy — kulganda pastga, xafa bo'lganda yuqoriga egiladi
    this.smile = mesh(new THREE.TorusGeometry(0.026, 0.0045, 8, 20, Math.PI * 0.8), lip, this.head, 0, 0.056, 0.1);
    this.smile.rotation.z = Math.PI + Math.PI * 0.1;
    this.smile.castShadow = false;

    // Soch va bosh kiyim
    if (look.kind !== 'grandma') {
      const cap = mesh(new THREE.SphereGeometry(0.118, 32, 20, 0, Math.PI * 2, 0, Math.PI * 0.53), hair, this.head, 0, 0.112, -0.012);
      cap.scale.set(0.93, 1.14, 1);
      cap.rotation.x = -0.42;
    }
    if (look.kind === 'boy') for (let i = 0; i < 18; i++) {
      const a = i * 2.4, r = 0.088 * Math.sqrt((i + 0.5) / 18);
      mesh(new THREE.SphereGeometry(0.03, 10, 8), hair, this.head, Math.sin(a) * r * 0.95, 0.112 + Math.sqrt(0.0137 - r * r) * 1.13, -0.012 + Math.cos(a) * r).scale.set(1, 0.55, 1.1);
    }
    if (look.kind === 'girl') for (const s of [-1, 1]) {
      // Ikki o'rim
      for (let i = 0; i < 6; i++) mesh(new THREE.SphereGeometry(0.026 - i * 0.0016, 12, 10), hair, this.head, s * (0.1 + i * 0.004), 0.045 - i * 0.034, -0.012 + i * 0.008).scale.set(1, 0.9, 0.9);
      mesh(new THREE.TorusGeometry(0.016, 0.007, 8, 16), std(0xf4d23c), this.head, s * 0.122, -0.155, 0.03).rotation.x = Math.PI / 2;
    }
    if (look.kind === 'woman') {
      const back = mesh(new THREE.SphereGeometry(0.115, 24, 18), hair, this.head, 0, 0.03, -0.045);
      back.scale.set(0.98, 1.45, 0.72);
    }
    if (look.kind === 'grandma') {
      const scarf = canvasTexture(256, 256, g => {
        g.fillStyle = '#F3EDE0'; g.fillRect(0, 0, 256, 256);
        for (let i = 0; i < 30; i++) { const x = (i * 71) % 256, y = (i * 113) % 256; g.fillStyle = i % 2 ? '#C6416B' : '#3F8F6B'; for (let k = 0; k < 5; k++) { g.beginPath(); g.arc(x + Math.cos(k * 1.257) * 6, y + Math.sin(k * 1.257) * 6, 4.5, 0, 7); g.fill(); } }
      });
      const m = new THREE.MeshStandardMaterial({ map: scarf, roughness: 0.95, side: THREE.DoubleSide });
      const hood = mesh(new THREE.SphereGeometry(0.128, 32, 22, 0, Math.PI * 2, 0, Math.PI * 0.62), m, this.head, 0, 0.1, -0.014);
      hood.scale.set(0.95, 1.13, 1); hood.rotation.x = -0.62;
      mesh(lathe([[0.075, 0.03], [0.105, -0.01], [0.15, -0.09], [0.185, -0.13]]), m, this.head, 0, 0.005, -0.012).scale.z = 0.82;
      mesh(new THREE.SphereGeometry(0.022, 14, 10), m, this.head, 0, -0.022, 0.085);
    }
    if (look.kind === 'grandpa') {
      const beard = mesh(new THREE.SphereGeometry(0.082, 24, 18, 0, Math.PI * 2, Math.PI * 0.42, Math.PI * 0.58), hair, this.head, 0, 0.048, 0.026);
      beard.scale.set(1.02, 1.22, 0.95);
      for (const s of [-1, 1]) mesh(new THREE.CapsuleGeometry(0.008, 0.026, 4, 8), hair, this.head, s * 0.02, 0.066, 0.106).rotation.z = Math.PI / 2 - s * 0.35;
      // Do'ppi: qora, oq qalampir naqshli
      const pattern = canvasTexture(512, 128, g => {
        g.fillStyle = '#15161B'; g.fillRect(0, 0, 512, 128); g.strokeStyle = g.fillStyle = '#F7F5EE'; g.lineWidth = 5;
        for (let i = 0; i < 8; i++) { const x = i * 64 + 32; g.beginPath(); g.arc(x, 74, 15, 0.3, 5); g.quadraticCurveTo(x + 16, 40, x + 20, 26); g.stroke(); g.beginPath(); g.arc(x, 74, 5, 0, 7); g.fill(); }
        g.fillRect(0, 112, 512, 6);
      });
      const cap = mesh(new THREE.CylinderGeometry(0.084, 0.109, 0.07, 4, 1), new THREE.MeshStandardMaterial({ map: pattern, roughness: 0.9 }), this.head, 0, 0.208, -0.008);
      cap.geometry.dispose();
      cap.geometry = new THREE.CylinderGeometry(0.09, 0.108, 0.07, 32, 1);
      mesh(new THREE.SphereGeometry(0.09, 28, 10, 0, Math.PI * 2, 0, Math.PI / 2), std(0x15161b), this.head, 0, 0.242, -0.008).scale.y = 0.24;
    }

    // Qo'llar va oyoqlar
    for (let i = 0; i < 2; i++) {
      const upper = bone(UPPER, 0.043, top);
      const fore = bone(FORE, 0.034, lady || look.kind === 'grandpa' ? top : skin);
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.041, 16, 12), skin);
      hand.scale.set(0.85, 1.1, 0.75);
      hand.castShadow = true;
      const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, 0.028, 4, 8), skin);
      thumb.position.set(i === 0 ? 0.034 : -0.034, 0.012, 0.012); thumb.rotation.z = i === 0 ? -0.5 : 0.5;
      hand.add(thumb);
      this.body.add(hand);
      this.arms.push({ upper, fore, hand });
      const thigh = bone(THIGH, 0.066, lady ? skin : bottom), shin = bone(SHIN, 0.05, lady ? skin : bottom);
      const s = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.14, 5, 12), shoe);
      this.body.add(s);
      this.legs.push({ thigh, shin, shoe: s });
    }
    this.root.scale.setScalar(look.scale);
    this.root.visible = false;
  }

  private place(o: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3) {
    o.position.copy(a).add(b).multiplyScalar(0.5);
    o.quaternion.setFromUnitVectors(UP, this.dir.copy(a).sub(b).normalize());
  }

  update(time: number, dt: number) {
    if (!this.root.visible) return;
    const s = this.state;
    this.stride += dt * 8.2 * s.walk;
    this.root.position.x = s.x;
    this.root.rotation.y = s.turn;
    const bob = Math.abs(Math.sin(this.stride)) * 0.028 * s.walk;
    this.body.position.y = bob;
    this.body.rotation.x = s.reach * 0.13 + Math.sin(time * 1.6) * 0.005;
    this.body.rotation.z = Math.sin(this.stride) * 0.018 * s.walk;

    this.head.rotation.set(s.reach * 0.16 + Math.sin(s.nod * Math.PI * 4) * 0.13 + Math.max(0, -s.mood) * 0.05, Math.sin(time * 0.7) * 0.06 * (1 - s.walk), Math.min(0, s.mood) * 0.16 + Math.sin(time * 0.9) * 0.015);
    const blink = (time * 0.31) % 1 > 0.965 ? 0.12 : 1;
    this.eyes.forEach(e => { e.scale.y = blink * (1 - Math.max(0, s.mood - 0.6) * 0.45); });
    this.brows.forEach((b, i) => { b.position.y = 0.144 + s.mood * 0.005; b.rotation.z = Math.PI / 2 + (i === 0 ? 1 : -1) * (s.mood < 0 ? s.mood * -0.35 : -0.12); });
    this.smile.scale.set(0.85 + Math.max(0, s.mood) * 0.35, Math.abs(s.mood) < 0.12 ? 0.12 : s.mood, 1);
    this.smile.position.y = 0.052 + s.mood * 0.014;

    // Oyoqlar
    for (let i = 0; i < 2; i++) {
      const ph = this.stride + (i ? Math.PI : 0), leg = this.legs[i];
      this.a.set(i ? 0.085 : -0.085, HIP, 0);
      this.b.set(this.a.x, 0.1 + Math.max(0, Math.cos(ph)) * 0.09 * s.walk - bob, Math.sin(ph) * 0.26 * s.walk);
      this.pole.set(0, 0, 1);
      solve(this.a, this.b, THIGH, SHIN, this.pole, this.mid, this.end);
      this.place(leg.thigh, this.a, this.mid);
      this.place(leg.shin, this.mid, this.end);
      leg.shoe.position.set(this.end.x, this.end.y - 0.045, this.end.z + 0.045);
      leg.shoe.rotation.x = Math.PI / 2;
    }

    // Qo'llar: o'ng qo'l (ekranda chapda) nishonga uzatiladi, ikkinchisi yonida
    this.root.updateMatrixWorld();
    for (let i = 0; i < 2; i++) {
      const sx = i ? 1 : -1, arm = this.arms[i];
      this.a.set(sx * 0.2, SHOULDER, 0);
      const swing = Math.sin(this.stride + (i ? 0 : Math.PI)) * 0.2 * s.walk;
      this.b.set(sx * 0.25, 0.86 + Math.abs(swing) * 0.15, 0.06 + swing);
      if (i === 0 && s.reach > 0) this.b.lerp(this.dir.copy(this.target).applyMatrix4(this.inv.copy(this.body.matrixWorld).invert()), s.reach);
      this.pole.set(sx * 0.6, -0.5, -1);
      solve(this.a, this.b.clone(), UPPER, FORE, this.pole, this.mid, this.end);
      this.place(arm.upper, this.a, this.mid);
      this.place(arm.fore, this.mid, this.end);
      arm.hand.position.copy(this.end);
      arm.hand.quaternion.copy(arm.fore.quaternion);
      if (i === 0) this.hand.copy(this.end).applyMatrix4(this.body.matrixWorld);
    }
  }
}
