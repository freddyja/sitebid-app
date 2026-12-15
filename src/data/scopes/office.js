/** office scope. Prices and the wizard come from the interior research file. */
import { INTERIOR_CATALOG, INTERIOR_WIZARDS, INTERIOR_PROJECT_TYPES } from './research/interior-scopes-v001.js';

const sourceKey = 'office';
const type = INTERIOR_PROJECT_TYPES.find((item) => item.key === sourceKey);
export const tile = { key: 'office', name: type.name, sub: type.sub, countable: true, max: 2 };
export const catalog = INTERIOR_CATALOG[sourceKey];
export const wizard = INTERIOR_WIZARDS[sourceKey];
