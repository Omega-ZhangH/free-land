// 真 3D 标准切花康乃馨（Dianthus caryophyllus，单头大花型）。1 unit = 1 cm，入口点为原点，+Y 向上。
// 形态依据（花市切花照片，见 PR 描述）：
// - 花头一朵重瓣，直径约 7.5 cm，约 47 枚扇形花瓣分 5 圈：外圈近水平、瓣端略下垂，内圈直立皱缩，侧看是圆顶。
// - 每枚花瓣：窄瓣爪藏在萼筒里，上部展成扇形；瓣缘细锯齿（pinked），瓣面向缘部起伏成褶皱。
// - 萼筒：长约 3 cm 的绿色圆筒，细纵棱，顶端 5 枚尖齿；基部 2 对贴生的宽卵形小苞片（副萼）。
// - 茎：灰绿被白粉，节明显膨大；节上一对对生狭线形叶，基部合生抱茎，上下两对十字交互（decussate）。
// - 高 / 中档在次顶节带一个侧生花苞（萼筒包着，顶端露一点花色）。
import * as THREE from 'three';
import { Builder, paramSurface, taperTube, matAlong, matYawPitch, V3, rng, smooth } from '../geom.js';
import { applyOrganMaps, addBacklight, addPaleMix, paleColor } from './petal-material.js';

const TAU = Math.PI * 2;
const clamp01 = (x) => Math.min(1, Math.max(0, x));
/** 三角波：周期 1，0 → 1 → 0，用来做锐利的锯齿 / 萼齿 */
const tri = (x) => 1 - Math.abs((((x % 1) + 1) % 1) * 2 - 1);
/** 0–1 的确定性伪随机（几何缓存友好，不消耗 rng） */
const hash1 = (x) => {
  const t = Math.sin(x * 127.1 + 311.7) * 43758.5453;
  return t - Math.floor(t);
};

// 共用材质（与 roseCut 相同的做法：茎 / 叶 / 萼按模块共享，花瓣每枝单独一份以便换色）
const stemMat = new THREE.MeshStandardMaterial({ color: 0x7f9c80, roughness: 0.72, vertexColors: true });
const leafMat = new THREE.MeshStandardMaterial({ color: 0x7c9a82, roughness: 0.66, vertexColors: true });
applyOrganMaps(leafMat, 'leaf', 0.45);
// 萼筒 / 副萼共用材质：不放进 accent，换色不碰它；花头缩放只缩放花瓣（与 roseCut 的萼片一致）
const calyxMat = new THREE.MeshStandardMaterial({ color: 0x739467, roughness: 0.62, vertexColors: true });

/* ---------------- 花瓣 ---------------- */

/**
 * 一枚花瓣，直接在花轴柱坐标里生成（会绕花心包裹），花头局部坐标：萼筒基部为原点，+Y 为花轴。
 * o: { phi 方位, base [rho, y] 瓣爪起点, len 瓣长, a0/a1 中线与花轴夹角（瓣基 / 瓣端）, wid 瓣缘宽,
 *      teeth 锯齿数, tooth 齿深, ruffle 褶皱幅度, waves 褶皱波数, phase 随机相位, k 圈层 0 内 → 1 外, nu, nv }
 */
