// 真 3D 山茶（Camellia japonica 切枝）：木质茎、互生革质亮叶、1 朵半重瓣花（三轮同心圆瓣 + 黄色雄蕊团）、1–2 个苞片包裹的圆花苞。
// 1 unit = 1 cm。结构仿 roseCut.js / lily-common.js（这些文件只读，公用函数在本文件里写）。
import * as THREE from 'three';
import { Builder, paramSurface, taperTube, matAlong, matYawPitch, V3, rng } from '../geom.js';
import { applyOrganMaps, addBacklight, addPaleMix, paleColor } from './petal-material.js';

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const geoCache = new Map();
const cachedGeo = (k, f) => geoCache.get(k) || (geoCache.set(k, f()), geoCache.get(k));
export const camelliaGeoCacheSize = () => geoCache.size;

// 材质（与花色无关的共用）
const woodMat = new THREE.MeshStandardMaterial({ color: 0x6b5640, roughness: 0.82, vertexColors: true });
// 叶背朝下时只有天光照亮，加一点自发光免得发黑
const leafMat = new THREE.MeshPhysicalMaterial({ color: 0x3c7633, roughness: 0.3, clearcoat: 0.6, clearcoatRoughness: 0.28, vertexColors: true, emissive: 0x0f2a0c, emissiveIntensity: 0.6 });
applyOrganMaps(leafMat, 'leaf', 0.5);
const bractMat = new THREE.MeshStandardMaterial({ color: 0x7d8a4a, roughness: 0.6, vertexColors: true });
const filamentMat = new THREE.MeshStandardMaterial({ color: 0xfbf8f1, roughness: 0.55, emissive: 0x3a3630 });
const antherMat = new THREE.MeshStandardMaterial({ color: 0xe8b51c, roughness: 0.5, emissive: 0x6a4a00, emissiveIntensity: 0.15 });

function petalMaterial(color) {
  // setPlantColor 会把颜色写进 color 和 emissive；emissiveIntensity 低，避免发光变色
  const m = new THREE.MeshPhysicalMaterial({
    color,
    vertexColors: true,
    roughness: 0.65,
    sheen: 0.2,
    sheenRoughness: 0.5,
    sheenColor: new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.3),
    emissive: new THREE.Color(color),
    emissiveIntensity: 0.05,
  });
  applyOrganMaps(m, 'petal', 0.25);
  addBacklight(m, 0.3);
  addPaleMix(m);
  return m;
}

/**
 * 山茶花瓣：在花轴柱坐标里生成（局部 +Y = 花轴）。倒卵形、圆头、基部窄；
 * 中线按与花轴的夹角 a(v) 积分，横向微凹（两边向前翘），外轮尖端略后卷。
 */
