/**
 * Yaxlit gavda: futbolka, yeng, qo'l va oyoqlar bitta to'qima, bo'g'imlarda yumshoq egiladi (skinning).
 * Model qo'llari yon tomonga biroz ochilgan holda yasalgan; har nuqtaning qaysi suyakka ergashishi
 * joylashuviga qarab shu yerda hisoblanadi, suyaklarni esa o'yinning IK hisobi qo'yadi.
 */
import * as THREE from 'three';
import type { Models, Tints } from './models';

/** Modelda qo'llar gavdadan shu burchakka ochilgan (scripts/blender/people.py dagi REST) */
const REST = 0.5;

export interface Build {
  /** Yelka bo'g'imi (o'ng tomoni) va qo'l suyagi uzunligi */
  shoulder: [number, number]; upper: number;
  /** Son bo'g'imi va son suyagi; bo'lmasa, oyoqlar alohida modellar */
  hip?: [number, number]; thigh?: number;
}

const smooth = THREE.MathUtils.smoothstep;
const DOWN = new THREE.Vector3(0, -1, 0);
const PELVIS = 0, CHEST = 1, ARM = 2, FORE = 4, THIGH = 6, SHIN = 8;

export class Body {
  readonly root = new THREE.Group();
  readonly pelvis: THREE.Bone;
  readonly chest: THREE.Bone;
  /** Bilak burilishi: kaft shunga ergashadi */
  readonly wrist = [new THREE.Quaternion(), new THREE.Quaternion()];
  /** −y tomonga osilgan kaft modelini tinch holatdagi qo'l yo'nalishiga moslaydi */
  readonly handRest: THREE.Quaternion[];
  private bones: THREE.Bone[] = [];
  private skeleton: THREE.Skeleton;
  private out: THREE.Vector3[];
  private rest = new THREE.Vector3(); private b = new THREE.Vector3(); private c = new THREE.Vector3(); private q = new THREE.Quaternion();

  constructor(models: Models, name: string, build: Build, opts: { tint?: Tints; materials?: Record<string, THREE.Material> } = {}) {
    const [sx, sy] = build.shoulder, sin = Math.sin(REST), cos = Math.cos(REST);
    this.out = [-1, 1].map(k => new THREE.Vector3(k * sin, -cos, 0));
    this.handRest = this.out.map(o => new THREE.Quaternion().setFromUnitVectors(DOWN, o));
    const bone = (x: number, y: number) => { const b = new THREE.Bone(); b.position.set(x, y, 0); this.bones.push(b); this.root.add(b); return b; };
    this.pelvis = bone(0, 0);
    this.chest = bone(0, 0);
    for (const k of [-1, 1]) bone(k * sx, sy);
    for (const k of [-1, 1]) bone(k * (sx + sin * build.upper), sy - cos * build.upper);
    const [hx, hy] = build.hip ?? [0, 0], thigh = build.thigh ?? 0;
    if (build.hip) for (const y of [hy, hy - thigh]) for (const k of [-1, 1]) bone(k * hx, y);
    this.root.updateMatrixWorld(true);
    this.skeleton = new THREE.Skeleton(this.bones);

    for (const part of models.get(name, opts).children as THREE.Mesh[]) {
      if (!part.geometry.attributes.skinIndex) this.weigh(part.geometry, build);
      const mesh = new THREE.SkinnedMesh(part.geometry, part.material);
      mesh.castShadow = part.castShadow; mesh.receiveShadow = part.receiveShadow;
      mesh.frustumCulled = false;
      this.root.add(mesh);
      mesh.bind(this.skeleton, new THREE.Matrix4());
    }
  }

  private weigh(g: THREE.BufferGeometry, { shoulder: [sx, sy], upper, hip, thigh = 0 }: Build) {
    const p = g.attributes.position, index = new Uint16Array(p.count * 4), weight = new Float32Array(p.count * 4);
    const sin = Math.sin(REST), cos = Math.cos(REST);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), ax = Math.abs(x), side = x < 0 ? 0 : 1, w: [number, number][] = [];
      // Qo'l bo'ylab masofa va qo'ltiq burchagini ikkiga bo'luvchi chegara
      const t = (ax - sx) * sin - (y - sy) * cos, beyond = ax - (sx - 0.014 + Math.max(0, sy - 0.06 - y) * 0.27);
      const arm = smooth(t, -0.055, 0.065) * smooth(beyond, -0.03, 0.03), rest = 1 - arm;
      if (arm > 0) { const f = smooth(t - upper, -0.05, 0.05); w.push([ARM + side, arm * (1 - f)], [FORE + side, arm * f]); }
      const down = hip ? smooth(hip[1] - y, -0.02, 0.1) * rest : 0;
      if (hip && down > 0) {
        const knee = smooth(hip[1] - thigh - y, -0.055, 0.055);
        if (knee > 0) w.push([THIGH + side, down * (1 - knee)], [SHIN + side, down * knee]);
        else { const right = smooth(x, -0.025, 0.025); w.push([THIGH, down * (1 - right)], [THIGH + 1, down * right]); }
      }
      const up = hip ? smooth(y, -0.03, 0.17) : 1;
      w.push([PELVIS, (rest - down) * (1 - up)], [CHEST, (rest - down) * up]);
      w.sort((a, b) => b[1] - a[1]);
      w.length = Math.min(4, w.length);
      const sum = w.reduce((s, e) => s + e[1], 0);
      w.forEach(([b, v], k) => { index[i * 4 + k] = b; weight[i * 4 + k] = v / sum; });
    }
    g.setAttribute('skinIndex', new THREE.BufferAttribute(index, 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(weight, 4));
  }

  /** Qo'l: yelka → tirsak → bilak. Burilish eng qisqa yo'ldan, shuning uchun yeng buralib qolmaydi */
  arm(i: number, shoulder: THREE.Vector3, elbow: THREE.Vector3, wrist: THREE.Vector3) {
    this.chain(ARM + i, FORE + i, this.out[i], this.chest.quaternion, shoulder, elbow, wrist);
    this.wrist[i].copy(this.bones[FORE + i].quaternion).multiply(this.handRest[i]);
  }
  /** Oyoq: son → tizza → to'piq */
  leg(i: number, hip: THREE.Vector3, knee: THREE.Vector3, ankle: THREE.Vector3) {
    this.chain(THIGH + i, SHIN + i, DOWN, this.pelvis.quaternion, hip, knee, ankle);
  }
  private chain(top: number, low: number, rest: THREE.Vector3, base: THREE.Quaternion, a: THREE.Vector3, mid: THREE.Vector3, end: THREE.Vector3) {
    const t = this.bones[top], l = this.bones[low];
    this.rest.copy(rest).applyQuaternion(base);
    this.b.copy(mid).sub(a).normalize();
    this.c.copy(end).sub(mid).normalize();
    t.position.copy(a);
    t.quaternion.copy(this.q.setFromUnitVectors(this.rest, this.b)).multiply(base);
    l.position.copy(mid);
    l.quaternion.copy(this.q.setFromUnitVectors(this.b, this.c)).multiply(t.quaternion);
  }

  dispose() { this.skeleton.dispose(); }
}
