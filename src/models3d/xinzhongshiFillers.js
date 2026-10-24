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
   直径约 3cm 的白色蓬松果球，星形苞片小几何（三角面严格控制在 ≤ 25000），
   球外沿细长灰绿色芒刺，一枝 3~5 球，分枝开张 25~45°，茎粗 0.18，2 对细长披针叶
   ========================================================================= */
function scabiosaCupGeo() {
  // 单个星状小纸质苞片小杯：低面数（5段x2段，仅20个三角面），极速高效
  return paramSurface(
    (u, v, out) => {
      const phi = u * TAU;
      const star = 1.0 + 0.32 * Math.cos(5 * phi);
      const r = (0.05 + 0.42 * v) * star;
      const h = v * 0.44;
      out.set(r * Math.cos(phi), h, r * Math.sin(phi));
    },
    5,
    2,
    {
      color: (u, v) => {
        const k = smooth(0.0, 1.0, v);
        return [0.90 + 0.10 * k, 0.94 + 0.06 * k, 0.88 + 0.12 * k];
      },
    },
  );
}

function scabiosaAwnGeo() {
  // 细长刚毛芒刺几何
  return paramSurface(
    (u, v, out) => {
      const s = 2 * u - 1;
      const w = 0.02 * (1.0 - v);
      out.set(s * w, v * 0.55, 0);
    },
    2,
    2,
    { color: () => [0.72, 0.82, 0.68] },
  );
}

function scabiosaBractGeo() {
  return paramSurface(
    (u, v, out) => {
      const s = 2 * u - 1;
      const w = 0.07 * Math.sin(Math.PI * v);
      out.set(s * w, v * 0.85, -0.12 * v * v);
    },
    3,
    3,
    { color: () => [0.82, 0.92, 0.78] },
  );
}

