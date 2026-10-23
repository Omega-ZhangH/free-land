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
let budGeo = null;
let stamenGeo = null;
function petal() {
  if (!petalGeo) {
    // 一片扁圆花瓣，局部 +Y 指向花外，略向上兜。五瓣张开后整朵直径约 2.6 cm。
    const g = new THREE.CircleGeometry(0.62, 9);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i);
      p.setZ(i, (x * x + y * y) * 0.32);
    }
    g.translate(0, 0.66, 0);
    g.computeVertexNormals();
    petalGeo = g;
  }
  return petalGeo;
}
function bud() {
  if (!budGeo) { budGeo = new THREE.SphereGeometry(0.34, 6, 5); budGeo.scale(1, 1.25, 1); }
  return budGeo;
}
function stamen() {
  if (!stamenGeo) stamenGeo = new THREE.SphereGeometry(0.22, 5, 4);
  return stamenGeo;
}

/** 五瓣梅：花面朝外（dir 的侧向），瓣是白里透一点粉，花心一点胭脂和黄蕊。 */
function addBlossom(B, p, dir, spin, sc, mat, heart, stamenMat) {
  const face = V3(Math.cos(spin), 0.45, Math.sin(spin)).addScaledVector(dir, 0.35).normalize();
  const pos = p.clone().addScaledVector(face, 0.2 * sc);
  const q = new THREE.Quaternion().setFromUnitVectors(V3(0, 0, 1), face);
  for (let k = 0; k < 5; k++) {
    const roll = new THREE.Quaternion().setFromAxisAngle(V3(0, 0, 1), spin + (k / 5) * Math.PI * 2);
    const m = new THREE.Matrix4().compose(pos, q.clone().multiply(roll), new THREE.Vector3(sc, sc, sc));
    B.add(petal(), mat, m);
  }
  B.add(stamen(), heart, matAlong(pos.clone().addScaledVector(face, 0.05), face, 0, sc));
  B.add(stamen(), stamenMat, matAlong(pos.clone().addScaledVector(face, 0.22 * sc), face, 0, sc * 0.6));
}
function addBud(B, p, dir, spin, mat) {
  const out = V3(Math.cos(spin), 0.6, Math.sin(spin)).addScaledVector(dir, 0.5).normalize();
  B.add(bud(), mat, matAlong(p.clone().addScaledVector(out, 0.3), out, 0, 1));
}

export function buildPlumTwig(length, random, color, detail) {
  const ps = detail?.petalScale ?? 1;
  const L = Math.max(24, length || 100);
  const j = (a) => (random() - 0.5) * a;
  const B = new Builder();
  const wood = toneMat(color || '#4a3428', { roughness: 0.9, sheen: 0.03, emissiveIntensity: 0.24 });
  const pink = new THREE.MeshStandardMaterial({
    color: 0xf7dfe2, roughness: 0.6, metalness: 0, emissive: 0xf7dfe2, emissiveIntensity: 0.22, side: THREE.DoubleSide,
  });
  const white = new THREE.MeshStandardMaterial({
    color: 0xfffaf6, roughness: 0.58, metalness: 0, emissive: 0xfffaf6, emissiveIntensity: 0.22, side: THREE.DoubleSide,
  });
  const heart = new THREE.MeshStandardMaterial({ color: 0xb0404e, roughness: 0.7, metalness: 0 });
  const pollen = new THREE.MeshStandardMaterial({ color: 0xe8c860, roughness: 0.7, metalness: 0, emissive: 0x806020, emissiveIntensity: 0.2 });
  const budMat = new THREE.MeshStandardMaterial({ color: 0x9a3040, roughness: 0.65, metalness: 0 });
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
    if (i % 3 === 1) { addBud(B, p, dir, spin, budMat); return; }
    const sc = 1.7 + ((i * 5) % 4) * 0.12;
    const mat = i % 2 === 0 ? white : pink;
    addBlossom(B, p.clone().addScaledVector(out, 0.36), dir, spin, sc, mat, heart, pollen);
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
      if ((i + whiteFirst) % 3 === 2) { addBud(B, p, dir, spin0 + i * 1.7, budMat); continue; }
      const sc = 1.55 + (i % 3) * 0.12;
      const mat = (i + whiteFirst) % 2 === 0 ? white : pink;
      addBlossom(B, p, dir, spin0 + i * 1.7, sc, mat, heart, pollen);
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
    smallMats: [pink, white, heart, pollen, budMat],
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
