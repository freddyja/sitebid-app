/** carports scope. Prices and the wizard come from the exterior research file. */
import { EXTERIOR_CATALOG, EXTERIOR_WIZARDS, EXTERIOR_PROJECT_TYPES } from './research/exterior-scopes-v001.js';

const sourceKey = 'carports';
const type = EXTERIOR_PROJECT_TYPES.find((item) => item.key === sourceKey);
export const tile = { key: 'carports', name: type.name, sub: type.sub, countable: true, max: 2 };
export const catalog = EXTERIOR_CATALOG[sourceKey];
export const wizard = EXTERIOR_WIZARDS[sourceKey];
