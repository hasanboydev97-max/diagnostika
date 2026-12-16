/**
 * Darvozabon: bo'g'imli past poligonli figura (son markazi, gavda, elka–tirsak, son–tizza) va GSAP harakatlari.
 * Tayyor turish: tizzalar bukilgan, gavda oldinga egilgan, qo'llar ochiq. Sakrash: cho'kish → itarilish →
 * gavda og'irlik markazi (son) atrofida yotiq holatga keladi, qo'llar to'p tomonga cho'ziladi → yonbosh qo'nish.
 */
import * as THREE from 'three';
import gsap from 'gsap';

const HIP_READY = 0.86;

interface Limb { upper: THREE.Group; lower: THREE.Group }

export class Keeper {
  readonly root = new THREE.Group();
  private hips = new THREE.Group();
  private torso = new THREE.Group();
  private arms: [Limb, Limb];
  private legs: [Limb, Limb];
  private idle?: gsap.core.Timeline;

  constructor(colors: { kit: number; shorts: number; skin: number; hair: number; glove: number; boot: number; sock: number }) {
    const mat = (color: number) => new THREE.MeshLambertMaterial({ color });
    const kit = mat(colors.kit), shorts = mat(colors.shorts), skin = mat(colors.skin);
    const glove = mat(colors.glove), boot = mat(colors.boot), sock = mat(colors.sock), hair = mat(colors.hair);
    const mesh = (geo: THREE.BufferGeometry, m: THREE.Material, parent: THREE.Object3D, x = 0, y = 0, z = 0) => {
      const o = new THREE.Mesh(geo, m);
      o.position.set(x, y, z);
      o.castShadow = true;
      parent.add(o);
      return o;
    };
    /** Bo'g'im: pivot guruhi va undan pastga osilgan kapsula */
    const segment = (parent: THREE.Object3D, x: number, y: number, len: number, r: number, m: THREE.Material) => {
      const g = new THREE.Group();
      g.position.set(x, y, 0);
      mesh(new THREE.CapsuleGeometry(r, len, 4, 10), m, g, 0, -len / 2 - r * 0.5);
      parent.add(g);
      return g;
    };

    this.root.add(this.hips);
    this.hips.add(this.torso);

    // Gavda: yelka tomonga kengayadigan ko'krak, kalta shim
    mesh(new THREE.CylinderGeometry(0.25, 0.19, 0.56, 12), kit, this.torso, 0, 0.3);
    mesh(new THREE.CapsuleGeometry(0.1, 0.4, 4, 10), kit, this.torso, 0, 0.56).rotation.z = Math.PI / 2;
    mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.2, 12), shorts, this.hips, 0, -0.04);
    // Bo'yin, bosh, soch
    mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.08, 8), skin, this.torso, 0, 0.66);
    const head = mesh(new THREE.SphereGeometry(0.12, 18, 14), skin, this.torso, 0, 0.8);
    head.scale.set(0.92, 1.08, 1);
    const cap = mesh(new THREE.SphereGeometry(0.125, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2.1), hair, this.torso, 0, 0.82, -0.01);
    cap.scale.set(0.95, 1.05, 1.02);

    // Qo'llar: yelka → tirsak, katta qo'lqoplar
    const arm = (sx: number): Limb => {
      const upper = segment(this.torso, sx * 0.29, 0.55, 0.22, 0.055, kit);
      const lower = segment(upper, 0, -0.33, 0.2, 0.05, kit);
      mesh(new THREE.BoxGeometry(0.11, 0.15, 0.07), glove, lower, 0, -0.38);
      return { upper, lower };
    };
    // Oyoqlar: son → tizza, getr va butsa
    const leg = (sx: number): Limb => {
      const upper = segment(this.hips, sx * 0.11, -0.1, 0.32, 0.075, shorts);
      const lower = segment(upper, 0, -0.46, 0.3, 0.06, sock);
      mesh(new THREE.BoxGeometry(0.1, 0.07, 0.22), boot, lower, 0, -0.44, 0.05);
      return { upper, lower };
    };
    this.arms = [arm(-1), arm(1)];
    this.legs = [leg(-1), leg(1)];
    this.ready(true);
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
    gsap.killTweensOf(this.targets());
  }
}
