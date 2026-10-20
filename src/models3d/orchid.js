// 真 3D 切花蝴蝶兰（Phalaenopsis 大花杂交种的切花枝 / 盆栽花梗）。单位 cm（1 unit = 1 cm）。
// 整枝坐标：花梗基部在原点，先竖直向上，上部向 +X 拱出并下垂；观赏面朝 +Z（花脸朝 +Z、略向下）。
// 花头局部坐标：原点为花心（蕊柱基部），+Y 为背萼方向（上），+Z 为花脸朝向。
// 形态依据（Wikimedia Commons 实拍，链接见 PR）：
//  - 一根连续花梗：下部约 45% 竖直光秃（1–2 个小苞节），往上拱，末端下垂；
//  - 花只着生在拱段：每朵花 2.5–3.5 cm 花柄（含子房）从花梗侧下方伸出，花挂在拱弧下方 / 侧方，
//    相邻花左右（拱弧上下）交替，但所有花脸都转向同一观赏面；
//  - 自下而上开放：拱起处最下面的花最大最先开，往上渐小，接着 1 朵半开，顶端 1–2 个绿白圆苞；
//  - 单花：3 枚萼片（背萼朝上、两侧萼斜向下）+ 2 枚宽圆侧花瓣（宽约萼片 2 倍，压在萼片前面），
//    中间唇瓣另色：两枚侧裂片竖起、黄色喉部胼胝体、菱形中裂片向下，末端两条卷须；白色蕊柱。
import * as THREE from 'three';
import { Builder, paramSurface, taperTube, V3, rng, smooth } from '../geom.js';
import { applyOrganMaps, addBacklight } from './petal-material.js';
import { measurePlant, toHex } from '../flowers-next.js';

const geoCache = new Map();
const matCache = new Map();
const cachedGeo = (k, f) => geoCache.get(k) || (geoCache.set(k, f()), geoCache.get(k));
const cachedMat = (k, f) => matCache.get(k) || (matCache.set(k, f()), matCache.get(k));
export const orchidGeoCacheSize = () => geoCache.size;

/* ---------------- 形态参数（cm，单朵开花按 1 倍计，花冠横径约 7.5 cm） ---------------- */
export const ORCHID_SHAPE = Object.freeze({
  petalLen: 3.5, // 侧花瓣长（花心到瓣尖）
  petalWid: 3.9, // 侧花瓣最大宽：宽圆形
  petalAngle: 1.36, // 侧花瓣方位（距正上方的角度，弧度）：几乎水平、略上扬
  sepalLen: 3.4, // 背萼长
  sepalWid: 1.7,
  latSepalLen: 3.2, // 侧萼长
  latSepalAngle: 2.55, // 侧萼方位：斜向下外
  thickness: 0.055, // 花被片厚度
  lipLen: 2.1, // 唇瓣中裂片长
  pedicel: 3.0, // 花柄 + 子房长
  stemR0: 0.32, // 花梗基部半径（切口直径约 0.65 cm）
  stemR1: 0.12, // 花梗顶端半径
  archStart: 0.44, // 花梗开始拱弯的位置（占全长比例）
  flowerStart: 0.42, // 最下面一朵花着生位置（占全长比例）
});
const S = ORCHID_SHAPE;

/* ---------------- 几何 ---------------- */
/**
 * 花被片：局部 +Y 为长轴，+Z 为正面。halfW(v) 给出半宽（v 为 0 基部到 1 瓣尖），
 * cup 让两侧边缘向前微翻（浅杯），back 让瓣尖向后微反卷，wave 为边缘轻微起伏。
 */
function tepalGeo(key, len, halfW, { cup = 0.25, back = 0.2, wave = 0, nu = 10, nv = 12, shade = 0.12 } = {}) {
  return cachedGeo(`${key}-${nu}-${nv}`, () =>
    paramSurface(
      (u, v, out) => {
        const s = (u - 0.5) * 2;
        const w = halfW(v);
        const x = s * w;
        const y = v * len;
        let z = cup * s * s * (w / 1.5) * smooth(0, 0.5, v) - back * v * v * v;
        z += wave * Math.sin(s * 3.2 + v * 5) * Math.abs(s) * smooth(0.3, 1, v);
        out.set(x, y, z);
      },
      nu,
      nv,
      {
        thickness: S.thickness,
        // 基部略深（瓣基常带一点脉色），正面比背面亮；换色只改材质颜色
        color: (u, v, backSide) => {
          const k = (1 - shade * (1 - smooth(0, 0.35, v))) * (backSide ? 0.9 : 1);
          return [k, k, k];
        },
      },
    ),
  );
}

