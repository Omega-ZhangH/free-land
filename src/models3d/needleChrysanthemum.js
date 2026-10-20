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
// 独头切花：花径约 10 cm（落在 8–12 cm）。几百枚细管状舌状花从花托放射，
// 中心短、近直立，外圈长并略下弯，侧看是圆蓬而不是扁盘或垂丝。
// 花色由青绿过渡到黄绿，管壁有丝光。茎直立，叶互生、羽状深裂。
import * as THREE from 'three';
import { Builder, paramSurface, taperTube, matAlong, matYawPitch, V3, rng, smooth } from '../geom.js';
import { applyOrganMaps, addBacklight, addPaleMix, paleColor } from './petal-material.js';

const TAU = Math.PI * 2;
const GOLDEN = Math.PI * (3 - Math.sqrt(5));
const clamp01 = (x) => Math.min(1, Math.max(0, x));

const geoCache = new Map();
const cachedGeo = (k, f) => geoCache.get(k) || (geoCache.set(k, f()), geoCache.get(k));

const stemMat = new THREE.MeshStandardMaterial({ color: 0x5b7a3c, roughness: 0.68, vertexColors: true });
const leafMat = new THREE.MeshStandardMaterial({ color: 0x3d6a32, roughness: 0.52, vertexColors: true });
applyOrganMaps(leafMat, 'leaf', 0.4);
const bractMat = new THREE.MeshStandardMaterial({ color: 0x6e9348, roughness: 0.6, vertexColors: true });
const discMat = new THREE.MeshStandardMaterial({
  color: 0xd2e06a, roughness: 0.48, vertexColors: true, emissive: 0x6d7a28, emissiveIntensity: 0.16,
});

function petalMaterial(color) {
  const c = new THREE.Color(color);
  const m = new THREE.MeshPhysicalMaterial({
    color: c,
    vertexColors: true,
    roughness: 0.34,
    sheen: 0.72,
    sheenRoughness: 0.3,
    sheenColor: c.clone().lerp(new THREE.Color(0xfff6c8), 0.55),
    emissive: c.clone(),
    emissiveIntensity: 0.04,
  });
  applyOrganMaps(m, 'petal', 0.12);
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

/**
 * 外轮廓是一个球心略低于花托的穹顶：花心到穹顶的距离短，外圈更长，先端可以落到花托以下。
 * 管只画露出垫子的那一段，避免全部从一点射出、看起来像海胆。
 */
function domePoint(theta, phi, scale) {
  // 横半径 5 cm（花径约 10），竖半径接近横半径，球心略高于花托，下沿能垂到总苞附近。
  const rx = 5.0 * scale;
  const ry = 4.9 * scale;
  return V3(
    Math.sin(theta) * Math.cos(phi) * rx,
    0.25 + Math.cos(theta) * ry,
    Math.sin(theta) * Math.sin(phi) * rx,
  );
}

function needlePoints(theta, phi, series, hook, twist, steps, centerFloret) {
  const full = domePoint(theta, phi, series);
  const emergeScale = centerFloret ? 0.05 : 0.26 + 0.06 * Math.min(1, theta / 1.4);
  const emerge = domePoint(theta, phi, emergeScale);
  // 露出段：花心整根都看得见；外圈从垫子表面才开始
  const fine = 16;
  const raw = [];
  for (let i = 0; i <= fine; i++) {
    const t = i / fine;
    const p = emerge.clone().lerp(full, t);
    // 中段略向花轴外鼓，先端按 hook 再向外下方带一点，针是弯的不是直尺
    const bow = Math.sin(Math.PI * t) * (centerFloret ? 0.08 : 0.28);
    const side = (t * t) * hook;
    const out = Math.hypot(Math.cos(phi), Math.sin(phi)) || 1;
    p.x += (Math.cos(phi) * bow + Math.cos(phi + Math.PI / 2) * side) / out;
    p.z += (Math.sin(phi) * bow + Math.sin(phi + Math.PI / 2) * side) / out;
    p.y += bow * 0.25 * (centerFloret ? 0.2 : 1);
    raw.push(p);
  }
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const f = (i / steps) * fine;
    const j = Math.min(fine - 1, Math.floor(f));
    pts.push(raw[j].clone().lerp(raw[j + 1], f - j));
  }
  return pts;
}

/** 管瓣宽约 2–4 mm：基部收进花心，先端收成针尖，花心的更宽一些所以垫得住。 */
function quillWidth(t, k) {
  const body = 0.2 + 0.22 * (1 - k);
  const base = 0.4 + 0.6 * smooth(0, 0.14, t);
  const tip = 1 - 0.72 * smooth(0.78, 1, t);
  return Math.max(0.045, body * base * tip);
}

/**
 * 沿中线的扁管（正面、背面和两条长边）。比圆管更容易连成蓬，侧看仍是细针。
 */