export function carnationPetal(o) {
  const S = 24;
  const rho = new Float32Array(S + 1);
  const ys = new Float32Array(S + 1);
  rho[0] = o.base[0];
  ys[0] = o.base[1];
  // 中线：瓣爪 (v < 0.3) 几乎贴着花轴向上，出萼后按 a0 → a1 逐渐外展
  for (let i = 1; i <= S; i++) {
    const v = (i - 0.5) / S;
    const open = smooth(0.18, 0.45, v);
    const blade = Math.pow(clamp01((v - 0.3) / 0.7), 1.3);
    const a = 0.12 * (1 - open) + open * (o.a0 + (o.a1 - o.a0) * blade);
    // 内圈瓣端向花心收拢（a < 0），但不越过花轴
    rho[i] = Math.max(0.06, rho[i - 1] + (Math.sin(a) * o.len) / S);
    ys[i] = ys[i - 1] + (Math.cos(a) * o.len) / S;
  }
  const at = (arr, v) => {
    const f = v * S;
    const i = Math.min(S - 1, Math.floor(f));
    const t = f - i;
    return arr[i] * (1 - t) + arr[i + 1] * t;
  };
  // 行向分布：瓣爪只给一两行，行集中在瓣缘（褶皱和锯齿都在上部）
  const vmap = (v) => 1 - Math.pow(1 - v, 1.6);
  const surf = (u, vRaw, out) => {
    const v = vmap(vRaw);
    const s = 2 * u - 1;
    const e = Math.abs(s);
    // 扇形轮廓：窄瓣爪 → 楔形展开 → 上缘近平截、两角圆钝
    const fan = 0.07 + 0.93 * Math.pow(smooth(0.12, 0.95, v), 0.85);
    const corner = 1 - 0.22 * Math.pow(e, 6) * smooth(0.8, 1, v);
    const halfW = 0.5 * o.wid * fan * corner;
    // 两角略短，上缘成浅弧（锯齿在 pinkEdge 里另加）
    const lenScale = 1 - 0.07 * e * e;
    const vv = v * lenScale;
    let r = at(rho, Math.min(1, vv));
    let y = at(ys, Math.min(1, vv));
    // 中线方向与瓣面法线（在 rho-y 平面内）
    const dv = 0.02;
    const r2 = at(rho, Math.min(1, vv + dv)) - at(rho, Math.max(0, vv - dv));
    const y2 = at(ys, Math.min(1, vv + dv)) - at(ys, Math.max(0, vv - dv));
    const dl = Math.hypot(r2, y2) || 1;
    const nR = -y2 / dl; // 法线：外圈花瓣（水平）指向 +y，内圈（直立）指向花心
    const nY = r2 / dl;
    // 褶皱：横向 waves 个波，越靠瓣缘越大；再叠一层更碎的小皱
    const rim = Math.pow(smooth(0.3, 1, v), 1.4);
    const wave =
      Math.sin(Math.PI * o.waves * s + o.phase) +
      0.15 * Math.sin(Math.PI * (o.waves * 1.7) * s + o.phase * 1.7 + v * 3);
    const crinkle = o.ruffle * rim * wave;
    // 横向微凹（杯状）：瓣缘两侧略向上翘，内圈更明显
    const cup = (0.18 + 0.25 * (1 - o.k)) * e * e * o.wid * 0.35 * smooth(0.2, 1, v);
    // 外圈瓣端下垂
    const droop = o.k > 0.7 ? (o.k - 0.7) / 0.3 : 0;
    y -= droop * 0.5 * Math.pow(smooth(0.5, 1, v), 2);
    r += nR * (crinkle - cup);
    y += nY * (crinkle - cup);
    // 宽度沿圆周方向展开（角度 = 弧长 / 半径），内圈最多包住约 ±70°
    const th = o.phi + Math.max(-1.25, Math.min(1.25, (s * halfW) / Math.max(0.35, r)));
    out.set(r * Math.cos(th), y, r * Math.sin(th));
  };
  const g = paramSurface(surf, o.nu, o.nv, {
    thickness: 0.03,
    color: (u, vRaw, back) => {
      const v = vmap(vRaw);
      // 瓣基泛白（花喉），内圈略暗（被外圈遮挡），背面略暗；系数都 ≥ 0.8，换色不发灰
      const depth = 0.86 + 0.14 * o.k;
      const g = 0.92 + 0.08 * smooth(0.2, 0.8, v);
      const c = [1, 1, 1].map((x) => x * depth * g * (back ? 0.9 : 1));
      const pale = back ? 0 : 0.3 * (1 - smooth(0.05, 0.28, v));
      return paleColor(c, pale);
    },
  });
  pinkEdge(g, surf, o);
  return g;
}

/**
 * 瓣缘细锯齿（pinked）：曲面生成并算好法线之后，再把最后一行顶点沿瓣面切向（v 方向）前后错开，
 * 形成齿尖 / 齿谷。这样法线仍取自平滑的曲面，齿不会把光照切成碎片。齿深逐齿略有随机。
 */