const petalHalfW = (v) => {
  // 宽圆形 / 宽菱圆形：基部有短爪，最宽处在 60% 附近，瓣尖圆钝
  const t = Math.min(1, v);
  return (S.petalWid / 2) * (0.1 + 0.9 * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.78)), 0.62));
};
const sepalHalfW = (wid) => (v) => (wid / 2) * (0.18 + 0.82 * Math.pow(Math.sin(Math.PI * Math.min(1, v)), 0.8));

/** 唇瓣中裂片：菱形，向下（局部 +Y 指向下方再旋转），两侧边缘向前卷成浅舟形 */
function lipMidGeo(nu, nv) {
  return cachedGeo(`lipmid-${nu}-${nv}`, () =>
    paramSurface(
      (u, v, out) => {
        const s = (u - 0.5) * 2;
        // 菱形：基部窄，中部最宽，末端收成两条卷须的起点
        const w = 0.16 + 0.46 * Math.sin(Math.PI * Math.min(1, v * 1.05)) ** 0.9;
        out.set(s * w, v * S.lipLen, 0.38 * s * s * w + 0.25 * v * v);
      },
      nu,
      nv,
      {
        thickness: 0.06,
        // 顶点色即最终颜色（唇瓣材质为白色）：喉部黄色 → 中裂片深玫红，末端更深
        color: (u, v, back) => {
          const y = smooth(0.0, 0.32, v);
          const c = [0.98 + (0.7 - 0.98) * y, 0.8 + (0.16 - 0.8) * y, 0.25 + (0.4 - 0.25) * y];
          const d = back ? 0.85 : 1;
          return c.map((x) => x * d * (1 - 0.15 * smooth(0.6, 1, v)));
        },
      },
    ),
  );
}

/** 唇瓣侧裂片：竖起的小匙形，内侧黄色带红纹，外缘玫红 */
function lipSideGeo(nu, nv) {
  return cachedGeo(`lipside-${nu}-${nv}`, () =>
    paramSurface(
      (u, v, out) => {
        const s = (u - 0.5) * 2;
        const w = 0.46 * Math.sin(Math.PI * Math.min(1, 0.15 + v * 0.85)) ** 0.7;
        out.set(s * w, v * 1.25, 0.3 * s * s * w - 0.25 * v * v);
      },
      nu,
      nv,
      {
        thickness: 0.05,
        color: (u, v) => {
          const stripe = 0.5 + 0.5 * Math.cos((u - 0.5) * 22);
          const red = Math.max(smooth(0.45, 1, v), 0.55 * stripe * smooth(0.1, 0.5, v));
          return [0.98 - 0.25 * red, 0.84 - 0.66 * red, 0.3 + 0.1 * red];
        },
      },
    ),
  );
}

/** 花苞：卵圆形略尖（车削），绿白；顶点色向基部偏绿，材质颜色随品种色 */
function budGeo(radial, rows) {
  return cachedGeo(`bud-${radial}-${rows}`, () => {
    const pts = [];
    for (let i = 0; i <= rows; i++) {
      const t = i / rows;
      const r = 0.62 * Math.pow(Math.sin(Math.PI * t), 0.75) * (1 - 0.25 * t);
      pts.push(new THREE.Vector2(Math.max(1e-3, r), t * 1.7));
    }
    const g = new THREE.LatheGeometry(pts, radial);
    const n = g.attributes.position.count;
    const col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const y = g.attributes.position.getY(i) / 1.7;
      const k = smooth(0.05, 0.7, y);
      col.set([0.72 + 0.28 * k, 0.86 + 0.14 * k, 0.6 + 0.4 * k], i * 3);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    return g;
  });
}

const sphere = (key, r, w, h) => cachedGeo(`${key}-${w}`, () => new THREE.SphereGeometry(r, w, h));