function petal({ phi, len, hw, a0, a1, lift = 0, cup = 0.18, roll = 0, twist = 0.14, segScale = 1 }) {
  const nu = Math.max(6, Math.round(12 * segScale));
  const nv = Math.max(7, Math.round(13 * segScale));
  const STEPS = 32;
  const angle = v => a0 + (a1 - a0) * smooth(0, 1, v) + roll * smooth(0.75, 1, v);
  const cr = [0.25], cy = [lift];
  for (let i = 1; i <= STEPS; i++) {
    const a = angle((i - 0.5) / STEPS);
    cr.push(cr[i - 1] + (Math.sin(a) * len) / STEPS);
    cy.push(cy[i - 1] + (Math.cos(a) * len) / STEPS);
  }
  const at = (arr, v) => {
    const x = v * STEPS, i = Math.min(STEPS - 1, Math.floor(x)), f = x - i;
    return arr[i] * (1 - f) + arr[i + 1] * f;
  };
  // 倒卵形：基部 0.3，约 62% 处最宽，圆头
  const width = v => (v < 0.62 ? 0.3 + 0.7 * Math.sin((Math.PI / 2) * (v / 0.62)) : Math.sqrt(Math.max(0.02, 1 - ((v - 0.62) / 0.4) ** 2)));
  const cp = Math.cos(phi), sp = Math.sin(phi);
  return paramSurface(
    (u, v, o) => {
      const s = 2 * u - 1, e = Math.abs(s);
      const a = angle(v), w = hw * width(v);
      // 覆瓦状：一侧边缘压在邻瓣上、另一侧被压（twist），同轮相邻花瓣不再共面闪烁
      const off = cup * hw * e * e * (0.5 + 0.5 * v) + twist * hw * s * smooth(0.05, 0.6, v) + 0.04 * hw * Math.sin(v * 9 + phi * 2) * e ** 3 * v
        // v2：瓣缘微波（侧缘沿长度起伏 + 顶端横向起伏）
        + 0.07 * hw * Math.sin(v * 13 + phi * 3) * smooth(0.55, 1, e) * smooth(0.25, 0.8, v)
        + 0.06 * hw * Math.sin(s * 5.5 + phi) * smooth(0.82, 1, v);
      const R = at(cr, v) - off * Math.cos(a), Y = at(cy, v) + off * Math.sin(a);
      o.set(R * cp - s * w * sp, Y, R * sp + s * w * cp);
    },
    nu,
    nv,
    {
      thickness: 0.06,
      color: (u, v, back) => {
        // v2：中性明暗（换色仍由材质决定）：瓣基略暗→中部→瓣缘变亮；细放射脉纹（沿长度的浅暗条）
        const s = 2 * u - 1, e = Math.abs(s);
        const vein = 0.045 * Math.pow(0.5 + 0.5 * Math.cos(s * Math.PI * 7), 3) * smooth(0.1, 0.5, v) * (1 - smooth(0.85, 1, v));
        const k = (0.8 + 0.16 * smooth(0.0, 0.45, v) + 0.06 * smooth(0.6, 1, Math.max(e, v)) - vein) * (back ? 0.9 : 1);
        return paleColor([k, k, k], 0.1 * smooth(0.65, 1, Math.max(e, v)));
      },
    },
  );
}

/**
 * v2 椭圆形叶（7–10 cm 用缩放得到）：短渐尖、细锯齿缘；横向内凹成浅杯、沿长度向叶尖下弯；
 * 中脉微隆起并用顶点色提亮。革质有厚度。局部 +Y 指向叶尖，+Z 为叶面。
 */
function leafGeo(len, wid, segScale) {
  const nu = Math.max(5, Math.round(9 * segScale));
  const nv = Math.max(8, Math.round(16 * segScale));
  return cachedGeo(`leaf2-${len}-${wid}-${nu}-${nv}`, () =>
    paramSurface(
      (u, v, o) => {
        const s = 2 * u - 1, e = Math.abs(s);
        let w = Math.pow(Math.sin(Math.PI * Math.pow(v, 0.95)), 0.62);
        w *= 1 - 0.3 * smooth(0.8, 1, v); // 短渐尖
        const saw = 1 + 0.04 * Math.abs(Math.sin(v * 40)) * e ** 6 * smooth(0.15, 0.3, v);
        const x = s * wid * 0.5 * w * saw;
        const cupZ = 0.16 * wid * s * s * w; // 两侧向上翘成浅杯
        const arch = 0.04 * len * Math.sin(Math.PI * v) - 0.16 * len * v * v * v; // 中段微拱、叶尖下弯
        const rib = 0.05 * Math.max(0, 1 - e * 9) * (1 - v); // 中脉隆起
        o.set(x, len * v, cupZ + arch + rib);
      },
      nu,
      nv,
      {
        thickness: 0.09,
        color: (u, v, back) => {
          const e = Math.abs(2 * u - 1);
          const rib = Math.max(0, 1 - e * 10) * (1 - 0.6 * v); // 中脉浅黄绿
          if (back) return [1, 1, 0.9];
          return [0.84 + 0.16 * e * 0.5 + 0.3 * rib, 0.95 + 0.1 * rib, 0.84 + 0.05 * rib];
        },
      },
    ),
  );
}

