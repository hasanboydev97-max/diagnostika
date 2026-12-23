/**
 * Arqon tortayotgan bola: har kadrda teskari kinematika (IK) bilan hisoblanadigan figura.
 * Qo'llar doim arqonda, oyoqlar yerga tayanadi va gavda siljiganda qadam tashlaydi —
 * shuning uchun harakat oldindan yozilgan pozalarsiz ham tabiiy chiqadi.
 */
import * as THREE from 'three';
import { solve } from '../common/ik';

const THIGH = 0.36, SHIN = 0.36, UPPER_ARM = 0.24, FOREARM = 0.23, SPINE = 0.42, ANKLE = 0.07;
const UP = new THREE.Vector3(0, 1, 0);

export interface KidLook { shirt: number; shorts: number; skin: number; hair: number; shoe: number; girl: boolean; scale: number }

/** Figuraning shu kadrdagi holati (scene.ts dagi GSAP qiymatlaridan yig'iladi) */
export interface KidState {
  /** Gavda markazining maydondagi x o'rni */
  x: number;
  /** 0 — bo'sh turibdi, 1 — bor kuchi bilan tortyapti */
  effort: number;
  /** 0..1: g'alaba quvonchi / mag'lubiyat */
  cheer: number;
  sad: number;
  /** Qo'llar turgan arqon nuqtalari */
  gripFront: THREE.Vector3;
  gripBack: THREE.Vector3;
  time: number;
  dt: number;
}

interface Foot { pos: THREE.Vector3; from: number; to: number; t: number }

export class Kid {
  readonly root = new THREE.Group();
  private dir: 1 | -1;
  private z: number;
  private phase: number;
  private torso = new THREE.Group();
  private pelvis: THREE.Mesh;
  private head = new THREE.Group();
  private eyes: THREE.Mesh[] = [];
  private mouth: THREE.Mesh;
  private tail?: THREE.Group;
  private limbs: Record<'thigh' | 'shin' | 'arm' | 'fore', THREE.Group[]>;
  private hands: THREE.Mesh[] = [];
  private shoes: THREE.Group[] = [];
  private feet: [Foot, Foot];
  private hip = new THREE.Vector3();
  private chest = new THREE.Vector3();
  private a = new THREE.Vector3();
  private b = new THREE.Vector3();
  private mid = new THREE.Vector3();
  private end = new THREE.Vector3();
  private pole = new THREE.Vector3();
  private q = new THREE.Quaternion();
  private m = new THREE.Matrix4();
  private vx = new THREE.Vector3();
  private vy = new THREE.Vector3();
  private vz = new THREE.Vector3();
  /** Qadam tashlaganda chaqiriladi (chang uchun) */
  onStep?: (x: number, z: number) => void;

