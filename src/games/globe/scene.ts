/**
 * «Globusda toping» 3D sahnasi: sinf stolidagi lak qoplangan globus, latun meridian halqasi
 * va yong'oq tagligi (Three.js), pin tushishi, masofa yoyi va globus aylanishi (GSAP).
 * Faqat shu o'yin ochilganda yuklanadi.
 */
import * as THREE from 'three';
import gsap from 'gsap';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

const R = 1;
const TILT = THREE.MathUtils.degToRad(23.44);
const ELEV_MAX = 1.15;
/** Kamera stol sathidan pastga tushmaydi */
const ELEV_MIN = -0.3;
const COLORS = { pen: 0xc8312b, tick: 0x1e7a46, ink: 0x1f3a93, brass: 0xb08d57, walnut: 0x5a3a22 };

export interface LatLon { lat: number; lon: number }

/** Globus ichidagi koordinata (spin guruhi) */
export function latLonToVec(lat: number, lon: number, r = R) {
  const la = THREE.MathUtils.degToRad(lat), lo = THREE.MathUtils.degToRad(lon);
  return new THREE.Vector3(r * Math.cos(la) * Math.cos(lo), r * Math.sin(la), -r * Math.cos(la) * Math.sin(lo));
}
export function vecToLatLon(v: THREE.Vector3): LatLon {
  const n = v.clone().normalize();
  return { lat: THREE.MathUtils.radToDeg(Math.asin(n.y)), lon: THREE.MathUtils.radToDeg(Math.atan2(-n.z, n.x)) };
}