/** 苞片（鳞片）：圆形小杯，包住花苞 / 花萼 */
function bractGeo(r, segScale) {
  const n = Math.max(4, Math.round(6 * segScale));
  return cachedGeo(`bract-${r}-${n}`, () =>
    paramSurface(
      (u, v, o) => {
        const s = 2 * u - 1;
        const w = Math.sqrt(Math.max(0.03, 1 - (2 * v - 1) ** 2)) * (0.6 + 0.4 * v);
        const x = s * r * w;
        o.set(x, r * 1.6 * v, 0.55 * r * (s * s) * w - 0.35 * r * v * v);
      },
      n,
      n,
      { thickness: 0.04, color: (u, v, back) => [0.75 + 0.25 * v, 0.72 + 0.12 * v, 0.55 - 0.15 * v] },
    ),
  );
}

/**
 * 花苞：卵球旋转体。下部约 3/4 是覆瓦状绿褐苞片（半径按鳞片轮廓起伏、逐片变色），
 * 顶端露出一点花色（花色部分用花瓣材质，换色跟着变）。
 */
function budShell(len, rad, segScale) {
  const nu = Math.max(10, Math.round(15 * segScale));
  const nv = Math.max(6, Math.round(10 * segScale));
  return cachedGeo(`budshell-${len}-${rad}-${nu}`, () =>
    paramSurface(
      (u, v, o) => {
        const th = 2 * Math.PI * u;
        const vv = v * 0.8;
        // 每圈 5 片鳞片，两圈错开；鳞片下缘鼓起
        const ring = Math.floor(vv / 0.27), fr = (vv % 0.27) / 0.27;
        const scale = 1 + 0.07 * Math.pow(Math.abs(Math.sin((th * 5) / 2 + ring * 0.9)), 0.5) * (1 - fr);
        const rr = rad * Math.pow(Math.sin(Math.PI * Math.pow(vv, 0.8)), 0.6) * scale + 0.02;
        o.set(rr * Math.cos(th), len * vv, -rr * Math.sin(th));
      },
      nu,
      nv,
      {
        thickness: 0,
        color: (u, v) => {
          const vv = v * 0.8, ring = Math.floor(vv / 0.27), fr = (vv % 0.27) / 0.27;
          const k = 0.75 + 0.25 * fr; // 每片鳞片上部较亮
          return [k * (1 - 0.08 * ring), k * (0.95 - 0.04 * ring), k * (0.8 - 0.08 * ring)];
        },
      },
    ),
  );
}
function budTip(len, rad, segScale) {
  const n = Math.max(8, Math.round(12 * segScale));
  return cachedGeo(`budtip-${len}-${rad}-${n}`, () =>
    paramSurface(
      (u, v, o) => {
        const th = 2 * Math.PI * u;
        const vv = 0.66 + 0.34 * v;
        const rr = rad * Math.pow(Math.sin(Math.PI * Math.pow(vv, 0.8)), 0.6) * 0.96;
        o.set(rr * Math.cos(th), len * vv, -rr * Math.sin(th));
      },
      n,
      Math.max(4, Math.round(6 * segScale)),
      { thickness: 0, color: (u, v) => paleColor([0.85 + 0.15 * v, 0.85 + 0.15 * v, 0.85 + 0.15 * v], 0) },
    ),
  );
}

function addBud(B, base, dir, pm, size, segScale) {
  const len = 2.2 * size, rad = 0.95 * size;
  const M = matAlong(base, dir);
  B.add(budShell(len, rad, segScale), bractMat, M);
  B.add(budTip(len, rad, segScale), pm, M);
}