function buildScabiosaPod(length, random, color, detail) {
  const tier = detail?.tier || 'high';
  const B = new Builder();
  const stemLen = Math.max(24, length);
  const stemR = 0.18; // 茎粗 0.15~0.2

  const petalMat = new THREE.MeshPhysicalMaterial({
    color,
    vertexColors: true,
    roughness: 0.42,
    sheen: 0.35,
    sheenRoughness: 0.4,
    sheenColor: new THREE.Color(color),
    side: THREE.DoubleSide,
  });
  petalMat.userData.role = 'petal';
  petalMat.userData.owned = true;
  applyOrganMaps(petalMat, 'petal', 0.25);
  addBacklight(petalMat, 0.35);

  // 主茎：轻微挺拔自然弧度
  const yaw = random() * TAU;
  const dx = Math.cos(yaw), dz = Math.sin(yaw);
  const mainPts = [];
  const numPts = 6;
  for (let i = 0; i <= numPts; i++) {
    const t = i / numPts;
    const off = 0.06 * stemLen * (t * t) + 0.35 * Math.sin(t * 3.5);
    mainPts.push(V3(dx * off, -0.4 + t * (stemLen + 0.4), dz * off));
  }
  const mainStem = new THREE.CatmullRomCurve3(mainPts, false, 'centripetal');
  B.add(
    taperTube(mainStem, t => stemR * (1 - 0.35 * t), tier === 'low' ? 20 : 30, 6, {
      color: t => [0.88 + 0.12 * t, 0.95 + 0.05 * t, 0.86],
    }),
    scabiosaStemMat,
  );

  // 一枝 3~5 个球（1 个主球 + 2~4 个更开张侧枝，夹角 25~45°）
  const numSideBranches = tier === 'low' ? 2 : 2 + Math.floor(random() * 3);
  const headsList = [];

  // 主球顶头（球直径 3.0cm -> 半径 1.5cm）
  headsList.push({
    pos: mainStem.getPointAt(1),
    dir: mainStem.getTangentAt(1),
    radius: 1.5,
  });

  // 生成开张侧枝（夹角 25~45°，即 0.44~0.78 弧度）
  for (let b = 0; b < numSideBranches; b++) {
    const t0 = 0.42 + (b / numSideBranches) * 0.36 + (random() - 0.5) * 0.05;
    const p0 = mainStem.getPointAt(t0);
    const mainTan = mainStem.getTangentAt(t0);
    const [e1, e2] = getPerpAxes(mainTan);

    const bAzimuth = yaw + (b + 1) * 2.3 + (random() - 0.5) * 0.3;
    const radialDir = e1.clone().multiplyScalar(Math.cos(bAzimuth)).addScaledVector(e2, Math.sin(bAzimuth)).normalize();

    // 夹角 25°~45° 开张
    const spreadAngle = 0.45 + random() * 0.32;
    const initBranchDir = mainTan.clone().multiplyScalar(Math.cos(spreadAngle))
      .addScaledVector(radialDir, Math.sin(spreadAngle)).normalize();

    const bLen = stemLen * (0.32 + (1 - t0) * 0.42);
    const bPts = [
      p0,
      p0.clone().addScaledVector(initBranchDir, bLen * 0.4),
      p0.clone().addScaledVector(initBranchDir, bLen * 0.75).add(V3(0, bLen * 0.15, 0)),
      p0.clone().addScaledVector(initBranchDir, bLen).add(V3(0, bLen * 0.28, 0)),
    ];
    const bCurve = new THREE.CatmullRomCurve3(bPts, false, 'centripetal');
    B.add(
      taperTube(bCurve, s => (stemR * 0.75) * (1 - 0.35 * s), tier === 'low' ? 14 : 20, 5, {
        color: () => [0.90, 0.96, 0.88],
      }),
      scabiosaStemMat,
    );

    headsList.push({
      pos: bCurve.getPointAt(1),
      dir: bCurve.getTangentAt(1),
      radius: 1.45 + (random() - 0.5) * 0.1,
    });
  }

  // 构筑直径 3cm 的果球（低面数高效几何：总三角面远低于 25000）
  const cupGeo = scabiosaCupGeo();
  const awnGeo = scabiosaAwnGeo();
  const bractGeo = scabiosaBractGeo();
  let totalCups = 0;

  for (let hIdx = 0; hIdx < headsList.length; hIdx++) {
    const headInfo = headsList[hIdx];
    const HMat = matAlong(headInfo.pos, headInfo.dir, random() * TAU);
    const R_pod = headInfo.radius;

    // 灰绿球心（低面数球体）
    const coreR = R_pod * 0.7;
    const coreGeo = new THREE.SphereGeometry(coreR, tier === 'low' ? 8 : 10, tier === 'low' ? 6 : 8);
    B.add(coreGeo, scabiosaCoreMat, HMat);

    // 底部细窄总苞片（一圈 7 片）
    const numBracts = 7;
    for (let i = 0; i < numBracts; i++) {
      const ba = (i / numBracts) * TAU + (random() - 0.5) * 0.15;
      const bMat = HMat.clone().multiply(
        new THREE.Matrix4().makeRotationY(ba)
          .multiply(new THREE.Matrix4().makeRotationZ(1.25))
          .multiply(new THREE.Matrix4().makeTranslation(0, 0, -coreR * 0.8)),
      );
      B.add(bractGeo, scabiosaBractMat, bMat);
    }

    // 球面 Fibonacci 分布的小星形苞片（high 档整枝约 120 个）
    const nCupsPerHead = tier === 'high' ? Math.round(120 / headsList.length) : tier === 'medium' ? 18 : 12;
    const goldenRatio = (1 + Math.sqrt(5)) / 2;

    for (let i = 0; i < nCupsPerHead; i++) {
      const phi = (i / nCupsPerHead) * Math.PI * 0.72;
      const theta = 2 * Math.PI * i / goldenRatio;

      const sinP = Math.sin(phi);
      const cosP = Math.cos(phi);
      const normal = new THREE.Vector3(sinP * Math.cos(theta), cosP, sinP * Math.sin(theta)).normalize();

      const cupPos = normal.clone().multiplyScalar(coreR * 0.96);
      const cupM = HMat.clone().multiply(matAlong(cupPos, normal, random() * TAU, (R_pod / 1.5) * 0.95));
      B.add(cupGeo, petalMat, cupM);
      totalCups++;
    }

    // 球外沿一圈细长刚毛（芒刺），让轮廓格外蓬松
    const nAwns = tier === 'low' ? 10 : 16;
    for (let a = 0; a < nAwns; a++) {
      const aa = (a / nAwns) * TAU + (random() - 0.5) * 0.2;
      const awnDir = new THREE.Vector3(Math.cos(aa), 0.15 + (random() - 0.5) * 0.2, Math.sin(aa)).normalize();
      const awnPos = awnDir.clone().multiplyScalar(coreR * 0.98);
      const awnM = HMat.clone().multiply(matAlong(awnPos, awnDir, 0, 1.15));
      B.add(awnGeo, scabiosaAwnMat, awnM);
    }
  }

  // 茎上 2 对细长披针叶
  const leafGeo = paramSurface(
    (u, v, out) => {
      const s = 2 * u - 1;
      const w = 0.14 * Math.sin(Math.PI * Math.pow(v, 0.7));
      out.set(s * w, v * 3.4, -0.05 * v * v);
    },
    3,
    3,
    { color: () => [0.86, 0.94, 0.82] },
  );

  for (let l = 0; l < 2; l++) {
    const lt = 0.18 + l * 0.16;
    const lp = mainStem.getPointAt(lt);
    const [e1] = getPerpAxes(mainStem.getTangentAt(lt));
    const lm1 = matAlong(lp, e1, 0.2, 1.0);
    const lm2 = matAlong(lp, e1.clone().negate(), -0.2, 1.0);
    B.add(leafGeo, scabiosaBractMat, lm1);
    B.add(leafGeo, scabiosaBractMat, lm2);
  }

  const primaryHead = headsList[0].pos;

  return {
    B,
    head: primaryHead,
    headR: 1.5,
    stemR,
    stemMat: scabiosaStemMat,
    accent: [petalMat],
    smallMats: [scabiosaAwnMat, scabiosaBractMat],
    stats: { heads: headsList.length, cups: totalCups },
  };
}

