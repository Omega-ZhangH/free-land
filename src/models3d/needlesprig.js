// 针叶小枝：花市蓬莱松切枝。一枝约 36 cm，下段是略偏褐绿的细杆，上半段是透气的羽状叶团。
// 侧枝结构保留：向上散开，再分小枝，上部几枝再探出去。
// 每簇是从一点向前放射的细针，针长约 1–1.5 cm，宽只有叶片版的大约四分之一，收成尖羽。
// 外缘的尖羽伸出轮廓，边缘是锯齿而不是实心块。高档面数控制在 15 万以内。1 unit = 1 cm。
import * as THREE from 'three';
import { Builder, naturalCurve, matAlong, V3, rng } from '../geom.js';
import { seg, sampleCurve, polyTube, toneMat, finishPlant } from './k6-kit.js';

const COLORS = ['#7ed24a', '#3d8a28', '#c6e86a'];
const geoCache = new Map();

const SPEC = {
  high: { primaries: 16, perCluster: 46, secondaries: true },
  medium: { primaries: 11, perCluster: 28, secondaries: true },
  low: { primaries: 7, perCluster: 12, secondaries: false },
};

function needleGeometry() {
  const key = 'fine-needle';
  const hit = geoCache.get(key);
  if (hit) return hit;
  const radial = 3;
  const pos = [];
  const nrm = [];
  const uv = [];
  const col = [];
  const idx = [];
  const ring = radial + 1;
  for (let i = 0; i <= 1; i++) {
    const v = i;
    const taper = Math.pow(1 - v, 0.72);
    const radius = 0.1 * (0.12 + 0.88 * taper);
    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * Math.PI * 2;
      const c = Math.cos(a);
      const s = Math.sin(a);
      pos.push(c * radius, v, s * radius);
      const nl = Math.hypot(c, s) || 1;
      nrm.push(c / nl, 0.12, s / nl);
      uv.push(j / radial, v);
      col.push(1, 1, 0.8);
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
    const nlen = Math.max(1, Math.min(1.5, len));
    needleLenMin = Math.min(needleLenMin, nlen);
    needleLenMax = Math.max(needleLenMax, nlen);
    const thick = 0.82 + random() * 0.28;
    matrices.push(matAlong(origin, dir, random() * Math.PI * 2, V3(thick, nlen, thick)));
    const k = 0.55 + (1 - depth) * 0.45;
    tone.setRGB(k * 0.9, k, k * 0.32);
    colors.push(tone.clone());
  }

  function addCluster(center, forward, stick) {
    const axis = forward.clone().normalize();
    const frame = perp(axis);
    const cone = stick ? 0.72 : 0.58;
    const n = Math.max(8, Math.round(spec.perCluster * (stick ? 0.82 : 1)));
    let reach = 0;
    for (let i = 0; i < n; i++) {
      const theta = cone * Math.pow(random(), 0.65);
      const phi = random() * Math.PI * 2;
      const dir = axis.clone().multiplyScalar(Math.cos(theta))
        .addScaledVector(frame.side, Math.sin(theta) * Math.cos(phi))
        .addScaledVector(frame.up, Math.sin(theta) * Math.sin(phi));
      if (dir.lengthSq() < 1e-8) continue;
      dir.normalize();
      const along = Math.max(0, dir.dot(axis));
      const nlen = (0.98 + along * 0.38 + random() * 0.12) * (stick ? 1.08 : 1) * Math.max(0.8, Math.min(1, S));
      const jitter = (random() - 0.5) * 0.06;
      const at = center.clone()
        .addScaledVector(frame.side, jitter)
        .addScaledVector(frame.up, (random() - 0.5) * 0.06);
      reach = Math.max(reach, nlen);
      const core = i % 5 === 0 || along > 0.92;
      pushNeedle(at, dir, nlen, core ? 0.85 : 0.12 + random() * 0.2);
    }
    diameters.push(Math.max(1.2, reach * 2 * Math.sin(cone)));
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
    while (cursor < total - 0.15 && guard < 26) {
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
      const stick = u > 0.78;
      const frame = perp(tangent);
      const spin = u * 4.2 + random() * 0.4;
      const forward = tangent.clone()
        .multiplyScalar(stick ? 0.55 : 0.85)
        .addScaledVector(frame.side, Math.cos(spin) * (stick ? 0.95 : 0.55))
        .addScaledVector(frame.up, Math.sin(spin) * 0.42 + (stick ? 0.2 : 0));
      if (forward.lengthSq() < 1e-8) forward.copy(tangent);
      forward.normalize();
      const span = (stick ? 2.6 : 2.15) * Math.max(0.75, S);
      addCluster(p, forward, stick);
      placed.push({ at: cursor, d: span });
      cursor += (stick ? 1.35 : 1.05) * Math.max(0.7, S) + random() * 0.35 * S;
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
    let reach = (0.28 + u * 0.34) * (0.9 + 0.16 * Math.max(0, align)) * (0.92 + random() * 0.14);
    if (u > 0.74) reach *= 1.24;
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
    note: '花市蓬莱松切枝。下段主杆偏褐绿，侧枝向上散开并再分小枝，上部几枝探出。每簇细针从一点向前放射成尖羽，针长约 1–1.5 cm，外缘露出透气的锯齿，能看见内部层次和细杆。',
  },
};

export function buildNeedleSprigPlant(type, length, seed, color, detail) {
  const built = buildNeedleSprig(length || NEEDLESPRIG.needlesprig.defLen, rng((seed || 1) >>> 0), color || COLORS[0], detail);
  return finishPlant(built, type, detail);
}
