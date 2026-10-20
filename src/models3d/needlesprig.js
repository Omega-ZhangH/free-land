// 针叶小枝：花市蓬莱松切枝。一枝约 36 cm，主杆偏细、略弯，侧枝长短不齐、左右不对称。
// 针叶收成软而扁的小云团，沿侧枝错落；相邻的团会部分叠在一起，枝梢更密。
// 针细、微弯，长短和方向都带随机，不做成整齐的尖刺球，也不留孤立的长针。
// 颜色是稍带黄的草绿，簇心更深。1 unit = 1 cm。针叶用实例网格；高档面数控制在 8 万以内。
import * as THREE from 'three';
import { Builder, naturalCurve, matAlong, V3, rng } from '../geom.js';
import { seg, sampleCurve, polyTube, toneMat, finishPlant } from './k6-kit.js';

const COLORS = ['#a4c45c', '#4e7330', '#d5e08a'];
const geoCache = new Map();

const SPEC = {
  high: { primaries: 13, perCluster: 72, secondaries: true },
  medium: { primaries: 9, perCluster: 34, secondaries: true },
  low: { primaries: 6, perCluster: 14, secondaries: false },
};

function needleGeometry() {
  const key = 'ribbon-cross';
  const hit = geoCache.get(key);
  if (hit) return hit;
  const spine = [[0, 0], [0.3, 0.48], [0.08, 1]];
  const pos = [];
  const nrm = [];
  const uv = [];
  const col = [];
  const idx = [];
  function push(x, y, z, nx, ny, nz, u, v) {
    pos.push(x, y, z);
    nrm.push(nx, ny, nz);
    uv.push(u, v);
    col.push(0.98, 1, 0.72);
  }
  for (let strip = 0; strip < 2; strip++) {
    const base = (pos.length / 3);
    for (let i = 0; i < spine.length; i++) {
      const bend = spine[i][0];
      const y = spine[i][1];
      const w = 0.05 * (1 - y * 0.55);
      if (strip === 0) {
        push(bend, y, -w, 0, 0.15, 1, 0, y);
        push(bend, y, w, 0, 0.15, 1, 1, y);
      } else {
        push(bend - w, y, 0, 1, 0.15, 0, 0, y);
        push(bend + w, y, 0, 1, 0.15, 0, 1, y);
      }
    }
    for (let i = 0; i < spine.length - 1; i++) {
      const a = base + i * 2;
      idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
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
  const B = new Builder();
  const stemMat = toneMat(0x6e8a3e, { roughness: 0.64, sheen: 0.08, emissiveIntensity: 0.035 });
  const twigMat = toneMat(0x7f9a48, { roughness: 0.58, sheen: 0.12, emissiveIntensity: 0.04 });
  const needleMat = toneMat(color || COLORS[0], {
    roughness: 0.64,
    sheen: 0.2,
    sheenRoughness: 0.62,
    emissiveIntensity: 0.04,
  });
  needleMat.userData.role = 'needle';

  const matrices = [];
  const colors = [];
  let needleLenMin = Infinity;
  let needleLenMax = 0;
  let gapMin = Infinity;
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
    asym: 0,
  };

  function pushNeedle(origin, dir, len, depth) {
    if (dir.lengthSq() < 1e-8) return;
    const nlen = Math.max(0.28, Math.min(0.62, len));
    needleLenMin = Math.min(needleLenMin, nlen);
    needleLenMax = Math.max(needleLenMax, nlen);
    const thick = 0.7 + random() * 0.45;
    matrices.push(matAlong(origin, dir, random() * Math.PI * 2, V3(thick, nlen, thick)));
    const k = 0.42 + (1 - depth) * 0.58;
    tone.setRGB(k * 0.96, k, k * 0.58);
    colors.push(tone.clone());
  }

  function addCluster(center, axis, diameter, dense) {
    const frame = perp(axis);
    const spin = random() * Math.PI * 2;
    const flat = frame.side.clone().multiplyScalar(Math.cos(spin)).addScaledVector(frame.up, Math.sin(spin)).normalize();
    const wide = V3().crossVectors(axis, flat).normalize();
    const longR = diameter * (0.62 + random() * 0.2);
    const wideR = diameter * (0.28 + random() * 0.14);
    const flatR = diameter * (0.12 + random() * 0.08);
    const lobe = random() * Math.PI * 2;
    const n = Math.max(8, Math.round(spec.perCluster * (dense ? 1.28 : 1)));
    for (let i = 0; i < n; i++) {
      let ax = random() * 2 - 1;
      let aw = random() * 2 - 1;
      let af = random() * 2 - 1;
      const mag = Math.hypot(ax, aw, af) || 1;
      if (mag > 1) {
        ax /= mag;
        aw /= mag;
        af /= mag;
      }
      const ang = Math.atan2(aw, ax);
      const lump = 0.72 + 0.28 * (0.5 + 0.5 * Math.sin(ang * 2 + lobe));
      const local = axis.clone().multiplyScalar(ax * longR * lump)
        .addScaledVector(wide, aw * wideR * lump)
        .addScaledVector(flat, af * flatR * lump);
      const dir = axis.clone().multiplyScalar((random() - 0.45) * 1.2)
        .addScaledVector(wide, (random() - 0.5) * 1.3)
        .addScaledVector(flat, (random() - 0.5) * 0.55);
      if (dir.lengthSq() < 1e-8) continue;
      dir.normalize();
      let nlen = 0.3 + random() * 0.28;
      const inset = 0.08 + random() * 0.55;
      const at = center.clone().add(local.multiplyScalar(inset));
      const tip = at.clone().addScaledVector(dir, nlen);
      const rel = tip.clone().sub(center);
      const nx = Math.abs(rel.dot(axis)) / longR;
      const nw = Math.abs(rel.dot(wide)) / wideR;
      const nf = Math.abs(rel.dot(flat)) / flatR;
      const extent = Math.max(nx, nw, nf);
      if (extent > 1.02) nlen *= 1.02 / extent;
      const depth = Math.min(1, (1 - inset) * 0.75 + (1 - lump) * 0.25);
      pushNeedle(at, dir, nlen, depth);
    }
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
    if (total < 1.6) return;
    const placed = [];
    let cursor = 0.35 + random() * 0.35;
    let guard = 0;
    while (cursor < total - 0.15 && guard < 28) {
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
      const dense = u > 0.58;
      const diameter = (dense ? 2.05 : 2.35) + random() * (dense ? 0.7 : 0.95);
      const frame = perp(tangent);
      const stagger = (random() - 0.5) * diameter * 0.34;
      const lift = (random() - 0.35) * diameter * 0.16;
      const center = p.clone().addScaledVector(frame.side, stagger).addScaledVector(frame.up, lift);
      addCluster(center, tangent, diameter, dense);
      placed.push({ at: cursor, d: diameter });
      cursor += diameter * (dense ? 0.34 : 0.42) + random() * 0.28;
    }
    for (let i = 1; i < placed.length; i++) {
      const surface = placed[i].at - placed[i - 1].at - placed[i].d * 0.5 - placed[i - 1].d * 0.5;
      gaps.push(surface);
      if (surface < gapMin) gapMin = surface;
    }
  }

  function branch(start, dir, len, rad, order) {
    const steps = order === 1 ? 5 : 3;
    const pts = [start.clone()];
    let p = start.clone();
    let d = dir.clone().normalize();
    const { side } = perp(d);
    const bend = side.multiplyScalar((random() - 0.48) * (order === 1 ? 0.42 : 0.28));
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      d = d.clone()
        .add(bend.clone().multiplyScalar(0.22))
        .add(V3((random() - 0.5) * 0.12, 0.05 + (random() - 0.5) * 0.08, (random() - 0.5) * 0.12))
        .normalize();
      p = p.clone().addScaledVector(d, len / steps);
      pts.push(p);
    }
    B.add(polyTube(pts, (t) => Math.max(0.012, rad * (1 - 0.7 * t)), order === 1 ? 4 : 3, {
      color: (t) => {
        const k = 0.82 + 0.16 * t;
        return [k * 0.78, k, k * 0.48];
      },
    }), twigMat);
    if (order === 1) stats.primaries++;
    else stats.secondaries++;
    layClusters(pts);
    if (order === 1 && spec.secondaries && len > L * 0.2 && random() < 0.7) {
      const forks = random() < 0.4 ? 2 : 1;
      for (let k = 0; k < forks; k++) {
        const t = 0.34 + random() * 0.4;
        const f = Math.min(pts.length - 1.001, t * (pts.length - 1));
        const i0 = Math.floor(f);
        const sp = pts[i0].clone().lerp(pts[i0 + 1], f - i0);
        const st = pts[i0 + 1].clone().sub(pts[i0]).normalize();
        const frame = perp(st);
        const az = (k === 0 ? -1 : 1) * (0.6 + random() * 0.7);
        const nd = st.clone().multiplyScalar(0.4)
          .addScaledVector(frame.side, Math.cos(az) * 0.8)
          .addScaledVector(frame.up, Math.sin(az) * 0.35);
        nd.y += 0.05 + random() * 0.25;
        if (nd.lengthSq() < 1e-8) continue;
        nd.normalize();
        branch(sp, nd, Math.max(2.6, len * (0.32 + random() * 0.16)), rad * 0.58, 2);
      }
    }
  }

  const curve = naturalCurve(L, random, { bend: 0.14, wobble: 0.025, droop: 0.03 });
  const mainPts = sampleCurve(curve, seg(18, ps, 10));
  B.add(polyTube(mainPts, (t) => 0.11 * (1 - 0.4 * t), seg(5, ps, 4), {
    color: (t) => {
      const k = 0.78 + 0.18 * t;
      return [k * 0.72, k * 0.92, k * 0.42];
    },
  }), stemMat);
  const tip = curve.getPointAt(1);
  stats.tipLean = Math.hypot(tip.x, tip.z);
  const bias = Math.atan2(tip.z, tip.x);

  const nP = spec.primaries;
  for (let i = 0; i < nP; i++) {
    const u = nP === 1 ? 0.55 : i / (nP - 1);
    const t = Math.min(0.96, 0.18 + u * 0.76 + (random() - 0.5) * 0.03);
    const p = curve.getPointAt(t);
    const tg = curve.getTangentAt(t);
    const yaw = bias + i * 1.85 + (random() - 0.5) * 0.55;
    const horiz = V3(Math.cos(yaw), 0, Math.sin(yaw));
    const pitch = -0.22 + u * 0.62 + (random() - 0.5) * 0.28;
    const dir = horiz.clone().multiplyScalar(Math.cos(pitch))
      .add(V3(0, Math.sin(pitch), 0))
      .addScaledVector(tg, 0.22);
    if (dir.lengthSq() < 1e-8) dir.copy(horiz);
    dir.normalize();
    const align = Math.cos(yaw - bias);
    const reach = (0.12 + 0.22 * (align * 0.5 + 0.5)) * (0.82 + random() * 0.28);
    const len = Math.max(3.2, L * reach * (u > 0.88 ? 0.7 : 1));
    branch(p.clone().addScaledVector(horiz, 0.08), dir, len, 0.028 + 0.012 * Math.max(0, align), 1);
  }

  stats.clusterGap = Number.isFinite(gapMin) ? gapMin : 0;
  if (gaps.length) {
    const sorted = gaps.slice().sort((a, b) => a - b);
    stats.clusterGap = sorted[Math.floor(sorted.length / 2)];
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
  const head = samples ? acc.multiplyScalar(1 / samples) : curve.getPointAt(0.6);

  return {
    B,
    head,
    headR: Math.max(6, L * 0.18),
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
    note: '花市蓬莱松切枝。主杆偏细略弯，侧枝错落、整枝不对称。针叶收成软而扁的小云团，相邻的团部分相连，枝梢更密。针细、微弯，长短和方向不整齐，没有孤立的长针。颜色是稍带黄的草绿，簇心更深。',
  },
};

export function buildNeedleSprigPlant(type, length, seed, color, detail) {
  const built = buildNeedleSprig(length || NEEDLESPRIG.needlesprig.defLen, rng((seed || 1) >>> 0), color || COLORS[0], detail);
  return finishPlant(built, type, detail);
}
