// 针叶小枝：花市瓶口衬材。一枝约 36 cm，主枝抽出多级细侧枝，枝上密生 0.7–1.5 cm 的短针，
// 梢端聚成蓬松绿团，内里深绿、外梢翠绿。形态对照 Asparagus macowanii（PlantNET：叶状枝丝状，
// 长 8–15 mm，宽 <0.5 mm，枝端密集成团）和柳杉/柏类短针小枝，不是长针松枝，也不是扁平的文竹羽片。
// 1 unit = 1 cm。针叶用实例网格，枝条按画质档减段、减级。
import * as THREE from 'three';
import { Builder, naturalCurve, matAlong, V3, rng } from '../geom.js';
import { seg, sampleCurve, polyTube, toneMat, finishPlant } from './k6-kit.js';

const COLORS = ['#3f9a4a', '#1f6b3a', '#8fb84a'];
const geoCache = new Map();

function needleGeometry(radial, hSeg) {
  const key = `${radial}x${hSeg}`;
  const hit = geoCache.get(key);
  if (hit) return hit;
  const pos = [];
  const nrm = [];
  const uv = [];
  const col = [];
  const idx = [];
  const ring = radial + 1;
  for (let i = 0; i <= hSeg; i++) {
    const v = i / hSeg;
    const taper = Math.pow(1 - v, 0.62);
    const radius = 0.05 * taper;
    const y = v;
    const z = 0.2 * v * v;
    const dz = 0.4 * v;
    const k = 0.84 + 0.16 * v;
    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * Math.PI * 2;
      const c = Math.cos(a);
      const s = Math.sin(a);
      pos.push(c * radius, y, s * radius + z);
      const nx = c;
      const ny = -dz * 0.25;
      const nz = s;
      const nl = Math.hypot(nx, ny, nz) || 1;
      nrm.push(nx / nl, ny / nl, nz / nl);
      uv.push(j / radial, v);
      col.push(k * 0.9, k, k * 0.74);
    }
  }
  for (let i = 0; i < hSeg; i++) {
    for (let j = 0; j < radial; j++) {
      const a = i * ring + j;
      const b = a + ring;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const base = pos.length / 3;
  pos.push(0, 0, 0);
  nrm.push(0, -1, 0);
  uv.push(0.5, 0);
  col.push(0.72, 0.8, 0.64);
  for (let j = 0; j < radial; j++) idx.push(base, j + 1, j);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeBoundingBox();
  geoCache.set(key, g);
  return g;
}

function perp(dir) {
  const helper = Math.abs(dir.y) < 0.88 ? V3(0, 1, 0) : V3(1, 0, 0);
  const side = V3().crossVectors(dir, helper).normalize();
  const up = V3().crossVectors(side, dir).normalize();
  return { side, up };
}

/**
 * @param {number} length
 * @param {() => number} random
 * @param {string} color
 * @param {object} [detail]
 */
export function buildNeedleSprig(length, random, color, detail) {
  const ps = detail?.petalScale ?? 1;
  const ls = detail?.leafScale ?? 1;
  const tier = detail?.tier || (ps >= 0.95 ? 'high' : ps >= 0.75 ? 'medium' : 'low');
  const L = Math.max(12, length || 36);
  const leafyStart = L * 0.2;
  const maxOrder = 3;
  const B = new Builder();
  const stemMat = toneMat(0x2c6434, { roughness: 0.7, sheen: 0.08, emissiveIntensity: 0.02 });
  const twigMat = toneMat(0x3d8a3e, { roughness: 0.64, sheen: 0.14, emissiveIntensity: 0.028 });
  const needleMat = toneMat(color || COLORS[0], { roughness: 0.58, sheen: 0.34, sheenRoughness: 0.55, emissiveIntensity: 0.035 });
  needleMat.userData.role = 'needle';

  const matrices = [];
  const colors = [];
  let needleLenMin = Infinity;
  let needleLenMax = 0;
  const tone = new THREE.Color();

  function pushNeedle(origin, dir, len, young, tip) {
    if (dir.lengthSq() < 1e-8) return;
    const nlen = Math.max(0.65, Math.min(1.5, len));
    needleLenMin = Math.min(needleLenMin, nlen);
    needleLenMax = Math.max(needleLenMax, nlen);
    const thick = 0.75 + random() * 0.45;
    const at = origin.clone().addScaledVector(dir, 0.04);
    matrices.push(matAlong(at, dir, random() * Math.PI * 2, V3(thick, nlen, thick)));
    const k = Math.min(1, 0.58 + young * 0.9 + (tip ? 0.14 : 0) + (random() - 0.5) * 0.05);
    const yellow = (tip ? 0.16 : 0.03) + young * 0.08;
    tone.setRGB(
      Math.min(1, k * (0.7 + yellow)),
      Math.min(1, k * (0.94 + yellow * 0.1)),
      Math.min(1, k * 0.56),
    );
    colors.push(tone.clone());
  }

  function clothe(pts, order) {
    if (pts.length < 2) return;
    const spacing = [2.1, 1.2, 0.9, 0.72][order] / Math.max(0.78, Math.sqrt(ls));
    const per = Math.max(1, Math.round([1, 2, 3, 3][order] * Math.max(0.65, ls)));
    const clusterN = Math.max(3, Math.round([3, 6, 10, 12][order] * Math.max(0.55, ls)));
    let travelled = 0;
    let next = spacing * (order === 0 ? 0.8 : 0.35);
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1];
      const b = pts[i];
      const segLen = a.distanceTo(b);
      const dir = b.clone().sub(a);
      if (segLen < 1e-4 || dir.lengthSq() < 1e-8) continue;
      dir.multiplyScalar(1 / segLen);
      while (next <= travelled + segLen + 1e-6) {
        const u = Math.min(1, Math.max(0, (next - travelled) / segLen));
        const p = a.clone().lerp(b, u);
        if (p.y >= leafyStart - 0.2) {
          const { side, up } = perp(dir);
          for (let k = 0; k < per; k++) {
            const az = (k / per) * Math.PI * 2 + random() * 0.55;
            const elev = 0.4 + random() * 0.5;
            const nd = dir.clone().multiplyScalar(Math.cos(elev))
              .addScaledVector(side, Math.sin(elev) * Math.cos(az))
              .addScaledVector(up, Math.sin(elev) * Math.sin(az));
            const young = order / 3 * 0.34 + u * 0.22;
            const len = (order >= 2 ? 0.82 : 0.68) + random() * (order >= 2 ? 0.48 : 0.36);
            pushNeedle(p, nd, len, young, false);
          }
        }
        next += spacing;
      }
      travelled += segLen;
    }
    const tip = pts[pts.length - 1];
    const td = tip.clone().sub(pts[pts.length - 2]);
    if (tip.y < leafyStart || td.lengthSq() < 1e-8) return;
    td.normalize();
    const { side, up } = perp(td);
    for (let k = 0; k < clusterN; k++) {
      const elev = 0.18 + (k / clusterN) * 1.2 + random() * 0.06;
      const az = k * 2.399963 + random() * 0.25;
      const nd = td.clone().multiplyScalar(Math.cos(elev))
        .addScaledVector(side, Math.sin(elev) * Math.cos(az))
        .addScaledVector(up, Math.sin(elev) * Math.sin(az));
      const len = 0.9 + random() * 0.55;
      pushNeedle(tip, nd, len, 0.42 + order * 0.12, true);
    }
  }

  const stats = { primaries: 0, secondaries: 0, tertiaries: 0, needles: 0, orders: maxOrder };

  function kidsOf(order) {
    if (order >= maxOrder) return 0;
    if (order === 1) return tier === 'low' ? 2 : 3;
    if (order === 2) return tier === 'high' ? 2 : 1;
    return 0;
  }

  function grow(start, dir, len, rad, order) {
    const steps = order <= 1 ? seg(7, ps, 4) : seg(5, ps, 3);
    const pts = [start.clone()];
    let p = start.clone();
    let d = dir.clone().normalize();
    const bend = perp(d).side.multiplyScalar((random() - 0.5) * 0.35);
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      d = d.clone().add(bend).add(V3(0, -0.16 * t * (order === 1 ? 1 : 0.65), 0)).normalize();
      p = p.clone().addScaledVector(d, len / steps);
      pts.push(p);
    }
    const wood = order <= 1 ? stemMat : twigMat;
    const radial = order <= 1 ? seg(5, ps, 4) : 3;
    B.add(polyTube(pts, (t) => Math.max(0.018, rad * (1 - 0.64 * t)), radial, {
      color: (t) => {
        const k = 0.78 + 0.22 * t + (order > 1 ? 0.06 : 0);
        return [Math.min(1, k * 0.86), Math.min(1, k), Math.min(1, k * 0.66)];
      },
    }), wood);
    if (order === 1) stats.primaries++;
    else if (order === 2) stats.secondaries++;
    else if (order === 3) stats.tertiaries++;
    clothe(pts, order);
    const kids = kidsOf(order);
    const n = pts.length - 1;
    for (let k = 0; k < kids; k++) {
      const t = kids === 1 ? 0.62 : 0.36 + (k / (kids - 1)) * 0.5;
      const f = Math.min(n - 0.001, t * n);
      const i0 = Math.floor(f);
      const sp = pts[i0].clone().lerp(pts[i0 + 1], f - i0);
      const st = pts[i0 + 1].clone().sub(pts[i0]).normalize();
      const { side, up } = perp(st);
      const fan = (k - (kids - 1) / 2) * (order === 1 ? 0.72 : 0.9);
      const nd = st.clone().multiplyScalar(0.42)
        .addScaledVector(side, Math.sin(fan))
        .addScaledVector(up, (order === 1 ? 0.16 : 0.04) + (random() - 0.5) * 0.2)
        .normalize();
      const clen = len * (order === 1 ? 0.4 + random() * 0.16 : 0.46 + random() * 0.18);
      grow(sp, nd, Math.max(1.5, clen), rad * 0.58, order + 1);
    }
  }

  const curve = naturalCurve(L, random, { bend: 0.05, wobble: 0.014, droop: 0.015 });
  const mainPts = sampleCurve(curve, seg(26, ps, 14));
  B.add(polyTube(mainPts, (t) => 0.15 * (1 - 0.52 * t), seg(6, ps, 4), {
    groove: 0.06,
    ridges: 3,
    color: (t) => {
      const k = 0.74 + 0.2 * t;
      return [k * 0.82, k * 0.96, k * 0.62];
    },
  }), stemMat);
  clothe(mainPts, 0);

  const nP = tier === 'low' ? 6 : tier === 'medium' ? 7 : 8;
  for (let i = 0; i < nP; i++) {
    const t = Math.min(0.96, Math.max(0.24, 0.26 + (i / Math.max(1, nP - 1)) * 0.66 + (random() - 0.5) * 0.04));
    const p = curve.getPointAt(Math.min(0.98, t));
    const tg = curve.getTangentAt(Math.min(0.98, t));
    const yaw = i * 2.513274 + random() * 0.3;
    const profile = Math.sin(Math.PI * Math.min(1, (t - 0.22) / 0.72));
    const horiz = V3(Math.cos(yaw), 0, Math.sin(yaw) * 0.36 + (i % 2 === 0 ? 0.06 : -0.06));
    if (horiz.lengthSq() < 1e-6) horiz.set(1, 0, 0);
    horiz.normalize();
    const dir = tg.clone().multiplyScalar(0.32 + 0.18 * t)
      .addScaledVector(horiz, 0.95)
      .add(V3(0, 0.18 + 0.35 * t, 0))
      .normalize();
    const len = L * (0.08 + 0.14 * profile) * (0.72 + random() * 0.5);
    grow(p, dir, Math.max(3.2, len), 0.05 * (1.2 - 0.35 * t), 1);
  }

  if (!matrices.length) {
    needleLenMin = 0;
    needleLenMax = 0;
  }
  const radial = tier === 'low' ? 3 : 4;
  const hSeg = 1;
  const mesh = new THREE.InstancedMesh(needleGeometry(radial, hSeg), needleMat, matrices.length);
  matrices.forEach((m, i) => mesh.setMatrixAt(i, m));
  colors.forEach((c, i) => mesh.setColorAt(i, c));
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.computeBoundingSphere();
  B.addObject(mesh);
  stats.needles = matrices.length;

  const acc = V3();
  const tipSample = [];
  for (let i = 0; i < matrices.length; i += Math.max(1, Math.floor(matrices.length / 24))) {
    tipSample.push(V3().setFromMatrixPosition(matrices[i]));
  }
  for (const p of tipSample) acc.add(p);
  const head = tipSample.length ? acc.multiplyScalar(1 / tipSample.length) : curve.getPointAt(0.72);

  return {
    B,
    head,
    headR: Math.max(6, L * 0.2),
    stemR: 0.16,
    stemMat,
    accent: [needleMat],
    smallMats: [twigMat, needleMat],
    stats: {
      ...stats,
      needleLenMin,
      needleLenMax,
      tier,
    },
  };
}

export const NEEDLESPRIG = {
  needlesprig: {
    name: '针叶小枝',
    tag: '精细建模',
    en: 'Fine needle sprig',
    cat: 'foliage',
    defLen: 36,
    colors: COLORS,
    colorNames: ['翠绿', '深绿', '黄绿'],
    note: '花市瓶口衬材。一枝约 36 cm：主枝抽出多级细侧枝，枝上密生 0.7–1.5 cm 的短针叶，梢端结成蓬松绿团，内深外翠。按蓬莱松（Asparagus macowanii）的短丝叶和柳杉/柏类细枝建模，不是长针松枝，也不是扁平文竹羽片。',
  },
};

export function buildNeedleSprigPlant(type, length, seed, color, detail) {
  const built = buildNeedleSprig(length || NEEDLESPRIG.needlesprig.defLen, rng((seed || 1) >>> 0), color || COLORS[0], detail);
  return finishPlant(built, type, detail);
}
