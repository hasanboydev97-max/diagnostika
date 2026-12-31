/**
 * «Kompyuterni yig'ish» 3D sahnasi: antistatik gilamchadagi ATX ona plata, qismlar, quvvat bloki va monitor (Three.js);
 * qismni ko'rsatish, uyaga o'rnatish va kompyuter yonishi (GSAP). Faqat shu o'yin ochilganda yuklanadi.
 * Masshtab: 1 birlik = 10 sm (ATX plata 30,5 × 24,4 sm).
 */
import * as THREE from 'three';
import gsap from 'gsap';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { canvasTexture } from '../common/canvas';
import { isShared } from '../common/models';
import { steady } from '../common/steady';
import type { PartId, SlotId } from './engine';
import { models } from './models';

const BOARD_Y = 0.06; // plata yuzasi
const BOARD_Z = -0.15; // plata markazi (ATX: 2,44 × 3,05)
const SOCKET = new THREE.Vector3(-0.1, BOARD_Y, -0.75);
const DIMM_X = [0.7, 0.8, 0.9, 1.0];
const DIMM_Z = -0.75;
const PCIE = new THREE.Vector3(-0.6, BOARD_Y, 0.2);
const M2 = new THREE.Vector3(-0.1, BOARD_Y, 0.63);
const ATX = new THREE.Vector3(1.12, BOARD_Y, BOARD_Z);
const PSU_SPOT = new THREE.Vector3(2.75, 0.43, 0.35);

export const SLOT_POINTS: Record<SlotId, THREE.Vector3> = {
  socket: SOCKET.clone().setY(BOARD_Y + 0.05),
  dimm: new THREE.Vector3((DIMM_X[0] + DIMM_X[3]) / 2, BOARD_Y + 0.05, DIMM_Z),
  m2: M2.clone().setY(BOARD_Y + 0.03),
  pcie: PCIE.clone().setY(BOARD_Y + 0.05),
  atx24: ATX.clone().setY(BOARD_Y + 0.1),
};

const std = (color: number, roughness = 0.5, metalness = 0, extra: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });

interface Part {
  group: THREE.Group;
  /** Gilamchadagi joyi */
  tray: { p: THREE.Vector3; r: THREE.Euler };
  /** O'rnatilgan holati */
  installed: { p: THREE.Vector3; r: THREE.Euler };
  /** Ko'rsatish paytidagi masshtab */
  show: number;
}

export class PcScene {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(34, 1, 0.05, 60);
  private env: THREE.Texture;
  private canvas: HTMLCanvasElement;
  private raf = 0;
  private disposed = false;
  private speed: number;
  private parts = {} as Record<PartId, Part>;
  private fans: THREE.Object3D[] = [];
  private rgb: THREE.MeshStandardMaterial[] = [];
  private plug!: THREE.Group;
  private socketLever!: THREE.Group;
  private screenTex!: THREE.CanvasTexture;
  private cable: THREE.Mesh[] = [];
  private powerLed!: THREE.MeshStandardMaterial;
  private camBase = new THREE.Vector3(0.5, 4.4, 4.9);
  private camLook = new THREE.Vector3(0.5, 0.1, 0.05);
  private intro = { x: 0, y: 0, z: 0 };
  private idle?: gsap.core.Tween;
  private booted = false;

