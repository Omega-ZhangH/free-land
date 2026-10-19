// 干芦苇：秆枯黄，叶卷曲，花序比新鲜芦苇更开、更散，丝更长。1 unit = 1 cm。
import * as THREE from 'three';
import { Builder, naturalCurve, matYawPitch, V3, rng } from '../geom.js';
import { applyOrganMaps } from './petal-material.js';
import { seg, sampleCurve, polyTube, buildPlume, strapLeaf, toneMat, finishPlant } from './k6-kit.js';

const COLORS = ['#e8dcc0', '#f2ead8', '#d8c29a'];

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

  const leafMat = toneMat(0xb08a48, { roughness: 0.9, sheen: 0.05, emissiveIntensity: 0.015 });
  const nLeaves = Math.max(1, Math.round(2 * ls));
  for (let i = 0; i < nLeaves; i++) {
    const t = 0.34 + i * 0.22;
    const p = curve.getPointAt(Math.min(0.9, t));
    const len = Math.min(16, stemLen * 0.22);
    const g = strapLeaf({
      len, wid: 0.85, nu: seg(3, ps, 3), nv: seg(14, ps, 7),
      twist: 2.4 + i * 0.6, curl: 0.55, fold: 0.16, thick: 0.02, tipDark: 0.35,
    });
    B.add(g, leafMat, matYawPitch(p, phase + i * 2.8 + 0.6, 1.15 + random() * 0.35, (random() - 0.5) * 0.8));
  }

  const accent = toneMat(color, { roughness: 0.78, sheen: 0.45, sheenRoughness: 0.62, emissiveIntensity: 0.04 });
  const top = curve.getPointAt(1);
  const dir = curve.getTangentAt(1).add(V3(Math.cos(phase) * 0.35, -0.05, Math.sin(phase) * 0.35)).normalize();
  const plume = buildPlume(B, top, dir, random, accent, ps, ls, {
    len: plumeLen,
    branches: 22,
    hairs: 9,
    spread: 1.55,
    droop: 1.2,
    lean: 0.78,
    hairLen: 3.1,
    hairWid: 0.22,
    branchLen: 8.6,
    rachR: 0.08,
    phase,
    scattered: true,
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
    colors: COLORS, colorNames: ['枯黄', '漂白', '深麦'],
    note: '枯黄细秆，叶卷曲，花序比新鲜芦苇更开、丝更长。按干花芦苇约 62 cm 建模。',
  },
};

export function buildDriedReedPlant(type, length, seed, color, detail) {
  const built = buildDriedReed(length || DRIEDREED.driedreed.defLen, rng((seed || 1) >>> 0), color || COLORS[0], detail);
  return finishPlant(built, type, detail);
}
