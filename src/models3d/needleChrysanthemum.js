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
// 独头切花：花径约 10 cm（落在 8–12 cm）。舌状花是细圆管，不是扁片。
// 花心是一颗密实的球，直径大约花径的一半，由大量短管瓣向内抱合。
// 外圈长管从肩部弯出去再下垂，末端卷成小钩。侧看整朵是圆蓬半球。
// 花色是鲜亮的苹果绿到黄绿，花心更深，管壁有丝光和明暗。茎直立，叶互生、羽状深裂。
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
    roughness: 0.4,
    sheen: 0.58,
    sheenRoughness: 0.46,
    sheenColor: c.clone().lerp(new THREE.Color(0xb6d84a), 0.35),
    emissive: c.clone(),
    emissiveIntensity: 0.03,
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

const BALL_R = 2.58;
const BALL_Y = 2.62;
const CENTER_FRAC = 0.62;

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

/** 花心短管：贴着小球表面走一段，先端向花轴内卷，抱成一颗密球。 */
function centerCurve(alpha, phi, scale, twist, steps) {
  const R = BALL_R * scale;
  const fine = 18;
  const raw = [];
  for (let i = 0; i <= fine; i++) {
    const t = i / fine;
    const out = smooth(0.04, 0.58, t);
    const clasp = smooth(0.58, 1, t);
    const rad = R * (0.46 + 0.58 * out - 0.36 * clasp);
    const ang = Math.max(0.02, alpha * (0.58 + 0.42 * out - 0.5 * clasp));
    const ph = phi + twist * clasp;
    const h = Math.sin(ang) * rad;
    raw.push(V3(Math.cos(ph) * h, BALL_Y + Math.cos(ang) * rad, Math.sin(ph) * h));
  }
  return resample(raw, steps);
}

/** 外圈长管：从花心球肩部沿穹顶弯出并下垂，最后 1 cm 转成向上内收的小钩。 */
function outerCurve(u, phi, series, hook, side, steps) {
  const yC = 0.45;
  const Rout = (4.55 + u * 0.4) * series;
  const a0 = 0.62;
  const a1 = 1.15 + u * 0.72;
  const fine = 14;
  const raw = [];
  for (let i = 0; i <= fine; i++) {
    const t = i / fine;
    const te = t * t * (3 - 2 * t);
    const ang = a0 + (a1 - a0) * te;
    const rad = 2.05 + (Rout - 2.05) * te;
    const h = Math.sin(ang) * rad;
    raw.push(V3(Math.cos(phi) * h, yC + Math.cos(ang) * rad, Math.sin(phi) * h));
  }
  const prev = raw[raw.length - 2];
  let dir = raw[raw.length - 1].clone().sub(prev).normalize();
  const inward = V3(-Math.cos(phi), 0, -Math.sin(phi));
  const up = V3(0, 1, 0);
  const sideDir = V3(-Math.sin(phi), 0, Math.cos(phi));
  const target = up.clone().multiplyScalar(0.85).addScaledVector(inward, 0.7).addScaledVector(sideDir, side).normalize();
  const hookLen = 0.75 + 0.3 * Math.min(1.3, hook);
  let p = raw[raw.length - 1].clone();
  const nHook = 5;
  for (let k = 1; k <= nHook; k++) {
    dir = dir.clone().lerp(target, 0.42).normalize();
    p = p.clone().addScaledVector(dir, hookLen / nHook);
    raw.push(p);
  }
  return resample(raw, steps);
}

