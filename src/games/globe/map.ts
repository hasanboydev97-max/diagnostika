/**
 * Maktab globusi uchun siyosiy xarita teksturasi (ekvidistant proyeksiya, 2:1).
 * Natural Earth chegaralari (world-atlas, 1:50 mln) canvasga chiziladi — Three.js siz,
 * shuning uchun WebGL bo'lmagan qurilmada 2D xarita sifatida ham ishlatiladi.
 */
import { feature, neighbors } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import type { Feature, MultiPolygon, Polygon } from 'geojson';

export const MAP_COLORS = {
  ocean: '#7FAFBE',
  oceanDeep: '#6A9CAE',
  shallow: '#A9CFD6',
  border: '#7A5A3A',
  coast: '#5E4630',
  grid: 'rgba(40, 62, 74, 0.28)',
  tropic: 'rgba(122, 90, 58, 0.55)',
  label: 'rgba(32, 58, 72, 0.55)',
};
/** Eski maktab globuslaridagi siyosiy xarita bo'yoqlari */
const LAND = ['#E8C98E', '#C9D7A0', '#E9B8A4', '#CDBFD9', '#F0DFA8', '#B9D3C4'];

let cached: Promise<Topology> | null = null;
export function loadTopology(): Promise<Topology> {
  cached ??= import('world-atlas/countries-50m.json?url')
    .then(m => fetch(m.default))
    .then(r => r.json() as Promise<Topology>);
  return cached;
}

/** Qo'shnilar bir xil rangda bo'lmasligi uchun ochko'z bo'yash */
function colorize(geoms: GeometryCollection['geometries'], adj: number[][]): number[] {
  const out = new Array<number>(geoms.length).fill(-1);
  const order = geoms.map((_, i) => i).sort((a, b) => adj[b].length - adj[a].length);
  for (const i of order) {
    const used = new Set(adj[i].map(j => out[j]));
    let c = (Number(geoms[i].id) || i) % LAND.length;
    for (let k = 0; k < LAND.length && used.has(c); k++) c = (c + 1) % LAND.length;
    out[i] = c;
  }
  return out;
}

export function drawMap(canvas: HTMLCanvasElement, topo: Topology) {
  const W = canvas.width, H = canvas.height;
  const g = canvas.getContext('2d')!;
  const X = (lon: number) => ((lon + 180) / 360) * W;
  const Y = (lat: number) => ((90 - lat) / 180) * H;
  const s = W / 4096; // chiziq qalinligi teksturaga mos

  // Okean: qutblar tomon biroz to'qroq
  const sea = g.createLinearGradient(0, 0, 0, H);
  sea.addColorStop(0, MAP_COLORS.oceanDeep);
  sea.addColorStop(0.5, MAP_COLORS.ocean);
  sea.addColorStop(1, MAP_COLORS.oceanDeep);
  g.fillStyle = sea;
  g.fillRect(0, 0, W, H);

  const obj = topo.objects.countries as GeometryCollection;
  const fc = feature(topo, obj) as unknown as { features: Feature<Polygon | MultiPolygon>[] };
  const colors = colorize(obj.geometries, neighbors(obj.geometries as never));

  const trace = (f: Feature<Polygon | MultiPolygon>) => {
    g.beginPath();
    const polys = f.geometry?.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry?.type === 'MultiPolygon' ? f.geometry.coordinates : [];
    for (const poly of polys) {
      for (const ring of poly) {
        ring.forEach(([lon, lat], i) => (i ? g.lineTo(X(lon), Y(lat)) : g.moveTo(X(lon), Y(lat))));
        g.closePath();
      }
    }
  };

  // Sayozlik: qirg'oq bo'ylab och moviy halqa
  g.save();
  g.shadowColor = MAP_COLORS.shallow;
  g.shadowBlur = 22 * s;
  g.fillStyle = MAP_COLORS.shallow;
  for (const f of fc.features) { trace(f); g.fill('evenodd'); }
  g.restore();

  // Davlatlar
  fc.features.forEach((f, i) => {
    trace(f);
    g.fillStyle = LAND[colors[i]];
    g.fill('evenodd');
  });

  // Gradus to'ri: har 15°
  g.strokeStyle = MAP_COLORS.grid;
  g.lineWidth = 1.4 * s;
  g.beginPath();
  for (let lon = -180; lon <= 180; lon += 15) { g.moveTo(X(lon), 0); g.lineTo(X(lon), H); }
  for (let lat = -75; lat <= 75; lat += 15) { g.moveTo(0, Y(lat)); g.lineTo(W, Y(lat)); }
  g.stroke();

  // Chegaralar
  g.lineJoin = 'round';
  g.strokeStyle = MAP_COLORS.border;
  g.lineWidth = 1.3 * s;
  for (const f of fc.features) { trace(f); g.stroke(); }

  // Ekvator, tropiklar va qutb doiralari — punktir
  g.setLineDash([14 * s, 9 * s]);
  g.strokeStyle = MAP_COLORS.tropic;
  g.lineWidth = 2.2 * s;
  for (const lat of [0, 23.44, -23.44, 66.56, -66.56]) {
    g.lineWidth = (lat === 0 ? 3.2 : 2) * s;
    g.beginPath(); g.moveTo(0, Y(lat)); g.lineTo(W, Y(lat)); g.stroke();
  }
  g.setLineDash([]);

  // Okean nomlari (kursiv, siyrak), xuddi qog'oz globusdagidek
  g.fillStyle = MAP_COLORS.label;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const label = (text: string, lon: number, lat: number, size: number) => {
    g.font = `italic ${Math.round(size * s)}px Georgia, 'Times New Roman', serif`;
    if ('letterSpacing' in g) (g as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${Math.round(size * s * 0.25)}px`;
    g.fillText(text, X(lon), Y(lat));
  };
  label('Tinch okeani', -150, 8, 64);
  label('Tinch okeani', 160, -22, 52);
  label('Atlantika okeani', -38, 24, 58);
  label('Atlantika okeani', -18, -28, 50);
  label('Hind okeani', 80, -24, 58);
  label("Shimoliy Muz okeani", 10, 80, 44);
  label('Janubiy okean', 60, -60, 44);

  // Qog'oz donadorligi: mayda shovqin
  const img = g.getImageData(0, 0, W, H);
  const d = img.data;
  let seed = 7;
  for (let i = 0; i < d.length; i += 4) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const n = ((seed >>> 24) - 128) * 0.045;
    d[i] += n; d[i + 1] += n; d[i + 2] += n;
  }
  g.putImageData(img, 0, 0);
}

/** Ekvidistant xaritadagi nuqta → koordinata */
export const pixelToLatLon = (x: number, y: number, w: number, h: number) => ({ lon: (x / w) * 360 - 180, lat: 90 - (y / h) * 180 });
export const latLonToPixel = (lat: number, lon: number, w: number, h: number) => ({ x: ((lon + 180) / 360) * w, y: ((90 - lat) / 180) * h });
