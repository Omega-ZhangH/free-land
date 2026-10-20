// 针叶小枝：花市蓬莱松的一枝切枝。下段是浅一点的细杆，靠近顶端被叶簇盖住。
// 高档侧枝长短、角度和弯度都不齐，下部往外再往下垂，顶梢有一两条偏离主轴。
// 针叶结成大小错开的球状小簇，填满侧枝之间，正面投影盖住外包络的七成以上。
// 侧面厚度仍约为正面宽度的一半。针长 1–1.5 cm，簇径 2–3 cm。高档不超过 10 万面。1 unit = 1 cm。
import * as THREE from 'three';
import { Builder, naturalCurve, matAlong, V3, rng } from '../geom.js';
import { seg, sampleCurve, polyTube, toneMat, finishPlant } from './k6-kit.js';

const COLORS = ['#7ed24a', '#3d8a28', '#c6e86a'];
const geoCache = new Map();

const SPEC = {
  high: { primaries: 10, perCluster: 13, along: 0.78, secGap: 1.08, secondaries: true, tertiaries: true, cloud: true },
  medium: { primaries: 7, perCluster: 7, along: 1.45, secGap: 1.9, secondaries: true, tertiaries: false },
  low: { primaries: 5, perCluster: 5, along: 2.2, secGap: 2.6, secondaries: true, tertiaries: false },
};

const COVER_CELL = 0.15;
const COVER_RADIUS = 0.1;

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

function convexHull(points) {
  const pts = points.slice().sort((a, b) => a.x - b.x || a.y - b.y);
  const cross = (o, a, b) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const lower = [];
  for (const p of pts) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop();
    lower.push(p);
  }
  const upper = [];
  for (let i = pts.length - 1; i >= 0; i--) {
    const p = pts[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop();
    upper.push(p);
  }
  lower.pop();
  upper.pop();
  return lower.concat(upper);
}

/** 正面（XY）投影：针叶按细胶囊画进凸包，覆盖格子占外包络的比例。 */
export function frontEnvelopeCoverage(group) {
  let mesh = null;
  group.traverse((o) => { if (o.isInstancedMesh) mesh = o; });
  if (!mesh || !mesh.count) return 0;
  const m = new THREE.Matrix4();
  const segments = [];
  for (let i = 0; i < mesh.count; i++) {
    mesh.getMatrixAt(i, m);
    const e = m.elements;
    segments.push({ x0: e[12], y0: e[13], x1: e[12] + e[4], y1: e[13] + e[5] });
  }
  return segmentCoverage(segments);
}

