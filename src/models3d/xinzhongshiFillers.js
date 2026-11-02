// 新中式精细建模配材切枝：蓝盆花果球（白）、细叶垂枝、白色小花簇
// 1 unit = 1 cm，入口点为原点 (0,0,0)，茎从 y ≈ -0.4 向上，整株高度 ≈ length
import * as THREE from 'three';
import { Builder, paramSurface, taperTube, matAlong, matYawPitch, V3, rng, smooth } from '../geom.js';
import { applyOrganMaps, addBacklight } from './petal-material.js';

const TAU = Math.PI * 2;

/* ---------------- 模块级共用材质 ---------------- */
const scabiosaStemMat = new THREE.MeshStandardMaterial({ color: 0x6e8468, roughness: 0.65, vertexColors: true });
const scabiosaCoreMat = new THREE.MeshStandardMaterial({ color: 0x90a28b, roughness: 0.75, vertexColors: true });
const scabiosaBractMat = new THREE.MeshStandardMaterial({ color: 0x587854, roughness: 0.6, vertexColors: true });
const scabiosaAwnMat = new THREE.MeshStandardMaterial({ color: 0x768f70, roughness: 0.5, vertexColors: true });

const weepingStemMat = new THREE.MeshStandardMaterial({ color: 0x4a7e36, roughness: 0.55, vertexColors: true });
const weepingLeafMat = new THREE.MeshStandardMaterial({ color: 0x4f8f3a, roughness: 0.45, vertexColors: true, side: THREE.DoubleSide });

const sprayStemMat = new THREE.MeshStandardMaterial({ color: 0x5d8c52, roughness: 0.55, vertexColors: true });
const sprayCenterMat = new THREE.MeshStandardMaterial({ color: 0xc8d438, roughness: 0.45, vertexColors: true });
const sprayBudMat = new THREE.MeshStandardMaterial({ color: 0x74a864, roughness: 0.6, vertexColors: true });
const sprayLeafMat = new THREE.MeshStandardMaterial({ color: 0x487c3e, roughness: 0.55, vertexColors: true, side: THREE.DoubleSide });

/* ---------------- 向量正交基工具 ---------------- */
function getPerpAxes(T) {
  const up = Math.abs(T.y) < 0.9 ? V3(0, 1, 0) : V3(1, 0, 0);
  const e1 = new THREE.Vector3().crossVectors(T, up).normalize();
  const e2 = new THREE.Vector3().crossVectors(T, e1).normalize();
  return [e1, e2];
}

/* =========================================================================
   1. 蓝盆花果球（白）(scabiosa_pod)
   参照实拍 cffb803d：直径约 4cm 的蓬松星状果球——灰绿球心向外放射细梗，梗端是白色星形小杯；
   一枝 5~7 球，主茎上部错落分枝（部分侧枝再二分叉），整枝三角面 ≤ 20k
   ========================================================================= */
function scabiosaCupGeo() {
  // 星形纸质小杯（5 角，20 三角面）
  return paramSurface(
    (u, v, out) => {
      const phi = u * TAU;
      const star = 1.0 + 0.45 * Math.cos(5 * phi);
      const r = (0.04 + 0.30 * v) * star;
      out.set(r * Math.cos(phi), v * 0.16, r * Math.sin(phi));
    },
    5, 1,
    { color: (u, v) => [0.92 + 0.08 * v, 0.94 + 0.06 * v, 0.88 + 0.12 * v] },
  );
}

function scabiosaRayGeo() {
  // 放射细梗：十字两片窄条（4 三角面），长 1
  const a = paramSurface((u, v, out) => { out.set((2 * u - 1) * 0.025, v, 0); }, 1, 1, { color: () => [0.70, 0.80, 0.66] });
  const b = paramSurface((u, v, out) => { out.set(0, v, (2 * u - 1) * 0.025); }, 1, 1, { color: () => [0.70, 0.80, 0.66] });
  void b;
  return a;
}

