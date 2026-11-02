// 真 3D 百合公共建模：直立茎、总状花序、窄叶与完整花器官。
import * as THREE from 'three';
import { Builder, paramSurface, taperTube, matAlong, matYawPitch, V3, smooth, rng } from '../geom.js';
import { applyOrganMaps, addBacklight, addPaleMix, paleColor } from './petal-material.js';

const mats = new Map();
const cached = (k, f) => mats.get(k) || (mats.set(k, f()), mats.get(k));
const geoCache = new Map();
const cachedGeo = (k, f) => geoCache.get(k) || (geoCache.set(k, f()), geoCache.get(k));
export const lilyGeoCacheSize = () => geoCache.size;
export const OPEN_FLOWERS = 3;
const std = (hex, rough) =>
  cached(`std-${hex}-${rough}`, () => new THREE.MeshStandardMaterial({ color: hex, roughness: rough, vertexColors: true }));

function tepalMat(color, m) {
  const c = new THREE.Color(color);
  const x = new THREE.MeshPhysicalMaterial({
    color: c,
    vertexColors: true,
    roughness: m.roughness,
    sheen: m.sheen,
    sheenRoughness: m.sheenRoughness,
    sheenColor: c.clone().lerp(new THREE.Color(0xffffff), m.sheenLerp),
    emissive: c.clone(),
    emissiveIntensity: m.emissiveIntensity,
  });
  if (m.specularIntensity !== undefined) x.specularIntensity = m.specularIntensity;
  applyOrganMaps(x, 'petal', 0.3);
  addBacklight(x, 0.35);
  addPaleMix(x);
  return x;
}
// 重瓣花被片：蜡质而不是纸 / 塑料——中等粗糙度上叠宽而柔的 sheen 高光，极低 clearcoat 只给一层软光泽，
// 背光透射稍强（花瓣厚而半透）。不用 transmission（手机扛不住）。
function dblTepalMat(color) {
  return cached(`dbl-tepal-${color}`, () => {
    const c = new THREE.Color(color);
    const x = new THREE.MeshPhysicalMaterial({
      color: c.clone().multiply(new THREE.Color(0xfff6e6)),
      vertexColors: true,
      roughness: 0.38,
      sheen: 0.8,
      sheenRoughness: 0.32,
      sheenColor: new THREE.Color(0xfbf6e2),
      clearcoat: 0.12,
      clearcoatRoughness: 0.55,
      specularIntensity: 0.55,
      specularColor: new THREE.Color(0xfff4e4),
      emissive: new THREE.Color(0xfff3e2),
      emissiveIntensity: 0.006,
    });
    applyOrganMaps(x, 'petal', 0.22);
    addBacklight(x, 0.62);
    addPaleMix(x);
    return x;
  });
}
const sub = (B, M) => ({ add: (g, mat, m) => B.add(g, mat, m ? M.clone().multiply(m) : M) });

