import * as THREE from 'three';
import { Builder, paramSurface, taperTube, matAlong, matYawPitch, V3, rng } from '../geom.js';
import { applyOrganMaps, addBacklight } from './petal-material.js';
// P1-2：宽度方向采样点向两侧边缘加密（同列数，轮廓更圆滑）
const edgeWarp = (u) => 0.6 * (0.5 - 0.5 * Math.cos(Math.PI * u)) + 0.4 * u;
const green = new THREE.MeshStandardMaterial({ color: 0x3d6333, roughness: 0.5, vertexColors: true });
const darkGreen = new THREE.MeshStandardMaterial({ color: 0x294b29, roughness: 0.42, vertexColors: true });
applyOrganMaps(darkGreen, 'leaf', 0.6); // P1-2：小叶加叶片贴图与法线
const sepalGreen = new THREE.MeshStandardMaterial({ color: 0x52763d, roughness: 0.55, vertexColors: true });
const thornBrown = new THREE.MeshStandardMaterial({ color: 0x735b3c, roughness: 0.7, vertexColors: true });
/**
 * 花瓣：直接在花轴柱坐标里生成（不是平面再旋转），所以会绕着花心包裹。
 * k：0 = 最内层（直立、紧包、形成尖塔状螺旋花心），1 = 最外层（张开、上部外翻、边缘后卷）。
 * 中线按 alpha(v)（与竖直方向夹角）积分得到 (rho, y)；横向用角度 th = phi + s * halfAng * shape(v) 展开。
 */