function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  draw(cv.getContext('2d')!);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const wrapPi = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export class GlobeScene {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(34, 1, 0.05, 100);
  private tilt = new THREE.Group();
  private spinGroup = new THREE.Group();
  private globe!: THREE.Mesh;
  private marks = new THREE.Group();
  private raycaster = new THREE.Raycaster();
  private raf = 0;
  private disposed = false;
  private speed: number;
  private canvas: HTMLCanvasElement;
  private env: THREE.Texture;

  /** Kamera holati: globus o'qi atrofida aylanish, kamera balandligi, masofa */
  private view = { spin: 0, elev: 0.28, zoom: 1 };
  private vel = { spin: 0, elev: 0 };
  private baseDist = 4.4;
  private size = { w: 0, h: 0 };
  /** Ekranning tepasi va pasti UI bilan band (px): globus qolgan bo'sh joyga joylashadi */
  private insets = { top: 0, bottom: 0 };
  private drag: { x: number; y: number; t: number; lastX: number; lastY: number; moved: number; id: number } | null = null;
  private pickEnabled = false;
  onPick?: (p: LatLon) => void;

  constructor(canvas: HTMLCanvasElement, map: HTMLCanvasElement, opts: { reducedMotion: boolean }) {
    this.canvas = canvas;
    this.speed = opts.reducedMotion ? 0.02 : 1;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
    this.scene.environment = this.env;
    this.scene.environmentIntensity = 0.45;

    this.build(map);
    this.bindPointer();

    // Yagona kirish lahzasi: globus aylanib to'xtaydi, kamera yaqinlashadi
    this.view.spin = -1.2 + -Math.PI * 1.1; // boshida Osiyo ko'rinadi
    if (!opts.reducedMotion) {
      const from = { spin: this.view.spin - 2.4, zoom: 1.35 };
      gsap.from(this.view, { spin: from.spin, zoom: from.zoom, duration: 1.8, ease: 'power3.out' });
    }

    let last = performance.now();
    const loop = (now: number) => {
      if (this.disposed) return;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      this.tick(dt);
      this.renderer.render(this.scene, this.camera);
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  private build(map: HTMLCanvasElement) {
    const s = this.scene;
    s.background = canvasTexture(8, 512, g => {
      const grd = g.createLinearGradient(0, 0, 0, 512);
      grd.addColorStop(0, '#1F2B29');
      grd.addColorStop(0.55, '#33443F');
      grd.addColorStop(1, '#2A2420');
      g.fillStyle = grd; g.fillRect(0, 0, 8, 512);
    });

    s.add(new THREE.HemisphereLight(0xdfe9ef, 0x3a2a1f, 0.55));
    // Stol chirog'i: iliq, chap-yuqoridan
    const lamp = new THREE.SpotLight(0xffe0b0, 60, 0, 0.6, 0.55, 1.6);
    lamp.position.set(-3.2, 4.2, 3.4);
    lamp.target.position.set(0, -0.4, 0);
    lamp.castShadow = true;
    lamp.shadow.mapSize.set(1024, 1024);
    lamp.shadow.bias = -0.0004;
    s.add(lamp, lamp.target);
    const rim = new THREE.DirectionalLight(0x9fc3ff, 0.6);
    rim.position.set(3, 1.5, -3);
    s.add(rim);

    // Globus: siyosiy xarita, lak qoplamasi
    const tex = new THREE.CanvasTexture(map);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
    this.globe = new THREE.Mesh(
      new THREE.SphereGeometry(R, 128, 96),
      new THREE.MeshPhysicalMaterial({ map: tex, roughness: 0.62, clearcoat: 0.55, clearcoatRoughness: 0.28 }),
    );
    this.globe.castShadow = true;
    this.spinGroup.add(this.globe, this.marks);
    this.tilt.rotation.z = TILT;
    this.tilt.add(this.spinGroup);

    const brass = new THREE.MeshStandardMaterial({ color: COLORS.brass, metalness: 1, roughness: 0.32 });
    // Qutb mixlari (o'q globus bilan birga og'gan)
    for (const sy of [-1, 1]) {
      const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.09, 12), brass);
      pin.position.y = sy * (R + 0.04);
      this.tilt.add(pin);
    }
    s.add(this.tilt);

    // Meridian halqasi: o'q tekisligida, kameraga qaragan to'liq doira
    const ring = new THREE.Mesh(new THREE.TorusGeometry(R + 0.085, 0.022, 16, 180), brass);
    ring.castShadow = true;
    const ringFace = new THREE.Mesh(new THREE.TorusGeometry(R + 0.085, 0.006, 6, 180), new THREE.MeshStandardMaterial({ color: 0x8a6a3a, metalness: 1, roughness: 0.5 }));
    ringFace.position.z = 0.022;
    s.add(ring, ringFace);

    // Tirgak va yong'oq taglik
    const walnut = new THREE.MeshStandardMaterial({ color: COLORS.walnut, roughness: 0.42, metalness: 0 });
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 0.42, 20), brass);
    stem.position.y = -(R + 0.085) - 0.2;
    stem.castShadow = true;
    const profile = [[0, 0], [0.62, 0], [0.64, 0.03], [0.6, 0.09], [0.36, 0.14], [0.2, 0.22], [0.12, 0.3], [0.09, 0.36], [0, 0.36]]
      .map(([x, y]) => new THREE.Vector2(x, y));
    const base = new THREE.Mesh(new THREE.LatheGeometry(profile, 64), walnut);
    base.position.y = -(R + 0.085) - 0.41 - 0.36 + 0.06;
    base.castShadow = true; base.receiveShadow = true;
    s.add(stem, base);

    // Stol: yog'och tolalari
    const deskY = base.position.y;
    const wood = canvasTexture(1024, 1024, g => {
      g.fillStyle = '#6B4A30'; g.fillRect(0, 0, 1024, 1024);
      let seed = 11;
      const r = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
      for (let i = 0; i < 260; i++) {
        const y = r() * 1024, amp = 4 + r() * 10, ph = r() * 6;
        g.strokeStyle = `rgba(${r() > 0.5 ? '40,24,14' : '140,98,64'},${0.08 + r() * 0.16})`;
        g.lineWidth = 0.6 + r() * 2.4;
        g.beginPath();
        for (let x = 0; x <= 1024; x += 16) g.lineTo(x, y + Math.sin(x / 120 + ph) * amp);
        g.stroke();
      }
    });
    wood.wrapS = wood.wrapT = THREE.RepeatWrapping;
    wood.repeat.set(2, 2);
    const desk = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), new THREE.MeshStandardMaterial({ map: wood, roughness: 0.55 }));
    desk.rotation.x = -Math.PI / 2;
    desk.position.y = deskY;
    desk.receiveShadow = true;
    s.add(desk);
    s.fog = new THREE.Fog(0x2a2420, 7, 16);
  }

  // ── Boshqaruv ───────────────────────────────────────────────

  private bindPointer() {
    const el = this.canvas;
    el.style.touchAction = 'none';
    el.addEventListener('pointerdown', this.onDown);
    el.addEventListener('pointermove', this.onMove);
    el.addEventListener('pointerup', this.onUp);
    el.addEventListener('pointercancel', this.onUp);
    el.addEventListener('wheel', this.onWheel, { passive: false });
  }

  private pointers = new Map<number, { x: number; y: number }>();
  private pinch: number | null = null;

  private onDown = (e: PointerEvent) => {
    this.canvas.setPointerCapture(e.pointerId);
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.pointers.size === 2) { this.drag = null; this.pinch = this.pinchDist(); return; }
    gsap.killTweensOf(this.view, 'spin,elev');
    this.vel.spin = this.vel.elev = 0;
    this.drag = { x: e.clientX, y: e.clientY, t: performance.now(), lastX: e.clientX, lastY: e.clientY, moved: 0, id: e.pointerId };
  };

  private pinchDist() {
    const [a, b] = [...this.pointers.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  private onMove = (e: PointerEvent) => {
    if (this.pointers.has(e.pointerId)) this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.pinch !== null && this.pointers.size === 2) {
      const d = this.pinchDist();
      this.setZoom(this.view.zoom * (this.pinch / d), false);
      this.pinch = d;
      return;
    }
    const d = this.drag;
    if (!d || d.id !== e.pointerId) return;
    const dx = e.clientX - d.lastX, dy = e.clientY - d.lastY;
    d.lastX = e.clientX; d.lastY = e.clientY;
    d.moved += Math.abs(dx) + Math.abs(dy);
    const k = (2.4 / this.canvas.clientHeight) * this.view.zoom;
    this.view.spin += dx * k;
    this.view.elev = THREE.MathUtils.clamp(this.view.elev + dy * k, ELEV_MIN, ELEV_MAX);
    this.vel.spin = dx * k * 60;
    this.vel.elev = dy * k * 60;
  };

  private onUp = (e: PointerEvent) => {
    this.pointers.delete(e.pointerId);
    if (this.pointers.size < 2) this.pinch = null;
    const d = this.drag;
    if (!d || d.id !== e.pointerId) return;
    this.drag = null;
    if (d.moved < 8 && performance.now() - d.t < 500) {
      this.vel.spin = this.vel.elev = 0;
      const p = this.pickAt(e.clientX, e.clientY);
      if (p && this.pickEnabled) this.onPick?.(p);
    }
  };

  private onWheel = (e: WheelEvent) => {
    e.preventDefault();
    this.setZoom(this.view.zoom * Math.exp(e.deltaY * 0.0012), false);
  };

  private tick(dt: number) {
    if (!this.drag) {
      // Inersiya: qo'yib yuborilgan globus sekin to'xtaydi
      this.view.spin += this.vel.spin * dt;
      this.view.elev = THREE.MathUtils.clamp(this.view.elev + this.vel.elev * dt, ELEV_MIN, ELEV_MAX);
      const damp = Math.exp(-dt * 3.2);
      this.vel.spin *= damp; this.vel.elev *= damp;
    }
    this.spinGroup.rotation.y = this.view.spin;
    const dist = this.baseDist * this.view.zoom;
    this.camera.position.set(0, Math.sin(this.view.elev) * dist, Math.cos(this.view.elev) * dist);
    this.camera.lookAt(0, 0, 0);
  }

  setPickEnabled(on: boolean) { this.pickEnabled = on; this.canvas.style.cursor = on ? 'crosshair' : 'grab'; }

  setZoom(z: number, animate = true) {
    const zoom = THREE.MathUtils.clamp(z, 0.42, 1.45);
    if (animate) gsap.to(this.view, { zoom, duration: 0.4 * this.speed, ease: 'power2.out' });
    else this.view.zoom = zoom;
  }
  zoomBy(f: number) { this.setZoom(this.view.zoom * f); }

  /** Klaviatura: strelkalar */
  nudge(dSpin: number, dElev: number) {
    gsap.to(this.view, {
      spin: this.view.spin + dSpin * this.view.zoom,
      elev: THREE.MathUtils.clamp(this.view.elev + dElev * this.view.zoom, ELEV_MIN, ELEV_MAX),
      duration: 0.25 * this.speed, ease: 'power1.out',
    });
  }

  setInsets(top: number, bottom: number) {
    this.insets = { top, bottom };
    this.resize(this.size.w, this.size.h);
  }

  resize(width: number, height: number) {
    if (!width || !height) return;
    this.size = { w: width, h: height };
    this.renderer.setSize(width, height, false);
    const aspect = width / height;
    this.camera.aspect = aspect;
    // Globus (halqa bilan) UI orasidagi bo'sh joyga sig'adi
    const free = Math.max(height * 0.4, height - this.insets.top - this.insets.bottom);
    const half = R + 0.12;
    const vHalf = THREE.MathUtils.degToRad(this.camera.fov / 2);
    const fitH = (half / Math.tan(vHalf)) * (height / free);
    const fitW = half / (Math.tan(vHalf) * aspect);
    this.baseDist = Math.max(fitH, fitW) * 1.06;
    // Proyeksiya markazini bo'sh joy markaziga suramiz
    const shift = (this.insets.top - this.insets.bottom) / 2;
    if (shift) this.camera.setViewOffset(width, height, 0, -shift, width, height);
    else this.camera.clearViewOffset();
    this.camera.updateProjectionMatrix();
  }

  /** Ekran nuqtasi (client px) → globusdagi koordinata */
  pickAt(clientX: number, clientY: number): LatLon | null {
    const r = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    const hit = this.raycaster.intersectObject(this.globe, false)[0];
    if (!hit) return null;
    return vecToLatLon(this.spinGroup.worldToLocal(hit.point.clone()));
  }
  pickCenter(): LatLon | null {
    const r = this.canvas.getBoundingClientRect();
    const free = r.height - this.insets.top - this.insets.bottom;
    return this.pickAt(r.left + r.width / 2, r.top + this.insets.top + free / 2);
  }

  /** Globusdagi nuqta kameraga qarashi uchun kerakli aylanish va balandlik */
  private facing(p: LatLon) {
    const local = latLonToVec(p.lat, p.lon);
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), TILT);
    const w = new THREE.Vector3();
    let best = 0, bestErr = Infinity;
    for (let i = 0; i < 720; i++) {
      const sp = (i / 720) * Math.PI * 2;
      w.copy(local).applyAxisAngle(new THREE.Vector3(0, 1, 0), sp).applyQuaternion(q);
      const err = Math.abs(Math.atan2(w.x, w.z));
      if (err < bestErr) { bestErr = err; best = sp; }
    }
    w.copy(local).applyAxisAngle(new THREE.Vector3(0, 1, 0), best).applyQuaternion(q);
    return { spin: this.view.spin + wrapPi(best - this.view.spin), elev: THREE.MathUtils.clamp(Math.asin(w.y), ELEV_MIN, 0.75) };
  }

  focus(p: LatLon, zoom?: number, duration = 0.9) {
    this.vel.spin = this.vel.elev = 0;
    const f = this.facing(p);
    return gsap.to(this.view, { ...f, ...(zoom ? { zoom } : {}), duration: duration * this.speed, ease: 'power2.inOut' });
  }

  /** Yangi savol: globusni qo'l bilan aylantirgandek bir marta buraymiz */
  spinForNewRound() {
    this.vel.spin = this.vel.elev = 0;
    gsap.to(this.view, { spin: this.view.spin + Math.PI * (1.2 + Math.random()), elev: 0.28, zoom: 1, duration: 1.3 * this.speed, ease: 'power3.out' });
  }

  // ── Belgilar ────────────────────────────────────────────────

  private makePin(color: number) {
    const g = new THREE.Group();
    const needle = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.11, 8), new THREE.MeshStandardMaterial({ color: 0xc9ced6, metalness: 1, roughness: 0.25 }));
    needle.position.y = 0.055;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.026, 24, 16), new THREE.MeshPhysicalMaterial({ color, roughness: 0.25, clearcoat: 1 }));
    head.position.y = 0.115;
    needle.castShadow = head.castShadow = true;
    g.add(needle, head);
    return g;
  }

  private placeOnSurface(obj: THREE.Object3D, p: LatLon, lift = 0) {
    const n = latLonToVec(p.lat, p.lon).normalize();
    obj.position.copy(n.clone().multiplyScalar(R + lift));
    obj.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), n);
  }

  private guessPin: THREE.Group | null = null;

  /** O'quvchining pini: tepadan sanchiladi */
  placeGuess(p: LatLon) {
    if (this.guessPin) { this.marks.remove(this.guessPin); this.disposeObj(this.guessPin); }
    const pin = this.makePin(COLORS.pen);
    this.placeOnSurface(pin, p);
    this.marks.add(pin);
    this.guessPin = pin;
    const n = pin.position.clone().normalize();
    const to = pin.position.clone();
    pin.position.copy(n.multiplyScalar(R + 0.35));
    gsap.to(pin.position, { x: to.x, y: to.y, z: to.z, duration: 0.38 * this.speed, ease: 'bounce.out' });
  }

  /** Javob: to'g'ri joyga yashil pin, ikki pin orasida katta doira yoyi chiziladi */
  reveal(guess: LatLon | null, answer: LatLon): Promise<void> {
    const sp = this.speed;
    const tl = gsap.timeline();
    const pin = this.makePin(COLORS.tick);
    this.placeOnSurface(pin, answer);
    pin.scale.setScalar(0.001);
    this.marks.add(pin);

    // Nishon halqasi: to'lqin bo'lib tarqaladi
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.03, 0.04, 48), new THREE.MeshBasicMaterial({ color: COLORS.tick, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }));
    this.placeOnSurface(ring, answer, 0.003);
    ring.rotateX(-Math.PI / 2);
    this.marks.add(ring);

    let arc: THREE.Mesh | null = null;
    if (guess) {
      const a = latLonToVec(guess.lat, guess.lon).normalize(), b = latLonToVec(answer.lat, answer.lon).normalize();
      const ang = a.angleTo(b);
      // Katta doira bo'ylab sferik interpolatsiya; yoy uzoq masofada balandroq ko'tariladi
      const q = new THREE.Quaternion().setFromUnitVectors(a, b);
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= 64; i++) {
        const t = i / 64;
        const qs = new THREE.Quaternion().slerp(q, t);
        pts.push(a.clone().applyQuaternion(qs).multiplyScalar(R + 0.004 + Math.sin(Math.PI * t) * Math.min(0.32, ang * 0.22)));
      }
      const geo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 128, 0.0055, 8, false);
      arc = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: COLORS.ink }));
      geo.setDrawRange(0, 0);
      this.marks.add(arc);
      const total = geo.index ? geo.index.count : 0;
      const prog = { c: 0 };
      tl.to(prog, { c: total, duration: 0.9 * sp, ease: 'power2.inOut', onUpdate: () => geo.setDrawRange(0, Math.floor(prog.c / 3) * 3) }, 0.15 * sp);
      // Ikkala pin ko'rinadigan qilib burab, uzoqlashtiramiz
      const mid = vecToLatLon(a.clone().add(b).lengthSq() < 1e-4 ? b : a.clone().add(b));
      tl.add(this.focus(mid, THREE.MathUtils.clamp(0.7 + ang * 0.3, 0.6, 1.1), 1), 0);
    } else {
      tl.add(this.focus(answer, 0.8, 1), 0);
    }
    tl.to(pin.scale, { x: 1, y: 1, z: 1, duration: 0.45 * sp, ease: 'back.out(2.5)' }, 0.8 * sp)
      .fromTo(ring.scale, { x: 1, y: 1, z: 1 }, { x: 4, y: 4, z: 4, duration: 1.1 * sp, ease: 'power2.out' }, 0.8 * sp)
      .to(ring.material, { opacity: 0, duration: 1.1 * sp, ease: 'power2.out' }, 0.8 * sp);
    return new Promise(resolve => tl.eventCallback('onComplete', () => resolve()));
  }

  clearMarks() {
    gsap.killTweensOf(this.marks.children.flatMap(o => [o.position, o.scale]));
    for (const o of [...this.marks.children]) { this.marks.remove(o); this.disposeObj(o); }
    this.guessPin = null;
  }

  private disposeObj(o: THREE.Object3D) {
    o.traverse(c => {
      const m = c as THREE.Mesh;
      m.geometry?.dispose?.();
      const mat = m.material as THREE.Material | THREE.Material[] | undefined;
      (Array.isArray(mat) ? mat : mat ? [mat] : []).forEach(x => x.dispose());
    });
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    gsap.killTweensOf(this.view);
    const el = this.canvas;
    el.removeEventListener('pointerdown', this.onDown);
    el.removeEventListener('pointermove', this.onMove);
    el.removeEventListener('pointerup', this.onUp);
    el.removeEventListener('pointercancel', this.onUp);
    el.removeEventListener('wheel', this.onWheel);
    this.scene.traverse(o => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose?.();
      const mat = m.material as THREE.Material | THREE.Material[] | undefined;
      (Array.isArray(mat) ? mat : mat ? [mat] : []).forEach(x => { (x as THREE.MeshStandardMaterial).map?.dispose(); x.dispose(); });
    });
    (this.scene.background as THREE.Texture | null)?.dispose?.();
    this.env.dispose();
    this.renderer.dispose();
  }
}
