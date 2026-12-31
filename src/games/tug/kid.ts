/**
 * Arqon tortayotgan bola: har kadrda teskari kinematika (IK) bilan hisoblanadigan figura.
 * Qo'llar doim arqonda, oyoqlar yerga tayanadi va gavda siljiganda qadam tashlaydi —
 * shuning uchun harakat oldindan yozilgan pozalarsiz ham tabiiy chiqadi.
 */
import * as THREE from 'three';
import { Body } from '../common/body';
import { solve } from '../common/ik';
import { models } from './models';

const THIGH = 0.36, SHIN = 0.36, UPPER_ARM = 0.24, FOREARM = 0.23, SPINE = 0.42, ANKLE = 0.07;
/** Bilakdan mushtning o'rtasigacha: arqon musht ichidan o'tadi */
const PALM = 0.04;
const UP = new THREE.Vector3(0, 1, 0);
/** +z ga qaragan modelni figuraning +x yo'nalishiga buradi */
const FACE = new THREE.Quaternion().setFromAxisAngle(UP, Math.PI / 2);

export interface KidLook { shirt: number; shorts: number; skin: number; hair: number; shoe: number; hairstyle: 'Short' | 'Side' | 'Pony'; number: number; scale: number }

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
  private body: Body;
  private head = new THREE.Group();
  private lids: THREE.Group[] = [];
  private brows: THREE.Group[] = [];
  private mouth: THREE.Group;
  private laugh: THREE.Group;
  private frown: THREE.Group;
  private tail?: THREE.Group;
  private hands: THREE.Group[] = [];
  private shoes: THREE.Group[] = [];
  private feet: [Foot, Foot];
  private hip = new THREE.Vector3();
  private chest = new THREE.Vector3();
  private a = new THREE.Vector3();
  private b = new THREE.Vector3();
  private mid = new THREE.Vector3();
  private end = new THREE.Vector3();
  private pole = new THREE.Vector3();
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
    const tint = { Skin: look.skin, Shirt: look.shirt, Shorts: look.shorts, Hair: look.hair, Shoe: look.shoe };
    /** Modellar +z ga qaraydi, figura hisobi esa +x ga: gavda, bosh va oyoq kiyimi shu burchakka buriladi */
    const facing = (parent: THREE.Object3D) => {
      const g = new THREE.Group();
      g.rotation.y = Math.PI / 2;
      parent.add(g);
      return g;
    };
    const pair = (name: string) => [0, 1].map(() => { const g = models.get(name, { tint }); this.root.add(g); return g; });

    this.body = new Body(models, 'KidBody', { shoulder: [0.142, 0.378], upper: UPPER_ARM, hip: [0.07, -0.03], thigh: THIGH }, { tint });
    this.root.add(this.body.root);
    this.hands = pair('KidFist');
    facing(this.torso).add(models.get(`KidNo${look.number}`));
    this.root.add(this.torso, this.head);

    const face = facing(this.head);
    face.add(models.get(`KidHead${look.hairstyle}`, { tint }));
    for (const s of [-1, 1]) {
      const eye = models.get('Eye'), brow = models.get('Brow', { tint }), lid = models.get('Lid', { tint });
      eye.position.set(s * 0.0345, 0.111, 0.0765);
      lid.position.copy(eye.position);
      brow.position.set(s * 0.035, 0.14, 0.0945);
      brow.scale.x = s;
      face.add(eye, brow, lid);
      this.lids.push(lid); this.brows.push(brow);
    }
    const lips = (name: string) => { const m = models.get(name); m.position.y = 0.0445; face.add(m); return m; };
    this.mouth = lips('MouthSmile'); this.laugh = lips('MouthLaugh'); this.frown = lips('MouthSad');
    if (look.hairstyle === 'Pony') {
      this.tail = models.get('KidTail', { tint });
      this.tail.position.set(0, 0.166, -0.121);
      face.add(this.tail);
    }
    for (let i = 0; i < 2; i++) {
      const s = new THREE.Group();
      facing(s).add(models.get('KidShoe', { tint }));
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
    // Yaxlit gavda +z ga qaraydi; tos ko'krakdan kamroq egiladi — belda tabiiy bukilish chiqadi
    this.body.chest.position.copy(this.hip);
    this.body.chest.quaternion.copy(this.torso.quaternion).multiply(FACE);
    this.body.pelvis.position.copy(this.hip);
    this.body.pelvis.quaternion.setFromAxisAngle(UP, dir > 0 ? 0 : Math.PI).multiply(FACE).slerp(this.body.chest.quaternion, 0.35);
    const side = this.b.copy(this.vz).clone();

    // Bosh: gavda og'sa ham raqibga qaraydi
    this.head.position.copy(this.hip).addScaledVector(this.vy, 0.474);
    // Yuz biroz tomoshabin tomonga burilgan: ifodasi ko'rinadi
    const turn = 0.34 + s.cheer * 0.5;
    this.head.rotation.set(Math.sin(s.time * 1.3 + this.phase) * 0.04, dir > 0 ? -turn : Math.PI + turn, lean * 0.45 - s.sad * 0.55 + s.cheer * 0.18, 'YXZ');
    const blink = Math.sin(s.time * 0.9 + this.phase * 3) > 0.985 ? 0.1 : 1;
    this.lids.forEach(o => { o.visible = blink < 1; });
    // Qoshlar: zo'riqqanda chimiriladi, xafa bo'lganda ichki uchi ko'tariladi
    this.brows.forEach((o, i) => { o.position.y = 0.14 - e * 0.004 + s.cheer * 0.004; o.rotation.z = (i ? 1 : -1) * (e * 0.3 - s.sad * 0.35); });
    // Og'iz: zo'riqqanda qisiladi, quvonganda ochilib kuladi
    this.laugh.visible = s.cheer > 0.3;
    this.frown.visible = !this.laugh.visible && (s.sad > 0.3 || e > 0.7);
    this.mouth.visible = !this.laugh.visible && !this.frown.visible;
    this.laugh.scale.y = 0.85 + Math.sin(s.time * 7 + this.phase) * 0.12;
    if (this.tail) this.tail.rotation.x = lean * 0.8 - 0.05 + Math.sin(s.time * 3 + this.phase) * 0.06 + hop * 3;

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
      this.body.leg(dir > 0 ? 1 - i : i, this.a, this.mid, this.end);
      this.shoes[i].position.copy(this.end);
      this.shoes[i].position.y -= 0.01;
      // Tortayotganda tovonga tayanadi: oyoq uchi biroz ko'tariladi
      this.shoes[i].rotation.set(0, (dir > 0 ? 0 : Math.PI) + (i === 0 ? 0.2 : -0.2), i === 0 ? e * 0.24 : 0, 'YXZ');
    }

    // Qo'llar: arqonda; g'alabada yuqorida silkinadi, mag'lubda osilib turadi
    for (let i = 0; i < 2; i++) {
      const sx = (i === 0 ? -1 : 1) * dir;
      this.a.copy(this.hip).addScaledVector(this.chest.clone().sub(this.hip).normalize(), 0.378).addScaledVector(side, sx * 0.142);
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
      solve(this.a, this.vx, UPPER_ARM, FOREARM + PALM, this.pole, this.mid, this.end);
      this.body.arm(dir > 0 ? 1 - i : i, this.a, this.mid, this.end);
      this.vy.copy(this.mid).sub(this.end).normalize();
      // Musht: barmoqlar arqonni (x o'qi) o'rab turadi, bilak tirsak tomonda
      this.hands[i].position.copy(this.end);
      this.vx.set(1, 0, 0);
      this.vy.addScaledVector(this.vx, -this.vy.x).normalize();
      this.vz.crossVectors(this.vx, this.vy);
      this.hands[i].quaternion.setFromRotationMatrix(this.m.makeBasis(this.vx, this.vy, this.vz));
    }
  }
}