// 局部 +Y 是花轴；花被片由花心向外展开。宽卵状披针形：基部有宽度（相邻花被片基部互相重叠、花喉闭合），
// 约 38% 处最宽，向尖端收成尖头；中脉浅沟、横向微凹，尖端微外卷。
// 形状沿中线按弯曲角积分，所以长度不随卷曲失真；凹凸 / 波浪 / 斑点凸起都沿内侧法线偏移。
const SPOT_CACHE = new Map();
function spotList(seed, n) {
  const k = `${seed}-${n}`;
  if (SPOT_CACHE.has(k)) return SPOT_CACHE.get(k);
  const r = rng(seed);
  const list = [];
  for (let i = 0; i < n; i++) list.push({ s: (r() * 2 - 1) * 0.75, v: 0.12 + Math.pow(r(), 1.3) * 0.5, r: 0.03 + r() * 0.012 });
  SPOT_CACHE.set(k, list);
  return list;
}
function tepal({
  phi, len, hw, segScale, lemon = false, pattern = '', lift = 0,
  alpha0 = 0.3, alphaMid = 1.45, alphaTip = 2.35, wave = 0, waveN = 5, spots = 0, spotSeed = 1, cupK = 0.14,
  thick = 0.05, outer = 0, groove = 0.16, spotH = 0.14, widthK = 0, ruffle = 0,
}) {
  const fine = pattern === 'pinkOT';
  // 重瓣褶皱需要更密的网格；仍乘 segScale，手机 / 低画质自动降段数
  const nu = Math.max(4, Math.round((fine ? 10 : ruffle ? 10 : 8) * segScale));
  const nv = Math.max(6, Math.round((fine ? 24 : ruffle ? 27 : 22) * segScale));
  const angle = v => {
    const p = v < 0.35 ? smooth(0, 0.35, v) : v < 0.6 ? smooth(0.35, 0.6, v) : v < 0.85 ? smooth(0.6, 0.85, v) : smooth(0.85, 1, v);
    if (v < 0.35) return alpha0 + (0.75 - alpha0) * p;
    if (v < 0.6) return 0.75 + (alphaMid - 0.75) * p;
    const a3 = alphaMid + 0.6 * (alphaTip - alphaMid);
    if (v < 0.85) return alphaMid + (a3 - alphaMid) * p;
    return a3 + (alphaTip - a3) * p;
  };
  // 中线：在 (径向 r, 轴向 y) 平面积分
  const STEPS = 48;
  const cr = [0], cy = [lift];
  for (let i = 1; i <= STEPS; i++) {
    const a = angle((i - 0.5) / STEPS);
    cr.push(cr[i - 1] + (Math.sin(a) * len) / STEPS);
    cy.push(cy[i - 1] + (Math.cos(a) * len) / STEPS);
  }
  const at = (arr, v) => {
    const x = v * STEPS, i = Math.min(STEPS - 1, Math.floor(x)), f = x - i;
    return arr[i] * (1 - f) + arr[i + 1] * f;
  };
  const width0 = v => (v < 0.38 ? 0.36 + 0.64 * Math.sin((Math.PI / 2) * (v / 0.38)) : Math.pow(Math.cos((Math.PI / 2) * ((v - 0.38) / 0.62)), 0.85));
  // widthK > 0：瓣基更窄（重瓣内轮小瓣 / 瓣化雄蕊）
  const width = v => width0(v) * (widthK ? 1 - widthK * (1 - smooth(0, 0.3, v)) : 1);
  const sp = spots ? spotList(spotSeed, spots) : [];
  const bump = (s, v) => {
    let h = 0;
    for (const q of sp) {
      const dd = ((s - q.s) * hw * width(v)) ** 2 + ((v - q.v) * len) ** 2;
      const rr = (q.r * len) ** 2;
      if (dd < rr * 4) h += Math.exp(-dd / rr);
    }
    return Math.min(1, h);
  };
  const cp = Math.cos(phi), sn = Math.sin(phi);
  return paramSurface(
    (u, v, o) => {
      const s = 2 * u - 1, e = Math.abs(s);
      const a = angle(v);
      const w = hw * width(v);
      const rr = at(cr, v), yy = at(cy, v);
      // 内侧法线（朝花心 / 朝花轴前方）：(-cos a 径向, sin a 轴向)
      let off = 0.18 * hw * e * (1 - 0.65 * v); // V fold: margins turn toward the front
      off -= groove * hw * (1 - smooth(0, 0.12, e)) * smooth(0.03, 0.28, v) * (1 - v); // narrow midrib groove
      if (wave) off += wave * hw * Math.pow(e, 3) * Math.sin(v * waveN * Math.PI * 2 + phi * 3) * smooth(0.15, 0.5, v);
      if (spots) off += spotH * bump(s, v);
      if (ruffle) {
        // 重瓣褶皱（只改几何，不改颜色）：瓣缘细密波浪越近瓣尖越强；瓣面轻微起皱；
        // 中脉浅凹槽两侧微鼓；瓣基花喉一片细小乳突颗粒（几何微凸，打光出颗粒感）
        const ph = phi * 5.3;
        off += ruffle * hw * 0.09 * Math.pow(e, 2.2) * (0.2 + 0.8 * smooth(0.2, 1, v)) * Math.sin(v * 4.5 * Math.PI * 2 + ph + 1.2 * s);
        off += ruffle * hw * 0.018 * Math.sin(v * 19 + s * 3.1 + ph) * Math.sin(s * 4.2 - v * 7 + ph) * smooth(0.1, 0.4, v);
        off += hw * 0.06 * Math.exp(-(((e - 0.3) / 0.16) ** 2)) * smooth(0.05, 0.3, v) * (1 - smooth(0.6, 1, v));
        off += hw * 0.008 * Math.max(0, Math.sin(s * 23 + ph) * Math.sin(v * 90)) * (1 - smooth(0.05, 0.25, v));
      }
      const R = rr - off * Math.cos(a), Y = yy + off * Math.sin(a);
      o.set(R * cp - s * w * sn, Y, R * sn + s * w * cp);
    },
    nu,
    nv,
    {
      thickness: thick,
      color: (u, v, back) => {
        const s = 2 * u - 1, edge = Math.abs(s);
        const throat = 1 - smooth(0.02, 0.3, v);
        if (pattern === 'dbl') {
          // 重瓣白（对照 'Polar Star' 实拍）：不是纯白——瓣尖暖白，向花心渐变奶油→淡黄→黄绿，中脉一道青柠绿带；
          // 瓣基与相邻瓣重叠处（瓣缘下半段）用顶点色压暗，模拟上层花被片的投影，让层次读得出来。
          const mid = 1 - smooth(0.0, 0.3, edge);
          const cream = 1 - smooth(0.25, 0.85, v); // 奶油 / 淡黄：中下段
          const g = 1 - smooth(0.02, 0.5, v); // 花喉黄绿
          const stripe = mid * (1 - smooth(0.2, 0.85, v)) * (outer < 0 ? 0 : 1); // 中脉青柠绿带
          let c = [0.945 - 0.06 * cream - 0.36 * g - 0.26 * stripe, 0.94 - 0.03 * cream - 0.06 * g - 0.03 * stripe, 0.87 - 0.2 * cream - 0.5 * g - 0.5 * stripe];
          if (outer < 0) c = [0.58, 0.72, 0.32]; // 瓣化雄蕊：比外轮更深、更绿
          if (outer < 0) c = c.map((q, k) => q + [0.12, 0.08, 0.2][k] * smooth(0.5, 1, v)); // 卷尖略提亮
          let pale = Math.max(0, outer) * 0.03 + 0.08 * smooth(0.75, 1, edge) * smooth(0.4, 0.9, v);
          if (spots && bump(s, v) > 0.45) { c = [0.8, 0.62, 0.5]; pale = 0; }
          // 重叠投影：越外轮被盖得越多，阴影带越长；瓣缘下半段被相邻瓣压住
          const reach = outer < 0 ? 0.25 : 0.28 + 0.2 * outer;
          const baseOcc = 1 - smooth(0.02, reach, v);
          const edgeOcc = smooth(0.55, 1, edge) * (1 - smooth(0.2, reach + 0.25, v));
          const occ = 1 - 0.48 * baseOcc - 0.3 * edgeOcc;
          const sh = occ * (0.88 + 0.12 * smooth(0.0, 0.4, edge));
          return paleColor(c.map(q => q * sh * (back ? 0.92 : 1)), back ? pale * 0.5 : pale);
        }
        let c = [0.98, 0.98, 0.97];
        let pale = 0;
        if (lemon) c = [0.93 + 0.07 * (1 - throat), 1, 0.78 + 0.22 * (1 - throat)];
        else if (!pattern) c = [0.93 + 0.05 * (1 - throat), 0.98, 0.86 + 0.11 * (1 - throat)]; // 白：花喉淡绿
        if (pattern === 'pinkOT') {
          const mid = 1 - smooth(0.05, 0.55, edge); // 中脉深粉带
          c = [1 - 0.08 * mid, 0.86 - 0.36 * mid, 0.93 - 0.26 * mid];
          pale = Math.max(0.55 * smooth(0.55, 0.95, edge), 0.45 * throat * (1 - mid * 0.5), 0.35 * smooth(0.85, 1, v));
          if (spots) {
            const b = bump(s, v);
            if (b > 0.5) { c = [0.5, 0.05, 0.14]; pale = 0; }
          }
        }
        // 白花层次：V 形折痕中线 + 花被片基部（被上层遮挡处）压暗，带一点冷绿
        const foldShade = !lemon && !pattern ? (0.84 + 0.16 * smooth(0.1, 0.55, edge)) * (0.72 + 0.28 * smooth(0.04, 0.45, v)) : 1;
        return paleColor(c.map(q => q * foldShade * (back ? 0.9 : 1)), pale);
      },
    },
  );
}
function leafGeo(len, wid) {
  // 披针形：基部收窄、约 30% 处最宽、长尖；中脉对折微 V 形，叶尖向外下弯
  return cachedGeo(`leaf-${len}-${wid}`, () =>
    paramSurface(
      (u, v, o) => {
        const s = 2 * u - 1;
        const w = v < 0.3 ? 0.25 + 0.75 * Math.sin((Math.PI / 2) * (v / 0.3)) : Math.pow(Math.cos((Math.PI / 2) * ((v - 0.3) / 0.7)), 0.9);
        o.set(s * wid * 0.5 * w, len * v - 0.12 * len * v * v, 0.16 * wid * Math.abs(s) * w - 0.3 * len * v * v);
      },
      4,
      12,
      { thickness: 0.04, color: (u, v, back) => (back ? [1, 1, 0.95] : [0.85, 1, 0.8]) },
    ),
  );
}
const TEPAL_LEN = 15;
// 花位：drop = 着生点在茎顶以下 cm，az = 方位角（度，0 正对前方 +Z），elev = 花轴仰角（度，30–50），ped = 花梗长，roll = 绕花轴转角
// （花位由穿插检测搜索得出：任意两朵花的花被片三角形互不相交，同时尽量紧凑；左右两朵高度、花梗长度错开，不成规则三角）
export const OPEN3 = [
  { drop: 9.3, az: -11.2, elev: 48.4, ped: 7.5, roll: Math.PI / 6 },
  { drop: 24.4, az: -35.9, elev: 36.8, ped: 13.9, roll: 0 },
  { drop: 20.8, az: 48, elev: 31.1, ped: 10.1, roll: 0 },
];
function singleFlower(H, pm, { fm, am, gm }, v, ps) {
  // 外轮 3 片（萼片状，略窄）+ 内轮 3 片（较宽，略靠前避免穿插）
  for (let i = 0; i < 6; i++) {
    const inner = i % 2 === 1;
    H.add(
      cachedGeo(`open-${v.lemon}-${v.pattern || ''}-${ps}-${i}`, () =>
        tepal({
          phi: (i * Math.PI) / 3,
          len: TEPAL_LEN * (inner ? 1 : 0.97),
          hw: TEPAL_LEN * (inner ? 0.25 : 0.2),
          lift: inner ? 0.18 : 0,
          alpha0: inner ? 0.46 : 0.52,
          alphaMid: (v.recurve || 1) * 1.45,
          alphaTip: (v.recurve || 1) * (inner ? 2.25 : 2.35),
          lemon: v.lemon,
          pattern: v.pattern,
          wave: v.ruffle ? v.ruffle * (inner ? 1 : 0.75) : 0,
          waveN: 2.5,
          spots: v.pattern === 'pinkOT' ? 13 : 0,
          spotSeed: 11 + i,
          segScale: ps * (v.segFactor || 1) * (ps < 0.75 ? 0.72 : ps < 0.9 ? 0.94 : 1),
        }),
      ),
      pm,
    );
  }
  H.add(new THREE.CylinderGeometry(0.3, 0.24, 0.7, 8), gm, new THREE.Matrix4().makeTranslation(0, 0.18, 0));
  const fl = 7.5 * (v.filamentLen || 1);
  const an = new THREE.CapsuleGeometry(v.antherRadius || 0.2, v.antherLength || 1.3, 3, 6);
  for (let i = 0; i < 6; i++) {
    const ph = (i * Math.PI) / 3 + Math.PI / 6;
    // 雄蕊向前伸出（与花轴约 22°），末端微外弯；花药丁字着生（横向）
    const d = V3(Math.sin(ph) * 0.38, 0.92, Math.cos(ph) * 0.38).normalize();
    const bend = V3(Math.sin(ph), 0, Math.cos(ph));
    const c = new THREE.CatmullRomCurve3([V3(0, 0.3, 0), d.clone().multiplyScalar(fl * 0.6), d.clone().multiplyScalar(fl).addScaledVector(bend, fl * 0.12)]);
    H.add(
      taperTube(c, t => 0.07 - 0.025 * t, 6, 5),
      fm,
    );
    H.add(an, am, matAlong(c.getPointAt(1), V3(Math.cos(ph + 0.5 * Math.sin(i * 2.3)), 0.35, -Math.sin(ph + 0.5 * Math.sin(i * 2.3)))));
  }
  const pc = new THREE.CatmullRomCurve3([V3(0, 0.3, 0), V3(0.15, 3.6, 0), V3(0.4, 6.8, 0)]);
  H.add(
    taperTube(pc, t => 0.09 - 0.02 * t, 8, 5),
    fm,
  );
  const tip = pc.getPointAt(1);
  for (let k = 0; k < 3; k++)
    H.add(
      new THREE.SphereGeometry(0.18, 6, 4),
      gm,
      new THREE.Matrix4().makeTranslation(tip.x + Math.cos(k * 2.094) * 0.14, tip.y, tip.z + Math.sin(k * 2.094) * 0.14),
    );
}
function doubleFlower(H, pm, gm, v, ps) {
  // 重瓣东方百合（Roselily 型，参考 Wikimedia 实拍）：外两轮宽瓣 6+6 张开、尖端微外卷，第三轮短瓣半立；
  // 花心是一圈卷曲的窄小瓣化雄蕊，中间露出淡绿花柱与三裂柱头——基本看不到带花粉的花药。
  // 外轮略厚、略浅；中脉浅沟；瓣基散生小乳突。
  const L0 = TEPAL_LEN;
  const ws = [
    { n: 6, len: L0, hw: 0.29, a0: 0.34, am: 1.42, at: 2.45, ruf: 0.6, r: 0, lift: 0, wave: 0.05, thick: 0.13, outer: 1, spots: 9 },
    { n: 6, len: L0 * 0.84, hw: 0.31, a0: 0.42, am: 1.0, at: 2.0, ruf: 0.9, r: Math.PI / 6, lift: 1.4, wave: 0.08, thick: 0.11, outer: 0.5, spots: 8 },
    { n: 6, len: L0 * 0.56, hw: 0.32, a0: 0.24, am: 0.62, at: 1.5, ruf: 1.25, r: 0.25, lift: 2.9, wave: 0.07, thick: 0.09, outer: 0, spots: 5 },
  ];
  ws.forEach((w, q) => {
    const sc = q >= 2 ? Math.max(0.5, ps * 0.55) : ps * 0.72;
    for (let i = 0; i < w.n; i++)
      H.add(
        cachedGeo(`dbl3-${q}-${ps}-${i}`, () =>
          tepal({
            phi: w.r + (i * 2 * Math.PI) / w.n,
            len: w.len * (1 + 0.04 * Math.sin(i * 2.7 + q)),
            hw: w.len * w.hw,
            lift: w.lift,
            alpha0: w.a0,
            alphaMid: w.am,
            alphaTip: w.at,
            wave: w.wave,
            waveN: 2 + q,
            pattern: 'dbl',
            thick: w.thick,
            outer: w.outer,
            groove: 0.2,
            spots: ps >= 0.75 ? w.spots : 0,
            spotSeed: 31 + q * 7 + i,
            spotH: 0.08,
            ruffle: w.ruf,
            segScale: sc,
          }),
        ),
        pm,
      );
  });
  // 瓣化雄蕊：7 片窄长、强烈内卷扭转的小瓣，围着花柱
  const nPet = ps >= 0.75 ? 7 : 5;
  for (let i = 0; i < nPet; i++)
    H.add(
      cachedGeo(`dbl-petaloid-${ps}-${i}-${nPet}`, () =>
        tepal({
          phi: 0.4 + (i * 2 * Math.PI) / nPet + 0.25 * Math.sin(i * 3.1),
          len: 4.2 + 0.9 * Math.sin(i * 1.7),
          hw: 0.85,
          lift: 3.4,
          alpha0: 0.12,
          alphaMid: 0.35 + 0.15 * Math.sin(i * 2.3),
          alphaTip: 1.5 + 0.4 * Math.cos(i * 1.3),
          wave: 0.25,
          waveN: 1.5,
          pattern: 'dbl',
          thick: 0.06,
          outer: -1,
          groove: 0.3,
          widthK: 0.55,
          ruffle: 1.1,
          segScale: Math.max(0.5, ps * 0.5),
        }),
      ),
      pm,
    );
  const fm = std(0xd9e3b0, 0.45); // 花柱：淡黄绿，略带光泽
  const sg = std(0x9fb75a, 0.38); // 柱头：绿
  const pc = new THREE.CatmullRomCurve3([V3(0, 0.3, 0), V3(0.12, 3.6, 0.05), V3(0.35, 6.6, 0.1)]);
  H.add(taperTube(pc, t => 0.13 - 0.03 * t, 8, 6), fm);
  const tip = pc.getPointAt(1);
  for (let k = 0; k < 3; k++)
    H.add(
      new THREE.SphereGeometry(0.22, 7, 5),
      sg,
      new THREE.Matrix4().makeTranslation(tip.x + Math.cos(k * 2.094) * 0.17, tip.y + 0.05, tip.z + Math.sin(k * 2.094) * 0.17),
    );
  // 2 枚残存短雄蕊：细花丝 + 很小的淡黄、几乎无花粉的花药（参考照偶见）
  for (const ph of [1.1, 4.0]) {
    const d = V3(Math.sin(ph) * 0.45, 0.9, Math.cos(ph) * 0.45).normalize();
    const c = new THREE.CatmullRomCurve3([V3(0, 0.3, 0), d.clone().multiplyScalar(2.8), d.clone().multiplyScalar(4.6)]);
    H.add(taperTube(c, t => 0.05 - 0.015 * t, 5, 4), fm);
    H.add(new THREE.CapsuleGeometry(0.11, 0.5, 2, 5), std(0xe6cf86, 0.6), matAlong(c.getPointAt(1), V3(Math.cos(ph), 0.3, -Math.sin(ph))));
  }
  H.add(new THREE.SphereGeometry(0.4, 8, 5), gm, new THREE.Matrix4().makeTranslation(0, 0.35, 0));
}
function budGeo(len) {
  return cachedGeo(`bud-${len}`, () =>
    paramSurface(
      (u, v, o) => {
        const th = 2 * Math.PI * u;
        const rr = 1.4 * Math.pow(Math.sin(Math.PI * Math.pow(v, 0.72)), 0.55) * (1 - 0.05 * Math.cos(6 * th));
        o.set(rr * Math.cos(th), len * v, rr * Math.sin(th));
      },
      12,
      16,
      {
        thickness: 0.03,
        color: (u, v, back) => {
          const q = 0.62 + 0.38 * v;
          return [q, 0.8 + 0.2 * v, 0.5 + 0.42 * v];
        },
      },
    ),
  );
}
function pedicel(p, out, axis, len) {
  const up = V3(0, 1, 0);
  return new THREE.CatmullRomCurve3([
    p,
    p
      .clone()
      .addScaledVector(up, len * 0.4)
      .addScaledVector(out, len * 0.25),
    p.clone().addScaledVector(axis, len),
  ]);
}

