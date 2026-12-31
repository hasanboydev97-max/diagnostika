/**
 * Xaridor: bo'g'imli figura (yurish, qo'l uzatish, xursand yoki o'ychan yuz). Yuzi +z tomonga — sotuvchiga qaraydi.
 */
import * as THREE from 'three';
import { Body } from '../common/body';
import { solve } from '../common/ik';
import { people } from './models';
import { printMaterials } from './prints';

type Kind = 'Man' | 'Woman' | 'Boy' | 'Girl' | 'Grandma' | 'Grandpa';
/** shoulder — yelka bo'g'imi markazdan qancha uzoqda (modeldagidek: people.py dagi SHOULDER) */
export interface CustomerLook { kind: Kind; scale: number; shoulder: number }
export const LOOKS: CustomerLook[] = [
  { kind: 'Girl', scale: 0.9, shoulder: 0.136 },
  { kind: 'Grandpa', scale: 0.98, shoulder: 0.165 },
  { kind: 'Woman', scale: 0.98, shoulder: 0.142 },
  { kind: 'Boy', scale: 0.9, shoulder: 0.142 },
  { kind: 'Grandma', scale: 0.96, shoulder: 0.156 },
  { kind: 'Man', scale: 1.02, shoulder: 0.17 },
];

const UPPER = 0.27, FORE = 0.25, HIP = 0.88, THIGH = 0.42, SHIN = 0.4, SHOULDER = 1.325, ANKLE = 0.064;
/** Bilakdan kaftning o'rtasigacha */
const PALM = 0.045;

export class Customer {
  readonly root = new THREE.Group();
  /** GSAP boshqaradigan holat: reach — o'ng qo'l nishonga uzatilgan (0..1), mood — -1..1, walk — yurish kuchi */
  readonly state = { x: 0, turn: 0, reach: 0, mood: 0.35, walk: 0, nod: 0 };
  /** O'ng qo'l nishoni (dunyo koordinatasida) */
  readonly target = new THREE.Vector3();
  readonly hand = new THREE.Vector3();
  private body = new THREE.Group();
  private head = new THREE.Group();
  private brows: THREE.Group[] = [];
  private lids: THREE.Group[] = [];
  private smile: THREE.Group; private laugh: THREE.Group; private sad: THREE.Group;
  private figure: Body;
  private hands: THREE.Group[] = [];
  private legs: { thigh: THREE.Group; shin: THREE.Group; shoe: THREE.Group }[] = [];
  /** Yelka bo'g'imi markazdan qancha uzoqda */
  private wide: number;
  private stride = 0;
  private a = new THREE.Vector3(); private b = new THREE.Vector3(); private mid = new THREE.Vector3(); private end = new THREE.Vector3();
  private pole = new THREE.Vector3(); private dir = new THREE.Vector3(); private inv = new THREE.Matrix4();
  private front = new THREE.Vector3(0, 0.35, 1); private vx = new THREE.Vector3(); private vz = new THREE.Vector3(); private m = new THREE.Matrix4();

  constructor(look: CustomerLook) {
    const { kind } = look, materials = printMaterials();
    const part = (name: string, parent: THREE.Object3D = this.body) => { const g = people.get(kind + name, { materials }); parent.add(g); return g; };
    const lady = kind === 'Woman' || kind === 'Grandma', child = kind === 'Boy' || kind === 'Girl';
    this.root.add(this.body);
    this.figure = new Body(people, `${kind}Torso`, { shoulder: [look.shoulder, SHOULDER], upper: UPPER }, { materials });
    this.body.add(this.figure.root);
    this.wide = look.shoulder;

    this.body.add(this.head);
    this.head.position.set(0, child ? 1.445 : 1.455, -0.004);
    this.head.scale.setScalar(1.07);
    if (child) this.head.scale.setScalar(1.2);
    part('Head', this.head);
    for (const s of [-1, 1]) {
      const eye = people.get(lady || kind === 'Girl' ? 'EyeLady' : 'EyeMan'), brow = people.get(kind.startsWith('Grand') ? 'BrowGrey' : 'BrowDark'), lid = part('Lid', this.head);
      eye.position.set(s * 0.0345, 0.111, 0.0765);
      lid.position.copy(eye.position);
      brow.position.set(s * 0.035, 0.14, kind === 'Man' || kind === 'Grandpa' ? 0.0985 : 0.0945);
      brow.scale.x = s;
      this.head.add(eye, brow);
      this.lids.push(lid); this.brows.push(brow);
    }
    // Lablar: tabassum, ochiq kulgi va xafa holat — kayfiyatga qarab bittasi ko'rinadi
    const who = lady || kind === 'Girl' ? 'Lady' : 'Man';
    const lips = (name: string) => { const m = people.get(name + who); m.position.y = 0.0445; this.head.add(m); return m; };
    this.smile = lips('Smile'); this.laugh = lips('Laugh'); this.sad = lips('Sad');

    for (let i = 0; i < 2; i++) {
      this.hands.push(part(i ? 'HandB' : 'HandA'));
      this.legs.push({ thigh: part('Thigh'), shin: part('Shin'), shoe: part('Shoe') });
    }
    this.root.scale.setScalar(look.scale);
    this.root.visible = false;
  }

