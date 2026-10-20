// 绿色针菊（Chrysanthemum × morifolium 切花，管瓣 / 针瓣型，花市也称绿针菊、绿丝菊）。
// 1 unit = 1 cm，入口为原点，+Y 向上。
//
// 形态依据（只作本地参考，照片不入库）：
// - Wikimedia Commons: Chrysanthemum ‘Anastasia Green’（Malvern Spring Show 2010）
// - Wikimedia Commons: Chrysanthemum Anastasia（Yercaud，头状花序与茎叶）
// - Wikimedia Commons: 綠絲菊 ‘Green Fine Threads’、多頭小菊 Feeling Green
// - Wikimedia Commons: Quilled Styled Chrysanthemum（管瓣先端）、Chrysanthemum × morifolium leaf（羽状深裂叶）
// 花市瓶花只作构图参照，版权图不入库。
//
// 独头切花：花径约 9–10 cm（落在 8–12 cm）。舌状花是圆管，密到从任何角度看不透背景。
// 花头是饱满的扁球：花心短管接近垂直朝上、向中心内卷，是整朵的最高点。
// 仰角随半径放下：中圈约 40°，外圈略低于水平，管长内外差不多，最长不超过花径的 0.45。
// 外圈末端向内、向上弯钩收住，不直直下垂，也不伸出散须。
// 花色是亮黄绿，花心略偏黄，受光面有一点高光。
// 对照以 Malvern 的 Anastasia Green 独头切花为准。
import * as THREE from 'three';
import { Builder, paramSurface, taperTube, matAlong, matYawPitch, V3, rng, smooth } from '../geom.js';
import { applyOrganMaps, addBacklight, addPaleMix } from './petal-material.js';

const TAU = Math.PI * 2;
const GOLDEN = Math.PI * (3 - Math.sqrt(5));
const clamp01 = (x) => Math.min(1, Math.max(0, x));

const geoCache = new Map();
const cachedGeo = (k, f) => geoCache.get(k) || (geoCache.set(k, f()), geoCache.get(k));

const stemMat = new THREE.MeshStandardMaterial({ color: 0x5b7a3c, roughness: 0.68, vertexColors: true });
const leafMat = new THREE.MeshStandardMaterial({ color: 0x3d6a32, roughness: 0.52, vertexColors: true });
applyOrganMaps(leafMat, 'leaf', 0.4);
const bractMat = new THREE.MeshStandardMaterial({ color: 0x6e9348, roughness: 0.6, vertexColors: true });
const discMat = new THREE.MeshStandardMaterial({ color: 0x2c5524, roughness: 0.72, vertexColors: true });

function petalMaterial(color) {
  const c = new THREE.Color(color);
  const m = new THREE.MeshPhysicalMaterial({
    color: c,
    vertexColors: true,
    roughness: 0.36,
    sheen: 0.62,
    sheenRoughness: 0.4,
    sheenColor: c.clone().lerp(new THREE.Color(0xd6ee62), 0.45),
    emissive: c.clone(),
    emissiveIntensity: 0.035,
  });
  applyOrganMaps(m, 'petal', 0.06);
  addBacklight(m, 0.26);
  addPaleMix(m);
  m.userData.role = 'petal';
  m.userData.owned = true;
  return m;
}

/** 把多根针瓣收成一张网格，避免几百次 merge。 */
function mergeTubes(geos) {
  let vCount = 0;
  let iCount = 0;
  for (const g of geos) {
    vCount += g.attributes.position.count;
    iCount += g.index.count;
  }
  const pos = new Float32Array(vCount * 3);
  const nrm = new Float32Array(vCount * 3);
  const uv = new Float32Array(vCount * 2);
  const col = new Float32Array(vCount * 3);
  const idx = new Uint32Array(iCount);
  let vBase = 0;
  let iBase = 0;
  for (const g of geos) {
    const pc = g.attributes.position.count;
    pos.set(g.attributes.position.array, vBase * 3);
    nrm.set(g.attributes.normal.array, vBase * 3);
    uv.set(g.attributes.uv.array, vBase * 2);
    col.set(g.attributes.color.array, vBase * 3);
    const src = g.index.array;
    for (let i = 0; i < src.length; i++) idx[iBase + i] = src[i] + vBase;
    vBase += pc;
    iBase += src.length;
    g.dispose();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  return g;
}

function resample(raw, steps) {
  const fine = raw.length - 1;
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const f = (i / steps) * fine;
    const j = Math.min(fine - 1, Math.floor(f));
    pts.push(raw[j].clone().lerp(raw[j + 1], f - j));
  }
  return pts;
}