export function buildLily(L, r, color, v, detail) {
  const ps = Math.max(0.5, detail?.petalScale ?? 1);
  const ls = detail?.leafScale ?? 1;
  const B = new Builder();
  const pm = v.double ? dblTepalMat(color) : tepalMat(color, v.tepal);
  const sm = std(0x5f8f38, 0.55);
  const gm = std(0x86a04a, 0.6);
  const lm = cached('leaf-tex', () =>
    applyOrganMaps(new THREE.MeshStandardMaterial({ color: 0x4a8434, roughness: 0.42, vertexColors: true }), 'leaf', 0.6),
  );
  const bm = cached(`bud-${v.colors.bm}`, () =>
    applyOrganMaps(new THREE.MeshStandardMaterial({ color: v.colors.bm, roughness: 0.5, vertexColors: true }), 'petal', 0.3),
  );
  const fm = std(v.colors.fm, 0.5);
  const am = std(v.colors.am, v.colors.amRough);
  const sway = (r() - 0.5) * 0.35;
  const pts = [];
  for (let i = 0; i <= 8; i++) {
    const t = i / 8;
    pts.push(V3(sway * t * t, -0.4 + t * (L + 0.4), 0.08 * Math.sin(t * 3)));
  }
  const stem = new THREE.CatmullRomCurve3(pts);
  B.add(
    taperTube(stem, t => 0.58 - 0.23 * t, 32, 7),
    sm,
  );
  const [leafLen, leafWid, nl] = v.leaf;
  const leaf = leafGeo(leafLen, leafWid);
  const open = v.open || OPEN3;
  // drop = 着生点在茎顶以下多少 cm（花簇形状不随枝长变化）
  const tOf = f => (f.drop !== undefined ? Math.max(0.3, 1 - f.drop / L) : f.t);
  const tLow = Math.min(...open.map(tOf));
  // 互生窄叶：从 6% 到花簇下方每 ~2.6 cm 一片（黄金角），越往上越短
  const leafTop = tLow - 0.04;
  const count = Math.max(4, Math.round(Math.min(Math.floor(((leafTop - 0.06) * L) / 2.6), nl) * ls * (v.leafFactor || 1)));
  for (let i = 0; i < count; i++) {
    const t = 0.06 + (i * (leafTop - 0.06)) / Math.max(1, count - 1);
    const p = stem.getPointAt(t);
    const scale = 0.8 + 0.25 * (1 - t);
    B.add(leaf, lm, matYawPitch(p, i * 2.399, 0.5 + 0.15 * t, 0, scale));
  }
  // 托叶：花簇正下方 4 片向外斜伸，托住花簇（避开正前方，免得挡花心）
  const cradle = leafGeo(leafLen * 0.85, leafWid * 1.05);
  const cp0 = stem.getPointAt(tLow - 0.015);
  for (const az of [-1.9, -0.95, 1.0, 2.2]) B.add(cradle, lm, matYawPitch(cp0, az + Math.PI, 0.95, 0, 1));
  const heads = [];
  const tilts = [], azimuths = [];
  const up = V3(0, 1, 0);
  for (const f of open) {
    const p = stem.getPointAt(tOf(f));
    const az = (f.az * Math.PI) / 180; // 方位角：0 = +Z（正对镜头）
    const out = V3(Math.sin(az), 0, Math.cos(az));
    const e = (f.elev * Math.PI) / 180; // 花轴仰角（水平以上）
    const axis = out.clone().multiplyScalar(Math.cos(e)).addScaledVector(up, Math.sin(e)).normalize();
    const pedDir = out.clone().multiplyScalar(Math.cos(0.75)).addScaledVector(up, Math.sin(0.75));
    const end = p.clone().addScaledVector(pedDir, f.ped);
    const pc = new THREE.CatmullRomCurve3([
      p,
      p.clone().addScaledVector(pedDir, f.ped * 0.5).addScaledVector(up, f.ped * 0.08),
      end,
    ]);
    B.add(taperTube(pc, t => 0.2 - 0.06 * t, 10, 5), sm);
    B.add(leafGeo(4, 0.8), lm, matYawPitch(p, az + Math.PI + 0.5, 0.7, 0, 0.7)); // 小苞叶
    const H = sub(B, matAlong(end, axis, f.roll || 0));
    if (v.double) doubleFlower(H, pm, gm, v, ps);
    else singleFlower(H, pm, { fm, am, gm }, v, ps);
    heads.push(end.clone().addScaledVector(axis, 2));
    tilts.push(Number(((Math.asin(axis.y) * 180) / Math.PI).toFixed(1)));
    azimuths.push(f.az);
    // 花间叶：侧花花梗基部各一片，斜向外上方从花与花之间伸出（偏后，不挡花心）
    if (Math.abs(f.az) > 20) B.add(cradle, lm, matYawPitch(p, ((f.az * 1.7) * Math.PI) / 180 + Math.PI, 0.6, 0, 0.7));
  }
  const top = stem.getPointAt(1);
  for (const [yaw, plen, blen] of v.buds) {
    const out = V3(Math.cos(yaw), 0, Math.sin(yaw));
    const axis = V3(0, 1, 0).multiplyScalar(Math.cos(0.18)).addScaledVector(out, Math.sin(0.18)).normalize();
    const p = top.clone().addScaledVector(out, 0.2);
    const pl = plen * 1.34; // long pedicels lift buds clearly above the flower cluster
    const pc = new THREE.CatmullRomCurve3([p, p.clone().add(V3(0, pl * 0.62, 0)), p.clone().addScaledVector(axis, pl)]);
    B.add(
      taperTube(pc, t => 0.16 - 0.05 * t, 8, 5),
      sm,
    );
    B.add(budGeo(blen), bm, matAlong(pc.getPointAt(1), axis));
  }
  const highest = heads.reduce((a, b) => (b.y > a.y ? b : a));
  return {
    B,
    head: highest.clone(),
    headR: 9,
    headPoints: heads.map(p => ({ p, r: 9 })),
    stemR: 0.6,
    stemMat: sm,
    accent: [pm],
    stats: { open: open.length, buds: v.buds.length, tilts, azimuths },
    smallMats: [lm, bm],
  };
}
export function buildLilyPlant(defs, variantOf, type, length, seed, color, detail) {
  const def = defs[type];
  const res = buildLily(length || def.defLen, rng((seed || 1) >>> 0), color || def.colors[0], variantOf(type), detail);
  const g = res.B.build();
  g.userData = {
    head: res.head,
    headR: res.headR,
    headPoints: res.headPoints,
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
