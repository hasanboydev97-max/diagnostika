/** Do'kon mahsulotlari: haqiqiy o'lchamga yaqin 3D modellar (asosi y = 0 da). */
import * as THREE from 'three';
import type { ProductId } from './engine';

export function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  draw(cv.getContext('2d')!);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

type Mat = THREE.MeshStandardMaterialParameters;
const std = (p: Mat) => new THREE.MeshStandardMaterial({ roughness: 0.7, ...p });
const add = (g: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material | THREE.Material[], x = 0, y = 0, z = 0) => {
  const o = new THREE.Mesh(geo, m);
  o.position.set(x, y, z);
  o.castShadow = o.receiveShadow = true;
  g.add(o);
  return o;
};
const lathe = (pts: number[][], seg = 32) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), seg);
const label = (w: number, h: number, bg: string, text: string, color: string, extra?: (g: CanvasRenderingContext2D) => void) =>
  canvasTexture(w, h, g => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    extra?.(g);
    g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = `800 ${Math.round(h * 0.26)}px system-ui, sans-serif`;
    // Silindrda ham old tomonda ko'rinishi uchun yozuv ikki marta
    const twice = w > h * 3;
    for (const x of twice ? [w * 0.25, w * 0.75] : [w / 2]) g.fillText(text, x, h * 0.42, twice ? w * 0.4 : w * 0.62);
  });

const bottle = (liquid: number, cap: number, tag: THREE.Texture, opacity: number) => {
  const g = new THREE.Group();
  add(g, lathe([[0.001, 0], [0.034, 0], [0.038, 0.008], [0.038, 0.13], [0.034, 0.155], [0.017, 0.195], [0.015, 0.215]]), std({ color: liquid, transparent: opacity < 1, opacity, roughness: 0.12 }));
  add(g, new THREE.CylinderGeometry(0.0395, 0.0395, 0.062, 32, 1, true), std({ map: tag }), 0, 0.082);
  add(g, new THREE.CylinderGeometry(0.018, 0.018, 0.022, 20), std({ color: cap }), 0, 0.224);
  g.scale.setScalar(1.25);
  return g;
};
/** Sirti notekis yumaloq meva */
const fruit = (r: number, m: THREE.Material, dent: number, stem: THREE.Material) => {
  const g = new THREE.Group();
  const geo = new THREE.SphereGeometry(r, 28, 20);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i) / r, around = Math.hypot(p.getX(i), p.getZ(i)) / r;
    p.setY(i, (y - dent * Math.exp(-around * around * 14) * Math.sign(y)) * r * 0.92);
  }
  geo.computeVertexNormals();
  add(g, geo, m, 0, r * 0.88);
  add(g, new THREE.CylinderGeometry(0.0025, 0.0035, r * 0.5, 6), stem, 0, r * 1.75).rotation.z = 0.25;
  return g;
};
const pile = (one: THREE.Group, r: number) => {
  const g = new THREE.Group();
  for (const [x, y, z, a] of [[-r, 0, r * 0.5, 0], [r, 0, r * 0.55, 1], [0, 0, -r * 1.1, 2], [0, r * 1.45, 0, 3]]) {
    const o = one.clone();
    o.position.set(x, y, z); o.rotation.y = a * 1.7;
    g.add(o);
  }
  return g;
};