function pinkEdge(g, surf, o) {
  const pos = g.attributes.position;
  const uv = g.attributes.uv;
  const a = V3();
  const b = V3();
  for (let i = 0; i < pos.count; i++) {
    if (uv.getY(i) < 0.9999) continue;
    const u = uv.getX(i);
    const ti = Math.floor(u * o.teeth - 0.5);
    const irregular = 0.6 + 0.8 * hash1(ti * 7.13 + o.phase * 3.1);
    const shape = (tri(u * o.teeth) - 0.5) * 2 * irregular;
    const edgeFade = Math.min(1, Math.min(u, 1 - u) * o.teeth * 0.9 + 0.3);
    surf(u, 1, a);
    surf(u, 0.97, b);
    a.sub(b)
      .normalize()
      .multiplyScalar(shape * o.tooth * edgeFade);
    pos.setXYZ(i, pos.getX(i) + a.x, pos.getY(i) + a.y, pos.getZ(i) + a.z);
  }
  pos.needsUpdate = true;
}

/** 圈层表：[片数, 瓣长, 起始外展角, 瓣端外展角, 瓣缘宽, 锯齿数, 褶皱幅度, 褶皱波数, 瓣基半径, 瓣基高度] */
const RINGS = [
  [7, 2.5, 0.04, -0.12, 1.75, 5, 0.24, 2.6, 0.14, 2.5],
  [9, 2.9, 0.18, 0.55, 2.1, 7, 0.3, 2.3, 0.22, 2.55],
  [10, 3.15, 0.45, 1.02, 2.6, 8, 0.34, 1.9, 0.3, 2.62],
  [10, 3.45, 0.8, 1.42, 3.0, 9, 0.38, 1.7, 0.38, 2.68],
  [10, 3.7, 1.1, 1.66, 3.3, 10, 0.4, 1.5, 0.44, 2.72],
];

function addHeadPetals(B, mat, H, random, ps) {
  let petals = 0;
  RINGS.forEach(([n, len, a0, a1, wid, teeth0, ruffle, waves, br, by], ring) => {
    const k = ring / (RINGS.length - 1);
    // 段数随画质缩放；锯齿数跟着 u 段数走（每齿至少两格，齿形才是真的几何）
    const nu = Math.max(8, Math.round(teeth0 * 2 * ps));
    const teeth = Math.max(4, Math.floor(nu / 2));
    const nv = Math.max(4, Math.round([6, 7, 8, 8, 9][ring] * ps));
    const offset = ring * 0.62;
    for (let i = 0; i < n; i++) {
      const phi = offset + (i / n) * TAU + (random() - 0.5) * 0.18;
      const jitter = 0.92 + random() * 0.16;
      const g = carnationPetal({
        phi,
        base: [br, by - random() * 0.1],
        len: len * jitter,
        a0: a0 + (random() - 0.5) * 0.12,
        a1: a1 + (random() - 0.5) * 0.16,
        wid: wid * (0.9 + random() * 0.2),
        teeth,
        tooth: 0.07 + 0.025 * k,
        ruffle: ruffle * 0.8 * (0.8 + random() * 0.4),
        waves: waves * 1.1 + random() * 0.7,
        phase: random() * TAU,
        k,
        nu,
        nv,
      });
      B.add(g, mat, H);
      petals++;
    }
  });
  return petals;
}

/* ---------------- 萼筒、副萼、花苞 ---------------- */

