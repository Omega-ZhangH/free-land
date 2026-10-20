// 针叶小枝：花市蓬莱松的一枝切枝。下段是略偏褐绿的细杆，枝梢略往一侧弯。
// 侧枝从主杆以 40–60° 向外斜伸，同时向前后展开，越往下越长，往上渐短。
// 正面仍是宽约为高 0.6–0.8 的羽状三角，侧面厚度约为正面宽度的一半多。
// 侧枝上有二级、三级小枝，小枝上密排小针簇。针长 1–1.5 cm，簇径 2–3 cm。
// 枝与枝之间只透一点空。整体黄绿，枝梢更浅。高档面数大约 8 万，不超过 13 万。1 unit = 1 cm。
import * as THREE from 'three';
import { Builder, naturalCurve, matAlong, V3, rng } from '../geom.js';
import { seg, sampleCurve, polyTube, toneMat, finishPlant } from './k6-kit.js';

const COLORS = ['#7ed24a', '#3d8a28', '#c6e86a'];
const geoCache = new Map();

const SPEC = {
  high: { primaries: 9, perCluster: 14, along: 0.78, secGap: 1.08, secondaries: true, tertiaries: true },
  medium: { primaries: 7, perCluster: 7, along: 1.45, secGap: 1.9, secondaries: true, tertiaries: false },
  low: { primaries: 5, perCluster: 5, along: 2.2, secGap: 2.6, secondaries: true, tertiaries: false },
};

