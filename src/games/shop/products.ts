/** Do'kon mahsulotlari: haqiqiy o'lchamga yaqin 3D modellar (asosi y = 0 da, modeldagi nomi — ProductId). */
import * as THREE from 'three';
import type { ProductId } from './engine';
import { models } from './models';

/** Peshtaxtaga qo'yiladigan yangi nusxa */
export function product(id: ProductId): THREE.Group {
  const wrap = new THREE.Group();
  wrap.add(models.get(id));
  return wrap;
}
