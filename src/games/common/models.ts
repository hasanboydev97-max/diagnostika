/**
 * Blenderda yasalgan modellar (games/models/*.glb) yuklovchisi.
 * Model fayllarida tekstura yo'q: rang va burchaklardagi yumshoq soya uchlarda (vertex color) saqlanadi,
 * material esa nomi bo'yicha shu yerda tanlanadi. Bir modelning oddiy materiallari bitta mesh'ga birlashtiriladi —
 * g'adir-budurlik va metallik ham uchlarda turadi, shuning uchun chizish chaqiruvlari kam bo'ladi.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Oddiy materiallar: [g'adir-budurlik, metallik] */
const SURFACE: Record<string, [number, number]> = {
  Matte: [0.9, 0], Satin: [0.5, 0], Gloss: [0.22, 0], Enamel: [0.3, 0], Lacquer: [0.32, 0], Leather: [0.42, 0], Shell: [0.18, 0],
  Metal: [0.28, 1], Brushed: [0.46, 0.75], Cloth: [0.93, 0], Skin: [0.62, 0], Skin2: [0.62, 0], Hair: [0.52, 0], Hair2: [0.52, 0],
  Shirt: [0.93, 0], Shorts: [0.93, 0], Shoe: [0.6, 0], Tint: [0.55, 0], Jam: [0.16, 0], Screen: [0.16, 0], Spark: [0.05, 0], Gold: [0.3, 1],
};
/** Rangi kodda beriladigan materiallar (InstancedMesh'da instanceColor faqat shularga ta'sir qiladi) */
const TINTED = new Set(['Tint', 'Jam', 'Shirt', 'Shorts', 'Skin', 'Hair', 'Shoe']);

const std = (p: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ vertexColors: true, ...p });
/** Alohida chiziladigan materiallar: ikki tomonlama, shaffof yoki o'zi yorug' */
const SPECIAL: Record<string, () => THREE.Material> = {
  Leaf: () => std({ roughness: 0.75, side: THREE.DoubleSide }),
  Fabric: () => std({ roughness: 0.85, side: THREE.DoubleSide }),
  Wing: () => std({ roughness: 0.6 }),
  Window: () => std({ roughness: 0.1, metalness: 0.25 }),
  Clear: () => std({ roughness: 0.06, transparent: true, opacity: 0.5 }),
  Juice: () => std({ roughness: 0.1, transparent: true, opacity: 0.94 }),
  Lens: () => std({ roughness: 0.03, transparent: true, opacity: 0.22, depthWrite: false }),
  Lamp: () => new THREE.MeshBasicMaterial({ vertexColors: true }),
  Bulb: () => new THREE.MeshBasicMaterial({ vertexColors: true }),
  Glow: () => new THREE.MeshBasicMaterial({ vertexColors: true }),
  Beacon: () => new THREE.MeshBasicMaterial({ vertexColors: true }),
  Digits: () => new THREE.MeshBasicMaterial({ vertexColors: true }),
  Rgb: () => std({ color: 0x2a2d31, roughness: 0.3 }),
};
const NO_SHADOW = new Set(['Clear', 'Lens', 'Lamp', 'Bulb', 'Glow', 'Beacon', 'Digits']);

/**
 * Mato, yog'och va tuproqning mayin g'adir-budurligi: tekis plastmassadek ko'rinmasin.
 * Shovqin modelning o'z koordinatasida (egilganda ham joyida qoladi), uzoqda o'zi yo'qoladi.
 */
const GRAIN = `
varying vec2 vSurface;
varying vec3 vRest;
float hash3(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float noise3(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash3(i), hash3(i + vec3(1,0,0)), f.x), mix(hash3(i + vec3(0,1,0)), hash3(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash3(i + vec3(0,0,1)), hash3(i + vec3(1,0,1)), f.x), mix(hash3(i + vec3(0,1,1)), hash3(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float grainAt(vec3 p) {
  float rough = smoothstep(0.55, 0.9, vSurface.x) * (1.0 - vSurface.y);
  if (rough < 0.01) return 0.0;
  float w = length(fwidth(p));
  float fine = (noise3(p * 420.0) - 0.5) * (1.0 - smoothstep(0.0008, 0.0026, w));
  float broad = (noise3(p * 60.0) - 0.5) * (1.0 - smoothstep(0.006, 0.02, w)) * 0.7;
  return (fine + broad) * rough;
}
vec3 grainBump(vec3 n, float h) {
  vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
  vec3 a = cross(sy, n), b = cross(n, sx);
  float det = dot(sx, a);
  vec3 g = sign(det) * (dFdx(h) * a + dFdy(h) * b) * 0.0011;
  return normalize(abs(det) * n - g);
}
`;

