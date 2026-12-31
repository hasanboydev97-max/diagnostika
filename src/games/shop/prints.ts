/** Kiyim matolari naqshi: atlas, guldor ko'ylak, yo'l-yo'l futbolka va ro'mol. UV — metrda (common/models.ts dagi wrapUv) */
import * as THREE from 'three';
import { canvasTexture } from '../common/canvas';

/** Naqsh bo'lagi eni: gavda aylanasida uch marta, yengda bir marta takrorlanadi */
const TILE = (Math.PI * 2 * 0.16) / 3;

const flower = (g: CanvasRenderingContext2D, x: number, y: number, r: number, petal: string, heart: string) => {
  for (const dx of [-512, 0, 512]) for (const dy of [-512, 0, 512]) {
    const cx = x + dx, cy = y + dy;
    if (cx < -40 || cx > 552 || cy < -40 || cy > 552) continue;
    g.fillStyle = petal;
    for (let k = 0; k < 5; k++) { const a = k * 1.2566 + x; g.beginPath(); g.ellipse(cx + Math.cos(a) * r * 0.62, cy + Math.sin(a) * r * 0.62, r * 0.55, r * 0.38, a, 0, 7); g.fill(); }
    g.fillStyle = heart; g.beginPath(); g.arc(cx, cy, r * 0.28, 0, 7); g.fill();
  }
};
const leaf = (g: CanvasRenderingContext2D, x: number, y: number, a: number, color: string) => { g.fillStyle = color; g.beginPath(); g.ellipse(x, y, 13, 5, a, 0, 7); g.fill(); };

/** Xonatlas: chetlari tarqoq, tik yo'nalgan rangli naqshlar */
function atlas(g: CanvasRenderingContext2D) {
  g.fillStyle = '#1F8F86'; g.fillRect(0, 0, 512, 512);
  const shape = (cx: number, cy: number, w: number, h: number, color: string) => {
    g.fillStyle = color;
    // Har bir tik ip o'zicha biroz siljiydi — atlasga xos «titroq» chet
    for (let x = -w; x <= w; x += 3) {
      const k = 1 - Math.abs(x) / w, jag = Math.sin((x + cx) * 2.7) * 7 + Math.sin((x + cy) * 1.3) * 6, half = h * Math.pow(k, 0.8) + jag * k;
      for (const dx of [-512, 0, 512]) for (const dy of [-512, 0, 512]) g.fillRect(cx + x + dx, cy + dy - half, 3.4, half * 2);
    }
  };
  for (const [x, y] of [[128, 128], [384, 384]]) { shape(x, y, 96, 118, '#F3EAD2'); shape(x, y, 78, 98, '#C22F55'); shape(x, y, 52, 68, '#F2B632'); shape(x, y, 28, 40, '#1C2B52'); }
  for (const [x, y] of [[384, 128], [128, 384]]) { shape(x, y, 62, 92, '#1C2B52'); shape(x, y, 42, 68, '#F2B632'); shape(x, y, 20, 36, '#F3EAD2'); }
}
function floral(g: CanvasRenderingContext2D) {
  g.fillStyle = '#7C3560'; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 46; i++) leaf(g, (i * 197) % 512, (i * 131 + 40) % 512, i * 1.7, i % 2 ? '#5E8F63' : '#A65A86');
  for (let i = 0; i < 20; i++) flower(g, (i * 149 + 30) % 512, (i * 211 + 60) % 512, i % 3 ? 19 : 27, ['#F0B8C8', '#F6E6D2', '#D9698F'][i % 3], '#F0C24A');
}
function scarf(g: CanvasRenderingContext2D) {
  g.fillStyle = '#F3EDE0'; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 40; i++) leaf(g, (i * 173) % 512, (i * 227 + 20) % 512, i * 2.1, '#5C9A73');
  for (let i = 0; i < 26; i++) flower(g, (i * 139 + 30) % 512, (i * 191 + 60) % 512, i % 2 ? 17 : 22, i % 2 ? '#C6416B' : '#E08A3C', '#F6D96B');
}
function sporty(g: CanvasRenderingContext2D) {
  g.fillStyle = '#F0A428'; g.fillRect(0, 0, 512, 512);
  g.fillStyle = '#FFF6E2'; for (const y of [150, 206, 262]) g.fillRect(0, y, 512, 26);
}

export function printMaterials(): Record<string, THREE.Material> {
  const cloth = (draw: (g: CanvasRenderingContext2D) => void, roughness: number) => {
    const map = canvasTexture(512, 512, draw);
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(1 / TILE, 1 / TILE);
    return new THREE.MeshStandardMaterial({ map, roughness, vertexColors: true, side: THREE.DoubleSide });
  };
  const boy = cloth(sporty, 0.95);
  // Yo'llar faqat ko'krakda: rasm y = 0.8…1.46 oralig'iga bir marta tushadi
  boy.map!.repeat.y = 1 / 0.66; boy.map!.offset.y = -0.8 / 0.66;
  return { PrintWoman: cloth(atlas, 0.62), PrintGrandma: cloth(floral, 0.9), PrintScarf: cloth(scarf, 0.85), PrintBoy: boy };
}
