import url from '../models/tug.glb?url';
import { loadModels } from '../common/models';

/** O'quvchilar, maktab va hovli modellari (sahna bilan birga yuklanadi) */
export const models = await loadModels(url);
