// 芦苇（Phragmites）：细长有节的秆，顶端一穗收拢的丝状羽序。1 unit = 1 cm。
import * as THREE from 'three';
import { Builder, naturalCurve, matYawPitch, V3, rng } from '../geom.js';
import { applyOrganMaps } from './petal-material.js';
import { seg, sampleCurve, polyTube, buildPlume, strapLeaf, toneMat, finishPlant } from './k6-kit.js';

const COLORS = ['#a89070', '#c2a986', '#8c7a8e'];

function nodeRadius(len, spacing) {
  return (t) => {
    const y = t * len;
    const f = ((y % spacing) + spacing) % spacing / spacing;
    const ring = Math.exp(-(f * f) / 0.0011);
    return (0.28 - 0.1 * t) * (1 + 0.34 * ring);
  };
}

export function buildReed(length, random, color, detail) {
  const ps = detail?.petalScale ?? 1;
  const ls = detail?.leafScale ?? 1;
  const L = Math.max(20, length || 60);
  const B = new Builder();
  const plumeLen = Math.min(22, Math.max(11, L * 0.32));
  const stemLen = Math.max(12, L - plumeLen * 0.62);
  const phase = random() * Math.PI * 2;
  const curve = naturalCurve(stemLen, random, { bend: 0.04, phase, wobble: 0.01 });
  const stemMat = toneMat(0x6d8446, { roughness: 0.58, sheen: 0.08, emissiveIntensity: 0.015 });
  applyOrganMaps(stemMat, 'leaf', 0.22);
  const spacing = 8.2;
  B.add(polyTube(sampleCurve(curve, seg(Math.min(72, stemLen * 1.6), ps, 18)), nodeRadius(stemLen, spacing), seg(8, ps, 5), {
    color: (t) => {
      const f = ((t * stemLen) % spacing) / spacing;
      const node = Math.exp(-(f * f) / 0.0016);
      const k = 0.86 + 0.12 * t - 0.28 * node;
      return [k * 0.92, k, k * 0.7];
    },
  }), stemMat);

  const leafMat = toneMat(0x5e7a3c, { roughness: 0.5, sheen: 0.12, emissiveIntensity: 0.01 });
  applyOrganMaps(leafMat, 'leaf', 0.4);
  const nLeaves = Math.max(2, Math.round(3 * ls));
  for (let i = 0; i < nLeaves; i++) {
    const t = 0.22 + i * (0.58 / nLeaves);
    const p = curve.getPointAt(Math.min(0.94, t));
    const len = Math.min(26, stemLen * (0.42 - i * 0.06));
    const g = strapLeaf({
      len, wid: 1.45 - i * 0.12, nu: seg(4, ps, 3), nv: seg(16, ps, 8),
      twist: 0.25 + i * 0.12, curl: 0.2 + i * 0.04, fold: 0.28, thick: 0.022,
    });
    B.add(g, leafMat, matYawPitch(p, phase + i * 2.15, 0.42 + random() * 0.22, (random() - 0.5) * 0.25));
  }

  const accent = toneMat(color, { roughness: 0.55, sheen: 0.9, sheenRoughness: 0.42, emissiveIntensity: 0.05 });
  const top = curve.getPointAt(1);
  const dir = curve.getTangentAt(1);
  const plume = buildPlume(B, top, dir, random, accent, ps, ls, {
    len: plumeLen,
    branches: 48,
    hairs: 20,
    spread: 0.34,
    droop: 0.03,
    lean: 0.06,
    hairLen: 2.15,
    hairWid: 0.62,
    branchLen: 2.9,
    rachR: 0.11,
    phase,
    scattered: false,
  });
  const head = plume.head.clone().add(V3(0, plumeLen * 0.12, 0));
  return {
    B, head, headR: plumeLen * 0.22, stemR: 0.3, stemMat,
    accent: [accent], smallMats: [leafMat],
    stats: { leaves: nLeaves, branches: plume.branches, hairs: plume.hairs, scattered: false },
  };
}

export const REED = {
  reed: {
    name: '芦苇', tag: '精细建模', en: 'Reed plume', cat: 'line', defLen: 60,
    colors: COLORS, colorNames: ['灰褐', '浅苇', '藕紫'],
    note: '细长有节的秆，顶端一穗收拢的丝状羽序。按切花芦苇约 60 cm 建模（1 unit = 1 cm）。',
  },
};

export function buildReedPlant(type, length, seed, color, detail) {
  const built = buildReed(length || REED.reed.defLen, rng((seed || 1) >>> 0), color || COLORS[0], detail);
  return finishPlant(built, type, detail);
}