function addFlower(B, top, axis, pm, segScale, roll) {
  const M = matAlong(top, axis, roll);
  const sub = { add: (g, mat, m) => B.add(g, mat, m ? M.clone().multiply(m) : M) };
  // 花萼：5 片圆苞片托在花下
  const bg = bractGeo(0.7, segScale);
  for (let i = 0; i < 5; i++) {
    const yaw = (i / 5) * Math.PI * 2;
    sub.add(bg, bractMat, matYawPitch(V3(Math.sin(yaw) * 0.35, -0.5, Math.cos(yaw) * 0.35), yaw + Math.PI, -1.2));
  }
  // 三轮同心花瓣（半重瓣）：外轮张开、中轮半开、内轮较立，互相错开叠压，中间留出雄蕊团
  const rings = [
    { n: 7, len: 4.7, hw: 2.45, a0: 1.0, a1: 1.5, lift: 0, cup: 0.26, roll: 0.25, rot: 0 },
    { n: 7, len: 3.9, hw: 2.1, a0: 0.6, a1: 1.15, lift: 0.25, cup: 0.32, roll: 0.1, rot: Math.PI / 7 },
    { n: 6, len: 3.0, hw: 1.7, a0: 0.35, a1: 0.75, lift: 0.5, cup: 0.36, roll: 0, rot: 0.25 },
  ];
  let petals = 0;
  rings.forEach((rg, ri) => {
    for (let i = 0; i < rg.n; i++) {
      const phi = rg.rot + (i / rg.n) * Math.PI * 2;
      const g = cachedGeo(`petal-${ri}-${i}-${segScale}`, () =>
        petal({
          phi,
          len: rg.len * (1 + 0.04 * Math.sin(i * 2.7)),
          hw: rg.hw,
          a0: rg.a0 - (i % 2) * 0.06,
          a1: rg.a1 - (i % 2) * 0.06,
          lift: rg.lift + (i % 2) * 0.08,
          cup: rg.cup,
          roll: rg.roll,
          segScale,
        }),
      );
      sub.add(g, pm);
      petals++;
    }
  });
  // 雄蕊团：基部合生成短筒，上面一圈奶白花丝 + 黄色花药
  sub.add(cachedGeo('stamen-tube', () => new THREE.CylinderGeometry(0.52, 0.42, 1.1, 14, 1, true)), filamentMat, new THREE.Matrix4().makeTranslation(0, 1.05, 0));
  const fil = cachedGeo('filament', () => new THREE.CylinderGeometry(0.022, 0.032, 1, 4, 1, true));
  const an = cachedGeo('anther', () => new THREE.SphereGeometry(0.1, 5, 4));
  const N = Math.max(24, Math.round(48 * segScale));
  for (let i = 0; i < N; i++) {
    const a = i * 2.39996;
    const rr = 0.32 + 0.16 * ((i * 7) % 5) / 4;
    const base = V3(Math.cos(a) * rr, 1.3, Math.sin(a) * rr);
    const d = V3(Math.cos(a) * 0.35, 1, Math.sin(a) * 0.35).normalize();
    const l = 1.0 + 0.5 * (((i * 13) % 7) / 6);
    sub.add(fil, filamentMat, matAlong(base.clone().addScaledVector(d, l / 2), d, 0, V3(1, l, 1)));
    sub.add(an, antherMat, matAlong(base.clone().addScaledVector(d, l), d, 0, V3(1, 1.3, 1)));
  }
  return { petals, stamens: N };
}

