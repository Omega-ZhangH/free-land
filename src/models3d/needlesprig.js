// 针叶小枝：花市蓬莱松的一枝切枝。下段是略偏褐绿的细杆。
// 侧枝长短不一，从主杆向四周弧出，不排成平面上的对称三角。
// 每条侧枝上分段长出短分枝，分枝末端是一簇细长、略弯的放射针。
// 簇与簇之间留出细枝。下部和簇心偏深绿，簇尖和新梢偏黄绿。
// 高档面数控制在 15 万以内。1 unit = 1 cm。
import * as THREE from 'three';
import { Builder, naturalCurve, matAlong, V3, rng } from '../geom.js';
import { seg, sampleCurve, polyTube, toneMat, finishPlant } from './k6-kit.js';

const COLORS = ['#7ed24a', '#3d8a28', '#c6e86a'];
const geoCache = new Map();

const SPEC = {
  high: { primaries: 13, perCluster: 36, spacing: 2.55, secondaries: true },
  medium: { primaries: 9, perCluster: 16, spacing: 3.6, secondaries: true },
  low: { primaries: 6, perCluster: 8, spacing: 4.8, secondaries: true },
};

function needleGeometry() {
  const key = 'cluster-needle';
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
    const bow = Math.sin(v * Math.PI) * 0.9;
    const taper = Math.pow(1 - v, 0.8);
    const radius = 0.055 * (0.12 + 0.88 * taper);
    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * Math.PI * 2;
      const c = Math.cos(a);
      const s = Math.sin(a);
      pos.push(c * radius + bow, v, s * radius);
      const nl = Math.hypot(c, s) || 1;
      nrm.push(c / nl, 0.08, s / nl);
      uv.push(j / radial, v);
      col.push(0.28 + 0.72 * v, 0.38 + 0.62 * v, 0.16 + 0.28 * v);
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

function pointAlong(pts, segLens, total, cursor) {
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
  return { p, tangent: tangent.normalize(), u: cursor / Math.max(1e-4, total) };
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
  const twigMat = toneMat(0x3f6a28, { roughness: 0.6, sheen: 0.08, emissiveIntensity: 0.03 });
  const needleMat = toneMat(color || COLORS[0], {
    roughness: 0.46,
    sheen: 0.28,
    sheenRoughness: 0.48,
    emissiveIntensity: 0.06,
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
    orders: 2,
    tipLean: 0,
    tier,
    clusterGap: 0,
    clusterDiam: 0,
    asym: 0,
  };

  function pushNeedle(origin, dir, len, fresh) {
    if (dir.lengthSq() < 1e-8) return;
    const cap = Math.max(0.55, Math.min(1, S));
    const nlen = Math.max(1.15, Math.min(3.6 * cap, len));
    needleLenMin = Math.min(needleLenMin, nlen);
    needleLenMax = Math.max(needleLenMax, nlen);
    const thick = 0.68 + random() * 0.16;
    matrices.push(matAlong(origin, dir, random() * Math.PI * 2, V3(thick, nlen, thick * 0.8)));
    const k = 0.24 + fresh * 0.76;
    const yel = 0.18 + fresh * 1.05;
    tone.setRGB(Math.min(1.25, k * yel), k * (0.55 + fresh * 0.45), k * (0.1 + (1 - fresh) * 0.08));
    colors.push(tone.clone());
  }

  function addCluster(origin, axis, branchU) {
    const n = Math.max(6, Math.round(spec.perCluster * (0.72 + random() * 0.5)));
    const frame = perp(axis);
    let reach = 0;
    for (let k = 0; k < n; k++) {
      const theta = k * 2.399963 + random() * 0.45;
      const z = 0.08 + random() * 0.92;
      const rad = Math.sqrt(Math.max(0, 1 - z * z));
      const dir = axis.clone().multiplyScalar(z)
        .addScaledVector(frame.side, Math.cos(theta) * rad)
        .addScaledVector(frame.up, Math.sin(theta) * rad)
        .add(V3((random() - 0.5) * 0.28, (random() - 0.5) * 0.28, (random() - 0.5) * 0.28));
      if (dir.lengthSq() < 1e-8) continue;
      dir.normalize();
      const nlen = (1.7 + random() * 1.45) * Math.max(0.58, Math.min(1, S));
      reach = Math.max(reach, nlen);
      const outward = Math.max(0, dir.dot(axis));
      const fresh = Math.min(1, outward * (0.55 + 0.45 * branchU) + branchU * branchU * 0.72);
      const o = origin.clone().addScaledVector(dir, random() * 0.12);
      pushNeedle(o, dir, nlen, fresh);
    }
    const diam = Math.max(1.3, reach);
    diameters.push(diam);
    stats.clusters++;
    return diam;
  }

  function branchlet(start, dir, len, branchU) {
    const steps = 4;
    const pts = [start.clone()];
    let p = start.clone();
    let d = dir.clone().normalize();
    const { side } = perp(d);
    const sway = (random() - 0.5) * 0.2;
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      d = d.clone().add(V3(0, -0.18 * t * t, 0)).addScaledVector(side, sway * t).normalize();
      p = p.clone().addScaledVector(d, len / steps);
      pts.push(p);
    }
    B.add(polyTube(pts, (t) => Math.max(0.012, 0.02 * (1 - 0.35 * t)), 3, {
      color: (t) => {
        const k = 0.55 + 0.45 * t;
        return [k * 0.45, k * 0.72, k * 0.28];
      },
    }), twigMat);
    stats.secondaries++;
    const tip = pts[pts.length - 1];
    const axis = pts[pts.length - 1].clone().sub(pts[pts.length - 2]).normalize();
    const diam = addCluster(tip, axis, branchU);
    return { p: tip, r: diam * 0.55 };
  }

  function lateral(start, dir, len, branchU) {
    const steps = 8;
    const pts = [start.clone()];
    let p = start.clone();
    let d = dir.clone().normalize();
    const { side } = perp(d);
    const sway = (random() - 0.5) * 0.22;
    const sagK = 0.06 + random() * 0.18;
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      d = d.clone().add(V3(0, -sagK * t * t, 0)).addScaledVector(side, sway * t * 0.5).normalize();
      p = p.clone().addScaledVector(d, len / steps);
      pts.push(p);
    }
    B.add(polyTube(pts, (t) => Math.max(0.016, 0.034 * (1 - 0.4 * t)), 4, {
      color: (t) => {
        const k = 0.62 + 0.38 * t;
        return [k * 0.5, k * 0.78, k * 0.3];
      },
    }), twigMat);
    stats.primaries++;

    let total = 0;
    const segLens = [];
    for (let i = 1; i < pts.length; i++) {
      const dist = pts[i].distanceTo(pts[i - 1]);
      segLens.push(dist);
      total += dist;
    }
    const placed = [];
    if (total > 2.2 * S && spec.secondaries) {
      let cursor = 0.9 * Math.max(0.7, S);
      let guard = 0;
      let k = 0;
      const spacing = spec.spacing * (0.85 + random() * 0.3) * Math.max(0.72, S);
      while (cursor < total - 0.7 * S && guard < 16) {
        guard++;
        const hit = pointAlong(pts, segLens, total, cursor);
        const frame = perp(hit.tangent);
        const az = k * 2.15 + random() * 0.7;
        const nd = hit.tangent.clone().multiplyScalar(0.28 + random() * 0.16)
          .addScaledVector(frame.side, Math.cos(az))
          .addScaledVector(frame.up, Math.sin(az) * (0.65 + random() * 0.4))
          .add(V3(0, -0.12 + random() * 0.1, 0));
        if (nd.lengthSq() > 1e-8) {
          nd.normalize();
          const blen = (1.15 + random() * 1.35) * Math.max(0.65, Math.min(1, S));
          const shoot = Math.min(1, branchU * 0.75 + hit.u * 0.45);
          placed.push(branchlet(hit.p, nd, blen, shoot));
        }
        cursor += spacing * (0.82 + random() * 0.36);
        k++;
      }
    }
    const tip = pts[pts.length - 1];
    const axis = tip.clone().sub(pts[pts.length - 2]);
    if (axis.lengthSq() > 1e-8) {
      const diam = addCluster(tip, axis.normalize(), Math.min(1, branchU + 0.28));
      placed.push({ p: tip, r: diam * 0.55 });
    }
    for (let i = 1; i < placed.length; i++) {
      const surface = placed[i].p.distanceTo(placed[i - 1].p) - placed[i].r - placed[i - 1].r;
      gaps.push(surface);
    }
  }

  const curve = naturalCurve(L, random, { bend: 0.11, wobble: 0.02, droop: 0.035 });
  const mainPts = sampleCurve(curve, seg(18, ps, 10));
  B.add(polyTube(mainPts, (t) => 0.11 * (1 - 0.32 * t), seg(5, ps, 4), {
    color: (t) => [1 - 0.38 * t, 0.42 + 0.5 * t, 0.28 + 0.08 * t],
  }), stemMat);
  const tip = curve.getPointAt(1);
  stats.tipLean = Math.hypot(tip.x, tip.z);
  const bias = Math.atan2(tip.z, tip.x);

  const nP = spec.primaries;
  for (let i = 0; i < nP; i++) {
    const u0 = (i + 0.35) / nP;
    const u = Math.min(0.94, Math.max(0.14, u0 + (random() - 0.5) * 0.1));
    const t = u;
    const p = curve.getPointAt(t);
    const tg = curve.getTangentAt(t);
    const yaw = bias + i * 2.399 + (random() - 0.5) * 0.7;
    const horiz = V3(Math.cos(yaw), 0, Math.sin(yaw));
    const pitch = -0.22 + random() * 0.62;
    const dir = horiz.clone().multiplyScalar(Math.cos(pitch))
      .add(V3(0, Math.sin(pitch), 0))
      .addScaledVector(tg, 0.06);
    if (dir.lengthSq() < 1e-8) dir.copy(horiz);
    dir.normalize();
    const side = Math.cos(yaw - bias);
    const reach = (0.2 + random() * 0.28) * (side > 0 ? 1.18 : 0.86) * (i % 4 === 0 ? 1.22 : 1);
    const len = Math.max(3.2 * S, L * reach);
    lateral(p.clone().addScaledVector(horiz, 0.05), dir, len, u);
  }

  if (gaps.length) {
    const sorted = gaps.slice().sort((a, b) => a - b);
    stats.clusterGap = sorted[Math.floor(sorted.length / 2)];
  }
  if (diameters.length) {
    const sorted = diameters.slice().sort((a, b) => a - b);
    stats.clusterDiam = sorted[Math.floor(sorted.length / 2)];
  }
  if (!stats.secondaries) stats.orders = 1;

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
    headR: Math.max(8, L * 0.22),
    stemR: 0.12,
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
    note: '花市蓬莱松切枝。侧枝长短不一、向四周弧出。短分枝末端是细长软针组成的放射小簇，簇间露出细枝。下部和簇心深绿，簇尖和新梢黄绿。',
  },
};

export function buildNeedleSprigPlant(type, length, seed, color, detail) {
  const built = buildNeedleSprig(length || NEEDLESPRIG.needlesprig.defLen, rng((seed || 1) >>> 0), color || COLORS[0], detail);
  return finishPlant(built, type, detail);
}