/**
 * 一根管瓣。u=0 在花心，u=1 在外缘。
 * 管长差不多：外圈只略长一点，弧长不超过花径的 0.45。
 * 花心接近垂直、先端向轴心收；中圈约 40°；外圈管身略向下，末端再向内、向上弯钩。
 * 细曲线先积分再按档重采样，低档不会把花径撑出去。
 */
function floretCurve(u, phi, scale, side, steps) {
  const theta = 0.07 + 1.3 * u + 0.58 * smooth(0.58, 1, u);
  const len = (3.55 + 0.22 * u) * scale;
  const fine = 48;
  let r = (0.18 + 1.9 * u) * scale;
  let y = (0.4 - 0.62 * u) * scale;
  const curl = (1 - smooth(0.04, 0.55, u)) * 0.62;
  const lift = smooth(0.32, 1, u) * 2.7;
  const raw = [];
  for (let i = 0; i <= fine; i++) {
    const t = i / fine;
    const heading = theta - (curl + lift) * smooth(0.33, 1, t);
    if (i > 0) {
      const ds = len / fine;
      let dr = Math.sin(heading) * ds;
      if (dr < 0 && r < 0.35) dr *= Math.max(0.2, r / 0.35);
      r = Math.max(0.02, r + dr);
      y += Math.cos(heading) * ds;
    }
    const ph = phi + side * smooth(0.7, 1, t) * 0.55;
    raw.push(V3(Math.cos(ph) * r, y, Math.sin(ph) * r));
  }
  return resample(raw, steps);
}

/** 管径约为上一版的 1.8 倍：花心约 2.2 mm，外圈约 3.4 mm。先端只轻轻收一点，避免又变成细须。 */
function tubeRadius(t, u) {
  const body = 0.11 + 0.06 * u;
  const base = 0.9 + 0.1 * smooth(0, 0.14, t);
  const tip = 1 - 0.08 * smooth(0.84, 1, t);
  return body * base * tip;
}

/**
 * 沿折线的圆管。截面是圆，平行移动标架，端盖封口。
 * colorAt(t, ang, ny) 的 ny 是该点法线的上分量，用来压出管壁明暗。
 */