function mergeGeos(list) {
  const pos = [], col = [], nrm = [], uv = [], idx = [];
  let off = 0;
  for (const g0 of list) {
    const g = g0.index ? g0 : g0;
    const P = g.attributes.position, C = g.attributes.color, N = g.attributes.normal, U = g.attributes.uv;
    for (let i = 0; i < P.count; i++) {
      pos.push(P.getX(i), P.getY(i), P.getZ(i));
      col.push(C ? C.getX(i) : 1, C ? C.getY(i) : 1, C ? C.getZ(i) : 1);
      if (N) nrm.push(N.getX(i), N.getY(i), N.getZ(i)); else nrm.push(0, 0, 1);
      uv.push(U ? U.getX(i) : 0, U ? U.getY(i) : 0);
    }
    const I = g.index;
    if (I) for (let i = 0; i < I.count; i++) idx.push(I.getX(i) + off);
    else for (let i = 0; i < P.count; i++) idx.push(i + off);
    off += P.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  out.setIndex(idx);
  return out;
}

function scabiosaBractGeo() {
  return paramSurface(
    (u, v, out) => {
      const s = 2 * u - 1;
      out.set(s * 0.08 * Math.sin(Math.PI * v), v * 0.9, -0.14 * v * v);
    },
    2, 3,
    { color: () => [0.82, 0.92, 0.78] },
  );
}

function buildScabiosaPod(length, random, color, detail) {
  const tier = detail?.tier || 'high';
  const B = new Builder();
  const stemLen = Math.max(24, length);
  const stemR = 0.18;

  const petalMat = new THREE.MeshPhysicalMaterial({
    color, vertexColors: true, roughness: 0.5,
    sheen: 0.3, sheenRoughness: 0.5, sheenColor: new THREE.Color(color),
    side: THREE.DoubleSide,
  });
  petalMat.userData.role = 'petal';
  petalMat.userData.owned = true;
  applyOrganMaps(petalMat, 'petal', 0.25);
  addBacklight(petalMat, 0.35);

  const yaw = random() * TAU;
  const dx = Math.cos(yaw), dz = Math.sin(yaw);
  const mainPts = [];
  for (let i = 0; i <= 6; i++) {
    const t = i / 6;
    const off = 0.05 * stemLen * t * t + 0.3 * Math.sin(t * 3.5);
    mainPts.push(V3(dx * off, -0.4 + t * (stemLen + 0.4), dz * off));
  }
  const mainStem = new THREE.CatmullRomCurve3(mainPts, false, 'centripetal');
  const tubeSeg = tier === 'low' ? 16 : 26;
  B.add(taperTube(mainStem, t => stemR * (1 - 0.35 * t), tubeSeg, 6, {
    color: t => [0.88 + 0.12 * t, 0.95 + 0.05 * t, 0.86],
  }), scabiosaStemMat);

  const heads = [{ pos: mainStem.getPointAt(1), dir: mainStem.getTangentAt(1), radius: 2.0 }];

  const addBranch = (curve, t0, az, spread, len, depth) => {
    const p0 = curve.getPointAt(t0);
    const tan = curve.getTangentAt(t0);
    const [e1, e2] = getPerpAxes(tan);
    const rad = e1.clone().multiplyScalar(Math.cos(az)).addScaledVector(e2, Math.sin(az)).normalize();
    const d = tan.clone().multiplyScalar(Math.cos(spread)).addScaledVector(rad, Math.sin(spread)).normalize();
    const bc = new THREE.CatmullRomCurve3([
      p0,
      p0.clone().addScaledVector(d, len * 0.45),
      p0.clone().addScaledVector(d, len * 0.8).add(V3(0, len * 0.14, 0)),
      p0.clone().addScaledVector(d, len).add(V3(0, len * 0.3, 0)),
    ], false, 'centripetal');
    B.add(taperTube(bc, s => stemR * (depth ? 0.5 : 0.72) * (1 - 0.3 * s), tier === 'low' ? 10 : 16, 5, {
      color: () => [0.9, 0.96, 0.88],
    }), scabiosaStemMat);
    heads.push({ pos: bc.getPointAt(1), dir: bc.getTangentAt(1), radius: (depth ? 1.6 : 1.85) + (random() - 0.5) * 0.25 });
    return bc;
  };

  const nSide = tier === 'low' ? 3 : 4 + Math.floor(random() * 2);
  for (let b = 0; b < nSide; b++) {
    const t0 = 0.45 + (b / nSide) * 0.4 + (random() - 0.5) * 0.05;
    const az = yaw + b * 2.4 + (random() - 0.5) * 0.4;
    const bLen = stemLen * (0.22 + (1 - t0) * 0.35);
    const bc = addBranch(mainStem, t0, az, 0.42 + random() * 0.3, bLen, 0);
    if (tier !== 'low' && b % 2 === 0) addBranch(bc, 0.55, az + 1.6, 0.5, bLen * 0.45, 1);
  }

  const cupGeo = scabiosaCupGeo();
  const rayGeo = scabiosaRayGeo();
  const bractGeo = scabiosaBractGeo();
  const golden = Math.PI * (3 - Math.sqrt(5));
  const nRays = tier === 'high' ? 40 : tier === 'medium' ? 50 : 26;
  let totalCups = 0;

  for (const h of heads) {
    const HM = matAlong(h.pos, h.dir, random() * TAU);
    const R = h.radius;
    const coreR = R * 0.38;
    B.add(new THREE.SphereGeometry(coreR, tier === 'low' ? 7 : 8, tier === 'low' ? 5 : 6), scabiosaCoreMat, HM);
    for (let i = 0; i < 6; i++) {
      const bm = HM.clone().multiply(new THREE.Matrix4().makeRotationY((i / 6) * TAU)
        .multiply(new THREE.Matrix4().makeTranslation(0, -coreR * 0.5, coreR * 0.7))
        .multiply(new THREE.Matrix4().makeRotationX(1.9)));
      B.add(bractGeo, scabiosaBractMat, bm);
    }
    // Fibonacci 全球面（底部略空出接茎）放射细梗 + 星杯
    for (let i = 0; i < nRays; i++) {
      const y = 1 - (i + 0.5) / nRays * 1.75; // 1 → -0.75
      const rr = Math.sqrt(Math.max(0, 1 - y * y));
      const th = i * golden;
      const n = V3(rr * Math.cos(th), y, rr * Math.sin(th)).normalize();
      const L = (R - coreR) * (0.82 + 0.3 * random());
      const base = n.clone().multiplyScalar(coreR * 0.9);
      B.add(rayGeo, scabiosaAwnMat, HM.clone().multiply(matAlong(base, n, 0, V3(1, L, 1))));
      const tip = n.clone().multiplyScalar(coreR * 0.9 + L);
      B.add(cupGeo, petalMat, HM.clone().multiply(matAlong(tip, n, random() * TAU, 0.9 + 0.35 * random())));
      totalCups++;
    }
  }

  const leafGeo = paramSurface((u, v, out) => {
    const s = 2 * u - 1;
    out.set(s * 0.16 * Math.sin(Math.PI * Math.pow(v, 0.7)), v * 4.2, -0.3 * v * v);
  }, 2, 5, { color: () => [0.86, 0.94, 0.82] });
  for (let l = 0; l < 2; l++) {
    const lt = 0.16 + l * 0.15;
    const lp = mainStem.getPointAt(lt);
    const a = yaw + l * 1.57;
    B.add(leafGeo, scabiosaBractMat, matYawPitch(lp, a, 0.7, 0, 1));
    B.add(leafGeo, scabiosaBractMat, matYawPitch(lp, a + Math.PI, 0.7, 0, 1));
  }

  return {
    B, head: heads[0].pos, headR: 2.0, stemR, stemMat: scabiosaStemMat,
    accent: [petalMat], smallMats: [scabiosaAwnMat, scabiosaBractMat],
    stats: { heads: heads.length, cups: totalCups },
  };
}

/* =========================================================================
   2. 细叶垂枝 (weeping_sprig)
   参照实拍 cffb803d：枝从瓶口先略上扬，再向外拱出、一路下垂越过瓶身；
   真 3D：主茎在下垂同时向侧面扭转，叶按 137.5° 螺旋互生（不在同一平面），侧枝朝不同方位下垂
   ========================================================================= */
function weepingLeafGeo() {
  // 椭圆披针叶，长 2cm 宽 0.6cm，中脉微折 + 叶尖下弯
  return paramSurface(
    (u, v, out) => {
      const s = 2 * u - 1;
      const w = 0.3 * Math.sin(Math.PI * Math.pow(v, 0.8));
      out.set(s * w, v * 2.0, -0.25 * v * v + 0.08 * Math.abs(s) * w * 3);
    },
    4, 4,
    { color: (u, v) => [0.80 + 0.2 * v, 0.92 + 0.08 * v, 0.74 + 0.1 * Math.abs(2 * u - 1)] },
  );
}

function buildWeepingSprig(length, random, color, detail) {
  const tier = detail?.tier || 'high';
  const B = new Builder();
  const L = Math.max(20, length);
  const stemR = 0.12;

  const leafMat = new THREE.MeshStandardMaterial({ color: color || 0x4f8f3a, roughness: 0.45, vertexColors: true, side: THREE.DoubleSide });
  leafMat.userData.owned = true;

  // 局部框架：外拱方向 a，侧扭方向 b
  const yaw = random() * TAU;
  const a = V3(Math.cos(yaw), 0, Math.sin(yaw));
  const b = V3(-Math.sin(yaw), 0, Math.cos(yaw));
  const P = (out, up, side) => V3(0, up, 0).addScaledVector(a, out).addScaledVector(b, side);
  const pts = [
    P(0, -0.4, 0),
    P(L * 0.04, L * 0.22, 0),
    P(L * 0.16, L * 0.36, L * 0.04),
    P(L * 0.32, L * 0.34, L * 0.10),
    P(L * 0.44, L * 0.18, L * 0.17),
    P(L * 0.50, -L * 0.02, L * 0.22),
    P(L * 0.52, -L * 0.22, L * 0.24),
  ];
  const mainCurve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
  B.add(taperTube(mainCurve, t => stemR * (1 - 0.55 * t), tier === 'low' ? 24 : 48, 5, {
    color: () => [0.82, 0.88, 0.8],
  }), weepingStemMat);

  const leaf = weepingLeafGeo();
  const golden = 2.39996;
  let leafCount = 0;
  const gravity = V3(0, -1, 0);

  const leafAlong = (curve, t0, t1, spacing, scale0) => {
    const len = curve.getLength() * (t1 - t0);
    const n = tier === 'low' ? Math.round(len / (spacing * 2)) : Math.round(len / spacing);
    for (let i = 0; i < n; i++) {
      const t = t0 + (i + 0.5) / n * (t1 - t0);
      const p = curve.getPointAt(t);
      const T = curve.getTangentAt(t);
      const [e1, e2] = getPerpAxes(T);
      const ph = i * golden + random() * 0.3;
      const rad = e1.clone().multiplyScalar(Math.cos(ph)).addScaledVector(e2, Math.sin(ph));
      // 叶向外张 + 顺枝前伸 + 轻微下坠（真实垂枝叶片会翻向下）
      const d = rad.multiplyScalar(0.9).addScaledVector(T, 0.75).addScaledVector(gravity, 0.35).normalize();
      const sc = scale0 * (0.8 + 0.35 * random()) * (1 - 0.35 * Math.max(0, (t - t0) / (t1 - t0) - 0.6));
      B.add(leaf, leafMat, matAlong(p, d, ph + (random() - 0.5) * 0.6, sc));
      leafCount++;
    }
  };
  leafAlong(mainCurve, 0.12, 1.0, 0.9, 1.0);

  const nSide = tier === 'low' ? 3 : 4 + Math.floor(random() * 3);
  for (let k = 0; k < nSide; k++) {
    const bt = 0.3 + (k / nSide) * 0.55 + (random() - 0.5) * 0.05;
    const p0 = mainCurve.getPointAt(bt);
    const T = mainCurve.getTangentAt(bt);
    const [e1, e2] = getPerpAxes(T);
    const az = k * 2.2 + random();
    const rad = e1.clone().multiplyScalar(Math.cos(az)).addScaledVector(e2, Math.sin(az));
    const subLen = L * (0.18 + random() * 0.14) * (1 - 0.3 * bt);
    const d0 = T.clone().addScaledVector(rad, 0.9).normalize();
    const sc = new THREE.CatmullRomCurve3([
      p0,
      p0.clone().addScaledVector(d0, subLen * 0.35).add(V3(0, subLen * 0.05, 0)),
      p0.clone().addScaledVector(d0, subLen * 0.6).add(V3(0, -subLen * 0.25, 0)),
      p0.clone().addScaledVector(d0, subLen * 0.7).add(V3(0, -subLen * 0.7, 0)),
    ], false, 'centripetal');
    B.add(taperTube(sc, s => stemR * 0.6 * (1 - 0.5 * s), tier === 'low' ? 10 : 18, 4, {
      color: () => [0.84, 0.9, 0.82],
    }), weepingStemMat);
    leafAlong(sc, 0.1, 1.0, 0.85, 0.85);
  }

  return {
    B, head: pts[3], headR: 8.5, stemR, stemMat: weepingStemMat,
    accent: [leafMat], smallMats: [weepingLeafMat],
    stats: { leaves: leafCount, branches: nSide },
  };
}

/* =========================================================================
   3. 白色小花簇 (white_spray)
   参照实拍 f88b91a0 左侧白色雏菊：花径约 5cm，两轮 ~24 片白色舌状瓣，鼓起的黄绿花心；
   分枝从主茎上部不同高度错落伸出（部分再分叉），花头朝向各异，枝上互生锯齿披针叶
   ========================================================================= */
function sprayPetalGeo() {
  // 舌状瓣：长 2.2cm 宽 0.55cm，瓣端圆钝带一点凹口，整体浅碟上翘
  return paramSurface(
    (u, v, out) => {
      const s = 2 * u - 1;
      const w = 0.28 * Math.pow(Math.sin(Math.PI * Math.min(1, v * 0.62 + 0.05)), 0.6) * (v < 0.1 ? 0.5 + 5 * v : 1);
      const notch = v > 0.9 ? -0.06 * (1 - Math.abs(s)) * (v - 0.9) * 10 : 0;
      out.set(s * w, v * 2.2 + notch, 0.18 * v * v - 0.04 * s * s);
    },
    3, 5,
    { color: (u, v) => [0.93 + 0.07 * v, 0.96 + 0.04 * v, 0.9 + 0.1 * v] },
  );
}

function sprayLeafGeo() {
  // 锯齿披针叶 长 4cm
  return paramSurface(
    (u, v, out) => {
      const s = 2 * u - 1;
      const teeth = 1.0 + 0.18 * Math.abs(Math.sin(v * Math.PI * 7));
      const w = 0.5 * Math.sin(Math.PI * Math.pow(v, 0.75)) * teeth;
      out.set(s * w, v * 4.0, -0.35 * v * v + 0.1 * s * s);
    },
    4, 6,
    { color: (u, v) => [0.84 + 0.1 * v, 0.95, 0.80] },
  );
}

function buildWhiteSpray(length, random, color, detail) {
  const tier = detail?.tier || 'high';
  const B = new Builder();
  const stemR = 0.2;

  const petalMat = new THREE.MeshPhysicalMaterial({
    color: color || 0xffffff, vertexColors: true, roughness: 0.45,
    sheen: 0.3, sheenRoughness: 0.4, sheenColor: new THREE.Color(0xffffff),
    side: THREE.DoubleSide,
  });
  petalMat.userData.role = 'petal';
  petalMat.userData.owned = true;
  applyOrganMaps(petalMat, 'petal', 0.25);
  addBacklight(petalMat, 0.35);

  const yaw = random() * TAU;
  const dx = Math.cos(yaw), dz = Math.sin(yaw);
  const mainLen = length * 0.86;
  const mainPts = [];
  for (let i = 0; i <= 6; i++) {
    const t = i / 6;
    const off = 0.04 * mainLen * t * t + 0.25 * Math.sin(t * 3);
    mainPts.push(V3(dx * off, -0.4 + t * (mainLen + 0.4), dz * off));
  }
  const mainStem = new THREE.CatmullRomCurve3(mainPts, false, 'centripetal');
  B.add(taperTube(mainStem, t => stemR * (1 - 0.3 * t), tier === 'low' ? 18 : 30, 6, {
    color: () => [0.88, 0.95, 0.85],
  }), sprayStemMat);

  const petal = sprayPetalGeo();
  const sLeaf = sprayLeafGeo();
  const disc = new THREE.SphereGeometry(0.75, tier === 'low' ? 10 : 16, 8, 0, TAU, 0, Math.PI * 0.5);
  disc.scale(1, 0.55, 1);
  const ring = new THREE.TorusGeometry(0.72, 0.12, 6, tier === 'low' ? 12 : 20);
  ring.rotateX(Math.PI / 2);
  const budGeo = new THREE.SphereGeometry(0.45, 8, 6);

  const heads = [];
  let totalPetals = 0;
  const addHead = (pos, dir, scale) => {
    const M = matAlong(pos, dir, random() * TAU, scale);
    B.add(disc, sprayCenterMat, M);
    B.add(ring, sprayBudMat, M);
    const rows = tier === 'low' ? [12] : [13, 11];
    rows.forEach((n, r) => {
      for (let p = 0; p < n; p++) {
        const pa = (p + r * 0.5) / n * TAU + (random() - 0.5) * 0.12;
        const pitch = (r ? 1.25 : 1.42) + (random() - 0.5) * 0.15;
        const pm = M.clone().multiply(new THREE.Matrix4().makeRotationY(pa)
          .multiply(new THREE.Matrix4().makeTranslation(0, 0.05 + r * 0.06, 0.55))
          .multiply(new THREE.Matrix4().makeRotationX(pitch))
          .multiply(new THREE.Matrix4().makeScale(1, r ? 0.85 : 1, 1)));
        B.add(petal, petalMat, pm);
        totalPetals++;
      }
    });
    heads.push(pos);
  };

  const branch = (curve, t0, az, spread, len, depth) => {
    const p0 = curve.getPointAt(t0);
    const T = curve.getTangentAt(t0);
    const [e1, e2] = getPerpAxes(T);
    const rad = e1.clone().multiplyScalar(Math.cos(az)).addScaledVector(e2, Math.sin(az)).normalize();
    const d = T.clone().multiplyScalar(Math.cos(spread)).addScaledVector(rad, Math.sin(spread)).normalize();
    const c = new THREE.CatmullRomCurve3([
      p0,
      p0.clone().addScaledVector(d, len * 0.5),
      p0.clone().addScaledVector(d, len * 0.85).add(V3(0, len * 0.2, 0)),
      p0.clone().addScaledVector(d, len).add(V3(0, len * 0.38, 0)),
    ], false, 'centripetal');
    B.add(taperTube(c, s => stemR * (depth ? 0.45 : 0.62) * (1 - 0.3 * s), tier === 'low' ? 8 : 14, 5, {
      color: () => [0.9, 0.96, 0.88],
    }), sprayStemMat);
    return c;
  };

  // 顶花
  addHead(mainStem.getPointAt(1), mainStem.getTangentAt(1).clone().add(V3(dx * 0.3, 0, dz * 0.3)).normalize(), 1.0);
  const nBr = tier === 'low' ? 3 : 5;
  for (let k = 0; k < nBr; k++) {
    const t0 = 0.5 + (k / nBr) * 0.42 + (random() - 0.5) * 0.04;
    const az = k * 2.4 + random() * 0.5;
    const len = length * (0.16 + 0.12 * (1 - (t0 - 0.5) / 0.42)) * (0.85 + 0.3 * random());
    const c = branch(mainStem, t0, az, 0.55 + random() * 0.3, len, 0);
    const end = c.getPointAt(1);
    const outDir = c.getTangentAt(1).clone().addScaledVector(end.clone().sub(V3(0, end.y, 0)).normalize(), 0.5).normalize();
    if (k === 1 || k === 3) {
      const bt = branch(c, 0.6, az + 1.5, 0.6, len * 0.35, 1);
      B.add(budGeo, sprayBudMat, matAlong(bt.getPointAt(1), bt.getTangentAt(1), 0, V3(1, 1.3, 1)));
    }
    addHead(end, outDir, 0.82 + 0.25 * random());
    // 分枝处一片叶
    const lp = mainStem.getPointAt(t0 - 0.02);
    B.add(sLeaf, sprayLeafMat, matYawPitch(lp, az + yaw + 0.8, 0.85, 0, 0.8 + 0.3 * random()));
  }
  // 主茎下部互生叶
  for (let l = 0; l < (tier === 'low' ? 3 : 6); l++) {
    const lt = 0.12 + l * 0.065;
    B.add(sLeaf, sprayLeafMat, matYawPitch(mainStem.getPointAt(lt), yaw + l * 2.4, 0.8, 0, 0.9 + 0.3 * random()));
  }

  return {
    B, head: heads[0], headR: 7.0, stemR, stemMat: sprayStemMat,
    accent: [petalMat], smallMats: [sprayCenterMat, sprayBudMat, sprayLeafMat],
    stats: { heads: heads.length, petals: totalPetals, buds: 2 },
  };
}

/* ---------------- 注册元数据对象 ---------------- */
export const XZS_FILLERS = {
  scabiosa_pod: {
    name: '蓝盆花果球（白）',
    tag: '精细建模',
    en: 'Scabiosa pod (white)',
    cat: 'filler',
    defLen: 50,
    colors: ['#f4f1e8', '#e9e4d6', '#ded9cb'],
    colorNames: ['米白色', '原麻白', '灰绿白'],
    note: '蓝盆花果球：直径约 4cm 蓬松星状果球：灰绿球心放射细梗、梗端白色星杯，一枝 5~7 球错落分枝。',
  },
  weeping_sprig: {
    name: '细叶垂枝',
    tag: '精细建模',
    en: 'Weeping fine-leaf sprig',
    cat: 'filler',
    defLen: 45,
    colors: ['#4f8f3a', '#5ea844', '#3d782c'],
    colorNames: ['翠绿色', '鲜翠绿', '青碧绿'],
    note: '新中式悬垂配材：主茎先向上后向一侧拱出下垂，密生细披针形叶向外向下舒展。',
  },
  white_spray: {
    name: '白色小花簇',
    tag: '精细建模',
    en: 'White spray cluster',
    cat: 'filler',
    defLen: 48,
    colors: ['#ffffff', '#faf6ee', '#f2ece0'],
    colorNames: ['纯白色', '乳白色', '浅奶白'],
    note: '多头白色小雏菊切枝：花径约 5cm，两轮约 24 片白色舌状瓣配鼓起的黄绿花心，分枝错落、花头朝向各异。',
  },
};

/* ---------------- 统一构建工厂 ---------------- */
export function buildXzsFillerPlant(type, length, seed, color, detail) {
  const def = XZS_FILLERS[type] || XZS_FILLERS.white_spray;
  const actualType = XZS_FILLERS[type] ? type : 'white_spray';
  const actualLen = length || def.defLen;
  const actualColor = color || def.colors[0];
  const random = rng((seed || 1) >>> 0);

  let r;
  if (actualType === 'scabiosa_pod') {
    r = buildScabiosaPod(actualLen, random, actualColor, detail);
  } else if (actualType === 'weeping_sprig') {
    r = buildWeepingSprig(actualLen, random, actualColor, detail);
  } else {
    r = buildWhiteSpray(actualLen, random, actualColor, detail);
  }

  const g = r.B.build();
  g.userData = {
    head: r.head,
    headR: r.headR,
    stemR: r.stemR,
    stemMat: r.stemMat,
    accent: r.accent,
    type: actualType,
    stats: r.stats,
    detailTier: detail?.tier || 'high',
    flattened: true,
    heads: [],
  };

  if (detail?.castShadowSmall === false && r.smallMats) {
    g.traverse(o => {
      if (o.isMesh && r.smallMats.includes(o.material)) {
        o.castShadow = false;
      }
    });
  }

  return g;
}
