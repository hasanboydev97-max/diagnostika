import goods from '../models/shop.glb?url';
import buyers from '../models/buyers.glb?url';
import { loadModels } from '../common/models';

/** Mollar va do'kon jihozlari; xaridorlar (sahna bilan birga yuklanadi) */
export const [models, people] = await Promise.all([loadModels(goods), loadModels(buyers)]);
