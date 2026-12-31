import url from '../models/globe.glb?url';
import { loadModels } from '../common/models';

/** Globus tagligi va stoldagi buyumlar (sahna bilan birga yuklanadi) */
export const models = await loadModels(url);