function rosePetal(phi, k, baseR, baseY, segScale = 1) {
  const S = 32;
  // 高心：内层略长（+10%），花心微微高出外圈，但不长到露出尖刺
  const len = (4.6 + 0.9 * k) * (k < 0.4 ? 1.1 : 1);
  const a0 = 0.03 + 0.55 * Math.pow(k, 1.6);
  const a1 = 0.08 + 0.95 * Math.pow(k, 3);
  const alpha = (v) => a0 + a1 * Math.pow(v, 1.4);
  const rho = new Float32Array(S + 1);
  const ys = new Float32Array(S + 1);
  rho[0] = baseR;
  ys[0] = baseY;
  for (let i = 1; i <= S; i++) {
    const a = alpha((i - 0.5) / S);
    rho[i] = rho[i - 1] + (Math.sin(a) * len) / S;
    ys[i] = ys[i - 1] + (Math.cos(a) * len) / S;
  }
  const at = (arr, v) => {
    const f = v * S;
    const i = Math.min(S - 1, Math.floor(f));
    const t = f - i;
    return arr[i] * (1 - t) + arr[i + 1] * t;
  };
  // 内层包住大半圈，外层只占一小段弧
  const halfAng = 1.4 - 0.8 * Math.pow(k, 0.8);
  const roll = k > 0.62 ? (k - 0.62) / 0.38 : 0;
  return paramSurface(
    (u, v, o) => {
      const s = 2 * edgeWarp(u) - 1;
      const e = Math.abs(s);
      // 外层（k > 0.45）顶端圆钝：v > 0.72 后宽度按圆弧收窄（以前顶端保留 75% 宽度，近看是方角）。
      // 内层不收窄，保持包成圆锥的花心（收窄会变成尖刺状）。
      const q = Math.max(0, (v - 0.72) / 0.28);
      const round = 0.3 + 0.7 * Math.sqrt(Math.max(0, 1 - q * q));
      const tipMix = Math.min(1, Math.max(0, (k - 0.45) / 0.2));
      const shape = Math.pow(Math.sin(Math.PI * (0.12 + 0.68 * Math.pow(v, 0.8))), 0.55) * (1 - tipMix + tipMix * round);
      let r = at(rho, v);
      let y = at(ys, v);
      // 上缘圆钝：两侧比中线略低
      y -= 0.18 * e * e * len * Math.pow(v, 2);
      // 外层：上部边缘向外后卷（高心玫瑰的卷边尖瓣）
      const tip = Math.max(0, (v - 0.55) / 0.45);
      // 高心玫瑰外层：瓣缘向外后卷成尖（越靠边、越靠上卷得越多）
      r += roll * (0.55 * e * e * tip + 0.25 * tip * tip + 0.6 * Math.pow(e, 3) * tip * tip);
      y -= roll * (0.35 * e * e * tip + 0.3 * Math.pow(e, 3) * tip);
      // 内层：边缘略向内收，花心更紧
      r -= (1 - k) * 0.12 * e * e * v;
      const th = phi + s * halfAng * shape;
      o.set(r * Math.cos(th), y, r * Math.sin(th));
    },
    // P1-2：外层（看得见轮廓的）12×18，内层保持 10×14；都随 detail.petalScale 缩放
    Math.max(4, Math.round((k > 0.5 ? 12 : 10) * segScale)),
    Math.max(4, Math.round((k > 0.5 ? 18 : 14) * segScale)),
    {
      thickness: 0.045,
      color: (u, v, back) => {
        const g = 1 - Math.min(1, v / 0.3);
        // 瓣身略暗、瓣基略亮带暖
        // P1-2：越靠内层越暗（模拟花心遮蔽），代替原来统一的暗红
        const depth = 0.55 + 0.45 * k;
        const c = [0.8 + 0.2 * g, 0.76 + 0.18 * g, 0.76 + 0.06 * g].map((x) => x * depth);
        return back ? c.map((x) => x * 0.82) : c;
      },
    },
  );
}
function leaflet() {
  return paramSurface(
    (u, v, o) => {
      const s = (u - 0.5) * 2,
        w = Math.pow(Math.sin(Math.PI * Math.pow(v, 1.2)), 0.7),
        // 小叶边缘细锯齿（只在靠边处起伏）
        saw = 1 + 0.05 * Math.abs(Math.sin(v * 30)) * Math.pow(Math.abs(s), 4),
        x = s * w * saw;
      o.set(x, v * 3.5, Math.abs(x) * 0.18 - 0.12 * v * v);
    },
    8,
    12,
    { thickness: 0.03, color: (u, v, b) => (b ? [0.95, 1, 0.9] : [0.88, 0.96, 0.84]) },
  );
}
function compoundLeaf(B, stem, t, side, yaw) {
  const base = stem.getPointAt(t),
    curve = new THREE.CatmullRomCurve3([V3(), V3(0, 2.2, 0.25), V3(0, 5.5, 0.7)]),
    M = matYawPitch(base, yaw, 0.72),
    blade = leaflet();
  B.add(
    taperTube(curve, (x) => 0.09 - x * 0.035, 12, 6),
    green,
    M,
  );
  const attach = (at, spread, scale = 1) => {
    const q = curve.getPointAt(at),
      dir = V3(Math.sin(side * spread) * 2.5, 3, Math.cos(side * spread) * 0.7);
    B.add(blade, darkGreen, M.clone().multiply(matAlong(q, dir, side * 0.12, scale)));
  };
  attach(1, 0);
  for (const at of [0.4, 0.75]) {
    attach(at, 0.95, 0.9);
    attach(at, -0.95, 0.9);
  }
  return 5;
}
function sepal() {
  return paramSurface(
    (u, v, o) => {
      const s = (u - 0.5) * 2,
        w = 0.12 + 0.88 * Math.sin(Math.PI * v) ** 0.65;
      o.set(s * 0.25 * w, v * 2.5, -0.42 * v * v);
    },
    5,
    10,
    { thickness: 0.03, color: () => [0.48, 0.66, 0.36] },
  );
}
function thorn() {
  return new THREE.ConeGeometry(0.12, 0.65, 7);
}
function bloom(B, top, accent, random, segScale = 1) {
  B.add(
    new THREE.CylinderGeometry(0.42, 0.72, 1.2, 14),
    sepalGreen,
    new THREE.Matrix4().makeTranslation(top.x, top.y + 0.6, top.z),
  );
  const sep = sepal();
  for (let i = 0; i < 5; i++)
    B.add(sep, sepalGreen, matYawPitch(top.clone().add(V3(0, 1.05, 0)), (i * Math.PI * 2) / 5, -1.15));
  let petals = 0;
  const N = 34;
  const hipTop = top.clone().add(V3(0, 1.1, 0));
  for (let i = 0; i < N; i++) {
    const k = i / (N - 1);
    const phi = (i * 137.508 * Math.PI) / 180 + (random() - 0.5) * 0.06;
    const baseR = 0.15 + 0.75 * k;
    const baseY = 0.35 - 0.45 * k;
    const g = rosePetal(phi, k, baseR, baseY, segScale);
    B.add(g, accent, new THREE.Matrix4().makeTranslation(hipTop.x, hipTop.y, hipTop.z));
    petals++;
  }
  return { petals, sepals: 5 };
}
function buildRoseCut(length, random, color, detail) {
  // detail（PR #13 的 modelDetail() 结果，可缺省）：缺省 = 高档 = 今天的完整细节
  const ps = detail?.petalScale ?? 1;
  const ls = detail?.leafScale ?? 1;
  const B = new Builder(),
    stem = new THREE.CatmullRomCurve3([V3(0, -0.4, 0), V3(0.05, length * 0.45, 0), V3(0, length - 4, 0.08)]),
    stemMat = green,
    // setPlantColor 会把颜色同时写进 emissive，所以 emissiveIntensity 必须很低（否则发光、红色发珊瑚色）
    accent = new THREE.MeshPhysicalMaterial({
      color,
      vertexColors: true,
      roughness: 0.55,
      sheen: 0.12,
      emissive: new THREE.Color(color),
      emissiveIntensity: 0.03,
    });
  applyOrganMaps(accent, 'petal', 0.3);
  addBacklight(accent, 0.3);
  B.add(
    taperTube(stem, (t) => 0.35 - 0.07 * t, 48, 10),
    stemMat,
  );
  let thorns = 0;
  for (let i = 0; i < 2; i++) {
    const p = stem.getPointAt(0.2 + i * 0.28);
    B.add(thorn(), thornBrown, matAlong(p, V3(i ? -1 : 1, -0.35, 0.2)));
    thorns++;
  }
  let leaves = 0;
  let leaflets = 0;
  for (let i = 0; i < Math.round(3 * ls); i++) {
    leaflets += compoundLeaf(B, stem, [0.45, 0.6, 0.72][i], i % 2 ? -1 : 1, i * 2.4 + random() * 0.2);
    leaves++;
  }
  const top = stem.getPointAt(1);
  const bloomStats = bloom(B, top, accent, random, ps);
  return {
    B,
    head: top.clone().add(V3(0, 4, 0)),
    headR: 4.5,
    stemR: 0.35,
    stemMat,
    accent: [accent],
    smallMats: [darkGreen, sepalGreen], // 低档不投阴影的小件
    stats: {
      petals: bloomStats.petals,
      leaves,
      leaflets,
      thorns,
    },
  };
}
export const ROSE_CUT = {
  rose_cut: {
    name: '切花玫瑰（真 3D）',
    tag: '精细建模',
    en: 'Cut rose (hybrid tea) · true 3D',
    cat: 'main',
    defLen: 60,
    colors: ['#c8102e', '#f4a7b9', '#fdf6e3', '#f7c948'],
    colorNames: ['红', '粉', '白', '黄'],
    sample3d: true,
    note: '品种、花期、价格 待确认；数据共用斗南玫瑰条目。',
  },
};
export function buildRoseCutPlant(type, length, seed, color, detail) {
  const r = buildRoseCut(length || 60, rng((seed || 1) >>> 0), color || ROSE_CUT[type].colors[0], detail),
    g = r.B.build();
  g.userData = {
    head: r.head,
    headR: r.headR,
    stemR: r.stemR,
    stemMat: r.stemMat,
    accent: r.accent,
    type,
    stats: r.stats,
    detailTier: detail?.tier || 'high',
  };
  if (detail?.castShadowSmall === false) {
    g.traverse((o) => {
      if (o.isMesh && r.smallMats.includes(o.material)) o.castShadow = false;
    });
  }
  return g;
}
