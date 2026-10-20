// 真 3D 装饰型大丽花（Dahlia, informal decorative / 半仙人掌型，花市切花）。1 unit = 1 cm，入口点为原点，+Y 向上。
// 形态依据（作品原图 + Wikimedia Commons 切花图，参考图只留本地，不进仓库）：
// - v11（绒球型）：花头接近整球，直径约 9.9 cm；140 枚舌状花按黄金角（137.5°）螺旋排布，瓣径按序号平滑 0.8 → 2.4 cm，
//   瓣基极角按累计瓣面积分配（√i 的面积加权推广），相邻瓣盖住内圈瓣根约 30%。每片是圆鼓的实心勺（鼓背 + 亮杯沿 +
//   深色凹口，口里压到 0.14–0.22 亮度）；勺口在花心 2–3 圈沿法线朝前（正面见整个圆口），往外连续转向花心，
//   外圈转到约 80°，只露越来越窄的月牙。高档杯沿 16 边。
// - v13（以 v11 为底）：每片是向里卷的浅勺——椭圆 / 水滴形口（长宽约 1 : 1.5，长轴指向花心），只有背向花心那半边的
//   加厚圆边高起发亮，朝花心一侧压低并进瓣背；口底是同色系深一档（瓣色 × 0.12–0.15，花心色段更深）；横截面 16 段光滑瓣背；
//   花头沿轴拉长（SQ 1.10–1.19）、瓣排到约 159°，三档厚宽比 0.97–0.99；固定种子 rng(12345) 瓣大小 ±8%、角度抖动；
//   外圈 4 片沿法线前后错开 2–3 mm；整朵花头偏斜 2.5°。
// - v14：外圈口转过切面（gam 最大约 115°），侧看只见一层压一层的瓣背；花心几圈保持朝前；外圈瓣略放大排密、花托缩小并改暗玫红（×0.3）；
//   瓣形改平滑水滴（无折线），高档瓣背多一环；口底只比外缘暗一档（×0.38–0.42）；去掉自发光；花头偏斜改绕局部 X 轴。
// - v15：转角 gam = 115°·smooth(0.1, 0.55, g)：花心约 3.5–4°（同 v13），侧面那几圈转过切面约 25°；外圈瓣加宽 13%（黄金角螺旋相邻排
//   天然相差约半个瓣距，下一排压上一排接缝）；口底系数随色段 0.26 → 0.42（花心深、往外渐亮）；Rs/SQ 按 seed 3/7/11 只卡宽度校准。
// - 颜色：中心深、往外越来越浅——花心和内层瓣杏橙色，中层过渡，外层瓣桃粉；瓣基暖黄橙，瓣尖偏粉偏浅。
// - 花背一圈绿色反卷总苞片。
// - 茎粗（约 1.3 cm）、中空，花下一段长花梗；中下部两节对生一回羽状复叶，3–5 片卵形小叶，钝锯齿，深绿。
// - 高 / 中档在上节叶腋带一个绿色球形花苞。
// - v16：花头 2.5° 偏斜改绕植株水平 X 轴；低档 68 片、外圈更小；赤道附近几圈再加宽 8%；花心几圈缩小 10% 拉开间距；口底按渲染实测调到 V≈0.45–0.5；Rs/SQ 每档重新网格搜索
// - v17：花托改为瓣背同色暗一档，缝里看上去像阴影
import * as THREE from 'three';
import { Builder, paramSurface, taperTube, matAlong, V3, rng, smooth } from '../geom.js';
import { applyOrganMaps, addPaleMix } from './petal-material.js';

const TAU = Math.PI * 2;
const GOLDEN = Math.PI * (3 - Math.sqrt(5)); // 137.508°
const tri = (x) => 1 - Math.abs((((x % 1) + 1) % 1) * 2 - 1);