/* ---------------- 材质 ---------------- */
function petalMat(color) {
  const c = new THREE.Color(color);
  const m = new THREE.MeshPhysicalMaterial({
    color: c,
    vertexColors: true,
    roughness: 0.42,
    sheen: 0.55,
    sheenRoughness: 0.4,
    sheenColor: c.clone().lerp(new THREE.Color(0xffffff), 0.45),
    emissive: c.clone(),
    emissiveIntensity: 0.05, // 换色会把颜色写进 emissive，保持很低
    side: THREE.FrontSide,
  });
  applyOrganMaps(m, 'petal', 0.18);
  addBacklight(m, 0.3);
  m.userData.role = 'petal';
  m.userData.owned = true;
  return m;
}
function budMat(color) {
  const c = new THREE.Color(color);
  const m = new THREE.MeshStandardMaterial({ color: c, vertexColors: true, roughness: 0.5, emissive: c.clone(), emissiveIntensity: 0.03 });
  m.userData.role = 'bud';
  m.userData.owned = true;
  return m;
}
/** 唇瓣不随品种换色（白色材质 + 顶点色：黄喉、玫红中裂片），换色后仍然「唇瓣另色」 */
const lipMat = () =>
  cachedMat('lip', () => {
    const m = new THREE.MeshPhysicalMaterial({
      color: 0xffffff, vertexColors: true, roughness: 0.38, sheen: 0.4, sheenRoughness: 0.4, emissive: 0x401020, emissiveIntensity: 0.12,
    });
    m.userData.role = 'lip';
    return m;
  });
const callusMat = () =>
  cachedMat('callus', () => {
    const m = new THREE.MeshStandardMaterial({ color: 0xf3c22c, roughness: 0.6, emissive: 0xb07a08, emissiveIntensity: 0.25 });
    m.userData.role = 'callus';
    return m;
  });
const columnMat = () =>
  cachedMat('column', () => {
    const m = new THREE.MeshStandardMaterial({ color: 0xf6f2e6, roughness: 0.45 });
    m.userData.role = 'column';
    return m;
  });
const stemMat = () =>
  cachedMat('stem', () => {
    // 花梗：橄榄绿略带紫褐（大花蝴蝶兰花梗常见）
    const m = new THREE.MeshStandardMaterial({ color: 0x5e7a3c, roughness: 0.5, vertexColors: true });
    m.userData.role = 'stem';
    return m;
  });

/* ---------------- 单朵花 / 花苞 ---------------- */
function segs(detail) {
  const ps = detail?.petalScale ?? 1;
  return {
    pu: Math.max(6, Math.round(12 * ps)),
    pv: Math.max(7, Math.round(14 * ps)),
    su: Math.max(5, Math.round(8 * ps)),
    sv: Math.max(6, Math.round(12 * ps)),
    lu: Math.max(5, Math.round(9 * ps)),
    lv: Math.max(6, Math.round(10 * ps)),
    sph: Math.max(6, Math.round(10 * ps)),
    budR: Math.max(8, Math.round(14 * ps)),
    budH: Math.max(6, Math.round(10 * ps)),
    stemT: Math.max(36, Math.round(72 * ps)),
    stemRad: Math.max(6, Math.round(10 * ps)),
    pedT: Math.max(6, Math.round(10 * ps)),
    pedRad: Math.max(5, Math.round(6 * ps)),
  };
}

const M4 = () => new THREE.Matrix4();
const rotZ = (a) => M4().makeRotationZ(a);
const rotX = (a) => M4().makeRotationX(a);
const tr = (x, y, z) => M4().makeTranslation(x, y, z);

/**
 * 往 Builder 里加一朵花（局部坐标）。open = 1 全开；open ≈ 0.35 半开（花被片向前收拢成杯）。
 */
