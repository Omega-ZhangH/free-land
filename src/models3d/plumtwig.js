// 程序梅枝：一根木质长枝，粉白小花沿枝散开。从瓶口插入，不用扫描件。1 unit = 1 cm。
import * as THREE from 'three';
import { Builder, matAlong, V3, rng } from '../geom.js';
import { polyTube, toneMat, finishPlant, lanceLeaf, seg } from './k6-kit.js';

const COLORS = ['#6e5640', '#8a6a48', '#4a3428'];

function woodColor(t, a) {
  const groove = 0.72 + 0.28 * Math.sin(a * 7 + t * 30);
  const k = 0.55 + 0.45 * groove;
  return [k * 0.72, k * 0.5, k * 0.36];
}

let petalGeo = null;
function petal() {
  if (!petalGeo) {
    petalGeo = new THREE.SphereGeometry(0.55, 6, 5);
    petalGeo.scale(1.45, 0.55, 0.85);
    petalGeo.translate(0.72, 0.04, 0);
  }
  return petalGeo;
}

export function buildPlumTwig(length, random, color, detail) {
  const ps = detail?.petalScale ?? 1;
  const ls = detail?.leafScale ?? 1;
  const L = Math.max(24, length || 100);
  const B = new Builder();
  const wood = toneMat(color, { roughness: 0.9, sheen: 0.04, emissiveIntensity: 0.02 });
  const pink = new THREE.MeshStandardMaterial({
    color: 0xf7d0d6, roughness: 0.55, metalness: 0, emissive: 0xf7d0d6, emissiveIntensity: 0.32,
  });
  const white = new THREE.MeshStandardMaterial({
    color: 0xfff8f4, roughness: 0.5, metalness: 0, emissive: 0xfff8f4, emissiveIntensity: 0.34,
  });
  const leafMat = new THREE.MeshStandardMaterial({
    color: 0x3d6a34, roughness: 0.62, metalness: 0, emissive: 0x14300f, emissiveIntensity: 0.22,
  });
  const steps = seg(22, ps, 12);
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const bow = Math.sin(t * Math.PI) * L * 0.045;
    pts.push(V3(
      bow + (random() - 0.5) * 0.35 * t,
      -0.3 + t * L * 0.98,
      Math.sin(t * 2.2) * L * 0.03 + (random() - 0.5) * 0.2 * t,
    ));
  }
  B.add(polyTube(pts, (t) => 0.42 * (1 - 0.72 * t), seg(8, ps, 5), {
    groove: 0.16, ridges: 5, noise: 0.06, color: woodColor,
  }), wood);

  const at = (t) => {
    const f = Math.min(steps - 0.001, Math.max(0, t * steps));
    const i = Math.floor(f);
    const p = pts[i].clone().lerp(pts[i + 1], f - i);
    const dir = pts[Math.min(steps, i + 1)].clone().sub(pts[i]).normalize();
    return { p, dir };
  };

  let blossoms = 0;
  const nBloom = Math.max(8, Math.round((ls < 0.7 ? 16 : 26) * Math.min(1, L / 80)));
  for (let i = 0; i < nBloom; i++) {
    const t = 0.16 + (0.8 * i) / Math.max(1, nBloom - 1);
    const { p, dir } = at(t);
    const spin = i * 2.399 + random() * 0.4;
    const out = V3(Math.cos(spin), 0.15, Math.sin(spin)).addScaledVector(dir, 0.35).normalize();
    const sc = (0.85 + random() * 0.55) * (0.75 + 0.4 * t);
    const mat = (i % 3 === 0) ? white : pink;
    const pos = p.clone().addScaledVector(out, 0.35 + 0.4 * sc);
    for (let k = 0; k < 5; k++) {
      const yaw = spin + (k / 5) * Math.PI * 2;
      const petalDir = V3(Math.cos(yaw), 0.25, Math.sin(yaw)).addScaledVector(dir, 0.2).normalize();
      B.add(petal(), mat, matAlong(pos, petalDir, random() * 0.2, sc));
    }
    const eye = new THREE.SphereGeometry(0.16 * sc, 5, 4);
    B.add(eye, i % 2 ? pink : white, matAlong(pos, dir, 0, 1));
    blossoms++;
  }

  // 中段一条短侧枝，也带着几朵小花，避免主枝光秃。
  const forkT = 0.48;
  const fork = at(forkT);
  const forkDir = fork.dir.clone().add(V3(0.85, 0.15, 0.35)).normalize();
  const twigLen = L * 0.22;
  const twig = [fork.p.clone()];
  let q = fork.p.clone();
  let d = forkDir.clone();
  for (let i = 1; i <= 6; i++) {
    d = d.clone().add(V3((random() - 0.5) * 0.2, 0.08, (random() - 0.5) * 0.2)).normalize();
    q = q.clone().addScaledVector(d, twigLen / 6);
    twig.push(q);
  }
  B.add(polyTube(twig, (t) => 0.16 * (1 - 0.65 * t), 5, { groove: 0.1, ridges: 4, color: woodColor }), wood);
  const sideN = ls < 0.7 ? 3 : 5;
  for (let i = 0; i < sideN; i++) {
    const t = 0.3 + (0.6 * i) / sideN;
    const f = t * 6;
    const ia = Math.min(5, Math.floor(f));
    const p = twig[ia].clone().lerp(twig[ia + 1], f - ia);
    const dir = twig[ia + 1].clone().sub(twig[ia]).normalize();
    const sc = 0.7 + random() * 0.3;
    for (let k = 0; k < 5; k++) {
      const yaw = i + (k / 5) * Math.PI * 2;
      const petalDir = V3(Math.cos(yaw), 0.3, Math.sin(yaw)).addScaledVector(dir, 0.25).normalize();
      B.add(petal(), i % 2 ? white : pink, matAlong(p, petalDir, 0, sc));
    }
    blossoms++;
  }

  const leaf = lanceLeaf({ len: 4.2, wid: 1.5, nu: seg(3, ps, 2), nv: seg(5, ps, 3), fold: 0.25, curl: 0.08 });
  const nLeaf = Math.max(2, Math.round(4 * ls));
  for (let i = 0; i < nLeaf; i++) {
    const { p, dir } = at(0.22 + (0.4 * i) / nLeaf);
    const yaw = i * 1.7;
    const out = V3(Math.cos(yaw), -0.15, Math.sin(yaw)).addScaledVector(dir, 0.4).normalize();
    B.add(leaf, leafMat, matAlong(p.clone().addScaledVector(out, 0.4), out, random(), 0.9 + random() * 0.4));
  }

  const tip = pts[pts.length - 1].clone();
  return {
    B,
    head: tip,
    headR: 5,
    stemR: 0.42,
    stemMat: wood,
    accent: [wood],
    smallMats: [pink, white, leafMat],
    stats: { blossoms },
  };
}

export const PLUMTWIG = {
  plumtwig: {
    name: '梅枝', tag: '程序建模', en: 'Plum branch', cat: 'line', defLen: 100,
    colors: COLORS, colorNames: ['树皮', '浅褐', '深褐'],
    note: '程序生成的长梅枝，粉白小花沿枝散开，从瓶口插入。不是扫描件。',
  },
};

export function buildPlumTwigPlant(type, length, seed, color, detail) {
  const built = buildPlumTwig(length || PLUMTWIG.plumtwig.defLen, rng((seed || 1) >>> 0), color || COLORS[0], detail);
  return finishPlant(built, type, detail);
}