function buildCamellia(L, r, color, detail) {
  const ps = Math.max(0.5, detail?.petalScale ?? 1);
  const ls = detail?.leafScale ?? 1;
  const B = new Builder();
  const pm = petalMaterial(color);
  // 木质茎：节间微微之字形，向上变细
  const nodes = 9;
  const pts = [V3(0, -0.4, 0)];
  for (let i = 1; i <= nodes; i++) {
    const t = i / nodes;
    const zig = (i % 2 ? 1 : -1) * 0.16 * (0.4 + 0.6 * t);
    pts.push(V3(zig + (r() - 0.5) * 0.15, t * (L - 1.5), 0.15 * Math.sin(t * 3) + t * t * 0.8));
  }
  const stem = new THREE.CatmullRomCurve3(pts);
  B.add(taperTube(stem, t => 0.42 - 0.2 * t, Math.max(24, Math.round(48 * ls)), 8, { vScale: 0.1 }), woodMat);
  // v2 互生叶：从 28% 到 82%，2/5 叶序；叶柄极短；与茎夹角 40–60°、斜向上外伸，大小 7–10 cm 不等，略带扭转
  const lg = leafGeo(9, 4.6, ps);
  const putLeaf = (t, yaw, pitch, sc, roll) => {
    const p = stem.getPointAt(t);
    const dir = V3(-Math.sin(yaw) * Math.sin(pitch), Math.cos(pitch), -Math.cos(yaw) * Math.sin(pitch)); // matYawPitch：yaw 0 指向 −Z（背面），π 指向花的正面
    const pe = p.clone().addScaledVector(dir, 0.35);
    B.add(taperTube(new THREE.LineCurve3(p, pe), () => 0.1, 2, 4), woodMat);
    B.add(lg, leafMat, matYawPitch(pe, yaw, pitch, roll, sc));
  };
  const nLeaf = Math.max(3, Math.round(7 * ls));
  let leaves = 0;
  for (let i = 0; i < nLeaf; i++) {
    const t = 0.28 + (0.54 * i) / Math.max(1, nLeaf - 1);
    putLeaf(t, i * 2.51 + 0.4 + (r() - 0.5) * 0.3, 0.72 + 0.32 * r(), 0.8 + 0.3 * r(), (r() - 0.5) * 0.7);
    leaves++;
  }
  // 花下一簇叶（3–4 片）托住花：方位避开花的正面（+Z，yaw≈π），向两侧和后方展开
  const ruff = [[0.93, 1.5, 0.95, 0.95], [0.95, -1.5, 0.9, 0.9], [0.97, 0.15, 0.75, 1.0], [0.91, -0.65, 1.05, 0.8]].slice(0, ls < 0.6 ? 3 : 4);
  for (const [t, yaw, pitch, sc] of ruff) {
    putLeaf(t, yaw + (r() - 0.5) * 0.2, pitch, sc * (0.95 + 0.1 * r()), (r() - 0.5) * 0.5);
    leaves++;
  }
  // 顶端 1 朵花：花轴与竖直方向约 38°，朝前（+Z）外上方
  const top = stem.getPointAt(1);
  const elev = (52 * Math.PI) / 180;
  const axis = V3(0.12, Math.sin(elev), Math.cos(elev)).normalize();
  const fc = top.clone().addScaledVector(axis, 0.6);
  const fl = addFlower(B, fc, axis, pm, ps, r() * 6);
  // 花苞：叶腋处 2 个（低档 1 个），朝侧上方，避开正面花
  const budDefs = [
    { t: 0.86, yaw: 1.9, size: 1 },
    { t: 0.74, yaw: -2.0, size: 0.85 },
  ].slice(0, ls < 0.6 ? 1 : 2);
  for (const [k, b] of budDefs.entries()) {
    const p = stem.getPointAt(b.t);
    const d = V3(Math.sin(b.yaw) * 0.55, 0.85, Math.cos(b.yaw) * 0.55).normalize();
    const end = p.clone().addScaledVector(d, 0.9);
    B.add(taperTube(new THREE.LineCurve3(p, end), () => 0.12, 2, 5), woodMat);
    addBud(B, end, d, pm, b.size, ps);
  }
  const head = fc.clone().addScaledVector(axis, 1.6);
  return {
    B,
    head,
    headR: 5,
    stemR: 0.42,
    stemMat: woodMat,
    accent: [pm],
    smallMats: [bractMat, filamentMat, antherMat],
    stats: { open: 1, buds: budDefs.length, petals: fl.petals, stamens: fl.stamens, leaves },
  };
}

export const CAMELLIA = {
  camellia: {
    name: '山茶',
    tag: '精细建模',
    en: 'Camellia · true 3D',
    cat: 'main',
    defLen: 34,
    colors: ['#7a1020', '#e0566e', '#f3b3c0', '#f6f1e6'],
    note: '真 3D 山茶切枝（Camellia japonica，半重瓣）：1 朵开放花 + 花苞。品种、花期、价格 待确认。',
  },
};

export function buildCamelliaPlant(type, length, seed, color, detail) {
  const def = CAMELLIA[type];
  const res = buildCamellia(length || def.defLen, rng((seed || 1) >>> 0), color || def.colors[0], detail);
  const g = res.B.build();
  g.userData = {
    head: res.head,
    headR: res.headR,
    stemR: res.stemR,
    stemMat: res.stemMat,
    accent: res.accent,
    type,
    stats: res.stats,
    detailTier: detail?.tier || 'high',
  };
  if (detail?.castShadowSmall === false)
    g.traverse(o => {
      if (o.isMesh && res.smallMats.includes(o.material)) o.castShadow = false;
    });
  return g;
}
