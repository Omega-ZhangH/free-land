// 竹枝：有竹节的细秆，节上抽细枝，枝端披针形竹叶。1 unit = 1 cm。
import * as THREE from 'three';
import { Builder, naturalCurve, matAlong, matYawPitch, V3, rng } from '../geom.js';
import { applyOrganMaps } from './petal-material.js';
import { seg, sampleCurve, polyTube, lanceLeaf, toneMat, finishPlant } from './k6-kit.js';

const COLORS = ['#4f7a34', '#6e8f48', '#a8a060'];

function culmRadius(len, spacing) {
  return (t) => {
    const y = t * len;
    const f = ((y % spacing) + spacing) % spacing / spacing;
    const ring = Math.exp(-(f * f) / 0.0007);
    const swell = Math.exp(-((f - 0.08) ** 2) / 0.003);
    return (0.36 - 0.14 * t) * (1 + 0.55 * ring + 0.16 * swell);
  };
}

export function buildBamboo(length, random, color, detail) {
  const ps = detail?.petalScale ?? 1;
  const ls = detail?.leafScale ?? 1;
  const L = Math.max(22, length || 58);
  const B = new Builder();
  const spacing = 6.8 + random() * 0.8;
  const curve = naturalCurve(L, random, { bend: 0.05, wobble: 0.012 });
  const stemMat = toneMat(0x7d9a48, { roughness: 0.42, sheen: 0.16, emissiveIntensity: 0.02 });
  applyOrganMaps(stemMat, 'leaf', 0.18);
  const pts = sampleCurve(curve, seg(Math.min(80, L * 1.5), ps, 20));
  B.add(polyTube(pts, culmRadius(L, spacing), seg(10, ps, 6), {
    color: (t) => {
      const f = ((t * L) % spacing) / spacing;
      const node = Math.exp(-(f * f) / 0.0012);
      const k = 0.9 - 0.08 * t;
      return [k * 0.85 + 0.12 * node, k + 0.05 * node, k * 0.55];
    },
  }), stemMat);

  const ringMat = toneMat(0xc2b56a, { roughness: 0.55, sheen: 0.05, emissiveIntensity: 0.01 });
  const nNodes = Math.max(3, Math.floor((L - 4) / spacing));
  for (let i = 1; i <= nNodes; i++) {
    const y = i * spacing;
    if (y >= L - 1) break;
    const t = Math.min(0.98, y / L);
    const p = curve.getPointAt(t);
    const tg = curve.getTangentAt(t);
    const r = culmRadius(L, spacing)(t);
    const ring = new THREE.TorusGeometry(r * 1.18, r * 0.28, seg(6, ps, 4), seg(16, ps, 10));
    ring.rotateX(Math.PI / 2);
    B.add(ring, ringMat, matAlong(p, tg));
  }

  const leafMat = toneMat(color, { roughness: 0.46, sheen: 0.22, emissiveIntensity: 0.02 });
  applyOrganMaps(leafMat, 'leaf', 0.45);
  const leaf = lanceLeaf({
    len: 8.2, wid: 1.15, nu: seg(5, ps, 3), nv: seg(12, ps, 7), fold: 0.32, curl: 0.14, thick: 0.018,
  });
  let leaves = 0;
  let twigs = 0;
  const placeFan = (origin, yaw, count, scale) => {
    for (let k = 0; k < count; k++) {
      const ang = yaw + (k - (count - 1) / 2) * 0.38;
      const pitch = 0.55 + k * 0.08 + random() * 0.15;
      B.add(leaf, leafMat, matYawPitch(origin, ang, pitch, (random() - 0.5) * 0.35, scale * (0.75 + random() * 0.4)));
      leaves++;
    }
  };
  const twigEvery = ls < 0.7 ? 2 : 1;
  for (let i = 2; i <= nNodes; i += twigEvery) {
    const y = i * spacing;
    if (y > L - 6) break;
    const t = Math.min(0.96, y / L);
    const p = curve.getPointAt(t);
    const tg = curve.getTangentAt(t);
    const yaw = (i % 2) * Math.PI + random() * 0.4;
    const out = V3(Math.cos(yaw), 0.55, Math.sin(yaw)).normalize();
    const tl = 2.4 + random() * 2.2;
    const tip = p.clone().addScaledVector(out, tl).addScaledVector(tg, tl * 0.35).add(V3(0, -0.3, 0));
    const mid = p.clone().lerp(tip, 0.5).add(V3(0, 0.15, 0));
    B.add(polyTube([p.clone(), mid, tip], (s) => 0.07 * (1 - 0.55 * s), 4, { color: () => [0.9, 0.95, 0.75] }), stemMat);
    const nLeaf = Math.max(2, Math.round((3 + (i % 3)) * Math.max(0.55, ls)));
    placeFan(tip, yaw, nLeaf, 0.85 + (i / nNodes) * 0.25);
    twigs++;
  }
  const tip = curve.getPointAt(1);
  const tipYaw = random() * 6.28;
  placeFan(tip, tipYaw, Math.max(3, Math.round(4 * ls)), 0.7);
  return {
    B, head: curve.getPointAt(0.78), headR: 7, stemR: 0.38, stemMat,
    accent: [leafMat], smallMats: [leafMat, ringMat],
    stats: { nodes: nNodes, twigs, leaves },
  };
}

export const BAMBOO = {
  bamboo: {
    name: '竹枝', tag: '精细建模', en: 'Bamboo twig', cat: 'line', defLen: 58,
    colors: COLORS, colorNames: ['竹绿', '黄绿', '枯黄'],
    note: '细秆有明显竹节，节上抽短枝，枝端披针形竹叶。按花艺竹枝约 58 cm 建模。',
  },
};

export function buildBambooPlant(type, length, seed, color, detail) {
  const built = buildBamboo(length || BAMBOO.bamboo.defLen, rng((seed || 1) >>> 0), color || COLORS[0], detail);
  return finishPlant(built, type, detail);
}
