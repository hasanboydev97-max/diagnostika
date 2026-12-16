/**
 * Darvoza o'lchamlari va burchak nuqtalari — Three.js siz (sahifa yengil yuklanishi uchun alohida).
 */
import type { Corner } from './engine';

export const GOAL_W = 7.32;
export const GOAL_H = 2.44;

/** Burchak markazi (darvoza tekisligida, metrda) */
export function cornerPoint(c: Corner | 'center') {
  if (c === 'center') return { x: 0, y: 1.0 };
  return { x: (c % 2 === 0 ? -1 : 1) * (GOAL_W / 2 - 0.85), y: c < 2 ? GOAL_H - 0.55 : 0.45 };
}

export function webglAvailable(): boolean {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}
