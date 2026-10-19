// 藤条：可弯曲的长藤，沿藤生出几条逐渐收紧的卷须。1 unit = 1 cm。
import * as THREE from 'three';
import { Builder, V3, rng } from '../geom.js';
import { seg, polyTube, randPerp, toneMat, finishPlant } from './k6-kit.js';

const COLORS = ['#8a6a48', '#b89a72', '#5a4634', '#d8cbb0'];

function canePoints(L, random) {
  const phase = random() * Math.PI * 2;
  const turns = 0.72 + random() * 0.28;
  const reach = 3.2 + random() * 2.4;
  const pts = [];
  const n = 56;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const y = -0.4 + t * L * 0.96;
    const ang = phase + t * turns * Math.PI * 2;
    const rad = reach * Math.sin(Math.PI * t) * (0.35 + 0.75 * t);
    const sway = Math.sin(t * Math.PI * 1.15) * L * 0.1;
    pts.push(V3(
      Math.cos(ang) * rad + Math.cos(phase) * sway,
      y - L * 0.04 * t * t,
      Math.sin(ang) * rad * 0.72 + Math.sin(phase) * sway * 0.35,
    ));
  }
  return pts;
}

function tendrilPoints(origin, tangent, random) {
  const side = randPerp(tangent, random);
  const bin = V3().crossVectors(tangent, side).normalize();
  const len = 6.2 + random() * 2.2;
  const coils = 3.4 + random() * 1.3;
  const rad0 = 1.25 + random() * 0.45;
  const pts = [];
  const n = 64;
  for (let i = 0; i <= n; i++) {
    const s = i / n;
    const ang = s * coils * Math.PI * 2;
    const rad = rad0 * (1 - s) * (0.25 + 0.75 * Math.sin(Math.min(1, s * 1.25) * Math.PI));
    const along = s * len;
    pts.push(origin.clone()
      .addScaledVector(tangent, along * 0.25 + Math.sin(s * 2) * 0.15)
      .addScaledVector(side, along * 0.85 + Math.cos(ang) * rad)
      .addScaledVector(bin, Math.sin(ang) * rad - along * 0.15));
  }
  return pts;
}

export function buildRattan(length, random, color, detail) {
  const ps = detail?.petalScale ?? 1;
  const ls = detail?.leafScale ?? 1;
  const L = Math.max(24, length || 55);
  const B = new Builder();
  const accent = toneMat(color, { roughness: 0.78, sheen: 0.06, emissiveIntensity: 0.02 });
  const pts = canePoints(L, random);
  B.add(polyTube(pts, (t) => (0.34 - 0.2 * t) * (1 + 0.04 * Math.sin(t * 40)), seg(12, ps, 7), {
    groove: 0.07, ridges: 3,
    color: (t, a) => {
      const fiber = 0.55 + 0.45 * Math.sin(a * 3 + t * 48);
      const k = 0.72 + 0.28 * fiber;
      return [k, k * 0.94, k * 0.82];
    },
  }), accent);
  const nTendril = Math.max(3, Math.round(5 * ls));
  for (let k = 0; k < nTendril; k++) {
    const t = 0.28 + k * (0.58 / nTendril);
    const i = Math.round(t * (pts.length - 1));
    const i0 = Math.max(0, i - 1);
    const i1 = Math.min(pts.length - 1, i + 1);
    const tangent = pts[i1].clone().sub(pts[i0]).normalize();
    const tp = tendrilPoints(pts[i], tangent, random);
    B.add(polyTube(tp, (s) => 0.075 * (1 - 0.78 * s) + 0.012, seg(5, ps, 4), {
      color: (s) => {
        const k = 0.8 + 0.15 * (1 - s);
        return [k, k * 0.92, k * 0.78];
      },
    }), accent);
  }
  const head = pts[Math.round(pts.length * 0.72)].clone();
  return {
    B, head, headR: 6.5, stemR: 0.34, stemMat: accent,
    accent: [accent], smallMats: [],
    stats: { tendrils: nTendril },
  };
}

export const RATTAN = {
  rattan: {
    name: '藤条', tag: '精细建模', en: 'Rattan vine', cat: 'line', defLen: 55,
    colors: COLORS, colorNames: ['藤褐', '蜜色', '深棕', '漂白'],
    note: '可弯曲的长藤，藤身上有纵向纤维和逐渐收紧的卷须。按花艺藤条约 55 cm 建模。',
  },
};

export function buildRattanPlant(type, length, seed, color, detail) {
  const built = buildRattan(length || RATTAN.rattan.defLen, rng((seed || 1) >>> 0), color || COLORS[0], detail);
  return finishPlant(built, type, detail);
}
