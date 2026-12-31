/**
 * Darvozabon: yaxlit egiladigan gavda (bo'g'imlari: son markazi, gavda, elka–tirsak, son–tizza) va GSAP harakatlari.
 * Tayyor turish: tizzalar bukilgan, gavda oldinga egilgan, qo'llar ochiq. Sakrash: cho'kish → itarilish →
 * gavda og'irlik markazi (son) atrofida yotiq holatga keladi, qo'llar to'p tomonga cho'ziladi → yonbosh qo'nish.
 */
import * as THREE from 'three';
import gsap from 'gsap';
import { Body } from '../common/body';
import { models } from './models';

const HIP_READY = 0.925;
/** Bo'g'imlar va suyak uzunligi: modeldagidek (scripts/blender/people.py, keeper) */
const SHOULDER: [number, number] = [0.225, 0.545], HIP: [number, number] = [0.1, -0.1];
const UPPER = 0.33, FORE = 0.32, THIGH = 0.46, SHIN = 0.41;

const X = new THREE.Vector3(1, 0, 0);

interface Limb { upper: THREE.Group; lower: THREE.Group }

export class Keeper {
  readonly root = new THREE.Group();
  private hips = new THREE.Group();
  private torso = new THREE.Group();
  private arms: [Limb, Limb];
  private legs: [Limb, Limb];
  private idle?: gsap.core.Timeline;

  private body = new Body(models, 'KeeperBody', { shoulder: SHOULDER, upper: UPPER, hip: HIP, thigh: THIGH });
  private gloves = [models.get('KeeperGloveA'), models.get('KeeperGloveB')];
  private boots = [models.get('KeeperBoot'), models.get('KeeperBoot')];
  private a = new THREE.Vector3(); private b = new THREE.Vector3(); private c = new THREE.Vector3(); private q = new THREE.Quaternion();
  private foot = new THREE.Quaternion();

  constructor() {
    this.root.add(this.hips, this.body.root, ...this.gloves, ...this.boots);
    this.hips.add(this.torso);
    const head = models.get('KeeperHead');
    head.position.set(0, 0.665, -0.008);
    head.rotation.x = -0.26; // gavda egilganda ham zarbachiga qaraydi
    this.torso.add(head);
    /** Bo'g'im: burilish markazlari; ko'rinadigan gavda update() da shularga ergashadi */
    const joint = (parent: THREE.Object3D, x: number, y: number) => { const g = new THREE.Group(); g.position.set(x, y, 0); parent.add(g); return g; };
    const limb = (parent: THREE.Object3D, x: number, y: number, len: number): Limb => { const upper = joint(parent, x, y); return { upper, lower: joint(upper, 0, -len) }; };
    this.arms = [limb(this.torso, -SHOULDER[0], SHOULDER[1], UPPER), limb(this.torso, SHOULDER[0], SHOULDER[1], UPPER)];
    this.legs = [limb(this.hips, -HIP[0], HIP[1], THIGH), limb(this.hips, HIP[0], HIP[1], THIGH)];
    this.ready(true);
  }

  /** Har kadrda: bo'g'imlar holatini yaxlit gavdaga ko'chiradi */
  update() {
    const { body, a, b, c, q } = this;
    this.hips.updateMatrix(); this.torso.updateMatrix();
    body.pelvis.position.copy(this.hips.position); body.pelvis.quaternion.copy(this.hips.quaternion);
    body.chest.position.copy(this.hips.position).add(a.copy(this.torso.position).applyQuaternion(this.hips.quaternion));
    body.chest.quaternion.copy(this.hips.quaternion).multiply(this.torso.quaternion);
    const chain = (l: Limb, base: THREE.Bone, low: number) => {
      a.copy(l.upper.position).applyQuaternion(base.quaternion).add(base.position);
      q.copy(base.quaternion).multiply(l.upper.quaternion);
      b.copy(l.lower.position).applyQuaternion(q).add(a);
      q.multiply(l.lower.quaternion);
      c.set(0, -low, 0).applyQuaternion(q).add(b);
    };
    this.arms.forEach((l, i) => { chain(l, body.chest, FORE); body.arm(i, a, b, c); this.gloves[i].position.copy(c); this.gloves[i].quaternion.copy(q); });
    this.legs.forEach((l, i) => { chain(l, body.pelvis, SHIN); body.leg(i, a, b, c); this.boots[i].position.copy(c); 
      // Tik turganda tovon yerga tekis bosiladi, sakrashda oyoq uchi cho'ziladi
      const flat = Math.max(0, 1 - Math.abs(this.hips.rotation.z));
      this.boots[i].quaternion.copy(q).multiply(this.foot.setFromAxisAngle(X, -(l.upper.rotation.x + l.lower.rotation.x) * flat));
    });
  }

  /** Tayyor turish pozasi (darhol yoki silliq) */
  ready(instant = false, tl?: gsap.core.Timeline, at = 0, dur = 0.25) {
    const set = (target: object, vars: gsap.TweenVars) => (instant ? gsap.set(target, vars) : tl ? tl.to(target, { ...vars, duration: dur, ease: 'power2.out' }, at) : gsap.to(target, { ...vars, duration: dur }));
    set(this.hips.position, { x: 0, y: HIP_READY, z: 0 });
    set(this.hips.rotation, { x: 0, y: 0, z: 0 });
    set(this.torso.rotation, { x: 0.32, z: 0 });
    this.arms.forEach((a, i) => {
      const sx = i === 0 ? -1 : 1;
      set(a.upper.rotation, { x: -0.55, z: sx * 0.95 });
      set(a.lower.rotation, { x: -1.0, z: 0 });
    });
    this.legs.forEach((l, i) => {
      const sx = i === 0 ? -1 : 1;
      set(l.upper.rotation, { x: -0.62, z: sx * 0.16 });
      set(l.lower.rotation, { x: 1.05, z: 0 });
    });
  }