function addFlower(HB, g, pm, open, r) {
  const fold = (1 - open) * 1.15; // 花被片向前（+Z）收拢的角度
  const petal = tepalGeo('petal', S.petalLen, petalHalfW, { cup: 0.22, back: 0.18, wave: 0.05, nu: g.pu, nv: g.pv });
  const dorsal = tepalGeo('dorsal', S.sepalLen, sepalHalfW(S.sepalWid), { cup: 0.3, back: 0.15, nu: g.su, nv: g.sv });
  const lateral = tepalGeo('lateral', S.latSepalLen, sepalHalfW(S.sepalWid * 0.95), { cup: 0.3, back: 0.12, nu: g.su, nv: g.sv });
  const j = () => (r() - 0.5) * 0.08;
  // 萼片在后（z 0），侧花瓣压在前面（z +0.12）
  HB.add(dorsal, pm, rotZ(j()).multiply(tr(0, 0.15, 0)).multiply(rotX(fold * 0.9 + 0.05)));
  for (const sd of [-1, 1]) {
    HB.add(lateral, pm, rotZ(sd * (S.latSepalAngle + j())).multiply(tr(0, 0.15, -0.02)).multiply(rotX(fold + 0.06)));
    HB.add(petal, pm, rotZ(sd * (S.petalAngle + j())).multiply(tr(0, 0.25, 0.12)).multiply(rotX(fold * 1.1 + 0.04)));
  }
  // 唇瓣：中裂片向下（绕 Z 转 π），从花心前方伸出并向前下方翘
  const lipBase = tr(0, -0.15, 0.42 + 0.25 * (1 - open));
  HB.add(lipMidGeo(g.lu, g.lv), lipMat(), lipBase.clone().multiply(rotZ(Math.PI)).multiply(rotX(0.55)));
  // 侧裂片：在中裂片两侧竖起，略向外张，包住蕊柱
  const ls = lipSideGeo(Math.max(4, g.lu - 3), Math.max(5, g.lv - 3));
  for (const sd of [-1, 1]) {
    HB.add(ls, lipMat(), tr(sd * 0.42, -0.35, 0.55).multiply(rotZ(-sd * 0.35)).multiply(rotX(0.75)));
  }
  // 喉部黄色胼胝体（两瓣状小凸起）
  for (const sd of [-1, 1]) {
    HB.add(sphere('callus', 0.2, g.sph, Math.max(5, g.sph - 3)), callusMat(),
      tr(sd * 0.13, -0.45, 0.72).multiply(M4().makeScale(1, 1.3, 0.75)));
  }
  // 卷须：中裂片末端两条细须，向两侧后卷
  const tipM = lipBase.clone().multiply(rotZ(Math.PI)).multiply(rotX(0.55)).multiply(tr(0, S.lipLen * 0.98, 0.25));
  for (const sd of [-1, 1]) {
    const c = new THREE.CatmullRomCurve3([V3(0, 0, 0), V3(sd * 0.25, 0.35, 0.05), V3(sd * 0.55, 0.45, -0.15), V3(sd * 0.7, 0.25, -0.3)]);
    HB.add(taperTube(c, (t) => 0.05 - 0.03 * t, 8, 4), lipMat(), tipM);
  }
  // 蕊柱：白色短柱，从花心向前下方伸出，末端药帽
  const col = new THREE.CatmullRomCurve3([V3(0, 0.35, 0.1), V3(0, 0.3, 0.55), V3(0, 0.12, 0.95)]);
  HB.add(taperTube(col, (t) => 0.2 - 0.05 * t, 8, Math.max(5, g.pedRad)), columnMat());
  HB.add(sphere('anther', 0.17, g.sph, Math.max(5, g.sph - 3)), columnMat(), tr(0, 0.1, 1.02).multiply(M4().makeScale(1, 0.8, 0.9)));
}

/* ---------------- 花梗曲线 ---------------- */
/** 一条连续花梗：下部竖直，archStart 往上拱向 +X，末端下垂。返回按弧长缩放到 length 的曲线 */
function spikeCurve(length, r) {
  const a = S.archStart;
  const lean = (r() - 0.5) * 0.03;
  const droop = 0.9 + r() * 0.2;
  const raw = [
    V3(0, 0, 0),
    V3(lean * 0.3, 0.16, 0),
    V3(lean, 0.3, 0),
    V3(0.012 + lean, a - 0.02, 0),
    V3(0.075, a + 0.09, 0),
    V3(0.17, a + 0.14, 0),
    V3(0.27, a + 0.135, 0),
    V3(0.36, a + 0.09 - 0.02 * (droop - 1), 0),
    V3(0.43, a + 0.02 - 0.05 * (droop - 1), 0),
    V3(0.47, a - 0.07 - 0.08 * (droop - 1), 0),
  ];
  const c0 = new THREE.CatmullRomCurve3(raw, false, 'centripetal');
  const k = length / c0.getLength();
  return new THREE.CatmullRomCurve3(raw.map((p) => p.multiplyScalar(k)), false, 'centripetal');
}

