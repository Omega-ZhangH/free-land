// 针叶小枝：花市蓬莱松的一枝切枝。下段是略偏褐绿的细杆。
// 侧枝左右错开，从主杆向外弧出，越往上越短，枝尖略下垂，整枝收成尖三角。
// 针细、长、略弯，沿侧枝层层叠成蓬松羽片，侧枝之间不露大片空底。
// 新梢和外缘偏浅黄绿，内部偏深绿。高档面数控制在 15 万以内。1 unit = 1 cm。
import * as THREE from 'three';
import { Builder, naturalCurve, matAlong, V3, rng } from '../geom.js';
import { seg, sampleCurve, polyTube, toneMat, finishPlant } from './k6-kit.js';

const COLORS = ['#7ed24a', '#3d8a28', '#c6e86a'];
const geoCache = new Map();

const SPEC = {
  high: { primaries: 16, perRank: 15, step: 0.4, secondaries: true },
  medium: { primaries: 10, perRank: 8, step: 0.7, secondaries: true },
  low: { primaries: 6, perRank: 4, step: 1.25, secondaries: false },
};

function needleGeometry() {
  const key = 'soft-needle';
  const hit = geoCache.get(key);
  if (hit) return hit;
  const radial = 3;
  const rings = 3;
  const ring = radial + 1;
  const pos = [];
  const nrm = [];
  const uv = [];
  const col = [];
  const idx = [];
  for (let i = 0; i < rings; i++) {
    const v = i / (rings - 1);
    const bow = Math.sin(v * Math.PI) * 0.95;
    const taper = Math.pow(1 - v, 0.8);
    const radius = 0.058 * (0.14 + 0.86 * taper);
    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * Math.PI * 2;
      const c = Math.cos(a);
      const s = Math.sin(a);
      pos.push(c * radius + bow, v, s * radius);
      const nl = Math.hypot(c, s) || 1;
      nrm.push(c / nl, 0.08, s / nl);
      uv.push(j / radial, v);
      const tip = 0.82 + 0.18 * v;
      col.push(tip, 1, 0.72);
    }
  }
  for (let i = 0; i < rings - 1; i++) {
    for (let j = 0; j < radial; j++) {
      const a = i * ring + j;
      const b = a + ring;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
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
  const tier = detail?.tier || (ps >= 0.95 ? 'high' : ps >= 0.75 ? 'medium' : 'low');
  const spec = SPEC[tier] || SPEC.low;
  const L = Math.max(12, length || 36);
  const S = L / 36;
  const B = new Builder();
  const stemMat = toneMat(0x5f8a34, { roughness: 0.62, sheen: 0.08, emissiveIntensity: 0.04 });
  const twigMat = toneMat(0x4f7a30, { roughness: 0.58, sheen: 0.1, emissiveIntensity: 0.035 });
  const needleMat = toneMat(color || COLORS[0], {
    roughness: 0.48,
    sheen: 0.22,
    sheenRoughness: 0.55,
    emissiveIntensity: 0.05,
  });
  needleMat.userData.role = 'needle';

  const matrices = [];
  const colors = [];
  const diameters = [];
  let needleLenMin = Infinity;
  let needleLenMax = 0;
  const gaps = [];
  const tone = new THREE.Color();
  const stats = {
    primaries: 0,
    secondaries: 0,
    tertiaries: 0,
    quaternaries: 0,
    clusters: 0,
    needles: 0,
    orders: spec.secondaries ? 2 : 1,
    tipLean: 0,
    tier,
    clusterGap: 0,
    clusterDiam: 0,
    asym: 0,
  };

  function pushNeedle(origin, dir, len, fresh) {
    if (dir.lengthSq() < 1e-8) return;
    const cap = Math.max(0.55, Math.min(1, S));
    const nlen = Math.max(1.15, Math.min(4.35 * cap, len));
    needleLenMin = Math.min(needleLenMin, nlen);
    needleLenMax = Math.max(needleLenMax, nlen);
    const thick = 0.72 + random() * 0.16;
    matrices.push(matAlong(origin, dir, random() * Math.PI * 2, V3(thick, nlen, thick * 0.82)));
    const k = 0.3 + fresh * 0.7;
    const yel = 0.38 + fresh * 0.78;
    tone.setRGB(k * yel, k, k * (0.16 + (1 - fresh) * 0.18));
    colors.push(tone.clone());
  }

  function layFeather(pts, branchU) {
    let total = 0;
    const segLens = [];
    for (let i = 1; i < pts.length; i++) {
      const d = pts[i].distanceTo(pts[i - 1]);
      segLens.push(d);
      total += d;
    }
    if (total < 1.6 * S) return;
    const placed = [];
    let cursor = 0.15 * S;
    let guard = 0;
    const step = spec.step * Math.max(0.7, S);
    while (cursor < total - 0.12 && guard < 90) {
      guard++;
      let acc = 0;
      let p = pts[0];
      let tangent = pts[pts.length - 1].clone().sub(pts[0]);
      for (let i = 1; i < pts.length; i++) {
        if (acc + segLens[i - 1] >= cursor) {
          const u = (cursor - acc) / Math.max(1e-4, segLens[i - 1]);
          p = pts[i - 1].clone().lerp(pts[i], Math.min(1, Math.max(0, u)));
          tangent = pts[i].clone().sub(pts[i - 1]);
          break;
        }
        acc += segLens[i - 1];
        p = pts[i];
      }
      if (tangent.lengthSq() < 1e-8) tangent = V3(0, 1, 0);
      tangent.normalize();
      const u = cursor / total;
      const frame = perp(tangent);
      const n = spec.perRank;
      let reach = 0;
      for (let k = 0; k < n; k++) {
        const span = n === 1 ? 0 : k / (n - 1) - 0.5;
        const ang = span * 2.35 + (random() - 0.5) * 0.16;
        const layer = k % 3;
        const forward = 0.48 + (1 - Math.abs(span)) * 0.28 + random() * 0.1;
        const droop = -0.2 - u * 0.16 - (layer === 2 ? 0.12 : 0);
        const dir = tangent.clone().multiplyScalar(forward)
          .add(V3(0, Math.sin(ang) * 0.92 + droop, 0))
          .addScaledVector(frame.side, (layer - 1) * 0.14 + (random() - 0.5) * 0.05);
        if (dir.lengthSq() < 1e-8) continue;
        dir.normalize();
        const outer = Math.min(1, Math.abs(span) * 2);
        const nlen = (2.15 + outer * 1.55 + random() * 0.32 + u * 0.28)
          * Math.max(0.58, Math.min(1, S));
        reach = Math.max(reach, nlen);
        const fresh = Math.min(1, 0.02 + u * 0.42 + outer * 0.5 + branchU * 0.45 + (layer === 0 ? 0.08 : 0));
        const origin = p.clone()
          .addScaledVector(frame.up, (layer - 1) * 0.08)
          .addScaledVector(tangent, (random() - 0.5) * 0.1);
        pushNeedle(origin, dir, nlen, fresh);
      }
      diameters.push(Math.max(1.4, reach));
      placed.push({ at: cursor, d: Math.max(1.6, reach) });
      stats.clusters++;
      cursor += step * (0.88 + random() * 0.22);
    }
    for (let i = 1; i < placed.length; i++) {
      const surface = placed[i].at - placed[i - 1].at - placed[i].d * 0.5 - placed[i - 1].d * 0.5;
      gaps.push(surface);
    }
  }

  function branch(start, dir, len, rad, order, branchU) {
    const steps = order === 1 ? 9 : 5;
    const pts = [start.clone()];
    let p = start.clone();
    let d = dir.clone().normalize();
    const { side } = perp(d);
    const sway = (random() - 0.5) * 0.1;
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const sag = (order === 1 ? 0.16 : 0.2) * t * t;
      d = d.clone()
        .add(V3(0, -sag, 0))
        .addScaledVector(side, sway * t)
        .normalize();
      p = p.clone().addScaledVector(d, len / steps);
      pts.push(p);
    }
    B.add(polyTube(pts, (t) => Math.max(0.014, rad * (1 - 0.5 * t)), order === 1 ? 4 : 3, {
      color: (t) => {
        const k = 0.7 + 0.3 * t;
        return [k * 0.62, k * 0.85, k * 0.32];
      },
    }), twigMat);
    if (order === 1) stats.primaries++;
    else stats.secondaries++;
    layFeather(pts, branchU);
    if (order === 1 && spec.secondaries && len > L * 0.2) {
      const forks = len > L * 0.32 ? 2 : 1;
      for (let k = 0; k < forks; k++) {
        const t = 0.36 + k * 0.24 + (random() - 0.5) * 0.04;
        const f = Math.min(pts.length - 1.001, t * (pts.length - 1));
        const i0 = Math.floor(f);
        const sp = pts[i0].clone().lerp(pts[i0 + 1], f - i0);
        const st = pts[i0 + 1].clone().sub(pts[i0]).normalize();
        const frame = perp(st);
        const az = (k === 0 ? -1 : 1) * (0.8 + random() * 0.28);
        const nd = st.clone().multiplyScalar(0.62)
          .addScaledVector(frame.side, Math.sin(az) * 0.85)
          .addScaledVector(frame.up, 0.04)
          .add(V3(0, -0.26, 0));
        if (nd.lengthSq() < 1e-8) continue;
        nd.normalize();
        branch(sp, nd, Math.max(2.2 * S, len * (0.2 + random() * 0.08)), rad * 0.55, 2, Math.min(1, branchU + 0.12));
      }
    }
  }

  const curve = naturalCurve(L, random, { bend: 0.1, wobble: 0.018, droop: 0.04 });
  const mainPts = sampleCurve(curve, seg(18, ps, 10));
  B.add(polyTube(mainPts, (t) => 0.12 * (1 - 0.35 * t), seg(5, ps, 4), {
    color: (t) => {
      const r = 1 - 0.32 * t;
      const g = 0.48 + 0.52 * t;
      const b = 0.34 + 0.06 * t;
      return [r, g, b];
    },
  }), stemMat);
  const tip = curve.getPointAt(1);
  stats.tipLean = Math.hypot(tip.x, tip.z);
  const bias = Math.atan2(tip.z, tip.x);

  const nP = spec.primaries;
  for (let i = 0; i < nP; i++) {
    const u = nP === 1 ? 0.45 : i / (nP - 1);
    const t = Math.min(0.96, 0.3 + u * 0.64 + (random() - 0.5) * 0.015);
    const p = curve.getPointAt(t);
    const tg = curve.getTangentAt(t);
    const sideSign = i % 2 === 0 ? 1 : -1;
    const plane = bias + 0.55;
    const open = 1.46 + random() * 0.14;
    const depth = (i % 4 < 2 ? 0.32 : -0.32) + (random() - 0.5) * 0.1;
    const yaw = plane + sideSign * open + depth;
    const horiz = V3(Math.cos(yaw), 0, Math.sin(yaw));
    const pitch = 0.32 * (1 - u) + 0.03 + (random() - 0.5) * 0.06;
    const dir = horiz.clone().multiplyScalar(Math.cos(pitch))
      .add(V3(0, Math.sin(pitch), 0))
      .addScaledVector(tg, 0.08);
    if (dir.lengthSq() < 1e-8) dir.copy(horiz);
    dir.normalize();
    const reach = (0.54 - u * 0.38) * (0.92 + random() * 0.14) * (sideSign > 0 ? 1.06 : 0.94);
    const len = Math.max(3.4 * S, L * reach);
    branch(p.clone().addScaledVector(horiz, 0.06), dir, len, 0.036, 1, u);
  }

  if (gaps.length) {
    const sorted = gaps.slice().sort((a, b) => a - b);
    stats.clusterGap = sorted[Math.floor(sorted.length / 2)];
  }
  if (diameters.length) {
    const sorted = diameters.slice().sort((a, b) => a - b);
    stats.clusterDiam = sorted[Math.floor(sorted.length / 2)];
  }

  if (!matrices.length) {
    needleLenMin = 0;
    needleLenMax = 0;
  }
  const mesh = new THREE.InstancedMesh(needleGeometry(), needleMat, Math.max(1, matrices.length));
  matrices.forEach((m, i) => mesh.setMatrixAt(i, m));
  colors.forEach((c, i) => mesh.setColorAt(i, c));
  mesh.count = matrices.length;
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.computeBoundingSphere();
  B.addObject(mesh);
  stats.needles = matrices.length;

  const axis = V3(Math.cos(bias), 0, Math.sin(bias));
  let posSide = 0;
  let negSide = 0;
  const acc = V3();
  const step = Math.max(1, Math.floor(Math.max(1, matrices.length) / 36));
  let samples = 0;
  for (let i = 0; i < matrices.length; i++) {
    const p = V3().setFromMatrixPosition(matrices[i]);
    if (i % step === 0) {
      acc.add(p);
      samples++;
    }
    if (p.dot(axis) >= 0) posSide++;
    else negSide++;
  }
  const heavy = Math.max(posSide, negSide);
  stats.asym = matrices.length ? heavy / matrices.length : 0;
  const head = samples ? acc.multiplyScalar(1 / samples) : curve.getPointAt(0.62);

  return {
    B,
    head,
    headR: Math.max(8, L * 0.26),
    stemR: 0.13,
    stemMat,
    accent: [needleMat],
    smallMats: [twigMat, needleMat],
    stats: { ...stats, needleLenMin, needleLenMax },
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
    colorNames: ['草绿', '深绿', '黄绿'],
    note: '花市蓬莱松切枝。侧枝向外弧出、越往上越短、枝尖略下垂，收成尖三角。细长软针沿枝层层叠成羽片，新梢和外缘浅黄绿，内部深绿。',
  },
};

export function buildNeedleSprigPlant(type, length, seed, color, detail) {
  const built = buildNeedleSprig(length || NEEDLESPRIG.needlesprig.defLen, rng((seed || 1) >>> 0), color || COLORS[0], detail);
  return finishPlant(built, type, detail);
}
