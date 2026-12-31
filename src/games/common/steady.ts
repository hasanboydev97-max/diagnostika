import type * as THREE from 'three';

/**
 * Sekin qurilmada (maktab kompyuteri, arzon telefon) harakat silliq qolsin: kadrlar sekinlashsa,
 * avval aniqlik pasayadi, keyin soyalar har uchinchi kadrda yangilanadi. Har kadrda chaqiriladi.
 */
export function steady(renderer: THREE.WebGLRenderer) {
  let last = 0, sum = 0, n = 0, frame = 0, sparse = false;
  return (now: number) => {
    const ms = now - last;
    last = now;
    if (sparse) { renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = ++frame % 3 === 0; }
    if (ms <= 0 || ms > 250) return; // boshqa varaqqa o'tilgan yoki sahna endi ochilgan
    sum += ms;
    if (++n < 50) return;
    const slow = sum / n > 27; // 37 kadr/s dan past
    sum = n = 0;
    if (!slow) return;
    const ratio = renderer.getPixelRatio();
    if (ratio > 0.8) renderer.setPixelRatio(Math.max(0.8, ratio * 0.8));
    else sparse = true;
  };
}
