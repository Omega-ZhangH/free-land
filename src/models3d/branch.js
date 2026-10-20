// 干枝：分叉的木质枯枝，树皮有纵裂和节瘤。1 unit = 1 cm。
import * as THREE from 'three';
import { Builder, matAlong, V3, rng } from '../geom.js';
import { seg, polyTube, toneMat, finishPlant } from './k6-kit.js';

const COLORS = ['#6e5640', '#8c8070', '#4a3b2e', '#e2dccf'];

function barkColor(t, a, amp) {
  const groove = amp < 0.96 ? 0.62 : 1;
  const fleck = 0.5 + 0.5 * Math.sin(a * 9 + t * 40);
  const k = (0.62 + 0.38 * fleck) * (0.75 + 0.25 * groove);
  return [k, k * 0.94, k * 0.86];
}

export function buildBranch(length, random, color, detail) {
  const ps = detail?.petalScale ?? 1;
  const ls = detail?.leafScale ?? 1;
  const L = Math.max(18, length || 50);
  const B = new Builder();
  const accent = toneMat(color, { roughness: 0.92, sheen: 0.02, emissiveIntensity: 0.015 });
  const budMat = toneMat(0x6a4e38, { roughness: 0.7, sheen: 0.08, emissiveIntensity: 0.01 });
  let forks = 0;
  let buds = 0;
  const maxDepth = ls < 0.7 ? 1 : 2;

  function grow(start, dir, len, rad, depth) {
    const pts = [start.clone()];
    let p = start.clone();
    let d = dir.clone().normalize();
    const steps = seg(16, ps, 8);
    for (let i = 1; i <= steps; i++) {
      d = d.clone().add(V3((random() - 0.5) * 0.42, 0.22, (random() - 0.5) * 0.42)).normalize();
      p = p.clone().addScaledVector(d, len / steps);
      pts.push(p);
    }
    const knots = (t) => {
      const k1 = Math.exp(-((t - 0.33) ** 2) / 0.004);
      const k2 = Math.exp(-((t - 0.7) ** 2) / 0.003);
      return rad * (1 - 0.58 * t) * (1 + 0.22 * k1 + 0.16 * k2);
    };
    B.add(polyTube(pts, knots, seg(10, ps, 6), {
      groove: 0.18, ridges: 7, noise: depth === maxDepth ? 0.07 : 0.11,
      color: (t, a, amp) => barkColor(t, a, amp),
    }), accent);
    const tip = pts[pts.length - 1];
    const tg = pts[pts.length - 1].clone().sub(pts[pts.length - 2]).normalize();
    const bud = new THREE.SphereGeometry(1, seg(8, ps, 5), seg(6, ps, 4));
    bud.scale(rad * 0.7, rad * 1.15, rad * 0.7);
    B.add(bud, budMat, matAlong(tip, tg, 0, 1));
    buds++;
    if (depth <= 0) return;
    const kids = depth === maxDepth ? (ls < 0.85 ? 2 : 3) : 2;
    for (let k = 0; k < kids; k++) {
      const t = 0.32 + random() * 0.45;
      const f = t * steps;
      const ia = Math.min(steps - 1, Math.floor(f));
      const sp = pts[ia].clone().lerp(pts[ia + 1], f - ia);
      const st = pts[ia + 1].clone().sub(pts[ia]).normalize();
      const yaw = random() * Math.PI * 2;
      const kick = 0.7 + random() * 0.55;
      const nd = st.clone().add(V3(Math.cos(yaw) * kick, 0.15 + random() * 0.35, Math.sin(yaw) * kick)).normalize();
      forks++;
      grow(sp, nd, len * (0.42 + random() * 0.16) * (1 - t * 0.25), rad * 0.58, depth - 1);
    }
  }

  grow(V3(0, -0.4, 0), V3((random() - 0.5) * 0.12, 1, (random() - 0.5) * 0.12), L * 0.96, 0.46, maxDepth);
  return {
    B, head: V3(0, L * 0.62, 0), headR: L * 0.18, stemR: 0.42, stemMat: accent,
    accent: [accent], smallMats: [budMat],
    stats: { forks, buds },
  };
}

export const BRANCH = {
  branch: {
    name: '干枝', tag: '精细建模', en: 'Dried branch', cat: 'line', defLen: 50,
    colors: COLORS, colorNames: ['树皮', '灰褐', '深褐', '漂白'],
    note: '分叉木质枯枝，树皮有纵裂和节瘤，梢头带芽。按干枝约 50 cm 建模。',
  },
};

export function buildBranchPlant(type, length, seed, color, detail) {
  const built = buildBranch(length || BRANCH.branch.defLen, rng((seed || 1) >>> 0), color || COLORS[0], detail);
  return finishPlant(built, type, detail);
}