  /** Suyakning yuqori uchi a nuqtada, old tomoni imkon qadar oldinga qaraydi */
  private place(o: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3, len: number) {
    this.dir.copy(a).sub(b).normalize();
    this.vz.copy(this.front).addScaledVector(this.dir, -this.front.dot(this.dir)).normalize();
    this.vx.crossVectors(this.dir, this.vz);
    o.quaternion.setFromRotationMatrix(this.m.makeBasis(this.vx, this.dir, this.vz));
    o.position.copy(a).addScaledVector(this.dir, -len / 2);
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
    this.lids.forEach(l => { l.visible = blink < 1; });
    this.brows.forEach((b, i) => { b.position.y = 0.14 + s.mood * 0.003; b.rotation.z = (i === 0 ? 1 : -1) * (s.mood < 0 ? s.mood * -0.35 : 0.05); });
    this.laugh.visible = s.mood > 0.72;
    this.sad.visible = s.mood < -0.15;
    this.smile.visible = !this.laugh.visible && !this.sad.visible;
    this.smile.scale.x = 0.9 + Math.max(0, s.mood) * 0.2;

    // Oyoqlar
    for (let i = 0; i < 2; i++) {
      const ph = this.stride + (i ? Math.PI : 0), leg = this.legs[i];
      this.a.set(i ? 0.085 : -0.085, HIP, 0);
      this.b.set(this.a.x, ANKLE + Math.max(0, Math.cos(ph)) * 0.09 * s.walk - bob, Math.sin(ph) * 0.26 * s.walk);
      this.pole.set(0, 0, 1);
      solve(this.a, this.b, THIGH, SHIN, this.pole, this.mid, this.end);
      this.place(leg.thigh, this.a, this.mid, THIGH);
      this.place(leg.shin, this.mid, this.end, SHIN);
      leg.shoe.position.copy(this.end);
      // Orqada qolgan oyoqning tovoni ko'tariladi, oldinga qo'yilganiniki — uchi
      leg.shoe.rotation.x = -Math.sin(ph) * 0.38 * s.walk;
    }

    // Qo'llar: o'ng qo'l (ekranda chapda) nishonga uzatiladi, ikkinchisi yonida
    this.root.updateMatrixWorld();
    for (let i = 0; i < 2; i++) {
      const sx = i ? 1 : -1;
      this.a.set(sx * this.wide, SHOULDER, 0);
      const swing = Math.sin(this.stride + (i ? 0 : Math.PI)) * 0.2 * s.walk;
      this.b.set(sx * (this.wide + 0.035), 0.84 + Math.abs(swing) * 0.15, 0.06 + swing);
      if (i === 0 && s.reach > 0) this.b.lerp(this.dir.copy(this.target).applyMatrix4(this.inv.copy(this.body.matrixWorld).invert()), s.reach);
      this.pole.set(sx * (0.12 + s.reach * 0.4), -0.5, -1);
      solve(this.a, this.b.clone(), UPPER, FORE + PALM, this.pole, this.mid, this.end);
      this.figure.arm(i, this.a, this.mid, this.end);
      this.hands[i].position.copy(this.end);
      this.hands[i].quaternion.copy(this.figure.wrist[i]);
      if (i === 0) this.hand.copy(this.end).applyMatrix4(this.body.matrixWorld);
    }
  }
}