/** 圆筒形萼筒：长 len，半径 r，10 条细纵棱（齿中脉 + 齿间各一条），顶端 5 枚尖齿（齿在同一张曲面上，由顶边高度起伏形成） */
function calyxTube(len, r, toothLen, seg) {
  const nu = seg; // 环向段数：10 的倍数（5 齿、10 棱都落在网格上）
  return paramSurface(
    (u, v, out) => {
      const th = u * TAU;
      const toothH = toothLen * Math.pow(tri(u * 5 + 0.5), 1.6);
      const y = v * (len + toothH);
      const t = y / len;
      // 基部收窄接茎，中段直筒，上部略张开，齿尖略向内贴住花瓣
      let rr = r * (0.62 + 0.38 * smooth(0, 0.35, t)) * (1 + 0.1 * smooth(0.55, 1, t));
      rr *= 1 - 0.1 * smooth(1, 1.25, t);
      rr *= 1 + 0.04 * Math.cos(th * 10);
      out.set(rr * Math.cos(th), y, rr * Math.sin(th));
    },
    nu,
    9,
    {
      thickness: 0.04,
      color: (u, v, back) => {
        const rib = 0.5 + 0.5 * Math.cos(u * TAU * 10);
        const k = (0.86 + 0.1 * v + 0.05 * rib) * (back ? 0.8 : 1);
        return [k, k, k * 0.97];
      },
    },
  );
}

/** 副萼小苞片：宽卵形、先端短尖，贴在萼筒基部（在萼筒柱坐标里生成，弧形包住萼筒） */
function epicalyxBract(phi, r0, len, halfAng, y0) {
  return paramSurface(
    (u, v, out) => {
      const s = 2 * u - 1;
      // 宽卵形：中下部最宽，先端收成短尖
      const w = Math.pow(Math.sin(Math.PI * Math.min(1, 0.2 + 0.8 * v)), 0.45) * (1 - Math.pow(v, 4));
      const th = phi + s * halfAng * w;
      const rr = r0 * (1 + 0.3 * v) + 0.2 * Math.pow(v, 3) + 0.03;
      out.set(rr * Math.cos(th), y0 + v * len, rr * Math.sin(th));
    },
    5,
    5,
    { thickness: 0.035, color: (u, v, back) => (back ? [0.9, 0.95, 0.88] : [0.92 + 0.08 * v, 0.97, 0.9]) },
  );
}

function addCalyx(B, H, segScale) {
  const seg = Math.max(20, Math.round((40 * segScale) / 10) * 10);
  B.add(calyxTube(2.7, 0.52, 0.5, seg), calyxMat, H);
  // 两对副萼：内对稍长，外对稍短，十字交错，贴住萼筒基部
  const pairs = [
    [0.35, 0.95, 0.62, 0.02],
    [0.35 + Math.PI / 2, 0.72, 0.7, -0.08],
  ];
  for (const [phi, len, half, y0] of pairs) {
    for (const off of [0, Math.PI]) B.add(epicalyxBract(phi + off, 0.34, len, half, y0), calyxMat, H);
  }
}

/** 侧生花苞：萼筒包住，顶端露出一小撮扭成锥形的花瓣尖 */
function budGeo() {
  return paramSurface(
    (u, v, out) => {
      const th = u * TAU;
      const twist = th + v * 1.4;
      const rr = 0.36 * Math.pow(Math.max(0, 1 - v), 0.7) * (1 + 0.12 * Math.cos(twist * 5));
      out.set(rr * Math.cos(twist), v * 0.9, rr * Math.sin(twist));
    },
    15,
    4,
    { thickness: 0.03, color: (u, v) => paleColor([0.85 + 0.15 * v, 0.85 + 0.15 * v, 0.85 + 0.15 * v], 0) },
  );
}

function addBud(B, stem, tNode, yaw, petalMat) {
  const p = stem.getPointAt(tNode);
  const out = V3(Math.cos(yaw), 0, Math.sin(yaw));
  const up = V3(0, 1, 0);
  // 花梗：从节上斜出约 25°，上段转直，长约 7 cm
  const pedicel = new THREE.CatmullRomCurve3([
    p.clone(),
    p.clone().addScaledVector(out, 1.4).addScaledVector(up, 2.6),
    p.clone().addScaledVector(out, 2.4).addScaledVector(up, 6.8),
  ]);
  B.add(
    taperTube(pedicel, (t) => 0.16 - 0.03 * t, 14, 6),
    stemMat,
  );
  const end = pedicel.getPointAt(1);
  const dir = pedicel.getTangentAt(1);
  const M = matAlong(end, dir, yaw);
  B.add(calyxTube(1.7, 0.4, 0.45, 20), calyxMat, M); // 花苞萼筒
  for (const off of [0, Math.PI]) B.add(epicalyxBract(off + yaw, 0.26, 0.6, 0.9, 0), calyxMat, M);
  B.add(budGeo(), petalMat, M.clone().multiply(new THREE.Matrix4().makeTranslation(0, 1.75, 0)));
}