/** Birlashtirilgan mesh materiali: `surface` = (g'adir-budurlik, metallik, rang qabul qilishi) */
export function solidMaterial(extra?: (shader: THREE.WebGLProgramParametersWithUniforms) => void) {
  const m = std({ roughness: 1, metalness: 1 });
  m.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 surface;\nvarying vec2 vSurface;\nvarying vec3 vRest;')
      .replace('#include <color_vertex>', '#include <color_vertex>\nvSurface = surface.xy;\nvRest = position;\n#ifdef USE_INSTANCING_COLOR\nvColor.rgb = color.rgb * mix(vec3(1.0), instanceColor.rgb, surface.z);\n#endif');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\n' + GRAIN)
      .replace('#include <color_fragment>', '#include <color_fragment>\nfloat grain = grainAt(vRest);\ndiffuseColor.rgb *= 1.0 + grain * 0.16;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = grainBump(normal, grain);')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor *= vSurface.x;')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor *= vSurface.y;');
    extra?.(sh);
  };
  m.customProgramCacheKey = () => (extra ? `solid-${extra.toString().length}` : 'solid');
  return m;
}

interface Piece { geometry: THREE.BufferGeometry; material: string }
export type Tints = Record<string, number>;
interface Options {
  /** Material nomi → rang: uchlardagi rangga ko'paytiriladi */
  tint?: Tints;
  /** Material nomi → tayyor material (masalan, naqshli mato) */
  materials?: Record<string, THREE.Material>;
}

/** glTF siqilgan sonlari (int16/int8) oddiy float'ga o'giriladi va obyekt matritsasi qo'llanadi */
function unpack(mesh: THREE.Mesh): THREE.BufferGeometry {
  const from = mesh.geometry, g = new THREE.BufferGeometry();
  for (const key of ['position', 'normal', 'color'] as const) {
    const a = from.getAttribute(key), out = new Float32Array(a.count * 3);
    for (let i = 0; i < a.count; i++) { out[i * 3] = a.getX(i); out[i * 3 + 1] = a.getY(i); out[i * 3 + 2] = a.getZ(i); }
    g.setAttribute(key, new THREE.BufferAttribute(out, 3));
  }
  g.setIndex(from.index);
  g.applyMatrix4(mesh.matrixWorld);
  return g;
}