  /** dir: 1 — o'ngga (markazga) qarab turgan chap jamoa, -1 — o'ng jamoa. z: arqonning qaysi yonida turadi */
  constructor(look: KidLook, dir: 1 | -1, z: number, phase: number) {
    this.dir = dir;
    this.z = z;
    this.phase = phase;
    const mat = (color: number, roughness = 0.85) => new THREE.MeshStandardMaterial({ color, roughness });
    const skin = mat(look.skin, 0.65), shirt = mat(look.shirt, 0.95), shorts = mat(look.shorts, 0.95);
    const hair = mat(look.hair, 0.6), shoe = mat(look.shoe, 0.7), white = mat(0xf7f7f4, 0.6), dark = mat(0x21160f, 0.35), lip = mat(0x8c3b35, 0.7);
    const mesh = (geo: THREE.BufferGeometry, m: THREE.Material, parent: THREE.Object3D, x = 0, y = 0, z = 0) => {
      const o = new THREE.Mesh(geo, m);
      o.position.set(x, y, z);
      o.castShadow = true;
      o.receiveShadow = true;
      parent.add(o);
      return o;
    };
    /** Suyak: markazdan ikki tomonga; uchlari yumaloq, bo'g'imda choksiz qo'shiladi */
    const bone = (len: number, r0: number, r1: number, m: THREE.Material) => {
      const g = new THREE.Group();
      const pts = [];
      for (let i = 0; i <= 5; i++) { const t = (i / 5) * Math.PI / 2; pts.push(new THREE.Vector2(Math.max(0.001, Math.sin(t) * r1), -len / 2 - Math.cos(t) * r1)); }
      pts.push(new THREE.Vector2((r0 + r1) / 2 * 1.06, 0.02));
      for (let i = 5; i >= 0; i--) { const t = (i / 5) * Math.PI / 2; pts.push(new THREE.Vector2(Math.max(0.001, Math.sin(t) * r0), len / 2 + Math.cos(t) * r0)); }
      mesh(new THREE.LatheGeometry(pts, 14), m, g);
      this.root.add(g);
      return g;
    };
    /** Kiyim: suyakning yuqori qismini yopadi */
    const cloth = (g: THREE.Group, len: number, r0: number, r1: number, y: number, m: THREE.Material) =>
      mesh(new THREE.CylinderGeometry(r0, r1, len, 14), m, g, 0, y);

    this.limbs = {
      thigh: [0, 1].map(() => { const g = bone(THIGH, 0.074, 0.056, skin); cloth(g, 0.25, 0.088, 0.084, 0.07, shorts); return g; }),
      shin: [0, 1].map(() => { const g = bone(SHIN, 0.055, 0.036, skin); cloth(g, 0.1, 0.044, 0.042, -0.13, white); return g; }),
      arm: [0, 1].map(() => { const g = bone(UPPER_ARM, 0.046, 0.036, skin); cloth(g, 0.15, 0.058, 0.06, 0.05, shirt); mesh(new THREE.SphereGeometry(0.0585, 14, 10), shirt, g, 0, UPPER_ARM / 2); return g; }),
      fore: [0, 1].map(() => bone(FOREARM, 0.036, 0.027, skin)),
    };

    // Gavda: ko'krak kengroq, bel torroq; oldi-orqasi yassi
    this.root.add(this.torso);
    const profile = [[0.001, -0.05], [0.124, -0.045], [0.122, 0], [0.122, 0.08], [0.128, 0.2], [0.142, 0.31], [0.135, 0.38], [0.095, 0.43], [0.045, 0.455], [0.001, 0.46]];
    const body = mesh(new THREE.LatheGeometry(profile.map(p => new THREE.Vector2(p[0], p[1])), 20), shirt, this.torso);
    body.scale.set(0.74, 1, 1.12);
    mesh(new THREE.CylinderGeometry(0.038, 0.043, 0.1, 12), skin, this.torso, 0, 0.475);
    this.pelvis = mesh(new THREE.SphereGeometry(0.125, 18, 12), shorts, this.root);
    this.pelvis.scale.set(0.85, 0.75, 1.05);

    // Bosh: +x — yuz tomoni
    this.root.add(this.head);
    mesh(new THREE.SphereGeometry(0.115, 24, 18), skin, this.head, 0, 0.1).scale.set(0.98, 1.12, 0.92);
    mesh(new THREE.SphereGeometry(0.07, 16, 12), skin, this.head, 0.014, 0.035).scale.set(1, 0.8, 1);
    mesh(new THREE.SphereGeometry(0.017, 10, 8), skin, this.head, 0.115, 0.085);
    for (const s of [-1, 1]) {
      mesh(new THREE.SphereGeometry(0.024, 10, 8), skin, this.head, -0.005, 0.09, s * 0.107).scale.set(0.8, 1.15, 0.5);
      const eye = mesh(new THREE.SphereGeometry(0.02, 12, 10), white, this.head, 0.098, 0.118, s * 0.042);
      eye.scale.set(0.5, 0.85, 1);
      mesh(new THREE.SphereGeometry(0.0115, 10, 8), dark, eye, 0.012, 0, 0);
      this.eyes.push(eye);
      mesh(new THREE.CapsuleGeometry(0.0045, 0.028, 3, 6), hair, this.head, 0.108, 0.15, s * 0.042).rotation.x = Math.PI / 2 + s * 0.15;
    }
    this.mouth = mesh(new THREE.SphereGeometry(0.02, 12, 8), lip, this.head, 0.101, 0.045);
    this.mouth.scale.set(0.4, 0.3, 1.1);
    // Soch: orqa va tepa qismi, peshona ochiq
    const cap = mesh(new THREE.SphereGeometry(0.123, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.52), hair, this.head, -0.012, 0.112);
    cap.scale.set(1, 1.14, 0.97);
    cap.rotation.z = 0.36;
    if (look.girl) {
      this.tail = new THREE.Group();
      this.tail.position.set(-0.115, 0.15, 0);
      mesh(new THREE.SphereGeometry(0.03, 10, 8), shirt, this.tail);
      mesh(new THREE.CapsuleGeometry(0.036, 0.17, 4, 10), hair, this.tail, -0.015, -0.12);
      this.head.add(this.tail);
    } else {
      // Kalta soch: tepada yumaloq tutamlar
      for (let i = 0; i < 16; i++) {
        const a = i * 2.4, r = 0.085 * Math.sqrt((i + 0.5) / 16);
        mesh(new THREE.SphereGeometry(0.032, 10, 8), hair, this.head, -0.012 + Math.cos(a) * r, 0.112 + Math.sqrt(0.0135 - r * r) * 1.13, Math.sin(a) * r * 0.95).scale.set(1.15, 0.6, 1);
      }
    }

    for (let i = 0; i < 2; i++) {
      const hand = mesh(new THREE.SphereGeometry(0.04, 12, 10), skin, this.root);
      hand.scale.set(0.95, 1.1, 1.05);
      this.hands.push(hand);
      const s = new THREE.Group();
      mesh(new THREE.CapsuleGeometry(0.046, 0.12, 5, 12), shoe, s, 0.045, 0.002).rotation.z = Math.PI / 2;
      const sole = mesh(new THREE.CapsuleGeometry(0.044, 0.122, 5, 12), white, s, 0.045, -0.014);
      sole.rotation.z = Math.PI / 2;
      this.shoes.push(s);
      this.root.add(s);
    }
    this.root.scale.setScalar(look.scale);
    const foot = (): Foot => ({ pos: new THREE.Vector3(0, ANKLE, 0), from: 0, to: 0, t: 1 });
    this.feet = [foot(), foot()];
  }