/* ---------------- 茎、节、叶 ---------------- */

/** 膨大的节：纺锤形环，套在茎上（颜色略浅）；顶部带一圈合生叶基形成的短鞘 */
function nodeGeo(r) {
  const pts = [];
  const N = 7;
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const bulge = Math.sin(Math.PI * t);
    pts.push(new THREE.Vector2(r * (0.92 + 0.5 * Math.pow(bulge, 0.8)), -0.45 + 0.9 * t));
  }
  const g = new THREE.LatheGeometry(pts, 10);
  const col = new Float32Array(g.attributes.position.count * 3).fill(0.95);
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

/** 狭线状披针形叶：V 形对折，基部抱茎，向外拱、叶尖下垂 */
function leafGeo(len, wid, segScale) {
  return paramSurface(
    (u, v, out) => {
      const s = 2 * u - 1;
      // 基部稍宽（抱茎），中部等宽，先端渐尖
      const w = 0.5 * wid * (0.75 + 0.35 * smooth(0, 0.12, v)) * Math.pow(1 - Math.pow(v, 2.2), 0.8);
      const x = s * w;
      const fold = Math.abs(s) * w * 0.55;
      const arch = -0.3 * len * Math.pow(v, 2.2);
      out.set(x, v * len * (1 - 0.08 * v), fold + arch + 0.25 * (1 - smooth(0, 0.1, v)) * Math.abs(s));
    },
    4,
    Math.max(6, Math.round(10 * segScale)),
    {
      thickness: 0.035,
      color: (u, v, back) => {
        const mid = 1 - Math.abs(2 * u - 1);
        const k = (0.88 + 0.08 * mid + 0.04 * v) * (back ? 1.04 : 1);
        return [k * 0.97, k, k];
      },
    },
  );
}

function stemCurve(stemLen, random) {
  const j = () => (random() - 0.5) * 0.5;
  return new THREE.CatmullRomCurve3(
    [V3(0, -0.4, 0), V3(j(), stemLen * 0.35, j()), V3(j(), stemLen * 0.7, j()), V3(j() * 0.6, stemLen, j() * 0.6)],
    false,
    'centripetal',
  );
}

/* ---------------- 整枝 ---------------- */