function tubeAlong(points, radiusAt, radial, colorAt) {
  const n = points.length - 1;
  const R = Math.max(4, radial);
  const ring = R + 1;
  const tangents = [];
  for (let i = 0; i <= n; i++) {
    const a = points[Math.max(0, i - 1)];
    const b = points[Math.min(n, i + 1)];
    const t = b.clone().sub(a);
    tangents.push(t.lengthSq() < 1e-8 ? V3(0, 1, 0) : t.normalize());
  }
  const helper = Math.abs(tangents[0].y) < 0.9 ? V3(0, 1, 0) : V3(1, 0, 0);
  let normal = V3().crossVectors(tangents[0], helper).normalize();
  const normals = [normal.clone()];
  const binormals = [V3().crossVectors(tangents[0], normal).normalize()];
  for (let i = 1; i <= n; i++) {
    const prev = tangents[i - 1];
    const next = tangents[i];
    const axis = V3().crossVectors(prev, next);
    const len = axis.length();
    if (len > 1e-6) normal.applyAxisAngle(axis.multiplyScalar(1 / len), Math.asin(Math.min(1, len)));
    normal.addScaledVector(next, -normal.dot(next)).normalize();
    normals.push(normal.clone());
    binormals.push(V3().crossVectors(next, normal).normalize());
  }
  const bodyV = (n + 1) * ring;
  const capExtra = 2 * (1 + ring);
  const pos = new Float32Array((bodyV + capExtra) * 3);
  const nrm = new Float32Array((bodyV + capExtra) * 3);
  const uv = new Float32Array((bodyV + capExtra) * 2);
  const col = new Float32Array((bodyV + capExtra) * 3);
  const idx = [];
  const put = (vi, x, y, z, nx, ny, nz, u, v, c) => {
    pos.set([x, y, z], vi * 3);
    nrm.set([nx, ny, nz], vi * 3);
    uv.set([u, v], vi * 2);
    col.set(c, vi * 3);
  };
  let extN = 0;
  let extB = 0;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const P = points[i];
    const N = normals[i];
    const B = binormals[i];
    const rad = Math.max(0.05, radiusAt(t));
    const mid = i === Math.floor(n / 2);
    for (let j = 0; j <= R; j++) {
      const a = (j / R) * TAU;
      const cx = Math.cos(a);
      const sy = Math.sin(a);
      if (mid) {
        extN = Math.max(extN, Math.abs(cx) * rad);
        extB = Math.max(extB, Math.abs(sy) * rad);
      }
      const vx = N.x * cx + B.x * sy;
      const vy = N.y * cx + B.y * sy;
      const vz = N.z * cx + B.z * sy;
      put(i * ring + j, P.x + vx * rad, P.y + vy * rad, P.z + vz * rad, vx, vy, vz, j / R, t, colorAt(t, a, vy));
    }
  }
  const aspect = extN / Math.max(1e-6, extB);
  for (let i = 0; i < n; i++) for (let j = 0; j < R; j++) {
    const a = i * ring + j;
    const b = a + ring;
    idx.push(a, a + 1, b, b, a + 1, b + 1);
  }
  let cursor = bodyV;
  for (const end of [0, 1]) {
    const i = end ? n : 0;
    const P = points[i];
    const T = tangents[i];
    const sgn = end ? 1 : -1;
    const c = colorAt(end, 0, T.y * sgn);
    const ci = cursor++;
    put(ci, P.x, P.y, P.z, T.x * sgn, T.y * sgn, T.z * sgn, 0.5, end, c);
    const start = cursor;
    for (let j = 0; j <= R; j++) {
      const k = i * ring + j;
      put(cursor++, pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2], T.x * sgn, T.y * sgn, T.z * sgn, j / R, end, c);
    }
    for (let j = 0; j < R; j++) {
      if (end) idx.push(ci, start + j, start + j + 1);
      else idx.push(ci, start + j + 1, start + j);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setIndex(idx);
  g.userData.aspect = aspect;
  return g;
}

/** 亮黄绿。花心（u 小）略偏黄；沿管长基部稍冷、先端更黄；朝上的受光面加一点高光。 */
function needleColor(t, ang, u, ny) {
  const tip = smooth(0.12, 0.92, t);
  const up = clamp01(ny * 0.55 + 0.45);
  const flank = 0.5 + 0.5 * Math.cos(ang * 2);
  const center = 1 - u;
  const k = (0.98 + 0.02 * up) * (0.99 + 0.01 * flank);
  // 分量保持在 1 附近，避免整朵被提白冲成发灰的绿。只有朝上的先端超出 1，变成一小块高光。
  let r = (0.94 + 0.08 * center) * k + 0.06 * tip;
  const g = (1.0 - 0.1 * center) * k;
  const b = Math.max(0.06, (0.36 - 0.2 * tip) * k);
  r += smooth(0.78, 1, up) * smooth(0.62, 1, t) * 0.14;
  return [r, g, b];
}

function curveReach(pts) {
  let maxR = 0;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of pts) {
    maxR = Math.max(maxR, Math.hypot(p.x, p.z));
    minY = Math.min(minY, p.y);
    maxY = Math.max(maxY, p.y);
  }
  const tip = pts[pts.length - 1];
  return { maxR, minY, maxY, tipR: Math.hypot(tip.x, tip.z), tipY: tip.y };
}

function arcLength(pts) {
  let n = 0;
  for (let i = 1; i < pts.length; i++) n += pts[i].distanceTo(pts[i - 1]);
  return n;
}

