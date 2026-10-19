// 干芦苇：秆枯黄，叶卷曲，花序比新鲜芦苇更开、更散，丝更长。1 unit = 1 cm。
import * as THREE from 'three';
import { Builder, naturalCurve, matYawPitch, V3, rng } from '../geom.js';
import { applyOrganMaps } from './petal-material.js';
import { seg, sampleCurve, polyTube, buildPlume, strapLeaf, toneMat, finishPlant } from './k6-kit.js';

const COLORS = ['#c4923a', '#d4a85a', '#8d6840'];

function nodeRadius(len, spacing) {
  return (t) => {
    const y = t * len;
    const f = ((y % spacing) + spacing) % spacing / spacing;
    const ring = Math.exp(-(f * f) / 0.0009);
    return (0.22 - 0.08 * t) * (1 + 0.42 * ring);
  };
}

export function buildDriedReed(length, random, color, detail) {
  const ps = detail?.petalScale ?? 1;
  const ls = detail?.leafScale ?? 1;
  const L = Math.max(22, length || 62);
  const B = new Builder();
  const plumeLen = Math.min(28, Math.max(14, L * 0.4));
  const stemLen = Math.max(14, L - plumeLen * 0.28);
  const phase = random() * Math.PI * 2;
  const curve = naturalCurve(stemLen, random, { bend: 0.11, phase, wobble: 0.028, droop: 0.04 });
  const stemMat = toneMat(0xd2a84a, { roughness: 0.88, sheen: 0.04, emissiveIntensity: 0.025 });
  applyOrganMaps(stemMat, 'leaf', 0.15);
  const spacing = 9.4;
  B.add(polyTube(sampleCurve(curve, seg(Math.min(64, stemLen * 1.3), ps, 16)), nodeRadius(stemLen, spacing), seg(7, ps, 5), {
    groove: 0.06, ridges: 4,
    color: (t) => {
      const f = ((t * stemLen) % spacing) / spacing;
      const node = Math.exp(-(f * f) / 0.0014);
      const k = 0.9 + 0.08 * Math.sin(t * 18) - 0.18 * node;
      return [k, k * 0.9, k * 0.45];
    },
  }), stemMat);

  const leafMat = toneMat(0xa07838, { roughness: 0.92, sheen: 0.04, emissiveIntensity: 0.012 });
  const nLeaves = ls < 0.75 ? 1 : 2;
  for (let i = 0; i < nLeaves; i++) {
    const t = 0.46 + i * 0.16;
    const p = curve.getPointAt(Math.min(0.86, t));
    const g = strapLeaf({
      len: 9 + i * 2.5, wid: 0.32, nu: seg(3, ps, 3), nv: seg(12, ps, 6),
      twist: 0.18, curl: 1.15, fold: 0.04, thick: 0.014, tipDark: 0.5,
    });
    B.add(g, leafMat, matYawPitch(p, phase + Math.PI * i, 2.45 + i * 0.12, (random() - 0.5) * 0.2));
  }

  const accent = toneMat(color, { roughness: 0.72, sheen: 0.55, sheenRoughness: 0.48, emissiveIntensity: 0.05 });
  const top = curve.getPointAt(1);
  const dir = curve.getTangentAt(1).add(V3(Math.cos(phase) * 0.22, 0.02, Math.sin(phase) * 0.22)).normalize();
  const plume = buildPlume(B, top, dir, random, accent, ps, ls, {
    len: plumeLen,
    branches: 40,
    hairs: 16,
    spread: 0.9,
    droop: 0.42,
    lean: 0.32,
    hairLen: 1.45,
    hairWid: 0.58,
    branchLen: 4.4,
    rachR: 0.09,
    phase,
    scattered: true,
    along: 0.82,
  });
  return {
    B, head: plume.head, headR: plumeLen * 0.42, stemR: 0.24, stemMat,
    accent: [accent], smallMats: [leafMat],
    stats: { leaves: nLeaves, branches: plume.branches, hairs: plume.hairs, scattered: true },
  };
}

export const DRIEDREED = {
  driedreed: {
    name: '干芦苇', tag: '精细建模', en: 'Dried reed', cat: 'dried', defLen: 62,
    colors: COLORS, colorNames: ['暖金', '浅褐', '深麦'],
    note: '枯黄细秆，一两片下垂细叶。花序比新鲜芦苇更开，但是暖金黄色的蓬松密穗。按干花芦苇约 62 cm 建模。',
  },
};

export function buildDriedReedPlant(type, length, seed, color, detail) {
  const built = buildDriedReed(length || DRIEDREED.driedreed.defLen, rng((seed || 1) >>> 0), color || COLORS[0], detail);
  return finishPlant(built, type, detail);
}