// 茎 / 叶 / 苞片材质按模块共享；花瓣每枝一份以便换色
const stemMat = new THREE.MeshStandardMaterial({ color: 0x5f8a4c, roughness: 0.6, vertexColors: true });
const leafMat = new THREE.MeshStandardMaterial({ color: 0x31592d, roughness: 0.62, vertexColors: true, side: THREE.DoubleSide });
applyOrganMaps(leafMat, 'leaf', 0.45);
const bractMat = new THREE.MeshStandardMaterial({ color: 0x4f7a3c, roughness: 0.65, vertexColors: true });
const pithMat = new THREE.MeshStandardMaterial({ color: 0xd8dcc0, roughness: 0.9 });

/** 由局部 +Y（dir）和大致的 +Z（正面朝向 zHint）构造姿态矩阵 */
function basis(pos, dir, zHint, scale = 1) {
  const y = dir.clone().normalize();
  const z = zHint.clone().addScaledVector(y, -zHint.dot(y));
  if (z.lengthSq() < 1e-6) z.set(1, 0, 0).addScaledVector(y, -y.x);
  z.normalize();
  const x = new THREE.Vector3().crossVectors(y, z);
  const m = new THREE.Matrix4().makeBasis(x, y, z);
  m.scale(V3(scale, scale, scale));
  m.setPosition(pos);
  return m;
}

/* ---------------- 花瓣（实心卷杯：外壳、亮杯沿、暗杯口） ---------------- */

/**
 * v10：一枚卷起来的小杯（实心外形）：局部 +Y 为杯轴，杯口在外端（+Y）正中、朝外；杯底封死。
 * 外形是圆鼓的短桶（宽 1、高约 1）；顶部一圈亮杯沿（比瓣背亮一档）往里卷，包着一个圆形、下凹的深色杯口，
 * 杯口宽约瓣宽 60%，口里压暗到约 0.4（≥50%）。
 */