  /** Oyoqlarni darhol joyiga qo'yadi (o'yin boshida) */
  plant(x: number) {
    const k = 1 / this.root.scale.x;
    this.feet.forEach((f, i) => { f.t = 1; f.pos.set(x * k + this.footOffset(i, 0.4), ANKLE, this.footZ(i)); });
  }

  private footOffset(i: number, effort: number) { return this.dir * (i === 0 ? 0.2 + effort * 0.13 : -0.12 + effort * 0.1); }
  private footZ(i: number) { return this.z / this.root.scale.x + (i === 0 ? -1 : 1) * 0.1; }

  private place(o: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3) {
    // Suyakning «yuqori» uchi a nuqtada
    o.position.copy(a).add(b).multiplyScalar(0.5);
    o.quaternion.copy(this.q.setFromUnitVectors(UP, this.vy.copy(a).sub(b).normalize()));
  }

  update(s: KidState) {
    const { dir } = this;
    const k = 1 / this.root.scale.x; // hisob figuraning o'z o'lchamida
    const x = s.x * k, z = this.z * k;
    const calm = 1 - Math.max(s.cheer, s.sad);
    const e = s.effort * calm;
    const breath = Math.sin(s.time * (2 + e * 3) + this.phase);
    const hop = s.cheer * Math.abs(Math.sin(s.time * 6.2 + this.phase)) * 0.13;

    // Orqaga og'ish: kuch oshgani sari ko'proq; mag'lub oldinga engashadi
    const lean = (0.2 + e * 0.52 + breath * 0.022) * calm - s.sad * 0.38 - s.cheer * 0.03;
    this.hip.set(x - dir * (0.05 + e * 0.06) * calm, 0.715 + s.cheer * 0.06 - e * 0.13 - s.sad * 0.06 + breath * 0.006 + hop, z + Math.sin(s.time * 1.7 + this.phase) * 0.008);
    this.chest.set(-dir * Math.sin(lean), Math.cos(lean), 0).multiplyScalar(SPINE).add(this.hip);

    // Gavda: yelkalar arqonga qarab biroz buriladi
    const yaw = (dir > 0 ? 0 : Math.PI) - Math.sign(this.z) * dir * 0.3 * calm;
    this.vy.copy(this.chest).sub(this.hip).normalize();
    this.vx.set(Math.cos(yaw), 0, -Math.sin(yaw));
    this.vx.addScaledVector(this.vy, -this.vx.dot(this.vy)).normalize();
    this.vz.crossVectors(this.vx, this.vy);
    this.torso.position.copy(this.hip);
    this.torso.quaternion.setFromRotationMatrix(this.m.makeBasis(this.vx, this.vy, this.vz));
    this.pelvis.position.copy(this.hip);
    const side = this.b.copy(this.vz).clone();

    // Bosh: gavda og'sa ham raqibga qaraydi
    this.head.position.copy(this.hip).addScaledVector(this.vy, 0.5);
    this.head.rotation.set(Math.sin(s.time * 1.3 + this.phase) * 0.04, dir > 0 ? 0 : Math.PI, lean * 0.45 - s.sad * 0.55 + s.cheer * 0.18, 'YXZ');
    const blink = Math.sin(s.time * 0.9 + this.phase * 3) > 0.985 ? 0.1 : 1;
    this.eyes.forEach(o => { o.scale.y = 0.85 * blink * (1 - e * 0.45); });
    this.mouth.scale.set(0.4, 0.25 + e * 0.35 + s.cheer * 0.6, 1.1 + s.cheer * 0.35 - s.sad * 0.4);
    if (this.tail) this.tail.rotation.z = -lean * 0.8 - 0.25 + Math.sin(s.time * 3 + this.phase) * 0.06 - hop * 3;

    // Oyoqlar: yerda turadi, tana uzoqlashsa — navbat bilan qadam
    for (let i = 0; i < 2; i++) {
      const f = this.feet[i], other = this.feet[1 - i];
      const ideal = x + (calm > 0.5 ? this.footOffset(i, e) : dir * (i === 0 ? 0.05 : -0.05));
      const off = ideal - f.pos.x;
      if (f.t >= 1 && other.t >= 0.75 && Math.abs(off) > 0.13) {
        f.t = 0; f.from = f.pos.x; f.to = ideal + Math.sign(off) * 0.07;
      }
      if (f.t < 1) {
        f.t = Math.min(1, f.t + s.dt / 0.2);
        const u = f.t * f.t * (3 - 2 * f.t);
        f.pos.x = f.from + (f.to - f.from) * u;
        f.pos.y = ANKLE + Math.sin(f.t * Math.PI) * 0.08;
        if (f.t >= 1) this.onStep?.(f.pos.x / k, this.footZ(i) / k);
      } else if (Math.abs(off) > 0.42) {
        f.pos.x = ideal - Math.sign(off) * 0.42; // oyoq yerda sirpanadi
      }
      f.pos.z = this.footZ(i);

      this.a.copy(this.hip).addScaledVector(side, (i === 0 ? -1 : 1) * 0.07 * dir);
      this.a.y -= 0.03;
      this.end.copy(f.pos);
      this.end.y += hop;
      this.pole.set(dir, 0.25, (i === 0 ? -1 : 1) * 0.12);
      this.vx.copy(this.end);
      solve(this.a, this.vx, THIGH, SHIN, this.pole, this.mid, this.end);
      this.place(this.limbs.thigh[i], this.a, this.mid);
      this.place(this.limbs.shin[i], this.mid, this.end);
      this.shoes[i].position.copy(this.end);
      this.shoes[i].position.y -= 0.01;
      // Tortayotganda tovonga tayanadi: oyoq uchi biroz ko'tariladi
      this.shoes[i].rotation.set(0, (dir > 0 ? 0 : Math.PI) + (i === 0 ? 0.2 : -0.2), i === 0 ? e * 0.24 : 0, 'YXZ');
    }

    // Qo'llar: arqonda; g'alabada yuqorida silkinadi, mag'lubda osilib turadi
    for (let i = 0; i < 2; i++) {
      const sx = (i === 0 ? -1 : 1) * dir;
      this.a.copy(this.hip).addScaledVector(this.chest.clone().sub(this.hip).normalize(), 0.385).addScaledVector(side, sx * 0.152);
      const grip = i === 0 ? s.gripFront : s.gripBack;
      this.vx.copy(grip).multiplyScalar(k);
      if (calm < 1) {
        const wave = Math.sin(s.time * 9 + this.phase + i) * 0.07;
        this.vz.set(
          this.a.x + (s.cheer * (0.04 + wave) + s.sad * 0.1) * dir,
          this.a.y + s.cheer * 0.42 - s.sad * 0.42,
          this.a.z + side.z * sx * (s.cheer * 0.14 + s.sad * 0.02),
        );
        this.vx.lerp(this.vz, 1 - calm);
      }
      this.pole.set(-dir * 0.35, -1 + s.cheer * 0.9, side.z * sx * 0.65);
      solve(this.a, this.vx, UPPER_ARM, FOREARM, this.pole, this.mid, this.end);
      this.place(this.limbs.arm[i], this.a, this.mid);
      this.place(this.limbs.fore[i], this.mid, this.end);
      this.hands[i].position.copy(this.end);
    }
  }
}