function buildCarnation(length, random, color, detail) {
  const ps = detail?.petalScale ?? 1;
  const ls = detail?.leafScale ?? 1;
  const tier = detail?.tier || 'high';
  const B = new Builder();
  // 茎长：花头（萼筒 2.75 + 花瓣约 3.5）顶端约等于 length，与旧程序模型（茎 = length - 5.5）同口径
  const stemLen = Math.max(14, length - 5.8);
  const stem = stemCurve(stemLen, random);
  B.add(
    taperTube(stem, (t) => 0.27 - 0.06 * t, Math.max(20, Math.round(36 * ps)), 9, {
      color: (t) => [0.9 + 0.1 * t, 0.95 + 0.05 * t, 0.95 + 0.05 * t],
    }),
    stemMat,
  );

  const petalMat = new THREE.MeshPhysicalMaterial({
    color,
    vertexColors: true,
    roughness: 0.6,
    sheen: 0.2,
    sheenRoughness: 0.55,
    sheenColor: new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.45),
    // setPlantColor / setHeadColor 会把颜色同时写进 emissive，所以强度保持很低
    emissive: new THREE.Color(color),
    emissiveIntensity: 0.03,
  });
  petalMat.userData.role = 'petal';
  petalMat.userData.owned = true;
  applyOrganMaps(petalMat, 'petal', 0.3);
  addBacklight(petalMat, 0.3);
  addPaleMix(petalMat);

  // 节：约每 6.5 cm 一节（从 4 cm 起，顶节离萼筒至少 4 cm）
  const nodeYs = [];
  for (let y = 4; y < stemLen - 4; y += 6.5) nodeYs.push(y);
  const tOfY = (y) => Math.min(0.999, Math.max(0, (y + 0.4) / (stemLen + 0.4)));
  const node = nodeGeo(0.25);
  for (const y of nodeYs) {
    const t = tOfY(y);
    B.add(node, stemMat, matAlong(stem.getPointAt(t), stem.getTangentAt(t)));
  }
  // 叶：每节一对对生，上下两对十字交互；低档 / 中档从下往上减掉（下部本来就在瓶里）
  const pairCount = Math.max(2, Math.min(nodeYs.length, 7, Math.round(nodeYs.length * ls)));
  const yaw0 = random() * TAU;
  let leaves = 0;
  nodeYs.forEach((y, i) => {
    if (i < nodeYs.length - pairCount) return;
    const t = tOfY(y);
    const p = stem.getPointAt(t);
    const up = 1 - i / Math.max(1, nodeYs.length - 1); // 0 顶节 → 1 底节
    const len = 5.2 + 3.4 * up;
    const geo = leafGeo(len, 0.62 + 0.12 * up, ls);
    for (const side of [0, Math.PI]) {
      const yaw = yaw0 + (i % 2) * (Math.PI / 2) + side + (random() - 0.5) * 0.2;
      B.add(geo, leafMat, matYawPitch(p.clone().add(V3(0, 0.25, 0)), yaw, 0.42 + 0.2 * up + random() * 0.1, 0, 1));
      leaves++;
    }
  });

  // 花头：沿茎顶切线
  const top = stem.getPointAt(1);
  const H = matAlong(top, stem.getTangentAt(1), random() * TAU);
  addCalyx(B, H, ps);
  const petals = addHeadPetals(B, petalMat, H, random, ps);

  // 侧生花苞：挂在次顶节，朝向与顶对叶错开
  let buds = 0;
  if (tier !== 'low' && nodeYs.length >= 2) {
    const iNode = nodeYs.length - 2;
    addBud(B, stem, tOfY(nodeYs[iNode]), yaw0 + ((iNode % 2) * Math.PI) / 2 + Math.PI / 4, petalMat);
    buds = 1;
  }

  const headCenter = V3(0, 4.2, 0).applyMatrix4(H);
  return {
    B,
    head: headCenter,
    headR: 3.6,
    stemR: 0.27,
    accent: [petalMat],
    smallMats: [leafMat, calyxMat],
    stats: { heads: 1, petals, buds, leaves, nodes: nodeYs.length },
  };
}

export const CARNATION = {
  carnation: {
    name: '康乃馨',
    tag: '精细建模',
    en: 'Carnation · true 3D',
    cat: 'main',
    defLen: 40,
    colors: ['#c4233a', '#f2a0b5', '#f6f3ee', '#f0d15a', '#e87830', '#a56cb0'],
    colorNames: ['红色', '粉色', '白色', '黄色', '橙色', '紫色'],
    note: '标准切花康乃馨（单头大花型）：约 47 枚扇形花瓣，瓣缘细锯齿并起伏成褶皱；圆筒形萼筒带 5 齿和副萼；灰绿茎节膨大，节上对生狭叶。高 / 中画质带一个侧生花苞。',
  },
};

export function buildCarnationPlant(type, length, seed, color, detail) {
  const def = CARNATION[type] || CARNATION.carnation;
  const r = buildCarnation(length || def.defLen, rng((seed || 1) >>> 0), color || def.colors[0], detail);
  const g = r.B.build();
  g.userData = {
    head: r.head,
    headR: r.headR,
    stemR: r.stemR,
    stemMat,
    accent: r.accent,
    type,
    stats: r.stats,
    detailTier: detail?.tier || 'high',
    // 所有网格都直接挂在根上（物理弯曲只变形根下网格）；花头缩放走 setHeadScale 的按簇缩放
    flattened: true,
    heads: [],
  };
  if (detail?.castShadowSmall === false) {
    g.traverse((o) => {
      if (o.isMesh && r.smallMats.includes(o.material)) o.castShadow = false;
    });
  }
  return g;
}