function petalGeo(nu, nv, tint = [1, 1, 1], mouthK = 0.42) {
  // v13：向里卷的浅勺（不是圆环 / 管子）。局部 +Y 为勺口朝向，+Z 为背向花心（away）。
  // 勺口是椭圆 / 水滴形，长轴沿 Z（指向花心），长宽比约 1.5；横截面 ≥ 16 段，瓣背是光滑鳞片状穹顶。
  // 勺沿只在背向花心那半边（+Z）高起、加厚、发亮；朝花心那半边（-Z）压低、并进瓣背，被前一片瓣盖住。
  const seg = Math.max(16, nu);
  const rings = Math.max(2, nv);
  const pos = [], col = [], idx = [];
  const push = (x, y, z, k) => { pos.push(x, y, z); col.push(tint[0] * k, tint[1] * k, tint[2] * k); };
  const RX = 0.48, RZ = 0.8; // v14：长 0.8×1.72=1.38、最宽约 0.87，按瓣缩放后口长宽约 1.5
  // 每个角度 a：Z 方向 sin(a)，水滴形——背向花心一端更圆更宽，朝花心一端略收尖
  const shape = (a) => {
    const c = Math.cos(a), sn = Math.sin(a);
    // v14：平滑水滴（无折线）：朝花心一端圆头收窄、缩短，背向花心一端圆满
    return [RX * c * (1 - 0.09 * (1 - sn)), RZ * sn * (0.86 + 0.14 * sn)];
  };
  const hiK = (a) => 0.5 + 0.5 * Math.sin(a); // 0 朝花心 → 1 背向花心
  const ring = (f, yOf, kOf) => {
    const start = pos.length / 3;
    for (let q = 0; q < seg; q++) {
      const a = (TAU * q) / seg;
      const [x, z] = shape(a);
      push(x * f, yOf(a), z * f, kOf(a));
    }
    return start;
  };
  const strip = (r0, r1) => {
    for (let q = 0; q < seg; q++) {
      const n = (q + 1) % seg;
      idx.push(r0 + q, r0 + n, r1 + q, r0 + n, r1 + n, r1 + q);
    }
  };
  // 瓣背：光滑穹顶（底极点 → 最宽处）
  push(0, -0.4, 0.05, 0.8);
  const rs = [];
  for (let j = 1; j <= rings; j++) {
    const t = (Math.PI / 2) * (j / rings);
    const f = Math.sin(t);
    rs.push(ring(f, (a) => -0.4 * Math.cos(t) + 0.06 * hiK(a) * f, () => 0.8 + 0.12 * f));
  }
  for (let q = 0; q < seg; q++) idx.push(0, rs[0] + (q + 1) % seg, rs[0] + q);
  for (let j = 0; j + 1 < rs.length; j++) strip(rs[j], rs[j + 1]);
  // 加厚圆边：外侧上卷 → 顶 → 内侧下翻（圆滚截面）；高度和亮度都随 hiK 从朝花心侧渐升到背向花心侧
  const lipY = (a) => 0.04 + 0.2 * hiK(a);
  const lipB = ring(0.88, (a) => lipY(a) + 0.05, (a) => 0.9 + 0.24 * hiK(a));
  const lipC = ring(0.76, (a) => lipY(a) + 0.0, (a) => 0.68 + 0.26 * hiK(a));
  strip(rs[rs.length - 1], lipB);
  strip(lipB, lipC);
  // 浅勺口：同色系深一档（瓣色 × 0.2 左右，花心色段本身更深），口底仍是瓣面
  const m0 = ring(0.5, (a) => 0.1 + 0.12 * hiK(a), () => mouthK); // 口底由花心深色向外圈渐亮，同色相
  strip(lipC, m0);
  const mc = pos.length / 3;
  push(0, 0.07, 0.06, mouthK * 0.9);
  for (let q = 0; q < seg; q++) idx.push(m0 + q, m0 + (q + 1) % seg, mc);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// 中心深、往外越来越浅：花心 / 内层瓣推到杏橙色，中层过渡，外层保持所选桃粉
const APRICOT = new THREE.Color(0xe0702a);
const BANDS = 6;
function bandTints(color) {
  const base = new THREE.Color(color);
  const deep = [APRICOT.r / base.r, APRICOT.g / base.g, APRICOT.b / base.b].map((x) => Math.min(1, x));
  const out = [];
  for (let b = 0; b < BANDS; b++) {
    const k = smooth(0.12, 0.92, (b + 0.5) / BANDS); // 0 花心 → 1 外圈
    out.push(deep.map((d) => d + (1 - d) * k));
  }
  return { out, deep };
}

function addHead(B, mat, H, random, tier, color) {
  // 花头有轻微真实偏斜，茎和花面朝向仍由调用方决定。
  // v16：偏斜 2.5° 改为绕植株坐标的水平 X 轴（花头微微点头），不随花头自转方向变化，三个种子的宽度更稳定
  {
    const C = V3(0, 1.7, 0).applyMatrix4(H);
    H = new THREE.Matrix4().makeTranslation(C.x, C.y, C.z)
      .multiply(new THREE.Matrix4().makeRotationX(2.5 * Math.PI / 180))
      .multiply(new THREE.Matrix4().makeTranslation(-C.x, -C.y, -C.z))
      .multiply(H);
  }
  // 按黄金角 Vogel 螺旋排布，保持 140–160 枚短胖胶囊互相挤压。
  const N = tier === 'high' ? 140 : tier === 'medium' ? 112 : 68; // v16：低档 68 片、外圈更小（瓣径 0.8→2.1 cm），面数 < 14k
  const nu = 16; // 三档都保留 16 段以上的圆滚横截面
  // 两个纵向环已经足够形成连续圆滑的背部与勺口；横截面仍保持 16 段。
  const nv = tier === 'high' ? 4 : tier === 'medium' ? 3 : 2; // v16：低档瓣背 2 环、换成更多片（轮廓更匀，宽度更稳） // v14：瓣背沿长度方向多一环（高档）
  const { out: tints, deep } = bandTints(color);
  // 花瓣自身的大小与角度抖动固定，植株 seed 只影响茎叶等其他器官。
  const shapeRng = rng(12345);
  // 花心整体再深一档
  // v7：花心 → 外圈约两档明度渐变（花心约 0.55，外圈 1.0）
  for (let b = 0; b < BANDS; b++) {
    const k = 0.55 + 0.45 * Math.pow(b / (BANDS - 1), 0.8);
    tints[b] = tints[b].map((x) => x * k);
  }
  const mouthKs = tints.map((_, b) => (b === 0 ? 0.39 : 0.33 + 0.09 * (b / (BANDS - 1)))); // v16：口底最内一档 0.39、其余 0.33 → 外圈 0.42（花心几圈渲染实测 V 0.45–0.5）
  const geos = tints.map((t, b) => petalGeo(nu, nv, t, mouthKs[b]));
  const Rs = tier === 'high' ? 4.04 : tier === 'medium' ? 4.04 : 4.24; // v16：花头偏斜改绕水平 X 轴后重新网格搜索 // v15：按 seed 3 / 7 / 11 网格搜索，只卡宽度 9.6–10 // v15：按 seed 3 / 7 / 11 网格搜索，只卡宽度 // v14：按 seed 3 / 7 / 11 网格搜索校准直径与厚宽比
  const SQ = tier === 'high' ? 1.09 : tier === 'medium' ? 1.11 : 1.07; // 轻微沿花轴拉长，补偿勺瓣的扁平截面
  const cy = 1.7;
  const center = V3(0, cy, 0);
  const TH = 2.78; // 外圈瓣基极角约 150°，底部收拢包住花托
  // v11：瓣径按序号平滑 0.8 → 2.4 cm；瓣基按「累计瓣面积」分配球冠面积（√i 的面积加权推广），
  // 小瓣在花心排得密、大瓣在外圈排得疏，相邻瓣始终互压约 30%
  const Ws = [];
  for (let i = 0; i < N; i++) Ws.push((0.8 + (tier === 'low' ? 1.3 : 1.6) * smooth(0, 1, (i + 0.5) / N)) * (0.92 + shapeRng() * 0.16));
  const cum = [];
  let acc = 0;
  for (let i = 0; i < N; i++) { cum.push(acc + 0.5 * Ws[i] * Ws[i]); acc += Ws[i] * Ws[i]; }
  const capTH = 1 - Math.cos(TH);
  let petals = 0;
  for (let i = 0; i < N; i++) {
    // 黄金角螺旋本身让相邻排相差约半个瓣距（下一排压在上一排两片的接缝上，鱼鳞式）
    const phi = i * GOLDEN + (shapeRng() - 0.5) * 0.12; // 角度抖动约 ±5%
    const th = Math.min(TH, Math.acos(1 - capTH * (cum[i] / acc)) * (1 + (shapeRng() - 0.5) * 0.06));
    const st = Math.sin(th), ct = Math.cos(th);
    const radial = V3(Math.cos(phi), 0, Math.sin(phi));
    const tang = V3(-Math.sin(phi), 0, Math.cos(phi));
    const nrm = radial.clone().multiplyScalar(st).addScaledVector(V3(0, 1, 0), ct / SQ).normalize();
    const away = new THREE.Vector3().crossVectors(nrm, tang).normalize();
    const g = Math.min(1, th / TH);
    // 勺口方向：花心 2–3 圈沿球面法线朝前（正面看到整个圆口），往外连续转向花心（-away），
    // 外圈转到约 80°，只露出越来越窄的月牙
    // v14：外圈两三层继续翻过切面约 20–30°（口压进球内、瓣背朝外），侧面只见一层压一层的光滑瓣背
    const gam = (115 * smooth(0.1, 0.55, g)) * (Math.PI / 180); // v15：花心约 3.5–4°（同 v13），侧面那几圈转过切面约 25° // 侧面那几圈口转过切面、朝正面，侧看只见瓣背
    const outer = smooth(0.55, 0.85, g) - 1.4 * smooth(0.86, 1, g); // 外圈加大、排密盖住花托；花背最末几片收小
    const dir = nrm.clone().multiplyScalar(Math.cos(gam)).addScaledVector(away, -Math.sin(gam)).normalize();
    const inner = away.clone();
    const W = Ws[i];
    const L = W * 0.9;
    const sink = 0.12 * W; // 瓣基只略埋进花托（随瓣径缩放，花心小杯不被埋掉）
    // 外圈少量沿球面法线前后错开，形成真实的叠压，而非材质假象。
    // v13：外圈挑 4 片沿球面法线真实前后错开 2–3 mm（交替前 / 后，幅度由固定种子决定）
    const pick = [3, 7, 12, 17].indexOf(N - 1 - i);
    const stagger = pick >= 0 ? (pick % 2 ? -1 : 1) * (0.2 + 0.1 * shapeRng()) : 0;
    const base = V3(radial.x * st * Rs * (1 - sink / Rs) + nrm.x * stagger,
      cy + ct * Rs * SQ - nrm.y * sink + nrm.y * stagger,
      radial.z * st * Rs * (1 - sink / Rs) + nrm.z * stagger);
    // v7：色段按瓣基极角分（正面可见范围 0–90° 内走完两档明度），花心最深
    const bi = Math.min(BANDS - 1, Math.floor((th / 1.65) * (BANDS - 1) + 0.5));
    const M = basis(base, dir, inner, 1);
    // 勺瓣横向略宽、背厚略收，三档外包络保持 10 cm 内的近球比例。
    const wide = (1 + 0.13 * smooth(0.4, 0.7, g)) * (1 + 0.08 * smooth(0.28, 0.42, g) * (1 - smooth(0.7, 0.84, g))); // v15：外圈加宽 13%；v16：赤道两三圈再加宽 8%（覆盖范围放宽）
    const coreK = 1 - 0.1 * (1 - smooth(0.1, 0.3, g)); // v16：花心几圈略缩小，相邻瓣不再穿插（去亮线）
    M.multiply(new THREE.Matrix4().makeScale(W * 1.02 * coreK * wide * (1 + 0.06 * outer), L * coreK, W * 0.98 * coreK * (1 + 0.06 * outer)));
    B.add(geos[bi], mat, H.clone().multiply(M));
    petals++;
  }
  // 花托：压扁球，深色，藏在瓣下挡缝
  const core = new THREE.SphereGeometry(Rs - 0.7, tier === 'low' ? 12 : 10, tier === 'low' ? 8 : 12);
  core.scale(1, SQ, 1);
  const cc = new Float32Array(core.attributes.position.count * 3);
  for (let i = 0; i < core.attributes.position.count; i++) cc.set([0.3, 0.3, 0.3], i * 3); // v14：暗玫红（花瓣同色系，×0.3）
  // 花托恢复深色，作为瓣缝中的暗部。
  // v17：花托改为瓣背同色暗一档，缝里看上去像阴影
  for (let i = 0; i < core.attributes.position.count; i++) {
    cc.set(tints[3].map((x) => x * 0.6), i * 3);
  }
  core.setAttribute('color', new THREE.BufferAttribute(cc, 3));
  B.add(core, mat, H.clone().multiply(new THREE.Matrix4().makeTranslation(0, cy, 0)));
  const up = V3(0, 1, 0);
  // 花头背面：8 枚绿色总苞片，反卷
  const bract = paramSurface(
    (u, v, o) => {
      const s = 2 * u - 1;
      const w = 0.45 * Math.sin(Math.PI * Math.min(1, 0.12 + v * 0.95));
      o.set(s * w, v * 1.3, -0.35 * v * v);
    },
    3,
    4,
    { thickness: 0.02 },
  );
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * TAU + 0.2;
    const radial = V3(Math.cos(a), 0, Math.sin(a));
    const dir = radial.clone().multiplyScalar(0.85).addScaledVector(up, -0.35).normalize();
    const tang = V3(-Math.sin(a), 0, Math.cos(a));
    const inner = new THREE.Vector3().crossVectors(tang, dir);
    B.add(bract, bractMat, H.clone().multiply(basis(V3(radial.x * 0.55, 0.25, radial.z * 0.55), dir, inner, 1.25)));
  }
  return { petals, center, R: 4.9 };
}

