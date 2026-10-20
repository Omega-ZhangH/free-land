// 针叶小枝：花市瓶口衬材。一枝约 36 cm，主枝微弯、稍粗，上 2/3 抽出多级侧枝，
// 每条小枝从头到尾密生 0.8–2 cm 的针，叠成蓬松的蛋形绿团。内里深绿，叶尖偏黄绿。
// 对照 Asparagus macowanii 的短丝叶团，不是长针松枝，也不是扁平文竹羽片。
// 1 unit = 1 cm。针叶用实例网格；高档面数控制在 8 万以内，中低档逐级减少。
import * as THREE from 'three';
import { Builder, naturalCurve, matAlong, V3, rng } from '../geom.js';
import { seg, sampleCurve, polyTube, toneMat, finishPlant } from './k6-kit.js';

const COLORS = ['#b8ee58', '#3c9a46', '#e7f59a'];
const geoCache = new Map();
const GOLD = 2.399963229728653;

// 侧枝层：reach 是相对蛋形半径的比例。kids 依次是二级、三级、四级侧枝数。
const SPEC = {
  high: {
    spacing: 0.24,
    tip: 2,
    layers: [
      { n: 32, reach: 1, kids: [4, 2, 1] },
      { n: 14, reach: 0.66, kids: [2, 1, 0] },
      { n: 10, reach: 0.4, kids: [2, 0, 0] },
    ],
  },
  medium: {
    spacing: 0.4,
    tip: 1,
    layers: [
      { n: 18, reach: 1, kids: [3, 2, 1] },
      { n: 8, reach: 0.62, kids: [2, 1, 0] },
      { n: 4, reach: 0.36, kids: [1, 0, 0] },
    ],
  },
  low: {
    spacing: 0.36,
    tip: 1,
    layers: [
      { n: 10, reach: 1, kids: [2, 1, 0] },
      { n: 4, reach: 0.55, kids: [1, 0, 0] },
    ],
  },
};

const TUBE = {
  1: { steps: 4, radial: 4 },
  2: { steps: 3, radial: 3 },
  3: { steps: 2, radial: 3 },
  4: { steps: 1, radial: 3 },
};