function maxTurnDeg(pts) {
  let m = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const a = pts[i].clone().sub(pts[i - 1]);
    const b = pts[i + 1].clone().sub(pts[i]);
    const la = a.length();
    const lb = b.length();
    if (la < 1e-6 || lb < 1e-6) continue;
    const c = Math.min(1, Math.max(-1, a.dot(b) / (la * lb)));
    m = Math.max(m, Math.acos(c) * 180 / Math.PI);
  }
  return m;
}

function buildNeedleMesh(count, radial, steps, random) {
  const geos = [];
  const florets = [];
  let maxR = 0;
  let minY = Infinity;
  let maxY = -Infinity;
  let sumY = 0;
  let aspect = 1;
  let turn = 0;
  let maxLen = 0;
  for (let i = 0; i < count; i++) {
    const u = Math.pow((i + 0.5) / count, 0.88);
    const phi = i * GOLDEN + (random() - 0.5) * 0.06;
    const scale = 0.96 + random() * 0.08;
    const side = (random() - 0.5) * 0.22;
    const pts = floretCurve(u, phi, scale, side, steps);
    const reach = curveReach(pts);
    let rAtMax = 0;
    for (const p of pts) if (p.y >= reach.maxY - 1e-4) rAtMax = Math.hypot(p.x, p.z);
    const mid = pts[Math.min(pts.length - 1, Math.round(pts.length * 0.4))];
    const base = pts[0];
    const elev = Math.atan2(Math.hypot(mid.x, mid.z) - Math.hypot(base.x, base.z), mid.y - base.y);
    florets.push({ u, ...reach, rAtMax, elev, len: arcLength(pts), turn: maxTurnDeg(pts) });
    maxR = Math.max(maxR, reach.maxR);
    minY = Math.min(minY, reach.minY);
    maxY = Math.max(maxY, reach.maxY);
    sumY += reach.tipY;
    turn = Math.max(turn, florets[florets.length - 1].turn);
    maxLen = Math.max(maxLen, florets[florets.length - 1].len);
    const geo = tubeAlong(pts, (t) => tubeRadius(t, u), radial, (t, a, ny) => needleColor(t, a, u, ny));
    aspect = geo.userData.aspect;
    geos.push(geo);
  }
  const inner = florets.filter((f) => f.u < 0.22);
  const mids = florets.filter((f) => f.u > 0.4 && f.u < 0.6);
  const outer = florets.filter((f) => f.u > 0.82);
  const mean = (arr, pick) => arr.reduce((s, f) => s + pick(f), 0) / Math.max(1, arr.length);
  const clasp = inner.filter((f) => f.tipR < Math.max(0.2, f.maxR) * 0.85).length / Math.max(1, inner.length);
  const hookFrac = outer.filter((f) => f.tipY > f.minY + 0.18 && f.tipR < f.maxR - 0.08).length / Math.max(1, outer.length);
  const lenIn = mean(inner, (f) => f.len);
  const lenOut = mean(outer, (f) => f.len);
  let lengthMonotone = true;
  let prevLen = -Infinity;
  for (let b = 0; b < 6; b++) {
    const bin = florets.filter((f) => f.u >= b / 6 && f.u < (b + 1) / 6);
    if (!bin.length) continue;
    const ml = mean(bin, (f) => f.len);
    if (ml < prevLen - 0.08) lengthMonotone = false;
    prevLen = ml;
  }
  // 上沿包络要随半径下降，花心是最高点，中间不能凹进去。
  const env = new Array(8).fill(-Infinity);
  for (const f of florets) {
    const b = Math.min(7, Math.floor((f.rAtMax / Math.max(0.01, maxR)) * 8));
    env[b] = Math.max(env[b], f.maxY);
  }
  let dome = true;
  let prevEnv = Infinity;
  for (const y of env) {
    if (y < -1e8) continue;
    if (y > prevEnv + 0.12) dome = false;
    prevEnv = y;
  }
  const peak = florets.reduce((a, f) => (f.maxY > a.maxY ? f : a), florets[0]);
  return {
    geo: mergeTubes(geos),
    maxR,
    minY,
    maxY,
    midY: sumY / Math.max(1, count),
    petals: count,
    peakR: peak.rAtMax,
    dome,
    lenRatio: lenOut / Math.max(0.01, lenIn),
    centerElev: mean(inner, (f) => f.elev),
    midElev: mean(mids, (f) => f.elev),
    outerElev: mean(outer, (f) => f.elev),
    claspFrac: clasp,
    maxTurn: turn,
    lengthMonotone,
    tubeAspect: aspect,
    centerTubeR: tubeRadius(0.5, 0),
    maxLen,
    hookFrac,
  };
}