/* ---------------- 叶 ---------------- */

/** 卵形小叶：钝锯齿，V 形对折，叶尖下弯；局部 +Y 叶尖，+Z 正面 */
function leafletGeo(len, wid, nv) {
  return paramSurface(
    (u, v, out) => {
      const s = 2 * u - 1;
      const teeth = 7;
      const serr = 1 - 0.07 * Math.pow(tri(v * teeth), 1.5) * smooth(0.12, 0.3, v) * (1 - smooth(0.9, 1, v));
      const w = 0.5 * wid * Math.pow(Math.sin(Math.PI * Math.min(1, 0.06 + v)), 0.75) * Math.pow(1 - v, 0.25) * serr;
      const x = s * w;
      const fold = Math.abs(s) * w * 0.35;
      const arch = -0.22 * len * v * v;
      out.set(x, v * len, fold + arch);
    },
    6,
    nv,
    {
      thickness: 0.03,
      color: (u, v, back) => {
        const mid = 1 - Math.abs(2 * u - 1);
        const vein = mid > 0.9 ? 1.18 : 1;
        const k = (0.85 + 0.1 * v) * vein * (back ? 1.25 : 1);
        return [k, k, k * 0.95];
      },
    },
  );
}

/** 一回羽状复叶：叶轴 + 侧生小叶 nPairs 对 + 顶小叶 */
function addCompoundLeaf(B, p, yaw, scale, nPairs, nv, random) {
  const out = V3(Math.cos(yaw), 0, Math.sin(yaw));
  const up = V3(0, 1, 0);
  const rachis = new THREE.CatmullRomCurve3([
    p.clone(),
    p.clone().addScaledVector(out, 2.2 * scale).addScaledVector(up, 2.2 * scale),
    p.clone().addScaledVector(out, 5.5 * scale).addScaledVector(up, 2.6 * scale),
    p.clone().addScaledVector(out, 8.5 * scale).addScaledVector(up, 1.2 * scale),
  ]);
  B.add(taperTube(rachis, (t) => (0.16 - 0.1 * t) * scale, 12, 5), stemMat);
  const big = leafletGeo(4.6 * scale, 2.9 * scale, nv);
  const small = leafletGeo(3.6 * scale, 2.2 * scale, nv);
  let n = 0;
  // 顶小叶
  B.add(big, leafMat, basis(rachis.getPointAt(1), rachis.getTangentAt(1).add(V3(0, -0.15, 0)), up));
  n++;
  const ts = nPairs === 2 ? [0.42, 0.74] : [0.6];
  for (const t of ts) {
    const q = rachis.getPointAt(t);
    const tan = rachis.getTangentAt(t);
    const side = new THREE.Vector3().crossVectors(tan, up).normalize();
    for (const sgn of [1, -1]) {
      const dir = tan.clone().multiplyScalar(0.55).addScaledVector(side, sgn).add(V3(0, -0.12 - random() * 0.1, 0));
      B.add(t < 0.5 ? small : big, leafMat, basis(q, dir, up.clone().addScaledVector(side, sgn * 0.15)));
      n++;
    }
  }
  return n;
}

