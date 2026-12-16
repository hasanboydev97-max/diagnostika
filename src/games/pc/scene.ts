/**
 * «Kompyuterni yig'ish» 3D sahnasi: antistatik gilamchadagi ATX ona plata, qismlar, quvvat bloki va monitor (Three.js);
 * qismni ko'rsatish, uyaga o'rnatish va kompyuter yonishi (GSAP). Faqat shu o'yin ochilganda yuklanadi.
 * Masshtab: 1 birlik = 10 sm (ATX plata 30,5 × 24,4 sm).
 */
import * as THREE from 'three';
import gsap from 'gsap';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { PartId, SlotId } from './engine';

const BOARD_Y = 0.06; // plata yuzasi
const SOCKET = new THREE.Vector3(-0.45, BOARD_Y, -0.35);
const DIMM_X = [0.28, 0.41, 0.54, 0.67];
const DIMM_Z = -0.3;
const PCIE = new THREE.Vector3(-0.6, BOARD_Y, 0.42);
const M2 = new THREE.Vector3(-0.55, BOARD_Y, 0.88);
const ATX = new THREE.Vector3(1.38, BOARD_Y, -0.3);
const PSU_SPOT = new THREE.Vector3(2.75, 0.43, 0.35);

export const SLOT_POINTS: Record<SlotId, THREE.Vector3> = {
  socket: SOCKET.clone().setY(BOARD_Y + 0.05),
  dimm: new THREE.Vector3((DIMM_X[0] + DIMM_X[3]) / 2, BOARD_Y + 0.05, DIMM_Z),
  m2: M2.clone().setY(BOARD_Y + 0.03),
  pcie: PCIE.clone().setY(BOARD_Y + 0.05),
  atx24: ATX.clone().setY(BOARD_Y + 0.1),
};