/** 总苞片：披针形，外轮开展，内轮抱住花托。先端膜质、略浅。 */
function bractGeo(len, wid, nu, nv) {
  return cachedGeo(`bract-${len}-${wid}-${nu}-${nv}`, () => paramSurface((u, v, o) => {
    const s = u * 2 - 1;
    const e = Math.abs(s);
    const w = Math.pow(Math.sin(Math.PI * Math.pow(v, 0.72)), 0.85) * (1 - 0.35 * smooth(0.7, 1, v));
    const x = s * wid * 0.5 * w;
    const cup = 0.12 * len * e * e * v;
    const reflex = -0.16 * len * v * v;
    o.set(x, v * len, cup + reflex);
  }, nu, nv, {
    thickness: 0.03,
    color: (u, v, back) => {
      const edge = Math.abs(u * 2 - 1);
      const margin = smooth(0.72, 1, edge) * smooth(0.25, 0.75, v);
      const k = (back ? 0.86 : 1) * (0.82 + 0.12 * v);
      return [k * (0.9 + 0.18 * margin), k * (1 - 0.04 * margin), k * (0.72 - 0.12 * margin)];
    },
  }));
}

function addBracts(B, H, ps, rows) {
  const nu = Math.max(4, Math.round(6 * ps));
  const nv = Math.max(5, Math.round(8 * ps));
  const defs = [
    { n: 14, len: 2.35, wid: 0.52, pitch: 1.4, y: -0.15, rad: 0.7, spin: 0.2 },
    { n: 16, len: 1.35, wid: 0.38, pitch: 0.68, y: 0.12, rad: 0.48, spin: 0.4 },
  ].slice(0, rows);
  let n = 0;
  for (const d of defs) {
    const geo = bractGeo(d.len, d.wid, nu, nv);
    for (let i = 0; i < d.n; i++) {
      const yaw = d.spin + (i / d.n) * TAU;
      const pos = V3(Math.cos(yaw) * d.rad, d.y, Math.sin(yaw) * d.rad);
      const M = matYawPitch(pos, yaw, d.pitch, (i % 2 ? 0.08 : -0.08), 1);
      B.add(geo, bractMat, H.clone().multiply(M));
      n++;
    }
  }
  return n;
}

function receptacleGeo(ps) {
  const seg = Math.max(12, Math.round(18 * ps));
  const rows = 10;
  return cachedGeo(`cushion-${seg}-${rows}`, () => {
    const pts = [];
    for (let i = 0; i <= rows; i++) {
      const a = (i / rows) * Math.PI * 0.62;
      const wobble = 1 + 0.035 * Math.sin(i * 3.1);
      pts.push(new THREE.Vector2(Math.sin(a) * 1.05 * wobble, 0.02 + Math.cos(a) * 0.62));
    }
    const g = new THREE.LatheGeometry(pts, seg);
    const pos = g.attributes.position;
    const col = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const bump = Math.sin(x * 7.5) * Math.sin(z * 7.5) * Math.cos(y * 5);
      pos.setXYZ(i, x * (1 + 0.035 * bump), y + 0.05 * bump, z * (1 + 0.035 * bump));
      const k = 0.75 + 0.2 * clamp01(y / 1.2);
      col.set([0.55 * k, 0.78 * k, 0.42 * k], i * 3);
    }
    g.computeVertexNormals();
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return g;
  });
}

/**
 * 羽状深裂叶。轮廓先收成叶柄，叶片上 3 对裂片，裂凹收到中脉附近，
 * 裂片边缘带粗齿，先端渐尖。局部 +Y 指向叶尖。
 */
