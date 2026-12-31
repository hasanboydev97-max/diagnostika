/** Bog' anjomlari: yashik, leyka, soyabon, begona o't, qurt va xonqizi (modellari Blenderda yasalgan) */
import * as THREE from 'three';
import { models } from './models';

export const SOIL_Y = 0.33;
export const CRATE_W = 1.04;
const CRATE_D = 0.78;

export function makeCrate() {
  const g = models.get('Crate');
  // Kesakli tuproq yuzasi, o'rtasi biroz do'ng
  const geo = new THREE.PlaneGeometry(CRATE_W - 0.03, CRATE_D - 0.03, 44, 32);
  geo.rotateX(-Math.PI / 2);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    const n = Math.sin(x * 41 + z * 17) * Math.sin(z * 53 - x * 11) * 0.009 + Math.sin(x * 97 + 1) * Math.sin(z * 89) * 0.006;
    p.setY(i, n + 0.045 * Math.exp(-(x * x + z * z) * 14));
  }
  geo.computeVertexNormals();
  const soil = new THREE.MeshStandardMaterial({ color: 0x9a7048, roughness: 0.95 });
  const top = new THREE.Mesh(geo, soil);
  top.position.y = SOIL_Y; top.receiveShadow = true;
  g.add(top);
  const crumbs = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.014), soil, 70);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  for (let i = 0; i < 70; i++) {
    const x = (((i * 0.618) % 1) - 0.5) * (CRATE_W - 0.12), z = (((i * 0.383 + 0.1) % 1) - 0.5) * (CRATE_D - 0.12), s = 0.5 + ((i * 7) % 10) / 9;
    crumbs.setMatrixAt(i, m.compose(new THREE.Vector3(x, SOIL_Y + 0.004 + 0.045 * Math.exp(-(x * x + z * z) * 14), z), q.setFromEuler(e.set(i, i * 2, 0)), new THREE.Vector3(s, s * 0.7, s)));
  }
  crumbs.castShadow = crumbs.receiveShadow = true;
  g.add(crumbs);
  return { root: g, soil };
}

/** Leyka: jo'mrak uchi `nose` guruhida — tomchilar shu yerdan tushadi */
export function makeCan() {
  const root = models.get('Can');
  const nose = new THREE.Object3D(); nose.position.set(0.395, 0.23, 0); root.add(nose);
  return { root, nose };
}

export function makeParasol() {
  const root = models.get('ParasolPole'), canopy = models.get('ParasolCanopy');
  canopy.position.y = 1.68;
  root.add(canopy);
  root.visible = false;
  return { root, canopy };
}

export function makeWeed(seed: number) {
  const g = new THREE.Group(), weed = models.get(seed % 2 ? 'WeedA' : 'WeedB');
  weed.rotation.y = seed * 1.9;
  g.add(weed);
  return g;
}

export function makeCaterpillar() {
  const root = new THREE.Group(), segs: THREE.Object3D[] = [];
  for (let i = 0; i < 7; i++) {
    const s = models.get(i === 0 ? 'WormHead' : i % 2 ? 'WormA' : 'WormB');
    s.position.set(-i * 0.042, 0.033, 0);
    if (i) s.scale.setScalar(1 - i * 0.035);
    root.add(s); segs.push(s);
  }
  return { root, segs };
}

export function makeLadybug() {
  const root = models.get('BugBody'), wings = [models.get('BugWingA'), models.get('BugWingB')];
  root.add(...wings);
  return { root, wings };
}

export function makeButterfly(color: number) {
  const root = models.get('FlyBody'), wings: THREE.Group[] = [];
  for (const k of [-1, 1]) {
    // Qanot +x tomonga yasalgan; ikkinchisi — ko'zgudagi aksi
    const w = models.get('FlyWing', { tint: { Wing: color } });
    w.scale.x = k; root.add(w); wings.push(w);
  }
  return { root, wings };
}