  /** Kutish: yon tomonga qadam tashlab chayqalish va yengil sakrashlar */
  startIdle() {
    this.idle?.kill();
    this.idle = gsap.timeline({ repeat: -1, yoyo: true, defaults: { ease: 'sine.inOut' } })
      .to(this.root.position, { x: 0.32, duration: 1.0 }, 0)
      .to(this.hips.position, { y: HIP_READY - 0.05, duration: 0.25, yoyo: true, repeat: 3 }, 0);
  }

  stopIdle() { this.idle?.pause(); }

  /**
   * Sakrash: target — burchak markazi (m), sp — tezlik ko'paytmasi (harakatni kamaytirishda kichik).
   * Timeline'ga `at` dan boshlab qo'shiladi.
   */
  dive(tl: gsap.core.Timeline, target: { x: number; y: number } | null, sp: number, at: number) {
    const [L, R] = this.arms;
    const [LL, RL] = this.legs;
    if (!target) {
      // Vaqt tugadi: joyida sakrab qo'llarini ko'taradi
      tl.to(this.hips.position, { y: 1.12, duration: 0.25 * sp, ease: 'power2.out', yoyo: true, repeat: 1 }, at)
        .to([L.upper.rotation, R.upper.rotation], { z: (i: number) => (i === 0 ? -2.7 : 2.7), x: 0, duration: 0.25 * sp }, at)
        .to([L.lower.rotation, R.lower.rotation], { x: 0, duration: 0.25 * sp }, at);
      return;
    }
    const dir = target.x < 0 ? -1 : 1;
    const high = target.y > 1.2;
    const load = 0.1 * sp, fly = 0.38 * sp, land = 0.3 * sp;

    // 1) Cho'kish: tizzalar ko'proq bukiladi, og'irlik itariladigan oyoqqa
    tl.to(this.hips.position, { y: HIP_READY - 0.14, x: -dir * 0.05, duration: load, ease: 'power1.in' }, at)
      .to([LL.lower.rotation, RL.lower.rotation], { x: 1.35, duration: load }, at)
      .to([LL.upper.rotation, RL.upper.rotation], { x: -0.85, duration: load }, at);

    // 2) Uchish: son markazi to'p tomonga va yuqoriga, gavda yotiq holatga aylanadi
    const t1 = at + load;
    tl.to(this.root.position, { x: target.x * 0.62, duration: fly, ease: 'power2.out' }, t1)
      .to(this.hips.position, { y: high ? 1.5 : 0.78, x: dir * 0.15, duration: fly, ease: 'power2.out' }, t1)
      .to(this.hips.rotation, { z: -dir * (high ? 1.2 : 1.42), duration: fly, ease: 'power2.out' }, t1)
      .to(this.torso.rotation, { x: 0.05, duration: fly }, t1)
      // Qo'llar boshdan yuqoriga, to'p tomonga to'g'ri cho'ziladi
      .to(L.upper.rotation, { z: -Math.PI + (dir > 0 ? 0.12 : 0.32), x: 0, duration: fly * 0.8, ease: 'power3.out' }, t1)
      .to(R.upper.rotation, { z: Math.PI - (dir > 0 ? 0.32 : 0.12), x: 0, duration: fly * 0.8, ease: 'power3.out' }, t1)
      .to([L.lower.rotation, R.lower.rotation], { x: 0, duration: fly * 0.7 }, t1)
      // Oyoqlar to'g'rilanib orqadan ergashadi, itaruvchi oyoq biroz ochiladi
      .to([LL.upper.rotation, RL.upper.rotation], { x: 0.05, z: (i: number) => ((i === 0 ? -1 : 1) === dir ? dir * 0.1 : -dir * 0.32), duration: fly }, t1)
      .to([LL.lower.rotation, RL.lower.rotation], { x: (i: number) => ((i === 0 ? -1 : 1) === dir ? 0.15 : 0.55), duration: fly }, t1);

    // 3) Qo'nish: yonbosh bilan yerga tushadi
    const t2 = t1 + fly + 0.06 * sp;
    tl.to(this.hips.position, { y: 0.26, duration: land, ease: 'power2.in' }, t2)
      .to(this.hips.rotation, { z: -dir * 1.52, duration: land, ease: 'power2.in' }, t2)
      .to([LL.lower.rotation, RL.lower.rotation], { x: 0.6, duration: land }, t2);
  }

  /** GSAP to'xtatishi kerak bo'lgan barcha nishonlar */
  targets(): object[] {
    return [
      this.root.position, this.hips.position, this.hips.rotation, this.torso.rotation,
      ...this.arms.flatMap(a => [a.upper.rotation, a.lower.rotation]),
      ...this.legs.flatMap(l => [l.upper.rotation, l.lower.rotation]),
    ];
  }

  reset() {
    gsap.killTweensOf(this.targets());
    this.root.position.set(0, 0, 0.35);
    this.ready(true);
  }

  dispose() {
    this.idle?.kill();
    this.body.dispose();
    gsap.killTweensOf(this.targets());
  }
}
