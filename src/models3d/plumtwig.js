// 程序梅枝：细深褐折枝，粉白小花稀疏点在枝上。从瓶口插入，不用扫描件。1 unit = 1 cm。
import * as THREE from 'three';
import { Builder, matAlong, V3, rng } from '../geom.js';
import { polyTube, toneMat, finishPlant, seg } from './k6-kit.js';

const COLORS = ['#6e5640', '#8a6a48', '#4a3428'];

function woodColor(t, a) {
  const groove = 0.9 + 0.1 * Math.sin(a * 5 + t * 18);
  return [groove * 0.92, groove * 0.7, groove * 0.5];
}

let petalGeo = null;
function petal() {
  if (!petalGeo) {
    // 局部 +Y 指向花外。五瓣张开后整朵直径大约 3–4 cm。
    petalGeo = new THREE.SphereGeometry(0.55, 7, 5);
    petalGeo.scale(1.7, 1.45, 0.85);
    petalGeo.translate(0, 0.72, 0);
  }
  return petalGeo;
}

function addBlossom(B, p, dir, spin, sc, mat, pink, white) {
  const pos = p.clone().addScaledVector(dir, 0.15);
  for (let k = 0; k < 5; k++) {
    const yaw = spin + (k / 5) * Math.PI * 2;
    const petalDir = V3(Math.cos(yaw), 0.35, Math.sin(yaw)).addScaledVector(dir, 0.45).normalize();
    B.add(petal(), mat, matAlong(pos, petalDir, yaw * 0.15, sc));
  }
  const eye = new THREE.SphereGeometry(0.1 * sc, 5, 4);
  B.add(eye, (spin * 3 | 0) % 2 ? white : pink, matAlong(pos, dir, 0, 1));
}