/* ---------------- 花苞 ---------------- */

function addBud(B, stem, t, yaw) {
  const p = stem.getPointAt(t);
  const out = V3(Math.cos(yaw), 0, Math.sin(yaw));
  const up = V3(0, 1, 0);
  const ped = new THREE.CatmullRomCurve3([
    p.clone(),
    p.clone().addScaledVector(out, 2.4).addScaledVector(up, 3.5),
    p.clone().addScaledVector(out, 4.6).addScaledVector(up, 11),
  ]);
  B.add(taperTube(ped, (k) => 0.2 - 0.05 * k, 14, 6), stemMat);
  const end = ped.getPointAt(1);
  const dir = ped.getTangentAt(1);
  // 球形花苞 + 5 枚外总苞片（反卷）
  const bud = new THREE.SphereGeometry(1.1, 12, 9);
  bud.scale(1, 0.9, 1);
  const c = new Float32Array(bud.attributes.position.count * 3).fill(0.95);
  bud.setAttribute('color', new THREE.BufferAttribute(c, 3));
  const M = matAlong(end, dir, yaw);
  B.add(bud, bractMat, M.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0.75, 0)));
  const bract = paramSurface(
    (u, v, o) => {
      const s = 2 * u - 1;
      const w = 0.32 * Math.sin(Math.PI * Math.min(1, 0.15 + v * 0.95));
      const a = 0.5 + 1.4 * v; // 向外反卷
      o.set(s * w, 0.55 * Math.sin(a) * v + 0.1, 0.55 * (1 - Math.cos(a)) * v + 0.55);
    },
    3,
    4,
    { thickness: 0.02 },
  );
  for (let k = 0; k < 5; k++) {
    B.add(bract, bractMat, M.clone().multiply(new THREE.Matrix4().makeRotationY((k / 5) * TAU)));
  }
}

