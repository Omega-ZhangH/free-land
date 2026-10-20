// 针叶小枝：花市蓬莱松切枝。一枝约 36 cm，主杆偏细、略弯，侧枝长短不齐、左右不对称。
// 针叶不沿枝铺开，而是收成一簇簇 3–5 cm 的小绿球，沿侧枝错落，簇与簇之间露出细枝。
// 每根针 0.5–1 cm，从簇心向外放射。簇外鲜绿，簇心稍深。
// 1 unit = 1 cm。针叶用实例网格；高档面数控制在 8 万以内。
import * as THREE from 'three';
import { Builder, naturalCurve, matAlong, V3, rng } from '../geom.js';
import { seg, sampleCurve, polyTube, toneMat, finishPlant } from './k6-kit.js';

const COLORS = ['#5ed44c', '#2f8f3c', '#c6e86a'];
const geoCache = new Map();
const GOLD = 2.399963229728653;

const SPEC = {
  high: { primaries: 11, perCluster: 340, secondaries: true },
  medium: { primaries: 8, perCluster: 140, secondaries: true },
  low: { primaries: 6, perCluster: 48, secondaries: false },
};

function needleGeometry(radial) {
  const key = `puff-${radial}`;
  const hit = geoCache.get(key);
  if (hit) return hit;
  const pos = [];
  const nrm = [];
  const uv = [];
  const col = [];
  const idx = [];
  const ring = radial + 1;
  for (let i = 0; i <= 1; i++) {
    const v = i;
    const taper = Math.pow(1 - v, 0.72);
    const radius = 0.055 * taper;
    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * Math.PI * 2;
      const c = Math.cos(a);
      const s = Math.sin(a);
      pos.push(c * radius, v, s * radius);
      const nl = Math.hypot(c, s) || 1;
      nrm.push(c / nl, 0.15, s / nl);
      uv.push(j / radial, v);
      const k = 0.78 + 0.22 * v;
      col.push(k * 0.9, k, k * 0.72);
    }
  }
  for (let j = 0; j < radial; j++) {
    const a = j;
    const b = a + ring;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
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

function sphereDir(i, n) {
  const y = 1 - ((i + 0.5) / n) * 2;
  const ring = Math.sqrt(Math.max(0, 1 - y * y));
  const phi = i * GOLD;
  return V3(Math.cos(phi) * ring, y, Math.sin(phi) * ring);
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
  const B = new Builder();
  const stemMat = toneMat(0x4a9a44, { roughness: 0.62, sheen: 0.1, emissiveIntensity: 0.04 });
  const twigMat = toneMat(0x63b84a, { roughness: 0.55, sheen: 0.16, emissiveIntensity: 0.045 });
  const needleMat = toneMat(color || COLORS[0], {
    roughness: 0.46,
    sheen: 0.38,
    sheenRoughness: 0.48,
    emissiveIntensity: 0.055,
  });
  needleMat.userData.role = 'needle';

  const matrices = [];
  const colors = [];
  const clusters = [];
  let needleLenMin = Infinity;
  let needleLenMax = 0;
  let gapMin = Infinity;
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
    asym: 0,
  };

  function pushNeedle(origin, dir, len, depth) {
    if (dir.lengthSq() < 1e-8) return;
    const nlen = Math.max(0.5, Math.min(1, len));
    needleLenMin = Math.min(needleLenMin, nlen);
    needleLenMax = Math.max(needleLenMax, nlen);
    const thick = 0.85 + (1 - depth) * 0.35;
    matrices.push(matAlong(origin, dir, random() * 0.4, V3(thick, nlen, thick)));
    const k = 0.46 + (1 - depth) * 0.54;
    tone.setRGB(k * 0.78, k, k * 0.62);
    colors.push(tone.clone());
  }

  function addCluster(center, diameter) {
    const R = diameter * 0.5;
    const n = spec.perCluster;
    for (let i = 0; i < n; i++) {
      const dir = sphereDir(i, n);
      const nlen = 0.5 + random() * 0.5;
      const core = i % 4 === 0;
      const reach = core ? R * (0.35 + random() * 0.25) : R * (0.86 + random() * 0.14);
      const inner = core ? reach * 0.35 : Math.max(0.05, reach - nlen);
      const at = center.clone().addScaledVector(dir, inner);
      pushNeedle(at, dir, nlen, core ? 0.85 : 0.2 + random() * 0.15);
    }
    clusters.push({ c: center.clone(), r: R });
    stats.clusters++;
  }

  function layClusters(pts) {
    let total = 0;
    const segLens = [];
    for (let i = 1; i < pts.length; i++) {
      const d = pts[i].distanceTo(pts[i - 1]);
      segLens.push(d);
      total += d;
    }
    if (total < 2.2) return;
    const placed = [];
    let cursor = 0.9 + random() * 0.8;
    let guard = 0;
    while (cursor < total - 0.3 && guard < 24) {
      guard++;
      let acc = 0;
      let p = pts[0];
      for (let i = 1; i < pts.length; i++) {
        if (acc + segLens[i - 1] >= cursor) {
          const u = (cursor - acc) / Math.max(1e-4, segLens[i - 1]);
          p = pts[i - 1].clone().lerp(pts[i], Math.min(1, Math.max(0, u)));
          break;
        }
        acc += segLens[i - 1];
        p = pts[i];
      }
      const diameter = 3 + random() * 2;
      addCluster(p, diameter);
      placed.push({ at: cursor, d: diameter });
      cursor += diameter * 0.5 + 3.8 + random() * 1.4;
    }
    for (let i = 1; i < placed.length; i++) {
      const surface = placed[i].at - placed[i - 1].at - placed[i].d * 0.5 - placed[i - 1].d * 0.5;
      if (surface < gapMin) gapMin = surface;
    }
  }

  function branch(start, dir, len, rad, order) {
    const steps = order === 1 ? 4 : 3;
    const pts = [start.clone()];
    let p = start.clone();
    let d = dir.clone().normalize();
    const { side } = perp(d);
    const bend = side.multiplyScalar((random() - 0.42) * (order === 1 ? 0.55 : 0.35));
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      d = d.clone()
        .add(bend)
        .add(V3(0, 0.08 * t, 0))
        .normalize();
      p = p.clone().addScaledVector(d, len / steps);
      pts.push(p);
    }
    B.add(polyTube(pts, (t) => Math.max(0.016, rad * (1 - 0.62 * t)), order === 1 ? 4 : 3, {
      color: (t) => {
        const k = 0.84 + 0.16 * t;
        return [k * 0.7, k, k * 0.62];
      },
    }), twigMat);
    if (order === 1) stats.primaries++;
    else stats.secondaries++;
    layClusters(pts);
    if (order === 1 && spec.secondaries && len > L * 0.22 && random() < 0.72) {
      const forks = random() < 0.45 ? 2 : 1;
      for (let k = 0; k < forks; k++) {
        const t = 0.28 + random() * 0.4;
        const f = Math.min(pts.length - 1.001, t * (pts.length - 1));
        const i0 = Math.floor(f);
        const sp = pts[i0].clone().lerp(pts[i0 + 1], f - i0);
        const st = pts[i0 + 1].clone().sub(pts[i0]).normalize();
        const frame = perp(st);
        const az = (k === 0 ? -1 : 1) * (0.7 + random() * 0.6);
        const nd = st.clone().multiplyScalar(0.35)
          .addScaledVector(frame.side, Math.cos(az))
          .addScaledVector(frame.up, Math.sin(az) * 0.45);
        nd.y += 0.15 + random() * 0.25;
        if (nd.lengthSq() < 1e-8) continue;
        nd.normalize();
        branch(sp, nd, Math.max(3.2, len * (0.38 + random() * 0.18)), rad * 0.62, 2);
      }
    }
  }

  const curve = naturalCurve(L, random, { bend: 0.11, wobble: 0.02, droop: 0.02 });
  const mainPts = sampleCurve(curve, seg(18, ps, 10));
  B.add(polyTube(mainPts, (t) => 0.13 * (1 - 0.42 * t), seg(5, ps, 4), {
    color: (t) => {
      const k = 0.8 + 0.18 * t;
      return [k * 0.62, k * 0.96, k * 0.55];
    },
  }), stemMat);
  const tip = curve.getPointAt(1);
  stats.tipLean = Math.hypot(tip.x, tip.z);
  const bias = Math.atan2(tip.z, tip.x);

  const nP = spec.primaries;
  for (let i = 0; i < nP; i++) {
    const u = nP === 1 ? 0.55 : i / (nP - 1);
    const t = Math.min(0.96, 0.16 + u * 0.78 + (random() - 0.5) * 0.025);
    const p = curve.getPointAt(t);
    const tg = curve.getTangentAt(t);
    const yaw = bias + i * 2.15 + (random() - 0.5) * 0.35;
    const horiz = V3(Math.cos(yaw), 0, Math.sin(yaw));
    const pitch = 0.05 + u * 0.35 + (random() - 0.5) * 0.2;
    const dir = horiz.clone().multiplyScalar(Math.cos(pitch))
      .add(V3(0, Math.sin(pitch), 0))
      .addScaledVector(tg, 0.16);
    if (dir.lengthSq() < 1e-8) dir.copy(horiz);
    dir.normalize();
    const align = Math.cos(yaw - bias);
    const reach = (0.16 + 0.24 * (align * 0.5 + 0.5)) * (0.86 + random() * 0.22);
    branch(p.clone().addScaledVector(horiz, 0.12), dir, Math.max(3.5, L * reach), 0.034 + 0.016 * Math.max(0, align), 1);
  }

  stats.clusterGap = Number.isFinite(gapMin) ? gapMin : 0;

  if (!matrices.length) {
    needleLenMin = 0;
    needleLenMax = 0;
  }
  const mesh = new THREE.InstancedMesh(needleGeometry(3), needleMat, Math.max(1, matrices.length));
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
  const head = samples ? acc.multiplyScalar(1 / samples) : curve.getPointAt(0.6);

  return {
    B,
    head,
    headR: Math.max(6, L * 0.18),
    stemR: 0.14,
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
    colorNames: ['翠绿', '深绿', '黄绿'],
    note: '花市蓬莱松切枝。主杆偏细略弯，侧枝错落、整枝不对称。针叶收成 3–5 cm 的小绿球，沿枝排列，簇间露出细枝。针长 0.5–1 cm，从簇心放射，簇外鲜绿、簇心稍深。',
  },
};

export function buildNeedleSprigPlant(type, length, seed, color, detail) {
  const built = buildNeedleSprig(length || NEEDLESPRIG.needlesprig.defLen, rng((seed || 1) >>> 0), color || COLORS[0], detail);
  return finishPlant(built, type, detail);
}
