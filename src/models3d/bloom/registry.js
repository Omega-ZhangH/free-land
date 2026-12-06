import * as peony from './peony.js';
import * as treepeony from './treepeony.js';
import * as dahlia from './dahlia.js';

const samples = { peony, treepeony, dahlia };

export function bloomSample(type) {
  return Object.hasOwn(samples, type) ? samples[type] : null;
}
