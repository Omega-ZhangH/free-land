import { bloomSample } from '../models3d/bloom/registry.js';
import { LILY_OPEN_DEFAULT, clampLilyOpen, lilyOpenOf, lilyPhaseLabel, supportsLilyOpen } from './lily-open.js';

const LILY_LABELS = ['含苞', '初开', '盛开', '外卷'];

export function defaultPlantOpening(type) {
  return supportsLilyOpen(type) ? LILY_OPEN_DEFAULT : bloomSample(type)?.meta.defaultOpening ?? null;
}

export function supportsPlantOpening(type) {
  return defaultPlantOpening(type) != null;
}

export function clampPlantOpening(type, value) {
  if (supportsLilyOpen(type)) return clampLilyOpen(value);
  if (value == null || value === '' || !Number.isFinite(+value)) return defaultPlantOpening(type);
  return Math.round(Math.min(1, Math.max(0, +value)) * 100) / 100;
}

export function plantOpeningOf(stem) {
  if (supportsLilyOpen(stem?.type)) return lilyOpenOf(stem);
  if (!supportsPlantOpening(stem?.type)) return null;
  return clampPlantOpening(stem.type, stem.opening);
}

export function plantOpeningLabels(type) {
  return bloomSample(type)?.meta.labels ?? LILY_LABELS;
}

export function plantOpeningPhase(type, opening) {
  const sample = bloomSample(type);
  return sample ? sample.meta.phases.find(([limit]) => opening < limit)?.[1] : lilyPhaseLabel(opening);
}