const mk = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
function tex(cv: HTMLCanvasElement) { const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
const std = (color: number, roughness = 0.5, metalness = 0, extra: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
function box(w: number, h: number, d: number, mat: THREE.Material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  return m;
}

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
  private socketLever!: THREE.Group;
  private screenCv = mk(1024, 576);
  private screenTex!: THREE.CanvasTexture;
  private cable!: THREE.Mesh;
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
    const loop = (now: number) => {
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
    const wood = mk(1024, 1024), g = wood.getContext('2d')!;
    g.fillStyle = '#7A5638'; g.fillRect(0, 0, 1024, 1024);
    let seed = 3;
    const r = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
    for (let i = 0; i < 300; i++) {
      const y = r() * 1024, a = 3 + r() * 9, ph = r() * 6;
      g.strokeStyle = `rgba(${r() > 0.5 ? '45,28,16' : '160,118,80'},${0.08 + r() * 0.15})`;
      g.lineWidth = 0.6 + r() * 2.2;
      g.beginPath(); for (let x = 0; x <= 1024; x += 16) g.lineTo(x, y + Math.sin(x / 140 + ph) * a); g.stroke();
    }
    const wt = tex(wood); wt.wrapS = wt.wrapT = THREE.RepeatWrapping; wt.repeat.set(3, 3);
    const desk = new THREE.Mesh(new THREE.PlaneGeometry(20, 14), std(0xffffff, 0.6, 0, { map: wt }));
    desk.rotation.x = -Math.PI / 2; desk.position.y = -0.005; desk.receiveShadow = true;

    const mat = mk(512, 512), m = mat.getContext('2d')!;
    m.fillStyle = '#4F6B7A'; m.fillRect(0, 0, 512, 512);
    m.strokeStyle = 'rgba(255,255,255,0.08)'; m.lineWidth = 2;
    for (let i = 0; i <= 512; i += 64) { m.beginPath(); m.moveTo(i, 0); m.lineTo(i, 512); m.moveTo(0, i); m.lineTo(512, i); m.stroke(); }
    const mt = tex(mat); mt.wrapS = mt.wrapT = THREE.RepeatWrapping; mt.repeat.set(4, 3);
    const esd = new THREE.Mesh(new THREE.BoxGeometry(7.4, 0.01, 5.4), std(0xffffff, 0.9, 0, { map: mt }));
    esd.position.set(0.8, 0.0, 0.4); esd.receiveShadow = true;
    this.scene.add(desk, esd);
  }

  /** ATX ona plata: qora tekstolit, yo'lakchalar, uyalar, radiatorlar */
  private buildBoard() {
    const W = 3.05, D = 2.44;
    const cv = mk(2048, 1638), g = cv.getContext('2d')!;
    const X = (x: number) => ((x + W / 2) / W) * cv.width, Z = (z: number) => ((z + D / 2) / D) * cv.height;
    g.fillStyle = '#1A1E22'; g.fillRect(0, 0, cv.width, cv.height);
    // Mis yo'lakchalar
    let seed = 9;
    const r = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
    g.lineWidth = 2;
    for (let i = 0; i < 420; i++) {
      g.strokeStyle = `rgba(${r() > 0.5 ? '60,72,80' : '44,52,58'},0.9)`;
      let x = r() * cv.width, y = r() * cv.height;
      g.beginPath(); g.moveTo(x, y);
      for (let k = 0; k < 3; k++) { if (r() > 0.5) x += (r() - 0.5) * 300; else y += (r() - 0.5) * 300; g.lineTo(x, y); }
      g.stroke();
    }
    // Yozuvlar (tekstolitdagi oq shrift)
    g.fillStyle = 'rgba(230,234,238,0.85)';
    g.font = '600 30px Onest, system-ui, sans-serif';
    g.fillText('CPU', X(SOCKET.x - 0.18), Z(SOCKET.z - 0.33));
    g.fillText('DIMM', X(DIMM_X[0] - 0.05), Z(-1.05));
    g.fillText('PCIE_X16', X(PCIE.x - 0.45), Z(PCIE.z - 0.1));
    g.fillText('M.2', X(M2.x - 0.4), Z(M2.z - 0.1));
    g.fillText('ATX_PWR', X(ATX.x - 0.3), Z(ATX.z - 0.35));
    g.font = '700 46px Onest, system-ui, sans-serif';
    g.fillText('HB-B650', X(0.55), Z(0.75));
    // Mahkamlash teshiklari
    for (const [x, z] of [[-1.35, -1.05], [1.35, -1.05], [-1.35, 1.05], [1.35, 1.05], [0.2, 0.2], [-1.35, 0.0]]) {
      g.fillStyle = '#B8A16A'; g.beginPath(); g.arc(X(x), Z(z), 22, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#0d0f11'; g.beginPath(); g.arc(X(x), Z(z), 12, 0, Math.PI * 2); g.fill();
    }
    const pcb = box(W, 0.016, D, std(0xffffff, 0.55, 0.1, { map: tex(cv) }), 0, BOARD_Y - 0.008, 0);
    this.scene.add(pcb);
    for (const [x, z] of [[-1.35, -1.05], [1.35, -1.05], [-1.35, 1.05], [1.35, 1.05]]) this.scene.add(box(0.06, BOARD_Y - 0.016, 0.06, std(0xb8a16a, 0.3, 1), x, (BOARD_Y - 0.016) / 2, z));

    const metal = std(0x4b525a, 0.35, 0.9);
    const darkMetal = std(0x2c3137, 0.4, 0.85);
    // Socket: plastik ramka, kontakt maydoni va metall qisqich
    const sock = new THREE.Group();
    sock.position.copy(SOCKET);
    sock.add(box(0.5, 0.03, 0.5, std(0xd8cfb8, 0.6), 0, 0.015, 0));
    const pins = mk(256, 256), pg = pins.getContext('2d')!;
    pg.fillStyle = '#6b5a35'; pg.fillRect(0, 0, 256, 256);
    pg.fillStyle = '#d9b45a';
    for (let x = 6; x < 256; x += 8) for (let y = 6; y < 256; y += 8) pg.fillRect(x, y, 3, 3);
    sock.add(box(0.38, 0.032, 0.38, std(0xffffff, 0.35, 0.8, { map: tex(pins) }), 0, 0.016, 0));
    const plate = new THREE.Mesh(new THREE.TorusGeometry(0.235, 0.012, 4, 4), std(0xc9ced4, 0.25, 1));
    plate.rotation.set(Math.PI / 2, 0, Math.PI / 4);
    plate.position.y = 0.04;
    sock.add(plate);
    this.socketLever = new THREE.Group();
    this.socketLever.position.set(0.28, 0.04, 0.24);
    const leverGeo = new THREE.CylinderGeometry(0.008, 0.008, 0.48, 8);
    leverGeo.rotateX(Math.PI / 2); leverGeo.translate(0, 0, -0.24);
    this.socketLever.add(new THREE.Mesh(leverGeo, std(0xc9ced4, 0.25, 1)));
    this.socketLever.rotation.x = -1.1; // ochiq
    sock.add(this.socketLever);
    this.scene.add(sock);

    // VRM radiatorlari
    this.scene.add(box(0.22, 0.22, 1.0, darkMetal, SOCKET.x - 0.5, BOARD_Y + 0.11, SOCKET.z - 0.05));
    this.scene.add(box(0.9, 0.22, 0.2, darkMetal, SOCKET.x + 0.05, BOARD_Y + 0.11, SOCKET.z - 0.55));
    for (let i = 0; i < 6; i++) this.scene.add(box(0.012, 0.05, 0.9, metal, SOCKET.x - 0.58 + i * 0.03, BOARD_Y + 0.245, SOCKET.z - 0.05));
    // Orqa I/O qopqog'i
    this.scene.add(box(0.28, 0.42, 0.85, std(0x23272c, 0.35, 0.6), -1.38, BOARD_Y + 0.21, -0.55));

    // DIMM uyalari
    DIMM_X.forEach((x, i) => {
      this.scene.add(box(0.07, 0.08, 1.36, std(i % 2 ? 0x2b2f34 : 0x8c939b, 0.55), x, BOARD_Y + 0.04, DIMM_Z));
      for (const e of [-1, 1]) this.scene.add(box(0.07, 0.1, 0.05, std(0x8c939b, 0.5), x, BOARD_Y + 0.05, DIMM_Z + e * 0.7));
    });
    // 24 pinli ulagich
    const atxCv = mk(64, 256), ag = atxCv.getContext('2d')!;
    ag.fillStyle = '#16181b'; ag.fillRect(0, 0, 64, 256);
    ag.fillStyle = '#050607';
    for (let c = 0; c < 2; c++) for (let rI = 0; rI < 12; rI++) ag.fillRect(8 + c * 28, 6 + rI * 20.5, 20, 15);
    const atx = box(0.14, 0.13, 0.55, [std(0x16181b), std(0x16181b), std(0xffffff, 0.6, 0, { map: tex(atxCv) }), std(0x16181b), std(0x16181b), std(0x16181b)] as unknown as THREE.Material, ATX.x, BOARD_Y + 0.065, ATX.z);
    this.scene.add(atx);
    // PCIe x16 (metall bilan kuchaytirilgan) va x1
    this.scene.add(box(0.95, 0.075, 0.07, std(0x9aa1a9, 0.3, 0.9), PCIE.x, BOARD_Y + 0.037, PCIE.z));
    this.scene.add(box(0.3, 0.07, 0.06, std(0x2b2f34, 0.55), PCIE.x - 0.3, BOARD_Y + 0.035, PCIE.z + 0.62));
    // M.2 ulagichi va vint ustuni
    this.scene.add(box(0.06, 0.04, 0.22, std(0x22262a, 0.5), M2.x - 0.42, BOARD_Y + 0.02, M2.z));
    this.scene.add(box(0.04, 0.04, 0.04, std(0xb8a16a, 0.3, 1), M2.x + 0.4, BOARD_Y + 0.02, M2.z));
    // Chipset radiatori va BIOS batareyasi
    this.scene.add(box(0.5, 0.08, 0.5, darkMetal, 0.55, BOARD_Y + 0.04, 0.75));
    const batt = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.03, 32), std(0xd5d9de, 0.2, 1));
    batt.position.set(0.95, BOARD_Y + 0.015, 0.2);
    this.scene.add(batt);
    // Kondensatorlar (bitta InstancedMesh)
    const caps = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.028, 0.028, 0.08, 14), std(0x3a3d42, 0.3, 0.8), 18);
    const m4 = new THREE.Matrix4();
    for (let i = 0; i < 18; i++) {
      const [x, z] = i < 10 ? [SOCKET.x - 0.3 + i * 0.065, SOCKET.z + 0.36] : [SOCKET.x + 0.36, SOCKET.z - 0.25 + (i - 10) * 0.07];
      m4.makeTranslation(x, BOARD_Y + 0.04, z);
      caps.setMatrixAt(i, m4);
    }
    caps.castShadow = true;
    this.scene.add(caps);
    // Quvvat chirog'i
    this.powerLed = std(0x103018, 0.3, 0, { emissive: 0x2bff6a, emissiveIntensity: 0 });
    const led = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.015, 0.02), this.powerLed);
    led.position.set(1.25, BOARD_Y + 0.008, 1.0);
    this.scene.add(led);

    // Quvvat kabeli (keyin chiziladi)
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(PSU_SPOT.x - 0.76, 0.25, PSU_SPOT.z - 0.3),
      new THREE.Vector3(2.0, 0.45, -0.1),
      new THREE.Vector3(1.75, 0.5, ATX.z),
      new THREE.Vector3(ATX.x + 0.25, 0.3, ATX.z),
      new THREE.Vector3(ATX.x + 0.02, 0.16, ATX.z),
    ]);
    const cg = new THREE.TubeGeometry(curve, 96, 0.05, 12, false);
    cg.setDrawRange(0, 0);
    this.cable = new THREE.Mesh(cg, std(0x15171a, 0.7));
    this.cable.castShadow = true;
    this.scene.add(this.cable);
  }

  private buildMonitor() {
    const g = new THREE.Group();
    g.position.set(0.3, 0, -2.3);
    g.add(box(3.4, 1.95, 0.08, std(0x15171a, 0.35, 0.4), 0, 1.45, 0));
    this.screenTex = tex(this.screenCv);
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(3.24, 1.82), new THREE.MeshBasicMaterial({ map: this.screenTex, toneMapped: false }));
    screen.position.set(0, 1.45, 0.041);
    g.add(screen);
    g.add(box(0.12, 0.5, 0.12, std(0x2a2e33, 0.3, 0.9), 0, 0.28, -0.1));
    g.add(box(1.1, 0.04, 0.6, std(0x2a2e33, 0.3, 0.9), 0, 0.02, -0.05));
    this.scene.add(g);
    this.drawScreen([], 'off');
  }

  private drawScreen(lines: string[], mode: 'off' | 'bios') {
    const c = this.screenCv, g = c.getContext('2d')!;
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
    const g = new THREE.Group();
    g.add(box(0.37, 0.012, 0.37, std(0x2f6b3a, 0.5), 0, 0.006, 0));
    const ihsCv = mk(256, 256), c = ihsCv.getContext('2d')!;
    const grd = c.createLinearGradient(0, 0, 256, 256);
    grd.addColorStop(0, '#d9dde2'); grd.addColorStop(1, '#aeb4bb');
    c.fillStyle = grd; c.fillRect(0, 0, 256, 256);
    c.fillStyle = 'rgba(60,66,74,0.7)'; c.font = '600 22px Onest, system-ui, sans-serif';
    c.fillText('HB CORE 8', 40, 110); c.font = '500 16px Onest, system-ui, sans-serif'; c.fillText('3.6 GHz', 40, 140);
    c.fillStyle = '#c9a43a'; c.beginPath(); c.moveTo(14, 242); c.lineTo(40, 242); c.lineTo(14, 216); c.fill(); // uchburchak belgi
    const ihs = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.03, 0.3), [0, 0, 1, 0, 0, 0].map(i => i ? std(0xffffff, 0.3, 0.9, { map: tex(ihsCv) }) : std(0xb9bec4, 0.3, 0.9)));
    ihs.position.y = 0.027; ihs.castShadow = true;
    g.add(ihs);
    return { group: g, tray: { p: new THREE.Vector3(2.0, 0.01, -1.55), r: new THREE.Euler(0, 0.3, 0) }, installed: { p: SOCKET.clone().setY(BOARD_Y + 0.02), r: new THREE.Euler() }, show: 1.8 };
  }

  private makeFan(size: number, color = 0x1c1f23) {
    const f = new THREE.Group();
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(size * 0.16, size * 0.16, size * 0.12, 24), std(0x25292e, 0.4));
    hub.rotation.x = Math.PI / 2;
    f.add(hub);
    // Parraklar ventilyator tekisligida (XY), har biri o'z o'qi atrofida qiya
    const bladeGeo = new THREE.BoxGeometry(size * 0.36, size * 0.16, size * 0.012);
    bladeGeo.translate(size * 0.24, 0, 0);
    const bladeMat = std(color, 0.45);
    for (let i = 0; i < 7; i++) {
      const holder = new THREE.Group();
      holder.rotation.z = (i / 7) * Math.PI * 2;
      const b = new THREE.Mesh(bladeGeo, bladeMat);
      b.rotation.x = 0.45;
      b.castShadow = true;
      holder.add(b);
      f.add(holder);
    }
    this.fans.push(f);
    return f;
  }

  /** Minora sovutgich: alyuminiy qovurg'alar, mis quvurlar, 12 sm ventilyator */
  private buildCooler(): Part {
    const g = new THREE.Group();
    g.add(box(0.34, 0.06, 0.34, std(0xc0805a, 0.3, 1), 0, 0.03, 0)); // mis asos
    const al = std(0xd0d5da, 0.35, 1);
    const fins = new THREE.InstancedMesh(new THREE.BoxGeometry(0.62, 0.008, 0.26), al, 30);
    const m = new THREE.Matrix4();
    for (let i = 0; i < 30; i++) { m.makeTranslation(0, 0.26 + i * 0.021, 0); fins.setMatrixAt(i, m); }
    fins.castShadow = true;
    g.add(fins);
    for (const x of [-0.18, -0.06, 0.06, 0.18]) {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.9, 12), std(0xc0805a, 0.25, 1));
      pipe.position.set(x, 0.5, 0); pipe.castShadow = true;
      g.add(pipe);
    }
    g.add(box(0.62, 0.6, 0.04, std(0x2a2e33, 0.5), 0, 0.57, 0.16)); // ventilyator ramkasi
    const fan = this.makeFan(0.56, 0x3a4047);
    fan.position.set(0, 0.57, 0.19);
    g.add(fan);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.012, 8, 48), std(0x111111, 0.4, 0, { emissive: 0x000000 }));
    ring.position.set(0, 0.57, 0.19);
    this.rgb.push(ring.material as THREE.MeshStandardMaterial);
    g.add(ring);
    return { group: g, tray: { p: new THREE.Vector3(2.75, 0.0, -1.55), r: new THREE.Euler(0, -0.4, 0) }, installed: { p: SOCKET.clone().setY(BOARD_Y + 0.05), r: new THREE.Euler(0, 0, 0) }, show: 1.05 };
  }

  /** Ikki xotira moduli: yashil plata, mikrosxemalar, radiator va RGB chiziq */
  private buildRam(): Part {
    const g = new THREE.Group();
    for (const dx of [0, DIMM_X[3] - DIMM_X[1]]) {
      const stick = new THREE.Group();
      stick.position.x = dx;
      stick.add(box(0.012, 0.31, 1.33, std(0x1f6b3a, 0.5), 0, 0.155, 0));
      stick.add(box(0.05, 0.27, 1.3, std(0x30353c, 0.35, 0.85), 0, 0.17, 0)); // radiator
      stick.add(box(0.045, 0.012, 1.33, std(0xd8b04a, 0.3, 1), 0, 0.006, 0)); // oltin kontaktlar
      const strip = std(0x222222, 0.3, 0, { emissive: 0x000000 });
      this.rgb.push(strip);
      stick.add(box(0.05, 0.04, 1.26, strip, 0, 0.325, 0));
      g.add(stick);
    }
    return {
      group: g,
      tray: { p: new THREE.Vector3(3.55, 0.03, -1.4), r: new THREE.Euler(0, Math.PI / 2, Math.PI / 2) },
      installed: { p: new THREE.Vector3(DIMM_X[1], BOARD_Y + 0.05, DIMM_Z), r: new THREE.Euler() },
      show: 1.05,
    };
  }

  private buildSsd(): Part {
    const g = new THREE.Group();
    g.add(box(0.8, 0.008, 0.22, std(0x1b2a20, 0.5), 0, 0.004, 0));
    const lbl = mk(512, 140), c = lbl.getContext('2d')!;
    c.fillStyle = '#20252b'; c.fillRect(0, 0, 512, 140);
    c.fillStyle = '#e9edf1'; c.font = '700 40px Onest, system-ui, sans-serif'; c.fillText('HB NVMe', 28, 62);
    c.font = '500 28px Onest, system-ui, sans-serif'; c.fillStyle = '#a9b3bd'; c.fillText('512 GB  M.2 2280', 28, 108);
    g.add(box(0.62, 0.012, 0.2, [0, 0, 1, 0, 0, 0].map(i => i ? std(0xffffff, 0.6, 0, { map: tex(lbl) }) : std(0x20252b, 0.6)) as unknown as THREE.Material, 0.04, 0.012, 0));
    g.add(box(0.03, 0.006, 0.2, std(0xd8b04a, 0.3, 1), -0.39, 0.004, 0));
    return { group: g, tray: { p: new THREE.Vector3(2.0, 0.01, -0.95), r: new THREE.Euler(0, 0.2, 0) }, installed: { p: M2.clone().setY(BOARD_Y + 0.03), r: new THREE.Euler() }, show: 1.6 };
  }

  /** Ikki slotli videokarta: qobiq, ikki ventilyator, orqa plastina, oltin kontaktlar */
  private buildGpu(): Part {
    const g = new THREE.Group();
    // Mahalliy o'qlar: x — uzunlik, y — balandlik (platadan yuqoriga), z — qalinlik (ventilyatorlar +z da)
    g.add(box(2.45, 1.05, 0.02, std(0x1d2a22, 0.5), 0, 0.6, -0.12)); // plata
    g.add(box(2.45, 1.05, 0.02, std(0x2c3036, 0.3, 0.9), 0, 0.6, -0.15)); // orqa plastina
    const shroud = box(2.42, 1.02, 0.26, std(0x30353c, 0.35, 0.7), 0, 0.6, 0.02);
    g.add(shroud);
    for (const x of [-0.55, 0.55]) {
      const hole = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.44, 0.02, 48), std(0x0e1012, 0.6));
      hole.rotation.x = Math.PI / 2; hole.position.set(x, 0.6, 0.155);
      g.add(hole);
      const fan = this.makeFan(0.82, 0x2a2e33);
      fan.position.set(x, 0.6, 0.17);
      g.add(fan);
    }
    const strip = std(0x222222, 0.3, 0, { emissive: 0x000000 });
    this.rgb.push(strip);
    g.add(box(1.8, 0.03, 0.02, strip, 0.1, 1.13, 0.0));
    g.add(box(0.85, 0.06, 0.012, std(0xd8b04a, 0.3, 1), -0.25, 0.03, -0.12)); // PCIe kontaktlari
    g.add(box(0.04, 1.2, 0.42, std(0xb9bec4, 0.3, 1), -1.25, 0.62, -0.02)); // metall planka
    // O'rnatilganda kontaktlar PCIe uyasi ustida: kartaning chap qismi uyaga to'g'ri keladi
    return {
      group: g,
      tray: { p: new THREE.Vector3(0.1, 0.16, 2.55), r: new THREE.Euler(-Math.PI / 2, 0, 0) },
      installed: { p: new THREE.Vector3(PCIE.x + 0.25, BOARD_Y + 0.01, PCIE.z + 0.12), r: new THREE.Euler() },
      show: 0.52,
    };
  }

  private buildPsu(): Part {
    const g = new THREE.Group();
    g.add(box(1.5, 0.86, 1.4, std(0x1b1d20, 0.45, 0.5), 0, 0, 0));
    const grill = mk(512, 512), c = grill.getContext('2d')!;
    c.fillStyle = '#1b1d20'; c.fillRect(0, 0, 512, 512);
    c.strokeStyle = '#3a3f45'; c.lineWidth = 10;
    for (let r = 40; r < 230; r += 34) { c.beginPath(); c.arc(256, 256, r, 0, Math.PI * 2); c.stroke(); }
    c.fillStyle = '#d8dde2'; c.font = '700 34px Onest, system-ui, sans-serif'; c.fillText('650 W', 30, 490);
    const top = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.3), std(0xffffff, 0.5, 0.5, { map: tex(grill) }));
    top.rotation.x = -Math.PI / 2; top.position.y = 0.431;
    g.add(top);
    const fan = this.makeFan(0.9, 0x2a2e33);
    fan.rotation.x = -Math.PI / 2; fan.position.y = 0.4;
    g.add(fan);
    return { group: g, tray: { p: PSU_SPOT.clone(), r: new THREE.Euler(0, 0, 0) }, installed: { p: PSU_SPOT.clone(), r: new THREE.Euler(0, 0, 0) }, show: 0.75 };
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
      const geo = this.cable.geometry as THREE.TubeGeometry;
      const total = geo.index?.count ?? 0, prog = { c: 0 };
      tl.to(prog, { c: total, duration: 1 * sp, ease: 'power2.inOut', onUpdate: () => geo.setDrawRange(0, Math.floor(prog.c / 3) * 3) }, 1.25 * sp);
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
    this.cable.geometry.setDrawRange(0, 0);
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
    gsap.killTweensOf([this.intro, this.powerLed, this.socketLever.rotation, ...Object.values(this.parts).flatMap(p => [p.group.position, p.group.rotation, p.group.scale])]);
    this.scene.traverse(o => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose?.();
      const mat = m.material as THREE.Material | THREE.Material[] | undefined;
      (Array.isArray(mat) ? mat : mat ? [mat] : []).forEach(x => { (x as THREE.MeshStandardMaterial).map?.dispose(); x.dispose(); });
    });
    this.env.dispose();
    this.renderer.dispose();
  }
}