export function buildPlumTwig(length, random, color, detail) {
  const ps = detail?.petalScale ?? 1;
  const L = Math.max(24, length || 100);
  const j = (a) => (random() - 0.5) * a;
  const B = new Builder();
  const wood = toneMat(color || '#4a3428', { roughness: 0.9, sheen: 0.03, emissiveIntensity: 0.24 });
  const pink = new THREE.MeshStandardMaterial({
    color: 0xf0b0be, roughness: 0.62, metalness: 0, emissive: 0xf0b0be, emissiveIntensity: 0.26,
  });
  const white = new THREE.MeshStandardMaterial({
    color: 0xfff6f2, roughness: 0.58, metalness: 0, emissive: 0xfff6f2, emissiveIntensity: 0.26,
  });
  // 折线，不走平滑弧。折角留在结点上，花与花之间能看见枝。
  const knots = [
    V3(0, 0, 0),
    V3(0.2 + j(0.3), L * 0.14, 0.15 + j(0.3)),
    V3(-2.4 + j(0.4), L * 0.26, 1.3 + j(0.4)),
    V3(-0.6 + j(0.4), L * 0.38, -0.8 + j(0.4)),
    V3(2.6 + j(0.4), L * 0.5, 1.5 + j(0.4)),
    V3(0.4 + j(0.4), L * 0.64, -0.5 + j(0.4)),
    V3(3.2 + j(0.4), L * 0.78, 1.6 + j(0.4)),
    V3(1.1 + j(0.3), L * 0.9, 0.2 + j(0.3)),
    V3(2.4 + j(0.3), L * 0.985, -0.4 + j(0.3)),
  ];
  B.add(polyTube(knots, (t) => 0.62 * (1 - 0.5 * t), seg(6, ps, 4), {
    groove: 0.1, ridges: 4, noise: 0.035, color: woodColor,
  }), wood);

  const at = (t) => {
    const n = knots.length - 1;
    const f = Math.min(n - 0.001, Math.max(0, t * n));
    const i = Math.floor(f);
    const p = knots[i].clone().lerp(knots[i + 1], f - i);
    const dir = knots[i + 1].clone().sub(knots[i]).normalize();
    return { p, dir };
  };

  let blossoms = 0;
  // 主枝再密一档，仍留得出枝干的空档。
  const mainT = [0.05, 0.09, 0.13, 0.17, 0.22, 0.26, 0.31, 0.35, 0.4, 0.44, 0.49, 0.53, 0.58, 0.62, 0.67, 0.71, 0.76, 0.8, 0.85, 0.89, 0.94];
  mainT.forEach((t, i) => {
    const { p, dir } = at(t);
    const spin = i * 2.513 + 0.4;
    const out = V3(Math.cos(spin), 0.1, Math.sin(spin)).addScaledVector(dir, 0.2).normalize();
    const sc = 1.02 + ((i * 5) % 4) * 0.08;
    const mat = i % 3 === 0 ? white : pink;
    addBlossom(B, p.clone().addScaledVector(out, 0.36), dir, spin, sc, mat, pink, white);
    blossoms++;
  });

  const forkAt = (origin, dir0, len, nSeg) => {
    const twig = [origin.clone()];
    let q = origin.clone();
    let d = dir0.clone().normalize();
    for (let i = 1; i <= nSeg; i++) {
      d = d.clone().add(V3((i % 2 ? 0.35 : -0.2), 0.05, (i % 2 ? -0.15 : 0.28))).normalize();
      q = q.clone().addScaledVector(d, len / nSeg);
      twig.push(q);
    }
    return twig;
  };
  const placeOn = (twig, count, spin0, whiteFirst) => {
    const nSeg = twig.length - 1;
    for (let i = 0; i < count; i++) {
      const t = 0.28 + (0.62 * i) / Math.max(1, count - 1);
      const f = t * nSeg;
      const ia = Math.min(nSeg - 1, Math.floor(f));
      const p = twig[ia].clone().lerp(twig[ia + 1], f - ia);
      const dir = twig[ia + 1].clone().sub(twig[ia]).normalize();
      const sc = 1.0 + (i % 3) * 0.08;
      const mat = (i + whiteFirst) % 3 === 0 ? white : pink;
      addBlossom(B, p, dir, spin0 + i * 1.7, sc, mat, pink, white);
      blossoms++;
    }
  };

  // 三段分枝：中段、下段、上段各向外折一下。花仍分开，不挤成一条。
  const fork = at(0.48);
  const forkDir = fork.dir.clone().add(V3(1.15, 0.22, 0.4)).normalize();
  const forkTwig = forkAt(fork.p, forkDir, L * 0.26, 5);
  B.add(polyTube(forkTwig, (t) => 0.28 * (1 - 0.45 * t), 4, { groove: 0.08, ridges: 3, color: woodColor }), wood);
  placeOn(forkTwig, 7, 1.1, 1);

  const spur = at(0.26);
  const spurDir = spur.dir.clone().add(V3(-0.95, 0.18, -0.35)).normalize();
  const spurTwig = forkAt(spur.p, spurDir, L * 0.18, 4);
  B.add(polyTube(spurTwig, (t) => 0.2 * (1 - 0.45 * t), 4, { groove: 0.08, ridges: 3, color: woodColor }), wood);
  placeOn(spurTwig, 6, 2.4, 0);

  const tipFork = at(0.74);
  const tipDir = tipFork.dir.clone().add(V3(0.35, 0.2, -1.05)).normalize();
  const tipTwig = forkAt(tipFork.p, tipDir, L * 0.2, 4);
  B.add(polyTube(tipTwig, (t) => 0.18 * (1 - 0.4 * t), 4, { groove: 0.08, ridges: 3, color: woodColor }), wood);
  placeOn(tipTwig, 7, 0.6, 2);

  const tip = knots[knots.length - 1].clone();
  return {
    B,
    head: tip,
    headR: 2,
    stemR: 0.42,
    stemMat: wood,
    accent: [wood],
    smallMats: [pink, white],
    stats: { blossoms },
  };
}

export const PLUMTWIG = {
  plumtwig: {
    name: '梅枝', tag: '程序建模', en: 'Plum branch', cat: 'line', defLen: 100,
    colors: COLORS, colorNames: ['树皮', '浅褐', '深褐'],
    note: '程序生成的细深褐折枝，粉白小花稀疏点在枝上，从瓶口插入。不是扫描件。',
  },
};

export function buildPlumTwigPlant(type, length, seed, color, detail) {
  const built = buildPlumTwig(length || PLUMTWIG.plumtwig.defLen, rng((seed || 1) >>> 0), color || COLORS[2], detail);
  return finishPlant(built, type, detail);
}
