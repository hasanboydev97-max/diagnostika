import type { Vector3 } from 'three';

/**
 * Ikki suyakli teskari kinematika: a — yelka/son, target — qo'l/oyoq uchi, pole — bo'g'im qaysi tomonga bukiladi.
 * Natija `mid` (tirsak/tizza) va `end` ga yoziladi; nishon uzoq bo'lsa, qo'l to'g'rilanib unga yo'naladi.
 */
export function solve(a: Vector3, target: Vector3, l1: number, l2: number, pole: Vector3, mid: Vector3, end: Vector3) {
  const dir = end.copy(target).sub(a);
  const dist = Math.min(Math.max(dir.length(), 0.05), (l1 + l2) * 0.998);
  dir.normalize();
  const along = (l1 * l1 - l2 * l2 + dist * dist) / (2 * dist);
  const h = Math.sqrt(Math.max(0, l1 * l1 - along * along));
  const dot = pole.x * dir.x + pole.y * dir.y + pole.z * dir.z;
  const nx = pole.x - dir.x * dot, ny = pole.y - dir.y * dot, nz = pole.z - dir.z * dot;
  const n = Math.hypot(nx, ny, nz) || 1;
  mid.set(a.x + dir.x * along + (nx / n) * h, a.y + dir.y * along + (ny / n) * h, a.z + dir.z * along + (nz / n) * h);
  end.set(a.x + dir.x * dist, a.y + dir.y * dist, a.z + dir.z * dist);
}
