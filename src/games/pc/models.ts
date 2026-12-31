import url from '../models/computer.glb?url';
import { loadModels } from '../common/models';

/** Ona plata, kompyuter qismlari va stoldagi asboblar (sahna bilan birga yuklanadi) */
export const models = await loadModels(url);