/* =========================================================================
   2. 细叶垂枝 (weeping_sprig)
   主茎从原点先向上约 length*0.35，向局部 +X 拱出并下垂，末端低于起点约 length*0.2；
   强平面性（主要在 XY 平面），互生小披针叶长 1.5~2.2cm 宽 0.35cm，每 0.8cm 一片向外向下展开；
   4~6 根下垂侧枝，翠绿 #4f8f3a
   ========================================================================= */
function weepingLeafGeo() {
  return paramSurface(
    (u, v, out) => {
      const s = 2 * u - 1;
      // 长 1.8cm 宽 0.35cm，向外向下舒展微弧
      const w = 0.175 * Math.sin(Math.PI * Math.pow(v, 0.65));
      const r = s * w;
      const sag = 0.22 * v * v;
      out.set(r, v * 1.85, -sag);
    },
    3,
    3,
    {
      color: (u, v) => [0.84 + 0.16 * v, 0.94 + 0.06 * v, 0.78],
    },
  );
}

function buildWeepingSprig(length, random, color, detail) {
  const tier = detail?.tier || 'high';
  const B = new Builder();
  const stemR = 0.16;

  // 翠绿色 #4f8f3a
  const foliageColor = color || '#4f8f3a';
  const leafMat = new THREE.MeshPhysicalMaterial({
    color: foliageColor,
    vertexColors: true,
    roughness: 0.42,
    sheen: 0.25,
    sheenRoughness: 0.35,
    sheenColor: new THREE.Color(foliageColor),
    side: THREE.DoubleSide,
  });
  leafMat.userData.role = 'petal';
  leafMat.userData.owned = true;
  applyOrganMaps(leafMat, 'petal', 0.25);
  addBacklight(leafMat, 0.35);

  const L = length;
  // 主茎：原点向上约 length*0.35，向局部 +X 拱出下垂，末端低于起点约 length*0.2
  // 弯曲主要在 XY 平面，Z 仅有轻微摆动（强平面性）
  const pts = [
    V3(0, -0.4, 0),
    V3(0.04 * L, 0.20 * L, 0.01 * L),
    V3(0.16 * L, 0.35 * L, -0.02 * L),  // 达到 0.35*L 高度
    V3(0.38 * L, 0.46 * L, 0.03 * L),   // 拱顶向 +X
    V3(0.62 * L, 0.30 * L, -0.01 * L),  // 开始明显下垂
    V3(0.82 * L, 0.05 * L, 0.02 * L),
    V3(0.96 * L, -0.20 * L, -0.01 * L), // 末端低于起点约 0.2*L
  ];

  const mainCurve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
  B.add(
    taperTube(mainCurve, t => stemR * (1 - 0.5 * t), tier === 'low' ? 28 : 42, 6, {
      color: t => [0.86 + 0.14 * t, 0.94 + 0.06 * t, 0.82],
    }),
    weepingStemMat,
  );

  const singleLeaf = weepingLeafGeo();
  let leafCount = 0;

  // 主茎互生小披针叶：每 0.8cm 一片，向外向下展开
  const mainCurveLen = L * 1.35;
  const numMainLeaves = tier === 'low' ? 35 : Math.round(mainCurveLen / 0.8);

  for (let i = 0; i < numMainLeaves; i++) {
    const t = 0.08 + (i / numMainLeaves) * 0.91;
    const p = mainCurve.getPointAt(t);
    const T = mainCurve.getTangentAt(t);
    const [e1, e2] = getPerpAxes(T);

    // 互生左右展开，朝向外下
    const side = (i % 2 === 0 ? 1 : -1);
    const leafDir = e1.clone().multiplyScalar(side * 0.85).addScaledVector(T, 0.35).add(V3(0, -0.45, 0)).normalize();
    const lScale = (0.85 + random() * 0.3) * (1.0 - 0.25 * t);

    B.add(singleLeaf, leafMat, matAlong(p, leafDir, (random() - 0.5) * 0.4, lScale));
    leafCount++;
  }

  // 4~6 根下垂侧枝
  const numSideBranches = tier === 'low' ? 3 : 4 + Math.floor(random() * 3);
  for (let b = 0; b < numSideBranches; b++) {
    const bt = 0.32 + (b / numSideBranches) * 0.52;
    const bp0 = mainCurve.getPointAt(bt);
    const bTan = mainCurve.getTangentAt(bt);
    const [be1] = getPerpAxes(bTan);

    const sideSign = (b % 2 === 0 ? 1 : -0.7);
    const subLen = L * (0.24 + random() * 0.12);

    // 侧枝顺着 +X 同样自然下垂
    const subPts = [
      bp0,
      bp0.clone().add(V3(subLen * 0.4, -subLen * 0.15, be1.z * 0.8)),
      bp0.clone().add(V3(subLen * 0.75, -subLen * 0.55, be1.z * 1.2)),
      bp0.clone().add(V3(subLen * 0.95, -subLen * 0.95, be1.z * 0.6)),
    ];
    const subCurve = new THREE.CatmullRomCurve3(subPts, false, 'centripetal');
    B.add(
      taperTube(subCurve, s => (stemR * 0.65) * (1 - 0.4 * s), tier === 'low' ? 14 : 18, 5, {
        color: () => [0.88, 0.95, 0.85],
      }),
      weepingStemMat,
    );

    // 侧枝小披针叶
    const numSubLeaves = tier === 'low' ? 8 : Math.round(subLen / 0.8);
    for (let j = 0; j < numSubLeaves; j++) {
      const st = 0.1 + (j / numSubLeaves) * 0.88;
      const sp = subCurve.getPointAt(st);
      const sT = subCurve.getTangentAt(st);
      const [se1] = getPerpAxes(sT);

      const sSide = (j % 2 === 0 ? 1 : -1);
      const sDir = se1.clone().multiplyScalar(sSide * 0.85).addScaledVector(sT, 0.35).add(V3(0, -0.4, 0)).normalize();
      const sScale = (0.75 + random() * 0.25) * (1.0 - 0.25 * st);

      B.add(singleLeaf, leafMat, matAlong(sp, sDir, 0, sScale));
      leafCount++;
    }
  }

  const apexPos = pts[3];

  return {
    B,
    head: apexPos,
    headR: 8.5,
    stemR,
    stemMat: weepingStemMat,
    accent: [leafMat],
    smallMats: [weepingLeafMat],
    stats: { leaves: leafCount, branches: numSideBranches },
  };
}

