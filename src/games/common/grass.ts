import * as THREE from 'three';

/** Bir tutam o't: turli tomonga egilgan ingichka barglar */
function tuft() {
  const pos: number[] = [], col: number[] = [];
  for (let k = 0; k < 5; k++) {
    const a = k * 2.4, h = 0.075 + ((k * 7) % 5) * 0.012, lean = 0.018 + (k % 3) * 0.014, w = 0.0055;
    const dx = Math.cos(a), dz = Math.sin(a), ox = dx * 0.012, oz = dz * 0.012;
    const at = (t: number, s: number) => [ox + dx * lean * t * t - dz * w * s * (1 - t * 0.55), h * t, oz + dz * lean * t * t + dx * w * s * (1 - t * 0.55)];
    const tip = [ox + dx * lean * 1.25, h, oz + dz * lean * 1.25];
    for (const [p, t] of [[at(0, -1), 0], [at(0, 1), 0], [at(0.6, 1), 0.6], [at(0, -1), 0], [at(0.6, 1), 0.6], [at(0.6, -1), 0.6], [at(0.6, -1), 0.6], [at(0.6, 1), 0.6], [tip, 1]] as [number[], number][]) {
      pos.push(...p); const c = 0.42 + 0.58 * t; col.push(c, c, c * 0.92);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  return g;
}

/** Maysa: ildizi qoraroq, uchi yorug' o't tutamlari. `place` har bir tutamning joyi, bo'yi va rangini beradi */
export function grassField(count: number, place: (o: THREE.Object3D, c: THREE.Color) => void) {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.9, side: THREE.DoubleSide, vertexColors: true });
  // Barglar ikkala tomondan ham osmondagidek yoritiladi
  mat.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;'); };
  const mesh = new THREE.InstancedMesh(tuft(), mat, count), o = new THREE.Object3D(), c = new THREE.Color();
  for (let i = 0; i < count; i++) { place(o, c); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix); mesh.setColorAt(i, c); }
  mesh.receiveShadow = true;
  return mesh;
}
