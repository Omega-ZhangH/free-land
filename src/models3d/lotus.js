// 干莲蓬：倒圆锥莲蓬，顶面一圈圈凹孔。与实物扫描的 lotuspod_scan 不是同一个模型。1 unit = 1 cm。
import * as THREE from 'three';
import { Builder, naturalCurve, matAlong, paramSurface, V3, rng } from '../geom.js';
import { seg, sampleCurve, polyTube, toneMat, finishPlant } from './k6-kit.js';

const COLORS = ['#6e5a44', '#8c7a62', '#4a3f34', '#c9a050'];

function holeRings(spin) {
  const holes = [{ x: 0, z: 0, r: 0.42, depth: 1.22 }];
  for (let i = 0; i < 6; i++) {
    const a = spin + i * (Math.PI / 3);
    holes.push({ x: Math.cos(a) * 1.12, z: Math.sin(a) * 1.12, r: 0.38, depth: 1.12 });
  }
  for (let i = 0; i < 12; i++) {
    const a = spin + 0.18 + i * (Math.PI * 2 / 12);
    holes.push({ x: Math.cos(a) * 2.18, z: Math.sin(a) * 2.18, r: 0.34, depth: 1.02 });
  }
  return holes;
}

function pit(x, z, holes) {
  let d = 0.02;
  for (const h of holes) {
    const dist = Math.hypot(x - h.x, z - h.z) / h.r;
    if (dist >= 1.28) continue;
    const wall = dist < 0.55 ? 1 : Math.pow(Math.max(0, (1.28 - dist) / 0.73), 1.7);
    d = Math.max(d, wall * h.depth);
  }
  return d;
}

function podTop(holes, nu, nv) {
  const R = 3.15;
  return paramSurface((u, v, o) => {
    const ang = u * Math.PI * 2;
    const rad = (0.08 + 0.92 * v) * R;
    const x = Math.cos(ang) * rad;
    const z = Math.sin(ang) * rad;
    const margin = Math.min(1, Math.max(0, (R - rad) / 0.35));
    const y = 3.55 - pit(x, z, holes) * margin;
    o.set(x, y, z);
  }, nu, nv, {
    thickness: 0.06,
    color: (u, v) => {
      const ang = u * Math.PI * 2;
      const rad = (0.08 + 0.92 * v) * 3.15;
      const x = Math.cos(ang) * rad;
      const z = Math.sin(ang) * rad;
      const d = pit(x, z, holes);
      const k = 1 - Math.min(0.93, d * 0.78);
      return [k, k * 0.96, k * 0.86];
    },
  });
}

export function buildLotus(length, random, color, detail) {
  const ps = detail?.petalScale ?? 1;
  const ls = detail?.leafScale ?? 1;
  const L = Math.max(16, length || 40);
  const B = new Builder();
  const stemLen = Math.max(10, L - 3.6);
  const curve = naturalCurve(stemLen, random, { bend: 0.045, wobble: 0.01 });
  const stemMat = toneMat(0xb08958, { roughness: 0.8, sheen: 0.04, emissiveIntensity: 0.015 });
  B.add(polyTube(sampleCurve(curve, seg(36, ps, 12)), (t) => 0.32 - 0.06 * t, seg(8, ps, 5), {
    noise: 0.04,
    color: (t) => {
      const k = 0.86 + 0.1 * Math.sin(t * 22);
      return [k, k * 0.9, k * 0.62];
    },
  }), stemMat);

  const prickMat = toneMat(0x7a5a38, { roughness: 0.75, emissiveIntensity: 0.01 });
  const nPrick = Math.max(8, Math.round(18 * ls));
  const prick = new THREE.ConeGeometry(0.12, 0.55, seg(6, ps, 4));
  prick.translate(0, 0.28, 0);
  for (let i = 0; i < nPrick; i++) {
    const t = 0.08 + (i / nPrick) * 0.88;
    const p = curve.getPointAt(t);
    const tg = curve.getTangentAt(t);
    const yaw = i * 2.399 + random();
    const rd = V3(Math.cos(yaw), -0.25, Math.sin(yaw));
    rd.addScaledVector(tg, -rd.dot(tg)).normalize();
    B.add(prick, prickMat, matAlong(p.clone().addScaledVector(rd, 0.28), rd, 0, 0.7 + random() * 0.45));
  }

  const top = curve.getPointAt(1);
  const dir = curve.getTangentAt(1);
  const lean = V3(Math.cos(random() * 6), 0, Math.sin(random() * 6)).multiplyScalar(0.28);
  const axis = dir.clone().add(lean).add(V3(0, 0.15, 0.42)).normalize();
  const M = matAlong(top, axis, random() * 0.4);
  const accent = toneMat(color, { roughness: 0.84, sheen: 0.08, emissiveIntensity: 0.02 });
  const profile = [
    [0.34, 0], [0.5, 0.28], [0.95, 0.85], [1.7, 1.65], [2.55, 2.4],
    [3.25, 3.0], [3.6, 3.32], [3.75, 3.5], [3.48, 3.64], [3.15, 3.55],
  ];
  const lathe = new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), seg(48, ps, 18));
  B.add(lathe, accent, M);
  const holes = holeRings(random() * 0.4);
  B.add(podTop(holes, seg(80, ps, 28), seg(36, ps, 14)), accent, M);
  const head = top.clone().addScaledVector(axis, 2.2);
  return {
    B, head, headR: 3.8, stemR: 0.34, stemMat,
    accent: [accent], smallMats: [prickMat],
    stats: { holes: holes.length, prickles: nPrick },
  };
}

export const LOTUS = {
  lotus: {
    name: '干莲蓬', tag: '精细建模', en: 'Dried lotus pod', cat: 'dried', defLen: 40,
    colors: COLORS, colorNames: ['褐', '浅褐', '深褐', '金'],
    note: '倒圆锥干莲蓬，顶面两圈凹孔。程序模型，与实物扫描的「莲蓬」不是同一条。茎长约 40 cm，莲蓬直径约 7.5 cm。',
  },
};

export function buildLotusPlant(type, length, seed, color, detail) {
  const built = buildLotus(length || LOTUS.lotus.defLen, rng((seed || 1) >>> 0), color || COLORS[0], detail);
  return finishPlant(built, type, detail);
}