function needleGeometry(radial) {
  const key = `sprig-${radial}`;
  const hit = geoCache.get(key);
  if (hit) return hit;
  const hSeg = 1;
  const pos = [];
  const nrm = [];
  const uv = [];
  const col = [];
  const idx = [];
  const ring = radial + 1;
  for (let i = 0; i <= hSeg; i++) {
    const v = i / hSeg;
    const taper = Math.pow(1 - v, 0.7);
    const radius = 0.07 * taper;
    const y = v;
    const z = 0.16 * v * v;
    const dz = 0.32 * v;
    const kr = 0.78 + 0.22 * v;
    const kg = 0.9 + 0.1 * v;
    const kb = 0.74 - 0.2 * v;
    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * Math.PI * 2;
      const c = Math.cos(a);
      const s = Math.sin(a);
      pos.push(c * radius, y, s * radius + z);
      const nx = c;
      const ny = -dz * 0.2;
      const nz = s;
      const nl = Math.hypot(nx, ny, nz) || 1;
      nrm.push(nx / nl, ny / nl, nz / nl);
      uv.push(j / radial, v);
      col.push(kr, kg, kb);
    }
  }
  for (let i = 0; i < hSeg; i++) {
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

function eggProfile(u) {
  const s = Math.sin(Math.PI * Math.pow(Math.min(1, Math.max(0, u)), 0.78));
  return 0.48 + 0.52 * s;
}

function mixColor(edge) {
  const e = Math.min(1, Math.max(0, edge));
  if (e < 0.62) {
    const t = e / 0.62;
    return [0.4 + (0.74 - 0.4) * t, 0.5 + (0.98 - 0.5) * t, 0.46 + (0.58 - 0.46) * t];
  }
  const t = (e - 0.62) / 0.38;
  return [0.74 + (1 - 0.74) * t, 0.98 + (1 - 0.98) * t, 0.58 + (0.5 - 0.58) * t];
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
  const leafy0 = 1 / 3;
  const leafy1 = 0.985;
  const maxOrder = spec.layers.some((layer) => layer.kids[2] > 0) ? 4 : 3;
  const B = new Builder();
  const stemMat = toneMat(0x3e8f46, { roughness: 0.62, sheen: 0.12, emissiveIntensity: 0.04 });
  const twigMat = toneMat(0x57b24a, { roughness: 0.58, sheen: 0.18, emissiveIntensity: 0.045 });
  const needleMat = toneMat(color || COLORS[0], {
    roughness: 0.48,
    sheen: 0.42,
    sheenRoughness: 0.46,
    emissiveIntensity: 0.05,
  });
  needleMat.userData.role = 'needle';

  const matrices = [];
  const colors = [];
  let needleLenMin = Infinity;
  let needleLenMax = 0;
  const tone = new THREE.Color();
  const stats = {
    primaries: 0,
    secondaries: 0,
    tertiaries: 0,
    quaternaries: 0,
    needles: 0,
    orders: maxOrder,
    tipLean: 0,
    tier,
  };

  function pushNeedle(origin, dir, len, edge, tip) {
    if (dir.lengthSq() < 1e-8) return;
    let nlen = len;
    if (tip) nlen = Math.max(nlen, 1.15 + random() * 0.85);
    nlen = Math.max(0.8, Math.min(2, nlen));
    needleLenMin = Math.min(needleLenMin, nlen);
    needleLenMax = Math.max(needleLenMax, nlen);
    const thick = 0.8 + random() * 0.55;
    const at = origin.clone().addScaledVector(dir, 0.03);
    matrices.push(matAlong(at, dir, random() * Math.PI * 2, V3(thick, nlen, thick)));
    const [r, g, b] = mixColor(edge + (tip ? 0.28 : 0));
    tone.setRGB(r, g, b);
    colors.push(tone.clone());
  }

  function clothe(pts, order) {
    if (pts.length < 2) return;
    let total = 0;
    for (let i = 1; i < pts.length; i++) total += pts[i].distanceTo(pts[i - 1]);
    if (total < 0.2) return;
    const spacing = (order === 0 ? spec.spacing * 1.6 : spec.spacing);
    let travelled = 0;
    let next = spacing * (0.25 + random() * 0.5);
    let phase = random() * Math.PI * 2;
    let guard = 0;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1];
      const b = pts[i];
      const segLen = a.distanceTo(b);
      const dir = b.clone().sub(a);
      if (segLen < 1e-4 || dir.lengthSq() < 1e-8) {
        travelled += segLen;
        continue;
      }
      dir.multiplyScalar(1 / segLen);
      while (next <= travelled + segLen + 1e-6 && guard < 20000) {
        guard++;
        const u = Math.min(1, Math.max(0, (next - travelled) / segLen));
        const along = Math.min(1, (travelled + u * segLen) / total);
        const p = a.clone().lerp(b, u);
        const onStem = order === 0 && p.y < L * leafy0 - 0.2;
        if (!onStem) {
          const { side, up } = perp(dir);
          const elev = 0.72 + random() * 0.7;
          const az = phase;
          phase += GOLD;
          const nd = dir.clone().multiplyScalar(Math.cos(elev))
            .addScaledVector(side, Math.sin(elev) * Math.cos(az))
            .addScaledVector(up, Math.sin(elev) * Math.sin(az));
          const edge = Math.pow(along, 1.35) * 0.82 + order * 0.045;
          const nlen = 0.8 + random() * (0.55 + along * 0.65);
          pushNeedle(p, nd, nlen, edge, false);
        }
        next += spacing;
      }
      travelled += segLen;
    }
    if (order === 0 || order > 2 || spec.tip < 1) return;
    const tip = pts[pts.length - 1];
    const td = tip.clone().sub(pts[pts.length - 2]);
    if (td.lengthSq() < 1e-8) return;
    td.normalize();
    const { side, up } = perp(td);
    const extra = spec.tip;
    for (let k = 0; k < extra; k++) {
      const elev = 0.25 + (k / extra) * 1.15;
      const az = k * GOLD;
      const nd = td.clone().multiplyScalar(Math.cos(elev))
        .addScaledVector(side, Math.sin(elev) * Math.cos(az))
        .addScaledVector(up, Math.sin(elev) * Math.sin(az));
      pushNeedle(tip, nd, 1.2 + random() * 0.8, 0.7 + order * 0.05, true);
    }
  }

  function grow(start, dir, len, rad, order, kids, outward) {
    const tube = TUBE[order] || TUBE[4];
    const steps = tube.steps;
    const pts = [start.clone()];
    let p = start.clone();
    let d = dir.clone().normalize();
    const bend = perp(d).side.multiplyScalar((random() - 0.5) * (order === 1 ? 0.42 : 0.7));
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      d = d.clone().add(bend).add(V3((random() - 0.5) * 0.08, -0.05 * t, (random() - 0.5) * 0.08)).normalize();
      p = p.clone().addScaledVector(d, len / steps);
      pts.push(p);
    }
    const radial = tube.radial;
    B.add(polyTube(pts, (t) => Math.max(0.016, rad * (1 - 0.72 * t)), radial, {
      color: (t) => {
        const k = 0.82 + 0.18 * t;
        return [Math.min(1, k * 0.78), Math.min(1, k), Math.min(1, k * 0.62)];
      },
    }), twigMat);
    if (order === 1) stats.primaries++;
    else if (order === 2) stats.secondaries++;
    else if (order === 3) stats.tertiaries++;
    else if (order === 4) stats.quaternaries++;
    clothe(pts, order);
    const nKids = order >= 4 ? 0 : (kids[order - 1] || 0);
    if (!nKids) return;
    const n = pts.length - 1;
    for (let k = 0; k < nKids; k++) {
      const t = nKids === 1 ? 0.58 : 0.08 + (k / (nKids - 1)) * 0.84;
      const f = Math.min(n - 0.001, t * n);
      const i0 = Math.floor(f);
      const sp = pts[i0].clone().lerp(pts[i0 + 1], f - i0);
      const st = pts[i0 + 1].clone().sub(pts[i0]).normalize();
      const { side, up } = perp(st);
      const az = (k / nKids) * Math.PI * 2 + random() * 0.5;
      const nd = st.clone().multiplyScalar(0.22)
        .addScaledVector(side, Math.cos(az))
        .addScaledVector(up, Math.sin(az) * 0.9)
        .addScaledVector(outward, order === 1 ? 0.45 : 0.15);
      nd.y += (random() - 0.4) * 0.55;
      if (nd.lengthSq() < 1e-8) continue;
      nd.normalize();
      const frac = order === 1 ? 0.42 + random() * 0.2 : order === 2 ? 0.48 + random() * 0.22 : 0.58 + random() * 0.24;
      const crad = rad * (order === 1 ? 0.62 : 0.7);
      grow(sp, nd, Math.max(0.7, len * frac), crad, order + 1, kids, outward);
    }
  }

  const curve = naturalCurve(L, random, { bend: 0.16, wobble: 0.032, droop: 0.028 });
  const mainPts = sampleCurve(curve, seg(22, ps, 12));
  B.add(polyTube(mainPts, (t) => 0.26 * (1 - 0.5 * t), seg(6, ps, 4), {
    groove: 0.05,
    ridges: 3,
    color: (t) => {
      const k = 0.78 + 0.2 * t;
      return [k * 0.72, k * 0.98, k * 0.58];
    },
  }), stemMat);
  clothe(mainPts, 0);

  const tip = curve.getPointAt(1);
  stats.tipLean = Math.hypot(tip.x, tip.z);

  spec.layers.forEach((layer, layerIndex) => {
    for (let i = 0; i < layer.n; i++) {
      const u = layer.n === 1 ? 0.5 : i / (layer.n - 1);
      const jitter = (random() - 0.5) * 0.025;
      const t = Math.min(0.99, Math.max(0.02, leafy0 + (leafy1 - leafy0) * u + jitter));
      const p = curve.getPointAt(t);
      const tg = curve.getTangentAt(t);
      const yaw = i * GOLD + layerIndex * 0.9 + random() * 0.15;
      const horiz = V3(Math.cos(yaw), 0, Math.sin(yaw));
      const pitch = 0.08 + 0.7 * Math.pow(u, 1.15);
      const dir = horiz.clone().multiplyScalar(Math.cos(pitch))
        .add(V3(0, Math.sin(pitch), 0))
        .addScaledVector(tg, 0.18 + 0.12 * u);
      if (dir.lengthSq() < 1e-8) dir.set(horiz.x, 0.2, horiz.z);
      dir.normalize();
      const len = L * 0.3 * eggProfile(u) * layer.reach * (0.86 + random() * 0.22);
      const rad = 0.055 * (1.15 - 0.35 * u) * (layer.reach > 0.8 ? 1 : 0.8);
      grow(p.clone().addScaledVector(horiz, 0.22), dir, Math.max(1.2, len), rad, 1, layer.kids, horiz);
    }
  });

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

  const acc = V3();
  const step = Math.max(1, Math.floor(matrices.length / 48));
  let samples = 0;
  for (let i = 0; i < matrices.length; i += step) {
    acc.add(V3().setFromMatrixPosition(matrices[i]));
    samples++;
  }
  const head = samples ? acc.multiplyScalar(1 / samples) : curve.getPointAt(0.62);

  return {
    B,
    head,
    headR: Math.max(7, L * 0.24),
    stemR: 0.28,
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
    note: '花市瓶口衬材。一枝约 36 cm：主枝稍粗微弯，上 2/3 分出多级侧枝，枝上从头到尾密生 0.8–2 cm 针叶，叠成蓬松蛋形绿团。翠绿为主，内里偏深，叶尖偏黄绿。按蓬莱松（Asparagus macowanii）的密丝叶团建模，不是长针松枝，也不是扁平文竹羽片。',
  },
};

export function buildNeedleSprigPlant(type, length, seed, color, detail) {
  const built = buildNeedleSprig(length || NEEDLESPRIG.needlesprig.defLen, rng((seed || 1) >>> 0), color || COLORS[0], detail);
  return finishPlant(built, type, detail);
}