/* ---------------- 整枝 ---------------- */
function buildOrchid(length, r, color, detail) {
  const g = segs(detail);
  const sm = stemMat();
  const pm = petalMat(color);
  const bm = budMat(color);
  const group = new THREE.Group();
  const SB = new Builder();
  const curve = spikeCurve(length, r);
  // 花梗：一根连续锥管；颜色基部偏紫褐，上部偏绿
  SB.add(
    taperTube(curve, (t) => S.stemR0 + (S.stemR1 - S.stemR0) * Math.pow(t, 0.8), g.stemT, g.stemRad, {
      color: (t) => [0.95 + 0.1 * t, 0.85 + 0.15 * t, 0.85 + 0.1 * t],
    }),
    sm,
  );
  // 下部光秃段的 2 个小苞节（鞘状小苞片）
  for (const t of [0.2, 0.33]) {
    const p = curve.getPointAt(t), d = curve.getTangentAt(t);
    const q = new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), d);
    SB.add(new THREE.ConeGeometry(S.stemR0 * 1.18, 0.7, g.stemRad, 1, true), sm,
      M4().compose(p.clone().addScaledVector(d, 0.2), q, V3(1, 1, 1)));
  }

  // 花序：自下而上 nOpen 朵开花 → 1 朵半开 → nBud 个苞（越往上越小）
  const nOpen = 5 + (r() < 0.5 ? 1 : 0);
  const nBud = 1 + (r() < 0.6 ? 1 : 0);
  const sTip = length - 0.6;
  const items = [];
  items.push({ s: sTip, kind: 'bud', size: 0.72 });
  if (nBud > 1) items.push({ s: sTip - 1.9, kind: 'bud', size: 0.92 });
  const sHalf = sTip - (nBud > 1 ? 3.9 : 2.5);
  items.push({ s: sHalf, kind: 'half', size: 0.62 });
  const s0 = length * S.flowerStart;
  const sp = (sHalf - 0.8 - s0) / nOpen;
  for (let i = 0; i < nOpen; i++) {
    const s = sHalf - 0.8 - sp * (i + 1) + sp * 0.12 * (r() - 0.5);
    items.push({ s, kind: 'open', size: 0.74 + (0.13 * (i + 1)) / nOpen });
  }
  items.reverse(); // 自下而上

  const heads = [];
  const Z = V3(0, 0, 1);
  let side = r() < 0.5 ? 1 : -1;
  for (const it of items) {
    const t = Math.min(0.999, Math.max(0, it.s / length));
    const p = curve.getPointAt(t);
    const T = curve.getTangentAt(t);
    const N = V3(T.y, -T.x, 0).normalize(); // 拱弧的「下侧」法线（在花梗平面内）
    const isBud = it.kind === 'bud';
    // 左右交替：一朵挂得低、一朵贴近花梗且更靠前，都在拱弧下侧 / 前方；全部转到 +Z 观赏面
    const down = side > 0 ? 2.1 : 0.7;
    const fwd = isBud ? 0.6 : side > 0 ? 1.4 : 2.2;
    // 花柄长度和弯曲略有随机，避免每朵花像用尺画出来
    const pedJitter = isBud ? 1 : 1 + (r() - 0.5) * 0.3;
    const ped = (isBud ? 0.45 : it.kind === 'half' ? 0.8 : 1) * S.pedicel * pedJitter;
    const k = ped / 3;
    const c = p.clone().addScaledVector(N, (isBud ? 0.6 : down) * k).addScaledVector(Z, fwd * k);
    if (!isBud) c.addScaledVector(T, 0.4 * k);
    const mid = p.clone().addScaledVector(N, (isBud ? 0.2 : down * 0.2 - 0.35) * k).addScaledVector(Z, fwd * 0.55 * k)
      .addScaledVector(T, 0.5 * k);
    if (!isBud) {
      mid.addScaledVector(N, (r() - 0.5) * 0.18 * k)
        .addScaledVector(T, (r() - 0.5) * 0.12 * k)
        .addScaledVector(Z, (r() - 0.5) * 0.12 * k);
    }
    const pc = new THREE.CatmullRomCurve3([p, mid, c]);
    // 花柄 + 子房：越近花越粗
    SB.add(taperTube(pc, (u) => 0.07 + 0.05 * u * u, g.pedT, g.pedRad, { color: () => [1.05, 1.1, 1.0] }), sm);

    const h = new THREE.Group();
    h.position.copy(c);
    const HB = new Builder();
    if (isBud) {
      // 花苞顺着花柄方向，略下垂
      const d = pc.getTangentAt(1).add(V3(0, -0.3, 0)).normalize();
      h.quaternion.setFromUnitVectors(V3(0, 1, 0), d);
      HB.add(budGeo(g.budR, g.budH), bm, tr(0, -0.15, 0));
      h.userData.kind = 'bud';
    } else {
      // 花脸朝 +Z，略向下（10–18°），略偏向拱外侧；背萼保持朝上（兰花子房扭转使花正立）
      const face = V3(0, 0, 1).addScaledVector(V3(0, -1, 0), 0.22 + r() * 0.1).addScaledVector(T, 0.12 + (r() - 0.5) * 0.12).normalize();
      const up = V3(0, 1, 0).addScaledVector(face, -face.y).normalize();
      const x = new THREE.Vector3().crossVectors(up, face);
      h.quaternion.setFromRotationMatrix(M4().makeBasis(x, up, face));
      // 每朵花有独立的朝向，仍保持大致朝向观赏面和背萼向上
      const deg = Math.PI / 180;
      const yaw = (15 + r() * 15) * deg * (r() < 0.65 ? side : -side);
      const pitch = (10 + r() * 5) * deg * (r() < 0.5 ? 1 : -1);
      const roll = (10 + r() * 10) * deg * (r() < 0.5 ? 1 : -1);
      h.quaternion.multiply(new THREE.Quaternion().setFromEuler(
        new THREE.Euler(pitch, yaw, roll, 'YXZ'),
      ));
      h.userData.orient = { yaw, pitch, roll };
      addFlower(HB, g, pm, it.kind === 'half' ? 0.32 : 1, r);
      h.userData.kind = it.kind === 'half' ? 'half' : 'open';
    }
    const hb = HB.build();
    while (hb.children.length) h.add(hb.children[0]);
    if (detail?.castShadowSmall === false) {
      h.traverse((o) => { if (o.isMesh && o.material !== pm) o.castShadow = false; });
    }
    h.scale.setScalar(it.size);
    h.userData.baseScale = it.size;
    const box = new THREE.Box3();
    for (const o of h.children) { o.geometry.computeBoundingBox(); box.union(o.geometry.boundingBox); }
    h.userData.localCenter = box.getCenter(new THREE.Vector3());
    const sz = box.getSize(new THREE.Vector3());
    h.userData.localRadius = 0.5 * Math.max(sz.x, sz.y, sz.z);
    group.add(h);
    heads.push(h);
    side = -side;
  }
  const sb = SB.build();
  while (sb.children.length) group.add(sb.children[0]);
  return { group, heads, pm, bm, sm, curve, nOpen, nBud };
}