/* =========================================================================
   3. 白色小花簇 (white_spray)
   白色小雏菊型多头切枝：花径 2.5~3.2cm（14~18 舌状花，浅碟形），黄绿凸起半球花心；
   复伞房分枝（主茎上部 3~4 级分叉，花梗长 3~10cm 各异，高低错落），3~5 个小花苞，4~6 片羽状细裂叶
   ========================================================================= */
function sprayPetalGeo() {
  // 单片纯白色舌状小花瓣（长 1.0cm 宽 0.35cm，略向上翘成浅碟形）
  return paramSurface(
    (u, v, out) => {
      const s = 2 * u - 1;
      const w = 0.175 * Math.sin(Math.PI * Math.pow(v, 0.55));
      const r = s * w;
      // 瓣端微内凹成碟形浅勺状
      const lift = 0.14 * Math.pow(v, 1.4);
      out.set(r, v * 1.05, lift);
    },
    3,
    3,
    {
      color: (u, v) => [0.97 + 0.03 * v, 0.99 + 0.01 * v, 0.96],
    },
  );
}

function sprayLeafGeo() {
  // 羽状细裂叶
  return paramSurface(
    (u, v, out) => {
      const s = 2 * u - 1;
      const lobes = 1.0 + 0.42 * Math.cos(s * Math.PI * 4);
      const w = 0.36 * Math.sin(Math.PI * v) * lobes;
      out.set(s * w, v * 3.2, -0.16 * v * v);
    },
    4,
    4,
    { color: () => [0.85, 0.95, 0.80] },
  );
}