/** Naqshli mato uchun UV: gavda atrofida o'ralgan silindr, metrda (chok uchburchak bo'yicha tuzatiladi) */
function wrapUv(src: THREE.BufferGeometry) {
  const g = src.toNonIndexed(), p = g.attributes.position, uv = new Float32Array(p.count * 2);
  g.computeBoundingBox();
  // Yengli ko'ylak: yeng uchburchaklari qo'l o'qi atrofida o'raladi (qo'l 0.5 rad ochilgan)
  const sleeves = g.boundingBox!.max.x > 0.2 && g.boundingBox!.max.y > 1, sin = Math.sin(0.5), cos = Math.cos(0.5), SX = 0.15, SY = 1.325;
  const R = 0.16;
  for (let i = 0; i < p.count; i += 3) {
    const x = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3, y = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3, side = Math.sign(x);
    if (sleeves && y > 0.85 && Math.abs(x) - (SX - 0.014 + Math.max(0, SY - 0.06 - y) * 0.27) > 0 && (Math.abs(x) - SX) * sin - (y - SY) * cos > 0.02) {
      for (let k = i; k < i + 3; k++) {
        const dx = p.getX(k) * side - SX, dy = p.getY(k) - SY;
        // Tashqi tomon o'rtada: chok qo'ltiq ichida qoladi
        uv[k * 2] = Math.atan2(p.getZ(k), dx * cos + dy * sin) * 0.055 + 0.3;
        uv[k * 2 + 1] = SY - (dx * sin - dy * cos);
      }
      continue;
    }
    const a = [0, 1, 2].map(k => Math.atan2(p.getX(i + k), p.getZ(i + k)));
    const wide = Math.max(...a) - Math.min(...a) > Math.PI;
    a.forEach((v, k) => { uv[(i + k) * 2] = (wide && v < 0 ? v + Math.PI * 2 : v) * R; uv[(i + k) * 2 + 1] = p.getY(i + k); });
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}

export class Models {
  private lib = new Map<string, Piece[]>();
  private built = new Map<string, { geometry: THREE.BufferGeometry; material: string }[]>();
  private materials = new Map<string, THREE.Material>();

  constructor(root: THREE.Object3D) {
    root.updateMatrixWorld(true);
    for (const node of root.children) {
      const pieces: Piece[] = [];
      node.traverse(o => {
        const mesh = o as THREE.Mesh;
        if (mesh.isMesh) pieces.push({ geometry: unpack(mesh), material: (mesh.material as THREE.Material).name });
      });
      this.lib.set(node.name, pieces);
    }
  }

  private material(name: string) {
    let m = this.materials.get(name);
    if (!m) {
      m = name === 'solid' ? solidMaterial() : (SPECIAL[name] ?? SPECIAL.Leaf)();
      m.name = name;
      m.userData.shared = true;
      this.materials.set(name, m);
    }
    return m;
  }

  private build(name: string, tint: Tints) {
    const key = `${name}|${Object.entries(tint).join()}`;
    let made = this.built.get(key);
    if (made) return made;
    const pieces = this.lib.get(name);
    if (!pieces) throw new Error(`Model topilmadi: ${name}`);
    made = [];
    const solid: THREE.BufferGeometry[] = [], c = new THREE.Color();
    for (const p of pieces) {
      const surf = SURFACE[p.material];
      const g = p.material.startsWith('Print') ? wrapUv(p.geometry) : p.geometry.clone();
      const n = g.attributes.position.count, col = g.attributes.color as THREE.BufferAttribute;
      const hex = tint[p.material];
      if (hex !== undefined) { c.setHex(hex); for (let i = 0; i < n; i++) col.setXYZ(i, col.getX(i) * c.r, col.getY(i) * c.g, col.getZ(i) * c.b); }
      if (!surf) { made.push({ geometry: g, material: p.material }); continue; }
      const s = new Float32Array(n * 3), k = TINTED.has(p.material) ? 1 : 0;
      for (let i = 0; i < n; i++) { s[i * 3] = surf[0]; s[i * 3 + 1] = surf[1]; s[i * 3 + 2] = k; }
      g.setAttribute('surface', new THREE.BufferAttribute(s, 3));
      solid.push(g);
    }
    if (solid.length) made.unshift({ geometry: mergeGeometries(solid), material: 'solid' });
    for (const m of made) { m.geometry.userData.shared = true; m.geometry.computeBoundingSphere(); }
    this.built.set(key, made);
    return made;
  }

  /** Modelning yangi nusxasi (geometriya va materiallar umumiy) */
  get(name: string, { tint = {}, materials = {} }: Options = {}): THREE.Group {
    const g = new THREE.Group();
    g.name = name;
    for (const p of this.build(name, tint)) {
      const m = new THREE.Mesh(p.geometry, materials[p.material] ?? this.material(p.material));
      m.castShadow = m.receiveShadow = !NO_SHADOW.has(p.material);
      g.add(m);
    }
    return g;
  }

  /** InstancedMesh'lar: modelning har bir materiali uchun bittadan */
  instanced(name: string, count: number, set: (i: number, o: THREE.Object3D) => THREE.ColorRepresentation | void, material?: THREE.Material): THREE.InstancedMesh[] {
    const o = new THREE.Object3D(), c = new THREE.Color(), list: { m: THREE.Matrix4; c: THREE.Color | null }[] = [];
    for (let i = 0; i < count; i++) {
      o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); o.scale.set(1, 1, 1);
      const color = set(i, o);
      o.updateMatrix();
      list.push({ m: o.matrix.clone(), c: color === undefined ? null : c.set(color as THREE.ColorRepresentation).clone() });
    }
    return this.build(name, {}).map(p => {
      const mesh = new THREE.InstancedMesh(p.geometry, p.material === 'solid' && material ? material : this.material(p.material), count);
      list.forEach((l, i) => { mesh.setMatrixAt(i, l.m); if (l.c && p.material === 'solid') mesh.setColorAt(i, l.c); });
      mesh.castShadow = mesh.receiveShadow = !NO_SHADOW.has(p.material);
      return mesh;
    });
  }

  /** Sahna yopilganda: GPU xotirasi bo'shatiladi, modellar esa keyingi ochilish uchun qoladi */
  release() {
    this.built.forEach(list => list.forEach(p => p.geometry.dispose()));
    this.materials.forEach(m => m.dispose());
  }
}

/** Umumiy (boshqa nusxalar ham ishlatayotgan) geometriya yoki materialmi */
export const isShared = (r: { userData: Record<string, unknown> }) => r.userData.shared === true;

export async function loadModels(url: string): Promise<Models> {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  // Maktab interneti uzilib turishi mumkin: bir marta qayta urinamiz
  const gltf = await loader.loadAsync(url).catch(() => new Promise(r => setTimeout(r, 800)).then(() => loader.loadAsync(url)));
  return new Models(gltf.scene);
}

/** Ochiq havo aksi: osmon, ufq va yer ranglaridan yumshoq muhit yorug'ligi (metall va lak shundan jilolanadi) */
export function skyEnvironment(renderer: THREE.WebGLRenderer, top: number, horizon: number, ground: number): THREE.Texture {
  const scene = new THREE.Scene();
  const geo = new THREE.SphereGeometry(10, 24, 16), n = geo.attributes.position.count, col = new Float32Array(n * 3);
  const a = new THREE.Color(top), b = new THREE.Color(horizon), g = new THREE.Color(ground), c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const y = geo.attributes.position.getY(i) / 10;
    if (y < -0.02) c.copy(g); else c.copy(b).lerp(a, Math.min(1, y * 1.8));
    c.toArray(col, i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide });
  scene.add(new THREE.Mesh(geo, mat));
  // Quyosh dog'i: silliq sirtlarda yorqin nuqta
  const sun = new THREE.Mesh(new THREE.SphereGeometry(1.1, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 8.4, 7.2) }));
  sun.position.set(-4.5, 7, 4.5);
  scene.add(sun);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const t = pmrem.fromScene(scene, 0.03).texture;
  pmrem.dispose(); geo.dispose(); mat.dispose(); sun.geometry.dispose(); sun.material.dispose();
  return t;
}