export const ORCHID = {
  orchid: {
    tag: '精细建模',
    note:
      '蝴蝶兰（Phalaenopsis）真 3D 精细建模：一根连续花梗，下部竖直、上部拱弯下垂；花只开在拱段，' +
      '5–6 朵开花 + 1 朵半开 + 1–2 个花苞，自下而上由大到小，左右交替挂在拱弧下侧 / 侧方，花脸统一朝观赏面。' +
      '单花 3 萼片 + 2 枚宽圆侧花瓣（有厚度、随品种换色），唇瓣另色：黄色喉部胼胝体、竖起的侧裂片、玫红中裂片与两条卷须。' +
      '切花枝不带叶（盆栽基部的宽叶请另配「兰叶」）。',
  },
};

const triCount = (root) => {
  let n = 0;
  root.traverse((o) => {
    if (o.isMesh) n += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3;
  });
  return n;
};

/** 与 flowers-next.js 的 buildFlower 返回同样结构（每朵花 / 苞一个子 Group），buildPlant 之后再 flattenPlant */
export function buildOrchidPlant(type, length, seed, color, detail) {
  const len = length || 42;
  const s = (seed ?? 1) >>> 0;
  const hex = toHex(color || '#f7f4f0');
  const r = buildOrchid(len, rng(s), hex, detail);
  const g = r.group;
  g.userData = {
    head: new THREE.Vector3(),
    headR: 5,
    headR0: 5,
    stemR: S.stemR0,
    stemMat: r.sm,
    accent: [r.pm, r.bm],
    heads: r.heads,
    headScale: 1,
    headColor: hex,
    preset: null,
    type,
    length: len,
    seed: s,
    height: 0,
    bbox: null,
    detailTier: detail?.tier || 'high',
  };
  // 花头中心：开花段的中点（最下一朵与半开那朵之间）
  g.updateWorldMatrix(true, true);
  const opens = r.heads.filter((h) => h.userData.kind !== 'bud');
  const a = opens[0].getWorldPosition(new THREE.Vector3());
  const b = opens[opens.length - 1].getWorldPosition(new THREE.Vector3());
  g.userData.head.copy(a.add(b).multiplyScalar(0.5));
  measurePlant(g);
  g.userData.stats = {
    flowers: r.nOpen,
    half: 1,
    buds: r.nBud,
    heads: r.heads.length,
    sepals: 3,
    petals: 2,
    triangles: triCount(g),
  };
  return g;
}