function buildWhiteSpray(length, random, color, detail) {
  const tier = detail?.tier || 'high';
  const B = new Builder();
  const stemR = 0.18;

  const petalMat = new THREE.MeshPhysicalMaterial({
    color: color || 0xffffff,
    vertexColors: true,
    roughness: 0.38,
    sheen: 0.4,
    sheenRoughness: 0.35,
    sheenColor: new THREE.Color(0xffffff),
    side: THREE.DoubleSide,
  });
  petalMat.userData.role = 'petal';
  petalMat.userData.owned = true;
  applyOrganMaps(petalMat, 'petal', 0.25);
  addBacklight(petalMat, 0.35);

  // 主茎下半段挺拔微曲
  const yaw = random() * TAU;
  const dx = Math.cos(yaw), dz = Math.sin(yaw);
  const mainPts = [];
  const mSteps = 5;
  const mainStemLen = length * 0.52;

  for (let i = 0; i <= mSteps; i++) {
    const t = i / mSteps;
    const off = 0.03 * mainStemLen * (t * t) + 0.25 * Math.sin(t * 3);
    mainPts.push(V3(dx * off, -0.4 + t * (mainStemLen + 0.4), dz * off));
  }
  const mainStem = new THREE.CatmullRomCurve3(mainPts, false, 'centripetal');
  B.add(
    taperTube(mainStem, t => stemR * (1 - 0.22 * t), tier === 'low' ? 18 : 26, 6, {
      color: () => [0.88, 0.95, 0.85],
    }),
    sprayStemMat,
  );

  // 主茎互生 5 片羽状细裂叶
  const sLeaf = sprayLeafGeo();
  for (let l = 0; l < 5; l++) {
    const lt = 0.15 + l * 0.15;
    const lp = mainStem.getPointAt(lt);
    const la = yaw + l * 2.2;
    const lMat = matYawPitch(lp, la, 0.82, 0, 0.85 + random() * 0.25);
    B.add(sLeaf, sprayLeafMat, lMat);
  }

  // 复伞房花序（3~4 级不等长分叉，花梗长 3~10cm，高低错落朝向各异）
  const splitPos0 = mainStem.getPointAt(1);
  const flowerPositions = [];
  const singlePetal = sprayPetalGeo();

  // 直径约 0.8cm 的黄绿色凸起半球花心（高 0.28cm）
  const discGeo = new THREE.CylinderGeometry(0.40, 0.28, 0.26, tier === 'low' ? 8 : 12);
  discGeo.translate(0, 0.13, 0);

  let totalPetals = 0;

  // 3~4 级分枝节点生成花梗
  const branchLevels = [
    { heightFrac: 0.58, pLen: 9.2, angleOff: 0.3 },
    { heightFrac: 0.70, pLen: 7.5, angleOff: 2.1 },
    { heightFrac: 0.82, pLen: 5.4, angleOff: 4.2 },
    { heightFrac: 0.94, pLen: 3.6, angleOff: 1.2 },
  ];

  const flowerNodes = [];
  for (let lv = 0; lv < branchLevels.length; lv++) {
    const bInfo = branchLevels[lv];
    const subCount = tier === 'low' ? 2 : 2 + Math.floor(random() * 2);

    for (let sc = 0; sc < subCount; sc++) {
      const fa = bInfo.angleOff + (sc / subCount) * TAU * 0.7 + (random() - 0.5) * 0.4;
      const actualPedLen = Math.max(3.0, Math.min(10.0, bInfo.pLen + (random() - 0.5) * 3.0));
      const spread = actualPedLen * 0.72;
      const targetY = length * (0.68 + lv * 0.08) + (random() - 0.5) * 3.5;

      const fPos = V3(
        splitPos0.x + Math.cos(fa) * spread,
        targetY,
        splitPos0.z + Math.sin(fa) * spread,
      );

      // 花梗平滑曲线
      const midP = splitPos0.clone().lerp(fPos, 0.5).add(V3(
        (random() - 0.5) * 1.5,
        (random() - 0.5) * 1.2,
        (random() - 0.5) * 1.5,
      ));
      const pCurve = new THREE.CatmullRomCurve3([splitPos0, midP, fPos], false, 'centripetal');
      B.add(
        taperTube(pCurve, () => stemR * 0.42, tier === 'low' ? 10 : 14, 5, {
          color: () => [0.90, 0.96, 0.88],
        }),
        sprayStemMat,
      );

      flowerNodes.push(fPos);
    }
  }

  // 为每个花梗末梢生成雏菊花头（花径 2.5~3.2cm，14~18 舌状花）
  for (let f = 0; f < flowerNodes.length; f++) {
    const targetPos = flowerNodes[f];
    flowerPositions.push(targetPos);

    // 各异朝向（微向上自然倾侧）
    const flowerDir = V3(
      (random() - 0.5) * 0.45,
      1.0,
      (random() - 0.5) * 0.45,
    ).normalize();
    const flowerM = matAlong(targetPos, flowerDir, random() * TAU);

    // 黄绿花心凸起
    B.add(discGeo, sprayCenterMat, flowerM);

    // 14~18 片白色舌状花瓣（花径达 2.8cm）
    const nPetals = tier === 'low' ? 14 : 16;
    for (let p = 0; p < nPetals; p++) {
      const pa = (p / nPetals) * TAU + (random() - 0.5) * 0.06;
      const petM = flowerM.clone().multiply(
        new THREE.Matrix4().makeRotationY(pa)
          .multiply(new THREE.Matrix4().makeTranslation(0, 0.08, 0.38))
          .multiply(new THREE.Matrix4().makeRotationX(1.44 + (random() - 0.5) * 0.08)),
      );
      B.add(singlePetal, petalMat, petM);
      totalPetals++;
    }
  }

  // 3~5 个绿色小花苞
  const numBuds = tier === 'low' ? 3 : 4;
  const budGeo = new THREE.SphereGeometry(0.25, 7, 6);
  for (let b = 0; b < numBuds; b++) {
    const ba = (b / numBuds) * TAU + 0.6;
    const bPos = V3(
      splitPos0.x + Math.cos(ba) * 4.2,
      length * 0.74 + b * 2.0,
      splitPos0.z + Math.sin(ba) * 4.2,
    );
    const bCurve = new THREE.CatmullRomCurve3([splitPos0, bPos], false);
    B.add(taperTube(bCurve, () => stemR * 0.32, 8, 4), sprayStemMat);
    B.add(budGeo, sprayBudMat, matAlong(bPos, V3(0, 1, 0)));
  }

  const primaryHead = flowerPositions[0] || splitPos0;

  return {
    B,
    head: primaryHead,
    headR: 7.0,
    stemR,
    stemMat: sprayStemMat,
    accent: [petalMat],
    smallMats: [sprayCenterMat, sprayBudMat, sprayLeafMat],
    stats: { heads: flowerNodes.length, petals: totalPetals, buds: numBuds },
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
    note: '蓝盆花果球：直径约 3cm 白色果球，密布星形小苞片与外缘刚毛芒刺，分枝开张挺拔。',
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
    note: '多头白色小雏菊切枝：花径约 3cm，14~18 浅碟形花瓣配黄绿半球花心，复伞房高低错落。',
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