const build: Record<ProductId, () => THREE.Group> = {
  qalam: () => {
    const g = new THREE.Group();
    const p = new THREE.Group();
    add(p, new THREE.CylinderGeometry(0.0095, 0.0095, 0.2, 6), std({ color: 0xf2b51d, roughness: 0.4 }));
    add(p, new THREE.ConeGeometry(0.0095, 0.028, 6), std({ color: 0xe8c79a }), 0, 0.114);
    add(p, new THREE.ConeGeometry(0.0035, 0.011, 6), std({ color: 0x23262b }), 0, 0.1235);
    add(p, new THREE.CylinderGeometry(0.0098, 0.0098, 0.016, 12), std({ color: 0xb9bec7, metalness: 0.7, roughness: 0.3 }), 0, -0.107);
    add(p, new THREE.CylinderGeometry(0.009, 0.009, 0.016, 12), std({ color: 0xe58a92 }), 0, -0.122);
    p.rotation.set(0, 0.45, Math.PI / 2 - 0.02);
    p.position.y = 0.0105;
    g.add(p);
    g.scale.setScalar(1.35);
    return g;
  },
  daftar: () => {
    const g = new THREE.Group();
    const cover = label(256, 340, '#2B5FB4', 'DAFTAR', '#17325F', c => { c.fillStyle = '#F6F2E4'; c.fillRect(36, 92, 184, 112); c.fillStyle = '#1D437F'; c.fillRect(0, 0, 22, 340); });
    const blue = std({ color: 0x2b5fb4 }), paper = std({ color: 0xf5f1e6 });
    const book = add(g, new THREE.BoxGeometry(0.165, 0.215, 0.016), [paper, blue, paper, paper, std({ map: cover }), blue], 0, 0.105);
    book.rotation.x = -0.5; book.position.z = -0.02;
    // Kichik taglik
    add(g, new THREE.BoxGeometry(0.15, 0.012, 0.15), std({ color: 0x9a6a3f }), 0, 0.006, -0.02);
    return g;
  },
  non: () => {
    const g = new THREE.Group();
    const top = canvasTexture(512, 512, c => {
      const grd = c.createRadialGradient(256, 256, 20, 256, 256, 256);
      grd.addColorStop(0, '#EBC383'); grd.addColorStop(0.45, '#D99A4E'); grd.addColorStop(0.75, '#C67C33'); grd.addColorStop(1, '#A65F22');
      c.fillStyle = grd; c.fillRect(0, 0, 512, 512);
      // Chekich naqshi va sedana
      c.fillStyle = 'rgba(110,62,20,.75)';
      for (let ring = 1; ring <= 4; ring++) for (let i = 0; i < ring * 8; i++) { const a = (i / (ring * 8)) * Math.PI * 2; c.beginPath(); c.arc(256 + Math.cos(a) * ring * 24, 256 + Math.sin(a) * ring * 24, 4, 0, 7); c.fill(); }
      c.fillStyle = '#2E2013';
      for (let i = 0; i < 70; i++) { const a = i * 2.4, r = 20 + ((i * 53) % 100); c.fillRect(256 + Math.cos(a) * r, 256 + Math.sin(a) * r, 5, 3); }
    });
    const geo = lathe([[0.001, 0.02], [0.05, 0.02], [0.066, 0.026], [0.084, 0.052], [0.108, 0.06], [0.13, 0.046], [0.138, 0.024], [0.128, 0.006], [0.1, 0], [0.001, 0]], 48);
    // Tepa ko'rinish bo'yicha tekstura
    const p = geo.attributes.position, uv = geo.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, 0.5 + p.getX(i) / 0.28, 0.5 + p.getZ(i) / 0.28);
    const bread = add(g, geo, std({ map: top, roughness: 0.55, side: THREE.DoubleSide }));
    bread.rotation.x = 0.5; bread.position.set(0, 0.066, 0);
    return g;
  },
  suv: () => bottle(0xbfe3f5, 0x1f6fc4, label(512, 128, '#1F7FD0', 'SUV', '#ffffff'), 0.55),
  sharbat: () => bottle(0xf08a1c, 0x2e7d32, label(512, 128, '#FFF3D6', 'SHARBAT', '#C24E0A'), 0.95),
  muzqaymoq: () => {
    const g = new THREE.Group();
    const waffle = canvasTexture(128, 128, c => {
      c.fillStyle = '#D9A25A'; c.fillRect(0, 0, 128, 128); c.strokeStyle = '#A8702F'; c.lineWidth = 5;
      for (let i = -128; i < 256; i += 26) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i + 128, 128); c.moveTo(i + 128, 0); c.lineTo(i, 128); c.stroke(); }
    });
    // Taglikda tik turgan vafli stakan
    add(g, new THREE.CylinderGeometry(0.036, 0.024, 0.085, 24), std({ map: waffle }), 0, 0.043);
    add(g, new THREE.TorusGeometry(0.036, 0.006, 8, 28), std({ color: 0xc88d45 }), 0, 0.086).rotation.x = Math.PI / 2;
    add(g, lathe([[0.034, 0], [0.043, 0.012], [0.042, 0.026], [0.034, 0.034], [0.036, 0.044], [0.03, 0.058], [0.02, 0.064], [0.02, 0.072], [0.009, 0.088], [0.001, 0.096]]), std({ color: 0xfff3e2, roughness: 0.45 }), 0, 0.084);
    add(g, new THREE.SphereGeometry(0.011, 14, 10), std({ color: 0xc9202b, roughness: 0.25 }), 0.004, 0.184);
    g.scale.setScalar(1.25);
    return g;
  },
  shokolad: () => {
    const g = new THREE.Group();
    const wrap = label(400, 200, '#6B2A1A', 'SHOKOLAD', '#F6D487', c => { c.fillStyle = '#D9A63C'; c.fillRect(0, 0, 400, 16); c.fillRect(0, 184, 400, 16); });
    const side = std({ color: 0x6b2a1a });
    const bar = add(g, new THREE.BoxGeometry(0.2, 0.1, 0.016), [std({ color: 0xd9d9de, metalness: 0.6, roughness: 0.35 }), std({ color: 0xd9d9de, metalness: 0.6, roughness: 0.35 }), side, side, std({ map: wrap, roughness: 0.4 }), side], 0, 0.046);
    bar.rotation.x = -0.45;
    return g;
  },
  sut: () => {
    const g = new THREE.Group();
    const face = label(256, 360, '#FDFDFB', 'SUT', '#1E5FAE', c => {
      c.fillStyle = '#2F80D1'; c.beginPath(); c.moveTo(0, 250); c.bezierCurveTo(80, 200, 160, 300, 256, 236); c.lineTo(256, 360); c.lineTo(0, 360); c.fill();
    });
    const m = std({ map: face, roughness: 0.5 }), white = std({ color: 0xfdfdfb, roughness: 0.5 });
    add(g, new THREE.BoxGeometry(0.088, 0.18, 0.088), [m, m, white, white, m, m], 0, 0.09);
    const roof = new THREE.CylinderGeometry(0.0622, 0.0622, 0.088, 3);
    const r = add(g, roof, white, 0, 0.195);
    r.rotation.set(Math.PI / 2, 0, 0); r.rotation.order = 'YXZ'; r.rotation.y = Math.PI / 2; r.scale.set(0.82, 1, 0.62);
    add(g, new THREE.BoxGeometry(0.088, 0.024, 0.006), std({ color: 0x2f80d1 }), 0, 0.236);
    return g;
  },
  olma: () => pile(fruit(0.042, std({ color: 0xc62a25, roughness: 0.32 }), 0.22, std({ color: 0x5a3b1e })), 0.043),
  pomidor: () => {
    const green = std({ color: 0x3e7d32 });
    const one = fruit(0.04, std({ color: 0xe03a22, roughness: 0.25 }), 0.14, green);
    for (let i = 0; i < 5; i++) { const leaf = add(one, new THREE.ConeGeometry(0.005, 0.03, 4), green, Math.cos(i * 1.257) * 0.012, 0.069, Math.sin(i * 1.257) * 0.012); leaf.rotation.set(Math.sin(i * 1.257) * 1.4, 0, -Math.cos(i * 1.257) * 1.4); }
    return pile(one, 0.041);
  },
  tarvuz: () => {
    const g = new THREE.Group();
    const skin = canvasTexture(1024, 256, c => {
      c.fillStyle = '#7FB04A'; c.fillRect(0, 0, 1024, 256);
      for (let i = 0; i < 12; i++) {
        c.strokeStyle = '#1F5426'; c.lineWidth = 34; c.lineJoin = 'round'; c.beginPath();
        for (let y = 0; y <= 256; y += 16) c.lineTo(i * 85.3 + 42 + Math.sin(y * 0.11 + i * 2) * 11, y);
        c.stroke();
      }
    });
    const m = add(g, new THREE.SphereGeometry(0.135, 40, 28), std({ map: skin, roughness: 0.35 }), 0, 0.125);
    m.scale.set(1.12, 0.94, 1); m.rotation.z = 0.35;
    return g;
  },
  koptok: () => {
    const g = new THREE.Group();
    const geo = new THREE.SphereGeometry(0.11, 48, 32);
    // Klassik koptok: ikosaedr uchlarida qora beshburchak dog'lar
    const verts = new THREE.IcosahedronGeometry(1).attributes.position;
    const dirs: THREE.Vector3[] = [];
    for (let i = 0; i < verts.count; i++) { const v = new THREE.Vector3().fromBufferAttribute(verts, i).normalize(); if (!dirs.some(d => d.distanceTo(v) < 0.1)) dirs.push(v); }
    const tex = canvasTexture(512, 256, c => {
      const img = c.createImageData(512, 256); const v = new THREE.Vector3();
      for (let y = 0; y < 256; y++) for (let x = 0; x < 512; x++) {
        const ph = (x / 512) * Math.PI * 2, th = (y / 256) * Math.PI;
        v.set(-Math.cos(ph) * Math.sin(th), Math.cos(th), Math.sin(ph) * Math.sin(th));
        let a = -1, b = -1;
        for (const d of dirs) { const q = v.dot(d); if (q > a) { b = a; a = q; } else if (q > b) b = q; }
        const k = (y * 512 + x) * 4, col = a > 0.935 ? 28 : a - b < 0.02 ? 165 : 246;
        img.data[k] = img.data[k + 1] = img.data[k + 2] = col; img.data[k + 3] = 255;
      }
      c.putImageData(img, 0, 0);
    });
    add(g, geo, std({ map: tex, roughness: 0.4 }), 0, 0.11).rotation.set(0.3, 0.5, 0.2);
    return g;
  },
};

/** Tayyor modellar ombori: har mahsulot bir marta quriladi, peshtaxtaga nusxasi qo'yiladi */
export class ProductStore {
  private made = new Map<ProductId, THREE.Group>();
  get(id: ProductId): THREE.Group {
    let p = this.made.get(id);
    if (!p) { p = build[id](); this.made.set(id, p); }
    const wrap = new THREE.Group();
    wrap.add(p.clone());
    return wrap;
  }
  all() { return [...this.made.values()]; }
}