function segmentCoverage(segments) {
  if (!segments.length) return 0;
  const cell = COVER_CELL;
  const radius = COVER_RADIUS;
  const occupied = new Set();
  const samples = [];
  const radCells = Math.ceil(radius / cell);
  for (const seg of segments) {
    const dx = seg.x1 - seg.x0;
    const dy = seg.y1 - seg.y0;
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / cell));
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const x = seg.x0 + dx * t;
      const y = seg.y0 + dy * t;
      samples.push({ x, y });
      const ix0 = Math.floor(x / cell);
      const iy0 = Math.floor(y / cell);
      for (let iy = iy0 - radCells; iy <= iy0 + radCells; iy++) {
        for (let ix = ix0 - radCells; ix <= ix0 + radCells; ix++) {
          const cx = (ix + 0.5) * cell;
          const cy = (iy + 0.5) * cell;
          if ((cx - x) ** 2 + (cy - y) ** 2 <= radius * radius) occupied.add(`${ix},${iy}`);
        }
      }
    }
  }
  const h = convexHull(samples);
  if (h.length < 3) return 0;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of h) {
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  const y0 = Math.floor(minY / cell);
  const y1 = Math.floor(maxY / cell);
  let env = 0;
  let cov = 0;
  for (let iy = y0; iy <= y1; iy++) {
    const y = (iy + 0.5) * cell;
    const xs = [];
    for (let i = 0; i < h.length; i++) {
      const p = h[i];
      const q = h[(i + 1) % h.length];
      if ((p.y <= y && q.y > y) || (q.y <= y && p.y > y)) {
        const u = (y - p.y) / (q.y - p.y);
        xs.push(p.x + (q.x - p.x) * u);
      }
    }
    if (xs.length < 2) continue;
    xs.sort((a, b) => a - b);
    const ix0 = Math.floor(xs[0] / cell);
    const ix1 = Math.floor(xs[xs.length - 1] / cell);
    for (let ix = ix0; ix <= ix1; ix++) {
      env++;
      if (occupied.has(`${ix},${iy}`)) cov++;
    }
  }
  return env ? cov / env : 0;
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
  const stemMat = toneMat(0xa8c878, { roughness: 0.5, sheen: 0.16, emissiveIntensity: 0.06 });
  const twigMat = toneMat(0x7eae58, { roughness: 0.52, sheen: 0.14, emissiveIntensity: 0.05 });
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
    angleSpread: 0,
    droops: 0,
    cover: 0,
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

  function addCluster(origin, axis, branchU, opts) {
    const n = Math.max(6, Math.round(spec.perCluster * (opts ? (0.62 + random() * 0.75) : (0.85 + random() * 0.3))));
    const lenK = opts?.lenK ?? 1;
    const frame = perp(axis);
    let sum = 0;
    let count = 0;
    for (let k = 0; k < n; k++) {
      let dir;
      if (opts) {
        const z = ((k + 0.5) / n) * 2 - 1;
        const theta = k * 2.399963 + random() * 0.55;
        const rad = Math.sqrt(Math.max(0, 1 - z * z));
        dir = frame.side.clone().multiplyScalar(Math.cos(theta) * rad)
          .addScaledVector(frame.up, Math.sin(theta) * rad)
          .addScaledVector(axis, z * 0.92 + 0.08);
      } else {
        const theta = k * 2.399963 + random() * 0.35;
        const z = 0.12 + random() * 0.88;
        const rad = Math.sqrt(Math.max(0, 1 - z * z));
        dir = axis.clone().multiplyScalar(z)
          .addScaledVector(frame.side, Math.cos(theta) * rad)
          .addScaledVector(frame.up, Math.sin(theta) * rad);
      }
      if (dir.lengthSq() < 1e-8) continue;
      dir.normalize();
      const want = (1.05 + random() * 0.42) * lenK * Math.max(0.72, Math.min(1, S));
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

  function twig(start, dir, len, branchU, order, balls = false) {
    const steps = order === 3 ? 3 : 4;
    const pts = [start.clone()];
    let p = start.clone();
    let d = dir.clone().normalize();
    const curl = balls ? (random() - 0.5) * 0.45 : 0;
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      d = d.clone().add(V3(curl * t, (balls ? 0.02 : 0.035) * (1 - t), 0)).normalize();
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
    if (balls) {
      const lenK = 0.86 + random() * 0.26;
      addCluster(pts[pts.length - 1], d, Math.min(1, branchU + 0.2), { lenK });
    } else layClusters(pts, branchU);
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
        twig(hit.p, nd, tlen, Math.min(1, branchU + 0.12), 3, balls);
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

  function lateralCloud(start, dir, len, branchU, angleDeg, sag) {
    const steps = 7;
    const pts = [start.clone()];
    let p = start.clone();
    let d = dir.clone().normalize();
    const { side } = perp(d);
    const sway = (random() - 0.5) * 0.6;
    const curl = (random() - 0.5) * 0.4;
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      d = d.clone()
        .add(V3(curl * Math.sin(t * Math.PI), -sag * t * t, 0))
        .addScaledVector(side, sway * t)
        .normalize();
      p = p.clone().addScaledVector(d, len / steps);
      pts.push(p);
    }
    if (sag > 0.25 && p.y < start.y - 0.6) stats.droops++;
    B.add(polyTube(pts, (t) => Math.max(0.016, 0.03 * (1 - 0.4 * t)), 4, {
      color: (t) => {
        const k = 0.82 + 0.18 * t;
        return [k * 0.78, k * 0.98, k * 0.48];
      },
    }), twigMat);
    stats.primaries++;
    angles.push(angleDeg);

    const { segLens, total } = arcOf(pts);
    if (total > 1.3 * S && spec.secondaries) {
      let cursor = 0.3 * Math.max(0.7, S);
      let guard = 0;
      let k = 0;
      while (cursor < total - 0.2 * S && guard < 6) {
        guard++;
        const hit = pointAlong(pts, segLens, total, cursor);
        const frame = perp(hit.tangent);
        const sideSign = k % 2 === 0 ? 1 : -1;
        const intoGap = random() < 0.64;
        let nd;
        if (intoGap) {
          const up = random() < 0.5 ? 1 : -1;
          nd = V3(
            hit.tangent.x * 0.2 + (random() - 0.5) * 0.4,
            up * (0.58 + random() * 0.5),
            hit.tangent.z * 0.32 + (random() - 0.5) * 0.1,
          );
        } else {
          nd = hit.tangent.clone().multiplyScalar(0.28 + random() * 0.3)
            .addScaledVector(frame.side, sideSign * (0.4 + random() * 0.75))
            .addScaledVector(frame.up, (random() - 0.4) * 0.85)
            .add(V3((random() - 0.5) * 0.16, (random() - 0.45) * 0.4, (random() - 0.5) * 0.1));
        }
        if (nd.lengthSq() > 1e-8) {
          nd.normalize();
          const cap = intoGap ? 4.4 : 2.6;
          const blen = Math.max(1.15 * S, Math.min(cap * Math.max(S, 0.7), len * (intoGap ? 0.16 + random() * 0.16 : 0.08 + random() * 0.1)));
          twig(hit.p, nd, blen, Math.min(1, branchU + hit.u * 0.5), 2, true);
        }
        cursor += (1.5 + random() * 1.3) * Math.max(0.72, S);
        k++;
      }
    }
  }

  const curve = naturalCurve(L, random, { bend: 0.12, wobble: 0.016, droop: 0.02, phase: 0.06 + random() * 0.26 });
  const mainPts = sampleCurve(curve, seg(18, ps, 10));
  B.add(polyTube(mainPts, (t) => 0.11 * (1 - 0.28 * t), seg(5, ps, 4), {
    color: (t) => [0.96 + 0.04 * t, 0.92 + 0.06 * t, 0.62 + 0.16 * t],
  }), stemMat);
  const tip = curve.getPointAt(1);
  stats.tipLean = Math.hypot(tip.x, tip.z);
  const bias = Math.atan2(tip.z, tip.x);

  if (spec.cloud) {
    const nP = spec.primaries;
    const slots = [];
    for (let i = 0; i < nP; i++) {
      const u0 = nP === 1 ? 0.5 : i / (nP - 1);
      slots.push(Math.min(0.98, Math.max(0.02, u0 + (random() - 0.5) * 0.08)));
    }
    slots.sort((a, b) => a - b);
    for (let i = 0; i < nP; i++) {
      const u = slots[i];
      const t = Math.min(0.93, 0.15 + u * 0.76);
      const p = curve.getPointAt(t);
      const tg = curve.getTangentAt(t);
      let sideSign = i % 2 === 0 ? 1 : -1;
      if (random() < 0.16) sideSign *= -1;
      const low = u < 0.36;
      let angleDeg = low ? 58 + random() * 20 : 34 + random() * 24;
      const foreSign = Math.floor(i / 2) % 2 === 0 ? 1 : -1;
      let yaw = (sideSign > 0 ? 0 : Math.PI) + foreSign * (0.16 + random() * 0.06);
      let reach = (0.42 - u * 0.25) * (sideSign > 0 ? 1.05 : 0.9) * (0.9 + random() * 0.16);
      let sag = low ? 0.4 + random() * 0.4 : (random() - 0.2) * 0.24;
      if (i === nP - 1) {
        angleDeg = 18 + random() * 36;
        yaw = (random() < 0.5 ? 0.42 : Math.PI - 0.42) + (random() - 0.5) * 0.35;
        reach *= 0.58;
        sag = (random() - 0.4) * 0.3;
      } else if (i === nP - 2) {
        angleDeg = 42 + random() * 28;
        yaw = (sideSign > 0 ? 0.12 : Math.PI - 0.12) + (random() - 0.5) * 0.55;
        reach *= 0.66;
        sag = random() * 0.22;
      }
      const angle = angleDeg * Math.PI / 180;
      const dir = V3(
        Math.cos(yaw) * Math.sin(angle),
        Math.cos(angle),
        Math.sin(yaw) * Math.sin(angle),
      ).addScaledVector(tg, 0.03);
      if (dir.lengthSq() < 1e-8) dir.set(sideSign, 0.45, 0);
      dir.normalize();
      const len = Math.max(2.1 * S, L * reach);
      lateralCloud(p.clone().addScaledVector(dir, 0.06), dir, len, 0.1 + u * 0.8, angleDeg, sag);
    }
    const clouds = 540;
    for (let i = 0; i < clouds; i++) {
      const u = random();
      const half = L * (0.36 - u * 0.22) * (0.82 + random() * 0.18);
      const t = Math.min(0.94, 0.2 + u * 0.72);
      const p = curve.getPointAt(t);
      const side = random() < 0.54 ? 1 : -1;
      const sag = u < 0.42 ? (0.42 - u) * (1.2 + random() * 3.2) : (random() - 0.5) * 0.6;
      const origin = V3(
        p.x + side * half * random(),
        p.y - sag,
        p.z + (random() * 2 - 1) * half * 0.34,
      );
      const axis = V3(side * (0.2 + random()), (random() - 0.35) * 1.2, (random() - 0.5) * 0.6);
      if (axis.lengthSq() < 1e-8) axis.set(side, 0.4, 0);
      addCluster(origin, axis, 0.25 + u * 0.7, { lenK: 0.86 + random() * 0.26 });
    }
  } else {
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
    stats.angleSpread = sorted[sorted.length - 1] - sorted[0];
  }
  if (!stats.secondaries) stats.orders = 1;
  if (!matrices.length) {
    needleLenMin = 0;
    needleLenMax = 0;
  }
  stats.cover = segmentCoverage(matrices.map((m) => {
    const e = m.elements;
    return { x0: e[12], y0: e[13], x1: e[12] + e[4], y1: e[13] + e[5] };
  }));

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
    note: '花市蓬莱松切枝。侧枝长短角度不齐，下部往外下垂，针叶结成大小错开的小球，连成一团。主茎偏浅，上段多被叶簇盖住。黄绿，枝梢更浅。',
  },
};

export function buildNeedleSprigPlant(type, length, seed, color, detail) {
  const built = buildNeedleSprig(length || NEEDLESPRIG.needlesprig.defLen, rng((seed || 1) >>> 0), color || COLORS[0], detail);
  return finishPlant(built, type, detail);
}