function needleGeometry() {
  const key = 'stiff-short-needle';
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
    const bow = Math.sin(v * Math.PI) * 0.16;
    const taper = Math.pow(1 - v, 0.85);
    const radius = 0.072 * (0.22 + 0.78 * taper);
    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * Math.PI * 2;
      const c = Math.cos(a);
      const s = Math.sin(a);
      pos.push(c * radius + bow, v, s * radius);
      const nl = Math.hypot(c, s) || 1;
      nrm.push(c / nl, 0.06, s / nl);
      uv.push(j / radial, v);
      col.push(0.86 + 0.14 * v, 0.9 + 0.1 * v, 0.58 + 0.16 * v);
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

function arcOf(pts) {
  const segLens = [];
  let total = 0;
  for (let i = 1; i < pts.length; i++) {
    const d = pts[i].distanceTo(pts[i - 1]);
    segLens.push(d);
    total += d;
  }
  return { segLens, total };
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
  const stemMat = toneMat(0x6a8a3a, { roughness: 0.6, sheen: 0.1, emissiveIntensity: 0.04 });
  const twigMat = toneMat(0x5c8a32, { roughness: 0.55, sheen: 0.12, emissiveIntensity: 0.04 });
  const needleMat = toneMat(color || COLORS[0], {
    roughness: 0.42,
    sheen: 0.24,
    sheenRoughness: 0.5,
    emissiveIntensity: 0.05,
  });
  needleMat.userData.role = 'needle';

  const matrices = [];
  const colors = [];
  const diameters = [];
  const angles = [];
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
    orders: spec.tertiaries ? 3 : 2,
    tipLean: 0,
    tier,
    clusterGap: 0,
    clusterDiam: 0,
    asym: 0,
    lateralAngle: 0,
  };

  function pushNeedle(origin, dir, len, fresh) {
    if (dir.lengthSq() < 1e-8) return 0;
    const nlen = Math.max(1, Math.min(1.5, len));
    needleLenMin = Math.min(needleLenMin, nlen);
    needleLenMax = Math.max(needleLenMax, nlen);
    const thick = 0.82 + random() * 0.16;
    matrices.push(matAlong(origin, dir, random() * Math.PI * 2, V3(thick, nlen, thick * 0.9)));
    const k = 0.8 + fresh * 0.2;
    const yel = 0.84 + fresh * 0.22;
    tone.setRGB(Math.min(1.12, k * yel), k * (0.94 + fresh * 0.06), k * (0.38 + (1 - fresh) * 0.05));
    colors.push(tone.clone());
    return nlen;
  }

  function addCluster(origin, axis, branchU) {
    const n = Math.max(6, Math.round(spec.perCluster * (0.85 + random() * 0.3)));
    const frame = perp(axis);
    let sum = 0;
    let count = 0;
    for (let k = 0; k < n; k++) {
      const theta = k * 2.399963 + random() * 0.35;
      const z = 0.12 + random() * 0.88;
      const rad = Math.sqrt(Math.max(0, 1 - z * z));
      const dir = axis.clone().multiplyScalar(z)
        .addScaledVector(frame.side, Math.cos(theta) * rad)
        .addScaledVector(frame.up, Math.sin(theta) * rad);
      if (dir.lengthSq() < 1e-8) continue;
      dir.normalize();
      const want = (1.05 + random() * 0.42) * Math.max(0.72, Math.min(1, S));
      const outward = Math.max(0, dir.dot(axis));
      const fresh = Math.min(1, 0.12 + outward * 0.28 + branchU * 0.72);
      const nlen = pushNeedle(origin, dir, want, fresh);
      if (!nlen) continue;
      sum += nlen;
      count++;
    }
    const diam = count ? (sum / count) * 2 : 2.2;
    diameters.push(diam);
    stats.clusters++;
    return diam;
  }

  function layClusters(pts, branchU) {
    const { segLens, total } = arcOf(pts);
    if (total < 0.8) return;
    const placed = [];
    let cursor = 0.2;
    let guard = 0;
    while (cursor < total - 0.12 && guard < 14) {
      guard++;
      const hit = pointAlong(pts, segLens, total, cursor);
      const shoot = Math.min(1, branchU * 0.65 + hit.u * 0.55);
      const diam = addCluster(hit.p, hit.tangent, shoot);
      placed.push({ p: hit.p.clone(), r: diam * 0.5 });
      cursor += spec.along * (0.88 + random() * 0.24) * Math.max(0.75, S);
    }
    for (let i = 1; i < placed.length; i++) {
      gaps.push(placed[i].p.distanceTo(placed[i - 1].p) - placed[i].r - placed[i - 1].r);
    }
  }

  function twig(start, dir, len, branchU, order) {
    const steps = order === 3 ? 3 : 4;
    const pts = [start.clone()];
    let p = start.clone();
    let d = dir.clone().normalize();
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      d = d.clone().add(V3(0, 0.035 * (1 - t), 0)).normalize();
      p = p.clone().addScaledVector(d, len / steps);
      pts.push(p);
    }
    B.add(polyTube(pts, (t) => Math.max(0.01, (order === 3 ? 0.014 : 0.02) * (1 - 0.4 * t)), 3, {
      color: (t) => {
        const k = 0.75 + 0.25 * t;
        return [k * 0.7, k * 0.95, k * 0.38];
      },
    }), twigMat);
    if (order === 3) stats.tertiaries++;
    else stats.secondaries++;
    layClusters(pts, branchU);
    if (order === 2 && spec.tertiaries && len > 2.3 * S) {
      const { segLens, total } = arcOf(pts);
      const forks = 1;
      for (let f = 0; f < forks; f++) {
        const cursor = total * (0.38 + f * 0.28);
        const hit = pointAlong(pts, segLens, total, Math.min(total * 0.82, cursor));
        const frame = perp(hit.tangent);
        const nd = hit.tangent.clone().multiplyScalar(0.36)
          .addScaledVector(frame.side, (f === 0 ? -1 : 1) * (0.62 + random() * 0.18))
          .addScaledVector(frame.up, 0.16 + random() * 0.14)
          .add(V3((random() - 0.5) * 0.12, 0.04, (random() - 0.5) * 0.14));
        if (nd.lengthSq() < 1e-8) continue;
        nd.normalize();
        const tlen = Math.max(1.05 * S, Math.min(2.05 * Math.max(S, 0.7), len * (0.38 + random() * 0.1)));
        twig(hit.p, nd, tlen, Math.min(1, branchU + 0.12), 3);
      }
    }
  }

  function lateral(start, dir, len, branchU, angleDeg) {
    const steps = 7;
    const pts = [start.clone()];
    let p = start.clone();
    let d = dir.clone().normalize();
    const { side } = perp(d);
    const sway = (random() - 0.5) * 0.08;
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      d = d.clone().add(V3(0, -0.035 * t * t, 0)).addScaledVector(side, sway * t).normalize();
      p = p.clone().addScaledVector(d, len / steps);
      pts.push(p);
    }
    B.add(polyTube(pts, (t) => Math.max(0.016, 0.032 * (1 - 0.45 * t)), 4, {
      color: (t) => {
        const k = 0.7 + 0.3 * t;
        return [k * 0.62, k * 0.9, k * 0.34];
      },
    }), twigMat);
    stats.primaries++;
    angles.push(angleDeg);

    const { segLens, total } = arcOf(pts);
    if (total > 1.6 * S && spec.secondaries) {
      let cursor = 0.7 * Math.max(0.7, S);
      let guard = 0;
      let k = 0;
      while (cursor < total - 0.4 * S && guard < 28) {
        guard++;
        const hit = pointAlong(pts, segLens, total, cursor);
        const frame = perp(hit.tangent);
        const sideSign = k % 2 === 0 ? 1 : -1;
        const nd = hit.tangent.clone().multiplyScalar(0.36)
          .addScaledVector(frame.side, sideSign * (0.8 + random() * 0.18))
          .addScaledVector(frame.up, 0.14 + random() * 0.14)
          .add(V3((random() - 0.5) * 0.1, 0.06, (random() - 0.5) * 0.12));
        if (nd.lengthSq() > 1e-8) {
          nd.normalize();
          const blen = Math.max(1.7 * S, Math.min(3.5 * Math.max(S, 0.7), len * (0.17 + random() * 0.07)));
          twig(hit.p, nd, blen, Math.min(1, branchU + hit.u * 0.4), 2);
        }
        cursor += spec.secGap * (0.88 + random() * 0.24) * Math.max(0.72, S);
        k++;
      }
    }
  }

  const curve = naturalCurve(L, random, { bend: 0.12, wobble: 0.016, droop: 0.02, phase: 0.06 + random() * 0.26 });
  const mainPts = sampleCurve(curve, seg(18, ps, 10));
  B.add(polyTube(mainPts, (t) => 0.11 * (1 - 0.28 * t), seg(5, ps, 4), {
    color: (t) => [0.85 - 0.2 * t, 0.55 + 0.4 * t, 0.3 + 0.08 * t],
  }), stemMat);
  const tip = curve.getPointAt(1);
  stats.tipLean = Math.hypot(tip.x, tip.z);
  const bias = Math.atan2(tip.z, tip.x);

  const nP = spec.primaries;
  for (let i = 0; i < nP; i++) {
    const u = nP === 1 ? 0.5 : i / (nP - 1);
    const t = Math.min(0.94, 0.2 + u * 0.72);
    const p = curve.getPointAt(t);
    const tg = curve.getTangentAt(t);
    const sideSign = i % 2 === 0 ? 1 : -1;
    const angleDeg = 42 + random() * 16;
    const angle = angleDeg * Math.PI / 180;
    const foreSign = Math.floor(i / 2) % 2 === 0 ? 1 : -1;
    const yaw = (sideSign > 0 ? 0 : Math.PI) + foreSign * (0.30 + random() * 0.08);
    const dir = V3(
      Math.cos(yaw) * Math.sin(angle),
      Math.cos(angle),
      Math.sin(yaw) * Math.sin(angle),
    ).addScaledVector(tg, 0.04);
    if (dir.lengthSq() < 1e-8) dir.set(sideSign, 0.6, 0);
    dir.normalize();
    const reach = (0.50 - u * 0.34) * (sideSign > 0 ? 1.06 : 0.92);
    const len = Math.max(2.4 * S, L * reach);
    lateral(p.clone().addScaledVector(dir, 0.08), dir, len, 0.15 + u * 0.8, angleDeg);
  }

  if (gaps.length) {
    const sorted = gaps.slice().sort((a, b) => a - b);
    stats.clusterGap = sorted[Math.floor(sorted.length / 2)];
  }
  if (diameters.length) {
    const sorted = diameters.slice().sort((a, b) => a - b);
    stats.clusterDiam = sorted[Math.floor(sorted.length / 2)];
  }
  if (angles.length) {
    const sorted = angles.slice().sort((a, b) => a - b);
    stats.lateralAngle = sorted[Math.floor(sorted.length / 2)];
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
    headR: Math.max(6, L * 0.2),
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
    note: '花市蓬莱松切枝。下部长侧枝、往上渐短，正面是偏三角的一片，侧面有厚度。侧枝向前后斜出，上有二、三级小枝和 1–1.5 cm 的小针簇。黄绿，枝梢更浅。',
  },
};

export function buildNeedleSprigPlant(type, length, seed, color, detail) {
  const built = buildNeedleSprig(length || NEEDLESPRIG.needlesprig.defLen, rng((seed || 1) >>> 0), color || COLORS[0], detail);
  return finishPlant(built, type, detail);
}