function leafGeo(len, wid, ps) {
  const nu = Math.max(8, Math.round(12 * ps));
  const nv = Math.max(16, Math.round(25 * ps));
  return cachedGeo(`leaf-${len.toFixed(2)}-${wid.toFixed(2)}-${nu}-${nv}`, () => paramSurface((u, v, o) => {
    const s = u * 2 - 1;
    const e = Math.abs(s);
    let w;
    if (v < 0.11) w = 0.05 + v * 0.7;
    else {
      const u = (v - 0.11) / 0.89;
      const env = Math.sin(Math.PI * Math.pow(Math.min(1, u), 0.72));
      const lobes = 3;
      const phase = u * lobes;
      const frac = phase - Math.floor(Math.min(lobes - 1e-4, phase));
      const hump = Math.sin(Math.PI * frac);
      // 裂凹收到约叶片半宽的 1/5，三对裂片
      const sinus = 0.16 + 0.84 * Math.pow(Math.max(0, hump), 0.48);
      const tip = smooth(0.8, 1, u);
      w = Math.max(0.035, env * (sinus * (1 - tip) + tip * 0.2) * (1 - 0.45 * smooth(0.88, 1, u)));
    }
    const tooth = 1 + 0.055 * Math.sin(v * 52) * Math.pow(e, 3) * smooth(0.18, 0.4, v) * (1 - smooth(0.82, 0.95, v));
    w *= tooth;
    const x = s * wid * 0.5 * w;
    const channel = 0.16 * wid * s * s * Math.min(1, w * 3);
    const arch = -0.2 * len * Math.pow(v, 2.3);
    const rib = 0.04 * Math.max(0, 1 - e * 16) * (1 - 0.5 * v);
    o.set(x, len * v, channel + arch + rib);
  }, nu, nv, {
    thickness: 0.04,
    color: (u, v, back) => {
      const e = Math.abs(u * 2 - 1);
      const rib = Math.max(0, 1 - e * 14) * (1 - 0.45 * v);
      if (back) return [0.8 + 0.08 * rib, 0.92, 0.74];
      return [0.7 + 0.22 * rib, 0.9 + 0.1 * rib, 0.58 + 0.08 * rib];
    },
  }));
}

function stemCurve(stemLen, random) {
  const j = () => (random() - 0.5) * 0.18;
  return new THREE.CatmullRomCurve3(
    [V3(0, -0.35, 0), V3(j(), stemLen * 0.34, j()), V3(j(), stemLen * 0.67, j()), V3(j() * 0.35, stemLen, j() * 0.35)],
    false,
    'centripetal',
  );
}

function lodOf(detail) {
  const ps = detail?.petalScale ?? 1;
  const ls = detail?.leafScale ?? 1;
  const tier = detail?.tier || (ps >= 0.95 ? 'high' : ps >= 0.75 ? 'medium' : 'low');
  if (tier === 'low') {
    return { tier, ps, ls, petals: 360, radial: 5, steps: 8, leaves: Math.max(3, Math.round(7 * ls)), bractRows: 1 };
  }
  if (tier === 'medium') {
    return { tier, ps, ls, petals: 640, radial: 5, steps: 10, leaves: Math.max(4, Math.round(7 * ls)), bractRows: 2 };
  }
  return { tier, ps, ls, petals: 960, radial: 6, steps: 12, leaves: Math.max(5, Math.round(7 * ls)), bractRows: 2 };
}

