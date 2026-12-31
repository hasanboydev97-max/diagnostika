import url from '../models/garden.glb?url';
import { loadModels } from '../common/models';

/** Bog' modellari (sahna bilan birga yuklanadi) */
export const models = await loadModels(url);