function ribbonAlong(points, widthAt, colorAt) {
  const n = points.length - 1;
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
  const U = 3;
  const cols = U + 1;
  const rows = n + 1;
  const N = cols * rows;
  const thick = 0.04;
  const pos = new Float32Array(N * 2 * 3);
  const nrmA = new Float32Array(N * 2 * 3);
  const uv = new Float32Array(N * 2 * 2);
  const col = new Float32Array(N * 2 * 3);
  const idx = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const P = points[i];
    const B = binormals[i];
    const Nn = normals[i];
    const w = widthAt(t);
    for (let j = 0; j <= U; j++) {
      const u = j / U;
      const s = u * 2 - 1;
      const spoon = s * s * w * 0.16 * smooth(0.15, 0.85, t);
      const ox = B.x * s * w * 0.5 + Nn.x * spoon;
      const oy = B.y * s * w * 0.5 + Nn.y * spoon;
      const oz = B.z * s * w * 0.5 + Nn.z * spoon;
      const c = colorAt(t, u);
      const vi = i * cols + j;
      pos.set([P.x + ox, P.y + oy, P.z + oz], vi * 3);
      nrmA.set([Nn.x, Nn.y, Nn.z], vi * 3);
      uv.set([u, t], vi * 2);
      col.set(c, vi * 3);
      const bi = N + vi;
      pos.set([P.x + ox - Nn.x * thick, P.y + oy - Nn.y * thick, P.z + oz - Nn.z * thick], bi * 3);
      nrmA.set([-Nn.x, -Nn.y, -Nn.z], bi * 3);
      uv.set([u, t], bi * 2);
      col.set(c, bi * 3);
    }
  }
  for (let i = 0; i < n; i++) for (let j = 0; j < U; j++) {
    const a = i * cols + j;
    const b = a + 1;
    const c = a + cols;
    const d = c + 1;
    idx.push(a, b, d, a, d, c);
    idx.push(N + a, N + d, N + b, N + a, N + c, N + d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nrmA, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setIndex(idx);
  return g;
}

/** 青绿（瓣基、外圈）→ 黄绿（瓣端、花心）。丝光用周向高光，提白留给 addPaleMix。 */
function needleColor(t, ang, k) {
  const silk = 0.5 + 0.5 * Math.cos(ang * 2);
  const tip = smooth(0.12, 1, t);
  const center = 1 - k;
  const r = 0.62 + 0.4 * tip + 0.22 * center + 0.05 * silk;
  const g = 0.86 + 0.16 * tip + 0.06 * center + 0.04 * silk;
  const b = Math.max(0.18, 0.78 - 0.48 * tip - 0.2 * center - 0.04 * silk);
  const pale = Math.min(0.7, 0.05 + 0.22 * tip + 0.16 * center * (1 - t * 0.5) + 0.1 * silk * tip);
  return paleColor([r, g, b], pale);
}

function needleSpecs(count, steps, random) {
  const specs = [];
  const centerN = Math.round(count * 0.34);
  for (let i = 0; i < count; i++) {
    const centerFloret = i < centerN;
    let theta;
    if (centerFloret) {
      const u = (i + 0.5) / centerN;
      theta = 0.05 + 0.5 * Math.sqrt(u);
    } else {
      const u = (i - centerN + 0.5) / (count - centerN);
      theta = 0.18 + u * 2.02;
    }
    theta += (random() - 0.5) * 0.06;
    const k = clamp01((theta - 0.05) / 1.7);
    const phi = i * GOLDEN + (random() - 0.5) * 0.12;
    const band = i % 5;
    let series = band === 0 ? 0.72 : band === 1 ? 0.86 : 1;
    if (centerFloret) series = 0.84 + 0.1 * random();
    series *= 0.96 + random() * 0.08;
    const hook = !centerFloret && k > 0.62 && series > 0.8 ? 0.12 + random() * 0.22 : (random() - 0.5) * 0.06;
    const twist = (random() - 0.5) * 0.2;
    specs.push({ theta, phi, series, hook, twist, k, centerFloret });
  }
  return { specs, steps };
}

function buildNeedleMesh(count, steps, random) {
  const { specs } = needleSpecs(count, steps, random);
  const geos = [];
  let maxR = 0;
  let minY = Infinity;
  let maxY = -Infinity;
  let sumY = 0;
  let tipN = 0;
  for (const s of specs) {
    const pts = needlePoints(s.theta, s.phi, s.series, s.hook, s.twist, steps, s.centerFloret);
    const tip = pts[pts.length - 1];
    maxR = Math.max(maxR, Math.hypot(tip.x, tip.z));
    for (const p of pts) {
      minY = Math.min(minY, p.y);
      maxY = Math.max(maxY, p.y);
    }
    sumY += tip.y;
    tipN++;
    geos.push(ribbonAlong(pts, (t) => quillWidth(t, s.k), (t, u) => needleColor(t, u * TAU, s.k)));
  }
  return {
    geo: mergeTubes(geos),
    maxR,
    minY,
    maxY,
    midY: sumY / Math.max(1, tipN),
    petals: specs.length,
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
      pts.push(new THREE.Vector2(Math.sin(a) * 2.25 * wobble, 0.05 + Math.cos(a) * 1.85));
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
      const k = 0.82 + 0.2 * clamp01(y / 2.2);
      col.set([0.98 * k, 1.04 * k, 0.48 * k], i * 3);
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
    return { tier, ps, ls, petals: 120, steps: 4, leaves: Math.max(3, Math.round(7 * ls)), bractRows: 1 };
  }
  if (tier === 'medium') {
    return { tier, ps, ls, petals: 200, steps: 5, leaves: Math.max(4, Math.round(7 * ls)), bractRows: 2 };
  }
  return { tier, ps, ls, petals: 320, steps: 7, leaves: Math.max(5, Math.round(7 * ls)), bractRows: 2 };
}

function buildNeedleChrysanthemum(length, random, color, detail) {
  const lod = lodOf(detail);
  const B = new Builder();
  // 花顶大约高出茎端 6 cm，整枝高度跟枝长走
  const stemLen = Math.max(16, (length || 55) - 6.1);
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
  const head = buildNeedleMesh(lod.petals, lod.steps, random);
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
    note: '绿色针菊（切花独头，管瓣 / 针瓣型）：花径约 10 cm，几百枚细管状舌状花从花托放射，中心短、外圈长，侧看圆蓬。花色由青绿过渡到黄绿，瓣面有丝光。茎直立，叶互生、羽状深裂。高 / 中 / 低三档。上市季节、瓶插天数、价格：待确认。',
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
