// 针叶小枝：花市蓬莱松切枝。一枝约 36 cm，下段露出细而略弯的主杆，上半段被叶盖住。
// 侧枝向上散开，再分出小枝；每条侧枝上的簇连成蓬松羽团，相邻羽团互相叠覆。
// 整枝上宽下窄。针叶用弯曲的双面薄片实例，高档面数控制在 15 万以内。
// 1 unit = 1 cm。颜色是较亮、较饱和的鲜草绿，簇心稍深。
import * as THREE from 'three';
import { Builder, naturalCurve, matAlong, V3, rng } from '../geom.js';
import { seg, sampleCurve, polyTube, toneMat, finishPlant } from './k6-kit.js';

const COLORS = ['#7ed24a', '#3d8a28', '#c6e86a'];
const geoCache = new Map();

const SPEC = {
  high: { primaries: 16, perCluster: 82, secondaries: true },
  medium: { primaries: 11, perCluster: 52, secondaries: true },
  low: { primaries: 7, perCluster: 18, secondaries: false },
};

function tuftGeometry() {
  const key = 'tuft-card';
  const hit = geoCache.get(key);
  if (hit) return hit;
  const spine = [[0, 0, 0], [0.18, 0.5, 0.1], [0.04, 1, 0.02]];
  const pos = [];
  const nrm = [];
  const uv = [];
  const col = [];
  const idx = [];
  function push(x, y, z, nx, ny, nz, u, v) {
    pos.push(x, y, z);
    nrm.push(nx, ny, nz);
    uv.push(u, v);
    col.push(1, 1, 0.86);
  }
  const base = [];
  for (let i = 0; i < spine.length; i++) {
    const [bx, y, bz] = spine[i];
    const w = 0.4 * (1 - y * 0.28);
    base.push([bx - w, y, bz], [bx + w, y, bz]);
  }
  for (const side of [1, -1]) {
    const start = pos.length / 3;
    for (let i = 0; i < base.length; i++) {
      const [x, y, z] = base[i];
      push(x, y, z, 0, 0.2 * side, side, i % 2, y);
    }
    for (let i = 0; i < spine.length - 1; i++) {
      const a = start + i * 2;
      if (side > 0) idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      else idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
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
  const stemMat = toneMat(0x5a9a32, { roughness: 0.55, sheen: 0.12, emissiveIntensity: 0.05 });
  const twigMat = toneMat(0x6aaa38, { roughness: 0.5, sheen: 0.16, emissiveIntensity: 0.05 });
  const needleMat = toneMat(color || COLORS[0], {
    roughness: 0.42,
    sheen: 0.28,
    sheenRoughness: 0.5,
    emissiveIntensity: 0.07,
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

  function pushNeedle(origin, dir, len, depth) {
    if (dir.lengthSq() < 1e-8) return;
    const nlen = Math.max(0.85, Math.min(1.9, len));
    needleLenMin = Math.min(needleLenMin, nlen);
    needleLenMax = Math.max(needleLenMax, nlen);
    const wide = 0.85 + random() * 0.55;
    matrices.push(matAlong(origin, dir, random() * Math.PI * 2, V3(wide, nlen, wide)));
    const k = 0.58 + (1 - depth) * 0.42;
    tone.setRGB(k * 0.9, k, k * 0.32);
    colors.push(tone.clone());
  }

  function addCluster(center, axis, diameter, dense) {
    const frame = perp(axis);
    const spin = random() * Math.PI * 2;
    const flat = frame.side.clone().multiplyScalar(Math.cos(spin)).addScaledVector(frame.up, Math.sin(spin)).normalize();
    const wide = V3().crossVectors(axis, flat).normalize();
    const longR = diameter * (0.5 + random() * 0.1);
    const wideR = diameter * (0.42 + random() * 0.1);
    const flatR = diameter * (0.32 + random() * 0.1);
    const n = Math.max(8, Math.round(spec.perCluster * (dense ? 1.22 : 1)));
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
      const lump = 0.78 + random() * 0.22;
      const local = axis.clone().multiplyScalar(ax * longR * lump)
        .addScaledVector(wide, aw * wideR * lump)
        .addScaledVector(flat, af * flatR * lump);
      const dir = axis.clone().multiplyScalar((random() - 0.42) * 1.1)
        .addScaledVector(wide, (random() - 0.5) * 1.25)
        .addScaledVector(flat, (random() - 0.5) * 1.05);
      if (dir.lengthSq() < 1e-8) continue;
      dir.normalize();
      let nlen = (0.95 + random() * 0.75) * Math.max(0.72, S);
      const inset = 0.05 + random() * 0.72;
      const at = center.clone().add(local.multiplyScalar(inset));
      const tip = at.clone().addScaledVector(dir, nlen);
      const rel = tip.clone().sub(center);
      const extent = Math.max(
        Math.abs(rel.dot(axis)) / longR,
        Math.abs(rel.dot(wide)) / wideR,
        Math.abs(rel.dot(flat)) / flatR,
      );
      if (extent > 1.08) nlen *= 1.08 / extent;
      const depth = Math.min(1, (1 - inset) * 0.8 + (1 - lump) * 0.2);
      pushNeedle(at, dir, nlen, depth);
    }
    diameters.push(diameter);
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
    if (total < 2.2 * S) return;
    const placed = [];
    let cursor = 0.15 + random() * 0.25;
    let guard = 0;
    while (cursor < total - 0.2 && guard < 16) {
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
      const dense = u > 0.45;
      const diameter = ((dense ? 7.2 : 6.4) + random() * (dense ? 2.4 : 1.8)) * S;
      const frame = perp(tangent);
      const stagger = (random() - 0.5) * diameter * 0.22;
      const lift = (random() - 0.2) * diameter * 0.16;
      const center = p.clone().addScaledVector(frame.side, stagger).addScaledVector(frame.up, lift);
      addCluster(center, tangent, diameter, dense);
      placed.push({ at: cursor, d: diameter });
      cursor += diameter * (dense ? 0.36 : 0.42) + random() * 0.35 * S;
    }
    for (let i = 1; i < placed.length; i++) {
      const surface = placed[i].at - placed[i - 1].at - placed[i].d * 0.5 - placed[i - 1].d * 0.5;
      gaps.push(surface);
    }
  }

  function branch(start, dir, len, rad, order) {
    const steps = order === 1 ? 5 : 4;
    const pts = [start.clone()];
    let p = start.clone();
    let d = dir.clone().normalize();
    const { side, up } = perp(d);
    const bend = side.clone().multiplyScalar((random() - 0.5) * 0.22).addScaledVector(up, 0.05 + random() * 0.06);
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      d = d.clone().add(bend).add(V3(0, 0.05 * (1 - t), 0)).normalize();
      p = p.clone().addScaledVector(d, len / steps);
      pts.push(p);
    }
    B.add(polyTube(pts, (t) => Math.max(0.012, rad * (1 - 0.55 * t)), order === 1 ? 4 : 3, {
      color: (t) => {
        const k = 0.86 + 0.14 * t;
        return [k * 0.72, k, k * 0.38];
      },
    }), twigMat);
    if (order === 1) stats.primaries++;
    else stats.secondaries++;
    layClusters(pts);
    if (order === 1 && spec.secondaries && len > L * 0.16) {
      const forks = random() < 0.55 ? 3 : 2;
      for (let k = 0; k < forks; k++) {
        const t = 0.28 + (k / forks) * 0.48 + (random() - 0.5) * 0.06;
        const f = Math.min(pts.length - 1.001, t * (pts.length - 1));
        const i0 = Math.floor(f);
        const sp = pts[i0].clone().lerp(pts[i0 + 1], f - i0);
        const st = pts[i0 + 1].clone().sub(pts[i0]).normalize();
        const frame = perp(st);
        const az = (k - (forks - 1) / 2) * (0.7 + random() * 0.25);
        const nd = st.clone().multiplyScalar(0.42)
          .addScaledVector(frame.side, Math.sin(az) * 1.15)
          .addScaledVector(frame.up, 0.22 + Math.cos(az) * 0.2);
        nd.y += 0.1 + random() * 0.16;
        if (nd.lengthSq() < 1e-8) continue;
        nd.normalize();
        branch(sp, nd, Math.max(3.4 * S, len * (0.4 + random() * 0.16)), rad * 0.55, 2);
      }
    }
  }

  const curve = naturalCurve(L, random, { bend: 0.12, wobble: 0.02, droop: 0.015 });
  const mainPts = sampleCurve(curve, seg(18, ps, 10));
  B.add(polyTube(mainPts, (t) => 0.12 * (1 - 0.38 * t), seg(5, ps, 4), {
    color: (t) => {
      const k = 0.8 + 0.16 * t;
      return [k * 0.62, k, k * 0.34];
    },
  }), stemMat);
  const tip = curve.getPointAt(1);
  stats.tipLean = Math.hypot(tip.x, tip.z);
  const bias = Math.atan2(tip.z, tip.x);

  const nP = spec.primaries;
  for (let i = 0; i < nP; i++) {
    const u = nP === 1 ? 0.7 : i / (nP - 1);
    const t = Math.min(0.97, 0.34 + u * 0.62 + (random() - 0.5) * 0.02);
    const p = curve.getPointAt(t);
    const tg = curve.getTangentAt(t);
    const yaw = bias + i * 2.399963 + (random() - 0.5) * 0.35;
    const horiz = V3(Math.cos(yaw), 0, Math.sin(yaw));
    const pitch = 0.18 + u * 0.42 + (random() - 0.5) * 0.12;
    const dir = horiz.clone().multiplyScalar(Math.cos(pitch))
      .add(V3(0, Math.sin(pitch), 0))
      .addScaledVector(tg, 0.18);
    if (dir.lengthSq() < 1e-8) dir.copy(horiz);
    dir.normalize();
    const align = Math.cos(yaw - bias);
    const reach = (0.28 + u * 0.36) * (0.9 + 0.16 * Math.max(0, align)) * (0.92 + random() * 0.14);
    const len = Math.max(4 * S, L * reach);
    branch(p.clone().addScaledVector(horiz, 0.06), dir, len, 0.032 + 0.01 * Math.max(0, align), 1);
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
  const mesh = new THREE.InstancedMesh(tuftGeometry(), needleMat, Math.max(1, matrices.length));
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
  const head = samples ? acc.multiplyScalar(1 / samples) : curve.getPointAt(0.72);

  return {
    B,
    head,
    headR: Math.max(8, L * 0.28),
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
    note: '花市蓬莱松切枝。下段是细而略弯的主杆，上半段被叶盖住，整枝上宽下窄。侧枝向上散开并再分小枝，簇连成蓬松羽团，相邻羽团互相叠覆。颜色是较亮的鲜草绿，簇心稍深。',
  },
};

export function buildNeedleSprigPlant(type, length, seed, color, detail) {
  const built = buildNeedleSprig(length || NEEDLESPRIG.needlesprig.defLen, rng((seed || 1) >>> 0), color || COLORS[0], detail);
  return finishPlant(built, type, detail);
}