function buildNeedleChrysanthemum(length, random, color, detail) {
  const lod = lodOf(detail);
  const B = new Builder();
  // 花顶大约高出茎端 6 cm，整枝高度跟枝长走
  const stemLen = Math.max(16, (length || 55) - 4.6);
  const stem = stemCurve(stemLen, random);
  B.add(
    taperTube(stem, (t) => 0.4 - 0.1 * t, Math.max(18, Math.round(32 * lod.ps)), 8, {
      color: (t) => [0.9 + 0.08 * t, 0.96 + 0.04 * t, 0.9],
    }),
    stemMat,
  );
  let stemLean = 0;
  for (let i = 0; i <= 8; i++) {
    const p = stem.getPointAt(i / 8);
    stemLean = Math.max(stemLean, Math.hypot(p.x, p.z));
  }

  const petalMat = petalMaterial(color);
  const head = buildNeedleMesh(lod.petals, lod.radial, lod.steps, random);
  const top = stem.getPointAt(1);
  const tangent = stem.getTangentAt(1);
  const H = matAlong(top, tangent, random() * TAU);
  B.add(head.geo, petalMat, H);
  B.add(receptacleGeo(lod.ps), discMat, H);
  const bracts = addBracts(B, H, lod.ps, lod.bractRows);

  const leafYaws = [];
  const yaw0 = random() * TAU;
  let leaves = 0;
  for (let i = 0; i < lod.leaves; i++) {
    const u = lod.leaves === 1 ? 0.7 : i / (lod.leaves - 1);
    const y = stemLen * (0.22 + 0.7 * u);
    const t = Math.min(0.98, Math.max(0.02, (y + 0.35) / (stemLen + 0.35)));
    const p = stem.getPointAt(t);
    const yaw = yaw0 + i * GOLDEN;
    const up = 1 - u;
    const len = 4.6 + 4.2 * up;
    const wid = 3.1 + 2.6 * up;
    const pitch = 0.72 + 0.5 * up + (random() - 0.5) * 0.08;
    const pos = p.clone().add(V3(Math.cos(yaw) * 0.35, 0.1, Math.sin(yaw) * 0.35));
    B.add(leafGeo(len, wid, lod.ps), leafMat, matYawPitch(pos, yaw, pitch, (random() - 0.5) * 0.25, 1));
    leafYaws.push(yaw);
    leaves++;
  }

  const headLocal = V3(0, (head.minY + head.maxY) * 0.5, 0).applyMatrix4(H);
  return {
    B,
    head: headLocal,
    headR: Math.max(4, head.maxR),
    stemR: 0.36,
    accent: [petalMat],
    smallMats: [bractMat, discMat],
    stats: {
      heads: 1,
      petals: head.petals,
      leaves,
      bracts,
      diameter: head.maxR * 2,
      petalSpan: head.maxY - head.minY,
      minY: head.minY,
      peakR: head.peakR,
      dome: head.dome,
      lenRatio: head.lenRatio,
      centerElev: head.centerElev,
      midElev: head.midElev,
      outerElev: head.outerElev,
      claspFrac: head.claspFrac,
      maxTurn: head.maxTurn,
      lengthMonotone: head.lengthMonotone,
      tubeAspect: head.tubeAspect,
      centerTubeR: head.centerTubeR,
      maxLen: head.maxLen,
      hookFrac: head.hookFrac,
      stemLean,
      leafYaws,
      tier: lod.tier,
    },
  };
}

export const NEEDLE_CHRYSANTHEMUM = {
  needle_chrysanthemum: {
    name: '绿色针菊',
    tag: '精细建模',
    en: 'Green needle chrysanthemum · true 3D',
    cat: 'main',
    defLen: 55,
    colors: ['#c3dc55', '#9ecf78', '#e3ef86', '#7fb56a'],
    colorNames: ['黄绿', '青绿', '浅黄绿', '中绿'],
    note: '绿色针菊（切花独头，管瓣型）：花径约 9–10 cm。花头是密实的扁球，管瓣又多又粗，从各方向都不透背景。管长差不多，最长不超过花径的 0.45；花心短管向上内卷，是整朵最高点，外圈末端向内、向上弯钩收住。花色是亮黄绿，花心略偏黄，受光面有高光。茎直立，叶互生、羽状深裂。高 / 中 / 低三档。上市季节、瓶插天数、价格：待确认。',
  },
};

export function buildNeedleChrysanthemumPlant(type, length, seed, color, detail) {
  const def = NEEDLE_CHRYSANTHEMUM[type] || NEEDLE_CHRYSANTHEMUM.needle_chrysanthemum;
  const built = buildNeedleChrysanthemum(length || def.defLen, rng((seed || 1) >>> 0), color || def.colors[0], detail);
  const g = built.B.build();
  g.userData = {
    head: built.head,
    headR: built.headR,
    stemR: built.stemR,
    stemMat,
    accent: built.accent,
    type,
    stats: built.stats,
    detailTier: detail?.tier || 'high',
    flattened: true,
    heads: [],
  };
  if (detail?.castShadowSmall === false) {
    g.traverse((o) => {
      if (o.isMesh && built.smallMats.includes(o.material)) o.castShadow = false;
    });
  }
  return g;
}