  constructor(canvas: HTMLCanvasElement, opts: { reducedMotion: boolean }) {
    this.canvas = canvas;
    this.speed = opts.reducedMotion ? 0.02 : 1;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
    this.scene.environment = this.env;
    this.scene.environmentIntensity = 0.55;

    this.build();

    if (!opts.reducedMotion) {
      this.intro = { x: -1.5, y: 1.8, z: 2.5 };
      gsap.to(this.intro, { x: 0, y: 0, z: 0, duration: 2, ease: 'power3.out' });
    }
    let last = performance.now();
    const even = steady(this.renderer);
    const loop = (now: number) => {
      even(now);
      if (this.disposed) return;
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      if (this.booted) {
        for (const f of this.fans) f.rotation.z -= dt * 22;
        const h = (now / 4000) % 1;
        this.rgb.forEach((m, i) => m.emissive.setHSL((h + i * 0.12) % 1, 0.85, 0.55));
      }
      this.camera.position.set(this.camBase.x + this.intro.x, this.camBase.y + this.intro.y, this.camBase.z + this.intro.z);
      this.camera.lookAt(this.camLook);
      this.renderer.render(this.scene, this.camera);
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  // ── Qurilish ────────────────────────────────────────────────

  private build() {
    const s = this.scene;
    s.background = new THREE.Color('#2B3138');
    s.fog = new THREE.Fog('#2B3138', 9, 20);
    s.add(new THREE.HemisphereLight(0xeef3ff, 0x2a2622, 0.6));
    const key = new THREE.SpotLight(0xfff4e6, 140, 0, 0.62, 0.65, 1.5);
    key.position.set(-2.5, 6, 3);
    key.target.position.set(0.4, 0, 0);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.bias = -0.0003;
    s.add(key, key.target);
    const fill = new THREE.DirectionalLight(0xb8d4ff, 0.6);
    fill.position.set(5, 3, 2);
    s.add(fill);

    this.buildBench();
    this.buildTools();
    this.buildBoard();
    this.buildMonitor();
    this.parts.cpu = this.buildCpu();
    this.parts.cooler = this.buildCooler();
    this.parts.ram = this.buildRam();
    this.parts.ssd = this.buildSsd();
    this.parts.gpu = this.buildGpu();
    this.parts.psu = this.buildPsu();
    for (const p of Object.values(this.parts)) {
      p.group.position.copy(p.tray.p);
      p.group.rotation.copy(p.tray.r);
      s.add(p.group);
    }
  }

  /** Ish stoli va ko'k-kulrang antistatik gilamcha */
  private buildBench() {
    let seed = 3;
    const r = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
    const wt = canvasTexture(1024, 1024, g => {
      g.fillStyle = '#7A5638'; g.fillRect(0, 0, 1024, 1024);
      for (let i = 0; i < 420; i++) {
        const y = r() * 1024, a = 3 + r() * 9, ph = r() * 6;
        g.strokeStyle = `rgba(${r() > 0.5 ? '45,28,16' : '160,118,80'},${0.08 + r() * 0.15})`;
        g.lineWidth = 0.6 + r() * 2.2;
        g.beginPath(); for (let x = 0; x <= 1024; x += 16) g.lineTo(x, y + Math.sin(x / 140 + ph) * a); g.stroke();
      }
    });
    wt.wrapS = wt.wrapT = THREE.RepeatWrapping; wt.repeat.set(3, 3);
    const desk = new THREE.Mesh(new THREE.PlaneGeometry(20, 14), std(0xffffff, 0.55, 0, { map: wt }));
    desk.rotation.x = -Math.PI / 2; desk.position.y = -0.005; desk.receiveShadow = true;

    const mt = canvasTexture(512, 512, m => {
      m.fillStyle = '#46616F'; m.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 9000; i++) { m.fillStyle = r() > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.07)'; m.fillRect(r() * 512, r() * 512, 2, 2); }
      m.strokeStyle = 'rgba(255,255,255,0.1)'; m.lineWidth = 2;
      for (let i = 0; i <= 512; i += 64) { m.beginPath(); m.moveTo(i, 0); m.lineTo(i, 512); m.moveTo(0, i); m.lineTo(512, i); m.stroke(); }
    });
    mt.wrapS = mt.wrapT = THREE.RepeatWrapping; mt.repeat.set(4, 3);
    const esd = new THREE.Mesh(new THREE.BoxGeometry(7.4, 0.01, 5.4), std(0xffffff, 0.9, 0, { map: mt }));
    esd.position.set(0.8, 0.0, 0.4); esd.receiveShadow = true;
    this.scene.add(desk, esd);
  }

  /** Usta asboblari: burama, vintlar, termopasta va antistatik bilaguzuk */
  private buildTools() {
    for (const [name, x, z, turn] of [['Driver', -2.35, 1.35, 1.25], ['Screws', -2.0, -1.0, 0], ['Paste', -2.05, -0.2, 0.7], ['Strap', -1.75, 2.35, 0.25]] as const) {
      const m = models.get(name);
      m.position.set(x, 0.006, z); m.rotation.y = turn;
      this.scene.add(m);
    }
  }

  /** ATX ona plata: Blender modeli va ustidagi bosma yo'lakchalar */
  private buildBoard() {
    const W = 2.42, D = 3.03;
    const board = models.get('Board', { materials: { Rgb: this.glow() } });
    board.position.set(0, 0.05, BOARD_Z);
    const print = canvasTexture(1638, 2048, g => {
      const w = g.canvas.width, h = g.canvas.height;
      const X = (x: number) => ((x + W / 2) / W) * w, Z = (z: number) => ((z - BOARD_Z + D / 2) / D) * h;
      g.fillStyle = '#1A1E22'; g.fillRect(0, 0, w, h);
      // Mis yo'lakchalar: 45° burilishli to'plamlar
      let seed = 9;
      const r = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
      g.lineWidth = 2;
      for (let i = 0; i < 90; i++) {
        const n = 3 + Math.floor(r() * 7), x0 = r() * w, y0 = r() * h, a = Math.floor(r() * 4) * Math.PI / 2, l1 = 60 + r() * 220, l2 = 40 + r() * 120, l3 = 60 + r() * 200, bend = r() > 0.5 ? Math.PI / 4 : -Math.PI / 4;
        g.strokeStyle = r() > 0.5 ? '#2B3339' : '#252C32';
        for (let k = 0; k < n; k++) {
          let x = x0 - Math.sin(a) * k * 7, y = y0 + Math.cos(a) * k * 7;
          g.beginPath(); g.moveTo(x, y);
          for (const [l, t] of [[l1, a], [l2, a + bend], [l3, a]]) { x += Math.cos(t) * l; y += Math.sin(t) * l; g.lineTo(x, y); }
          g.stroke();
          g.fillStyle = '#4A4436'; g.beginPath(); g.arc(x, y, 3.5, 0, 7); g.fill();
        }
      }
      // Yozuvlar (tekstolitdagi oq shrift)
      g.fillStyle = 'rgba(230,234,238,0.85)';
      g.font = '600 30px Onest, system-ui, sans-serif';
      g.fillText('CPU', X(SOCKET.x - 0.42), Z(SOCKET.z + 0.5));
      g.fillText('DIMM', X(DIMM_X[0] + 0.05), Z(DIMM_Z + 0.86));
      g.fillText('PCIE_X16', X(PCIE.x - 0.4), Z(PCIE.z + 0.14));
      g.fillText('M.2', X(M2.x - 0.55), Z(M2.z - 0.16));
      g.fillText('ATX_PWR', X(ATX.x - 0.24), Z(ATX.z + 0.36));
      g.font = '700 46px Onest, system-ui, sans-serif';
      g.fillText('HB-B650', X(0.32), Z(1.17));
      for (const x of [-1.13, 0.2, 1.13]) for (const z of [-1.4, 0.12, 1.28]) {
        g.fillStyle = '#B8A16A'; g.beginPath(); g.arc(X(x), Z(z), 24, 0, 7); g.fill();
        g.fillStyle = '#0d0f11'; g.beginPath(); g.arc(X(x), Z(z), 12, 0, 7); g.fill();
      }
    });
    print.anisotropy = 8;
    const face = new THREE.Mesh(new THREE.PlaneGeometry(W, D), std(0xffffff, 0.5, 0.1, { map: print }));
    face.rotation.x = -Math.PI / 2; face.position.set(0, BOARD_Y + 0.0015, BOARD_Z); face.receiveShadow = true;
    this.scene.add(board, face);

    this.socketLever = models.get('Lever');
    this.socketLever.position.set(SOCKET.x + 0.31, BOARD_Y + 0.045, SOCKET.z + 0.26);
    this.socketLever.rotation.x = -1.1; // ochiq
    // Quvvat chirog'i
    this.powerLed = std(0x103018, 0.3, 0, { emissive: 0x2bff6a, emissiveIntensity: 0 });
    const led = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.015, 0.02), this.powerLed);
    led.position.set(1.1, BOARD_Y + 0.008, 1.2);
    // 24 pinli vilka va simlar o'rami (quvvat bloki ulanganda paydo bo'ladi)
    this.plug = models.get('Plug');
    this.plug.position.set(ATX.x, BOARD_Y + 0.05, ATX.z);
    this.plug.visible = false;
    this.scene.add(this.socketLever, led, this.plug);
    for (let i = 0; i < 12; i++) {
      const row = i % 2, k = (Math.floor(i / 2) - 2.5) / 2.5, spread = k * 0.2, dx = row * 0.045 - 0.022;
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(PSU_SPOT.x - 0.72, 0.4 + row * 0.04, PSU_SPOT.z - 0.25 + k * 0.09),
        new THREE.Vector3(1.85, 0.42 + row * 0.05, 0.02 + k * 0.1),
        new THREE.Vector3(1.5, 0.62 + row * 0.05, ATX.z + 0.04 + spread * 0.8),
        new THREE.Vector3(ATX.x + 0.1 + dx, 0.55 + row * 0.03, ATX.z + spread),
        new THREE.Vector3(ATX.x + dx, 0.24, ATX.z + spread),
      ]);
      const geo = new THREE.TubeGeometry(curve, 48, 0.021, 8, false);
      geo.setDrawRange(0, 0);
      const wire = new THREE.Mesh(geo, std(i % 5 === 1 ? 0x8d949b : 0x1b1e22, 0.75));
      wire.castShadow = true;
      this.cable.push(wire);
      this.scene.add(wire);
    }
  }

  /** RGB chiziq: kompyuter yonmaguncha o'chiq turadi */
  private glow() {
    const m = std(0x2a2d31, 0.3, 0, { emissive: 0x000000 });
    this.rgb.push(m);
    return m;
  }

  /** Aylanadigan parrak: r — radiusi (1 birlik = 10 sm) */
  private rotor(parent: THREE.Group, r: number, x: number, y: number, z: number, up = false) {
    const f = models.get('Rotor');
    f.scale.set(r / 0.511, r / 0.511, Math.min(1, r / 0.511));
    f.position.set(x, y, z);
    if (up) f.rotation.x = -Math.PI / 2;
    this.fans.push(f);
    parent.add(f);
  }

  private buildMonitor() {
    const g = new THREE.Group();
    g.position.set(0.3, 0, -2.45);
    g.add(models.get('Monitor'));
    this.screenTex = canvasTexture(1024, 576, () => {});
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(3.24, 1.82), new THREE.MeshBasicMaterial({ map: this.screenTex, toneMapped: false }));
    screen.position.set(0, 1.45, 0.041);
    g.add(screen);
    this.scene.add(g);
    this.drawScreen([], 'off');
  }

  private drawScreen(lines: string[], mode: 'off' | 'bios') {
    const c = this.screenTex.image as HTMLCanvasElement, g = c.getContext('2d')!;
    g.fillStyle = mode === 'off' ? '#07090b' : '#061026';
    g.fillRect(0, 0, c.width, c.height);
    if (mode === 'off') {
      g.fillStyle = 'rgba(200,210,225,0.35)';
      g.font = '500 34px Onest, system-ui, sans-serif';
      g.textAlign = 'center';
      g.fillText("Signal yo'q", c.width / 2, c.height / 2);
      g.textAlign = 'left';
    } else {
      g.font = '500 30px ui-monospace, Consolas, monospace';
      lines.forEach((l, i) => {
        g.fillStyle = l.endsWith('OK') ? '#9BE8B0' : i === 0 ? '#FFFFFF' : '#C9D6F0';
        g.fillText(l, 64, 130 + i * 52);
      });
    }
    this.screenTex.needsUpdate = true;
  }

  private buildCpu(): Part {
    return { group: models.get('Cpu'), tray: { p: new THREE.Vector3(2.0, 0.006, -1.45), r: new THREE.Euler(0, 0.3, 0) }, installed: { p: SOCKET.clone().setY(BOARD_Y + 0.029), r: new THREE.Euler() }, show: 1.8 };
  }

  /** Minora sovutgich: alyuminiy qovurg'alar, mis quvurlar, 12 sm ventilyator */
  private buildCooler(): Part {
    const g = models.get('Cooler', { materials: { Rgb: this.glow() } });
    this.rotor(g, 0.51, 0, 0.835, 0.365);
    return { group: g, tray: { p: new THREE.Vector3(2.85, -0.035, -1.5), r: new THREE.Euler(0, -0.4, 0) }, installed: { p: SOCKET.clone().setY(BOARD_Y + 0.034), r: new THREE.Euler() }, show: 0.8 };
  }

  /** Ikki xotira moduli: mikrosxemalar, radiator va RGB chiziq */
  private buildRam(): Part {
    const g = new THREE.Group();
    for (const dx of [0, DIMM_X[3] - DIMM_X[1]]) {
      const stick = models.get('Ram', { materials: { Rgb: this.glow() } });
      stick.position.x = dx;
      g.add(stick);
    }
    return {
      group: g,
      tray: { p: new THREE.Vector3(2.15, 0.012, 2.0), r: new THREE.Euler(0, 1.25, 0) },
      installed: { p: new THREE.Vector3(DIMM_X[1], BOARD_Y + 0.025, DIMM_Z), r: new THREE.Euler() },
      show: 1.05,
    };
  }

  private buildSsd(): Part {
    return { group: models.get('Nvme'), tray: { p: new THREE.Vector3(2.0, 0.012, -0.85), r: new THREE.Euler(0, 0.2, 0) }, installed: { p: M2.clone().setY(BOARD_Y + 0.036), r: new THREE.Euler() }, show: 1.6 };
  }

  /** Ikki ventilyatorli videokarta. Mahalliy o'qlar: x — uzunlik, y — platadan yuqoriga, ventilyatorlar +z da */
  private buildGpu(): Part {
    const g = models.get('Gpu', { materials: { Rgb: this.glow() } });
    for (const x of [-0.675, 0.675]) this.rotor(g, 0.45, x, 0.65, 0.15);
    return {
      group: g,
      tray: { p: new THREE.Vector3(0.1, 0.23, 2.72), r: new THREE.Euler(-Math.PI / 2, 0, 0) },
      installed: { p: new THREE.Vector3(PCIE.x + 0.75, BOARD_Y, PCIE.z + 0.165), r: new THREE.Euler() },
      show: 0.52,
    };
  }

  private buildPsu(): Part {
    const g = models.get('Psu');
    this.rotor(g, 0.54, 0, 0.445, 0, true);
    return { group: g, tray: { p: PSU_SPOT.clone(), r: new THREE.Euler() }, installed: { p: PSU_SPOT.clone(), r: new THREE.Euler() }, show: 0.75 };
  }

  // ── Harakatlar ──────────────────────────────────────────────

  /** Qismni kameraga yaqinlashtirib, sekin aylantirib ko'rsatish */
  present(id: PartId): Promise<void> {
    const p = this.parts[id], sp = this.speed;
    this.idle?.kill();
    const dir = this.camLook.clone().sub(this.camBase).normalize();
    const at = this.camBase.clone().add(dir.multiplyScalar(this.camBase.distanceTo(this.camLook) * 0.5));
    at.y -= 0.15;
    const tl = gsap.timeline();
    tl.to(p.group.position, { x: at.x, y: at.y, z: at.z, duration: 0.8 * sp, ease: 'power3.inOut' }, 0)
      .to(p.group.scale, { x: p.show, y: p.show, z: p.show, duration: 0.8 * sp, ease: 'power3.inOut' }, 0)
      .to(p.group.rotation, { x: id === 'gpu' ? 0.15 : 0.5, y: 0.4, z: 0, duration: 0.8 * sp, ease: 'power3.inOut' }, 0);
    return new Promise(res => tl.eventCallback('onComplete', () => {
      if (sp === 1) this.idle = gsap.to(p.group.rotation, { y: '+=' + Math.PI * 2, duration: 14, repeat: -1, ease: 'none' });
      res();
    }));
  }

  /** O'rnatish bosqichi: qism uyalarni yopmasligi uchun ekranning yuqori o'ng burchagiga suriladi */
  hold(id: PartId) {
    const p = this.parts[id];
    const cam = this.camera.clone();
    cam.position.copy(this.camBase); cam.lookAt(this.camLook); cam.updateMatrixWorld();
    const dir = new THREE.Vector3(this.camera.aspect < 0.9 ? 0.45 : 0.62, 0.55, 0.5).unproject(cam).sub(cam.position).normalize();
    const at = cam.position.clone().add(dir.multiplyScalar(this.camBase.distanceTo(this.camLook) * 0.42));
    gsap.to(p.group.position, { x: at.x, y: at.y, z: at.z, duration: 0.6 * this.speed, ease: 'power2.inOut' });
    gsap.to(p.group.scale, { x: p.show * 0.5, y: p.show * 0.5, z: p.show * 0.5, duration: 0.6 * this.speed, ease: 'power2.inOut' });
  }

  /** Noto'g'ri uya: qism biroz silkinadi */
  shake(id: PartId) {
    const p = this.parts[id];
    if (this.speed < 1) return;
    gsap.fromTo(p.group.position, { x: p.group.position.x - 0.04 }, { x: p.group.position.x, duration: 0.4, ease: 'elastic.out(1.2, 0.3)' });
  }

  /** Uyaga o'rnatish: yuqoridan tushadi, qisqichlar yopiladi */
  install(id: PartId): Promise<void> {
    const p = this.parts[id], sp = this.speed;
    this.idle?.kill();
    const above = p.installed.p.clone().setY(p.installed.p.y + (id === 'gpu' ? 1.4 : id === 'psu' ? 0.6 : 0.8));
    const tl = gsap.timeline();
    tl.to(p.group.scale, { x: 1, y: 1, z: 1, duration: 0.7 * sp, ease: 'power2.inOut' }, 0)
      .to(p.group.rotation, { x: p.installed.r.x, y: p.installed.r.y, z: p.installed.r.z, duration: 0.7 * sp, ease: 'power2.inOut' }, 0)
      .to(p.group.position, { x: above.x, y: above.y, z: above.z, duration: 0.7 * sp, ease: 'power2.inOut' }, 0)
      .to(p.group.position, { y: p.installed.p.y, duration: 0.45 * sp, ease: 'power2.in' }, 0.75 * sp)
      .to(p.group.position, { y: p.installed.p.y + 0.012, duration: 0.08 * sp, yoyo: true, repeat: 1 }, 1.2 * sp);
    if (id === 'cpu') tl.to(this.socketLever.rotation, { x: 0, duration: 0.35 * sp, ease: 'power2.inOut' }, 1.35 * sp);
    if (id === 'psu') {
      const total = this.cable[0].geometry.index?.count ?? 0, prog = { c: 0 };
      tl.to(prog, { c: total, duration: 1 * sp, ease: 'power2.inOut', onUpdate: () => this.cable.forEach(w => w.geometry.setDrawRange(0, Math.floor(prog.c / 3) * 3)) }, 1.25 * sp)
        .set(this.plug, { visible: true }, 2 * sp)
        .fromTo(this.plug.position, { y: BOARD_Y + 0.2 }, { y: BOARD_Y + 0.05, duration: 0.25 * sp, ease: 'power2.in' }, 2 * sp);
    }
    tl.to({}, { duration: 0.15 * sp });
    return new Promise(res => tl.eventCallback('onComplete', () => res()));
  }

  /** Kompyuterni yoqish: chiroq, ventilyatorlar, RGB va BIOS ekrani */
  boot(lines: string[]): Promise<void> {
    const sp = this.speed;
    this.booted = true;
    gsap.to(this.powerLed, { emissiveIntensity: 2.5, duration: 0.2 * sp });
    const tl = gsap.timeline();
    // Kamera monitorga ko'tariladi: yonish lahzasi ekranda ko'rinsin
    tl.to(this.camLook, { y: '+=0.9', z: '-=1.2', duration: 1.2 * sp, ease: 'power2.inOut' }, 0);
    tl.to(this.camBase, { y: '-=1.2', duration: 1.2 * sp, ease: 'power2.inOut' }, 0);
    for (let i = 1; i <= lines.length; i++) tl.call(() => this.drawScreen(lines.slice(0, i), 'bios'), [], 0.4 * sp + (i - 1) * 0.45 * sp);
    tl.to({}, { duration: 0.4 * sp });
    return new Promise(res => tl.eventCallback('onComplete', () => res()));
  }

  reset() {
    this.idle?.kill();
    this.booted = false;
    this.powerLed.emissiveIntensity = 0;
    this.rgb.forEach(m => m.emissive.setHex(0x000000));
    for (const p of Object.values(this.parts)) {
      gsap.killTweensOf([p.group.position, p.group.rotation, p.group.scale]);
      p.group.position.copy(p.tray.p); p.group.rotation.copy(p.tray.r); p.group.scale.setScalar(1);
    }
    this.socketLever.rotation.x = -1.1;
    gsap.killTweensOf([this.camLook, this.camBase]);
    const rect = this.canvas.getBoundingClientRect();
    this.resize(rect.width, rect.height);
    gsap.killTweensOf(this.plug.position);
    this.plug.visible = false;
    this.cable.forEach(w => w.geometry.setDrawRange(0, 0));
    this.drawScreen([], 'off');
  }

  resize(width: number, height: number) {
    if (!width || !height) return;
    this.renderer.setSize(width, height, false);
    const aspect = width / height;
    this.camera.aspect = aspect;
    const portrait = aspect < 0.9;
    // Plata va yonidagi qismlar ko'rinadi; telefonda — asosan plata
    const halfW = portrait ? 1.9 : 3.3;
    const v = THREE.MathUtils.degToRad(this.camera.fov / 2);
    const dist = Math.max(2.6 / Math.tan(v), halfW / (Math.tan(v) * aspect)) * 0.95;
    const dir = new THREE.Vector3(0, 0.85, 0.95).normalize();
    this.camLook.set(portrait ? 0.1 : 0.55, 0.15, portrait ? 0.0 : -0.1);
    this.camBase.copy(this.camLook).add(dir.multiplyScalar(dist));
    this.camera.updateProjectionMatrix();
  }

  /** Uyalarning ekrandagi joyi (HTML tugmalar uchun), canvas pikselida */
  slotAnchors(): Record<SlotId, { x: number; y: number }> {
    const cam = this.camera.clone();
    cam.position.copy(this.camBase);
    cam.lookAt(this.camLook);
    cam.updateMatrixWorld();
    const r = this.canvas.getBoundingClientRect();
    const out = {} as Record<SlotId, { x: number; y: number }>;
    for (const [k, p] of Object.entries(SLOT_POINTS) as [SlotId, THREE.Vector3][]) {
      const v = p.clone().project(cam);
      out[k] = { x: ((v.x + 1) / 2) * r.width, y: ((1 - v.y) / 2) * r.height };
    }
    return out;
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.idle?.kill();
    gsap.killTweensOf([this.intro, this.powerLed, this.socketLever.rotation, this.plug.position, ...Object.values(this.parts).flatMap(p => [p.group.position, p.group.rotation, p.group.scale])]);
    this.scene.traverse(o => {
      const m = o as THREE.Mesh;
      if (m.geometry && !isShared(m.geometry)) m.geometry.dispose();
      const mat = m.material as THREE.Material | THREE.Material[] | undefined;
      (Array.isArray(mat) ? mat : mat ? [mat] : []).forEach(x => { if (!isShared(x)) { (x as THREE.MeshStandardMaterial).map?.dispose(); x.dispose(); } });
    });
    this.env.dispose();
    models.release();
    this.renderer.dispose();
  }
}