/* ---------------- 整枝 ---------------- */

function buildDahlia(length, random, color, detail) {
  const ps = detail?.petalScale ?? 1;
  const ls = detail?.leafScale ?? 1;
  const tier = detail?.tier || 'high';
  const B = new Builder();
  // 茎长：花头高约 4 cm，花顶约等于 length + 1
  const stemLen = Math.max(18, length - 3.2);
  const j = () => (random() - 0.5) * 0.6;
  const lean = random() * TAU;
  const stem = new THREE.CatmullRomCurve3(
    [
      V3(0, -0.4, 0),
      V3(j(), stemLen * 0.35, j()),
      V3(j(), stemLen * 0.7, j()),
      V3(Math.cos(lean) * 1.0, stemLen * 0.93, Math.sin(lean) * 1.0),
      V3(Math.cos(lean) * 1.9, stemLen, Math.sin(lean) * 1.9),
    ],
    false,
    'centripetal',
  );
  B.add(
    taperTube(stem, (t) => 0.68 - 0.12 * t - 0.04 * smooth(0.9, 1, t), Math.max(20, Math.round(36 * ps)), 10, {
      // 绿色，上段带紫晕
      color: (t) => [0.95 + 0.08 * smooth(0.6, 1, t), 0.95 - 0.12 * smooth(0.6, 1, t), 0.95],
    }),
    stemMat,
  );
  // 剪口空心：底端盖上贴一圈浅色髓腔
  const pith = new THREE.CircleGeometry(0.42, 10);
  pith.rotateX(Math.PI / 2);
  B.add(pith, pithMat, new THREE.Matrix4().makeTranslation(0, -0.42, 0));

  const petalMat = new THREE.MeshPhysicalMaterial({
    color,
    vertexColors: true,
    roughness: 0.6,
    side: THREE.DoubleSide,
    emissive: new THREE.Color(color),
    emissiveIntensity: 0, // v14：去掉自发光（保留 emissive 颜色给换色逻辑，强度 0）
  });
  petalMat.userData.role = 'petal';
  petalMat.userData.owned = true;
  applyOrganMaps(petalMat, 'petal', 0.25);
  addPaleMix(petalMat);

  // 节：茎中下部两节（约 1/3 与 1/2 处，花下留 15 cm 以上无叶花梗），节略膨大
  const tOfY = (y) => Math.min(0.999, Math.max(0, (y + 0.4) / (stemLen + 0.4)));
  const nodeYs = [stemLen * 0.3, stemLen * 0.52].filter((y) => y < stemLen - 14);
  if (nodeYs.length === 0) nodeYs.push(stemLen * 0.35);
  const knot = new THREE.SphereGeometry(0.8, 10, 6);
  knot.scale(1, 0.7, 1);
  const kc = new Float32Array(knot.attributes.position.count * 3).fill(0.9);
  knot.setAttribute('color', new THREE.BufferAttribute(kc, 3));
  const yaw0 = random() * TAU;
  const nPairs = tier === 'low' ? 1 : 2;
  const nv = tier === 'high' ? 9 : tier === 'medium' ? 8 : 6;
  let leaves = 0;
  let leaflets = 0;
  nodeYs.forEach((y, i) => {
    const p = stem.getPointAt(tOfY(y));
    B.add(knot, stemMat, new THREE.Matrix4().makeTranslation(p.x, p.y, p.z));
    const sides = ls >= 0.75 ? [0, Math.PI] : [0];
    for (const side of sides) {
      const yaw = yaw0 + (i % 2) * (Math.PI / 2) + side + (random() - 0.5) * 0.25;
      leaflets += addCompoundLeaf(B, p, yaw, 1 - 0.18 * i, nPairs, nv, random);
      leaves++;
    }
  });

  let buds = 0;
  if (tier !== 'low') {
    const iNode = nodeYs.length - 1;
    addBud(B, stem, tOfY(nodeYs[iNode]) + 0.005, yaw0 + ((iNode % 2) * Math.PI) / 2 + Math.PI / 2);
    buds = 1;
  }

  // 花头：沿茎顶切线
  const top = stem.getPointAt(1);
  // 花面沿茎顶切线朝前，避免人为点头
  const tan = stem.getTangentAt(1);
  // 花面正对模型正面（+Z，略朝上，与正面机位一致）；绒球近整球，花颈从花背侧接茎
  const faceDir = V3(0, 0.25, 1).normalize();
  void tan;
  const H = matAlong(top, faceDir, random() * TAU);
  // 花颈：一小段收细的花托
  const neck = new THREE.CylinderGeometry(0.75, 0.52, 0.9, 10, 1);
  neck.translate(0, 0.2, 0);
  B.add(neck, stemMat, H);
  const head = addHead(B, petalMat, H, random, tier, color);

  return {
    B,
    head: head.center.clone().applyMatrix4(H),
    headR: head.R + 0.3,
    stemR: 0.68,
    accent: [petalMat],
    smallMats: [leafMat, bractMat],
    stats: { heads: 1, petals: head.petals, leaves, leaflets, buds, nodes: nodeYs.length },
  };
}

export const DAHLIA = {
  dahlia: {
    name: '装饰型大丽花',
    tag: '精细建模',
    en: 'Decorative dahlia · true 3D',
    cat: 'main',
    defLen: 50,
    colors: ['#f6a272', '#f2907a', '#f8bc94', '#ee8c9c'],
    colorNames: ['桃粉', '橙粉', '浅蜜桃', '粉'],
    note: '真 3D 装饰型大丽花（花市切花）：花头接近整球（直径约 10 cm），约 180 枚圆深杯状舌状花按黄金角螺旋一层层排到花托附近，从花心紧密的深色小杯到外圈较大的杯由小到大；花心与内层瓣杏橙色、往外渐变到外层桃粉；花背绿色总苞片；粗壮中空的长茎，中下部对生深绿羽状复叶。高 / 中画质带一个花苞。品种、花期、价格 待确认。',
  },
};

export function buildDahliaPlant(type, length, seed, color, detail) {
  const def = DAHLIA[type] || DAHLIA.dahlia;
  const r = buildDahlia(length || def.defLen, rng((seed || 1) >>> 0), color || def.colors[0], detail);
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
    // 所有网格都直接挂在根上（物理弯曲只变形根下网格）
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