/** 圆管半径。花心略粗以便抱成密球，外圈约 2.5 mm，先端仍是开口圆管而不是扁尖。 */
function tubeRadius(t, center) {
  const body = center ? 0.175 : 0.128;
  const base = 0.78 + 0.22 * smooth(0, 0.1, t);
  const tip = 1 - 0.16 * smooth(0.84, 1, t);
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

/** 花心更深的苹果绿，外圈到黄绿。不提白，避免管壁发灰发白。明暗随法线上下。 */
function needleColor(t, ang, centerFloret, ny) {
  const tip = smooth(0.1, 1, t);
  const flank = 0.5 + 0.5 * Math.cos(ang * 2);
  const k = (0.74 + 0.26 * clamp01(ny * 0.5 + 0.5)) * (0.94 + 0.06 * flank);
  let r;
  let g;
  let b;
  if (centerFloret) {
    // 花心整根都更深，看见的是内卷的先端，不能只把基部压暗
    r = 0.46 + 0.1 * tip;
    g = 0.64 + 0.1 * tip;
    b = 0.5 - 0.16 * tip;
  } else {
    r = 0.94 + 0.06 * tip;
    g = 1;
    b = 0.46 - 0.22 * tip;
  }
  b = Math.max(0.08, b);
  return [r * k, g * k, b * k];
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

function buildNeedleMesh(count, radial, cSteps, oSteps, random) {
  const centerN = Math.round(count * CENTER_FRAC);
  const outerN = count - centerN;
  const cap = 1.48;
  const geos = [];
  let maxR = 0;
  let centerR = 0;
  let minY = Infinity;
  let maxY = -Infinity;
  let sumY = 0;
  let clasp = 0;
  let droop = 0;
  let hook = 0;
  let aspect = 1;
  for (let i = 0; i < count; i++) {
    const centerFloret = i < centerN;
    let pts;
    if (centerFloret) {
      const z = 1 - ((i + 0.5) / centerN) * (1 - Math.cos(cap));
      const alpha = Math.acos(Math.min(1, Math.max(-1, z)));
      const phi = i * GOLDEN + (random() - 0.5) * 0.08;
      const scale = 0.9 + random() * 0.14;
      const twist = (random() - 0.5) * 0.55;
      pts = centerCurve(alpha, phi, scale, twist, cSteps);
      const m = curveReach(pts);
      if (m.tipR < m.maxR * 0.86) clasp++;
      centerR = Math.max(centerR, m.maxR);
    } else {
      const j = i - centerN;
      const u = outerN === 1 ? 0.6 : j / (outerN - 1);
      const phi = j * GOLDEN + (random() - 0.5) * 0.15;
      const band = j % 3;
      const series = (band === 0 ? 0.9 : band === 1 ? 0.97 : 1.03) * (0.97 + random() * 0.05);
      const hookAmt = 0.85 + random() * 0.45;
      const side = (random() - 0.5) * 0.7;
      pts = outerCurve(u, phi, series, hookAmt, side, oSteps);
      const m = curveReach(pts);
      const iA = Math.max(1, Math.round((pts.length - 1) * 0.18));
      const iB = Math.min(pts.length - 2, Math.round((pts.length - 1) * 0.62));
      if (pts[iB].y < pts[iA].y - 0.35) droop++;
      if (m.tipY > m.minY + 0.12) hook++;
    }
    const reach = curveReach(pts);
    maxR = Math.max(maxR, reach.maxR);
    minY = Math.min(minY, reach.minY);
    maxY = Math.max(maxY, reach.maxY);
    sumY += reach.tipY;
    const geo = tubeAlong(pts, (t) => tubeRadius(t, centerFloret), radial, (t, a, ny) => needleColor(t, a, centerFloret, ny));
    aspect = geo.userData.aspect;
    geos.push(geo);
  }
  return {
    geo: mergeTubes(geos),
    maxR,
    minY,
    maxY,
    midY: sumY / Math.max(1, count),
    petals: count,
    centerR,
    centerN,
    claspFrac: clasp / Math.max(1, centerN),
    droopFrac: droop / Math.max(1, outerN),
    hookFrac: hook / Math.max(1, outerN),
    tubeAspect: aspect,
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
  const nv = Math.max(16, Math.round(28 * ps));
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
    return { tier, ps, ls, petals: 120, radial: 5, cSteps: 4, oSteps: 5, leaves: Math.max(3, Math.round(7 * ls)), bractRows: 1 };
  }
  if (tier === 'medium') {
    return { tier, ps, ls, petals: 200, radial: 6, cSteps: 5, oSteps: 6, leaves: Math.max(4, Math.round(7 * ls)), bractRows: 2 };
  }
  return { tier, ps, ls, petals: 320, radial: 8, cSteps: 6, oSteps: 8, leaves: Math.max(5, Math.round(7 * ls)), bractRows: 2 };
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
  const head = buildNeedleMesh(lod.petals, lod.radial, lod.cSteps, lod.oSteps, random);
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
      centerDiameter: head.centerR * 2,
      claspFrac: head.claspFrac,
      droopFrac: head.droopFrac,
      hookFrac: head.hookFrac,
      tubeAspect: head.tubeAspect,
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
    note: '绿色针菊（切花独头，管瓣型）：花径约 10 cm。花心是密实内卷的短管球，约占花径一半；外圈长圆管弯曲下垂，末端带小钩。侧看圆蓬半球。花色由深苹果叶绿到黄绿，管壁有丝光。茎直立，叶互生、羽状深裂。高 / 中 / 低三档。上市季节、瓶插天数、价格：待确认。',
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
