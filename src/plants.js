// 花材：程序化模型由代码生成；扫描 GLB 模型从 public/scans/ 加载（见 public/scans/LICENSES.md）
// 单位：厘米。每枝以「入口点」为原点，+Y 向上；入水部分由 main.js 单独绘制。
import * as THREE from 'three';
import { Builder, paramSurface, taperTube, naturalCurve, matAlong, matYawPitch, rng, smooth, V3 } from './geom.js';
import { leafTextures, petalTextures, barkTextures, fuzzTextures } from './textures.js';
// v3.1：新花材（百合 / 多色玫瑰 / 康乃馨 / 雏菊 / 多头玫瑰 / 鹤望兰 / 马蹄莲）与花头大小 API
import { isScanType, buildScanPlant, setScanColor, scanTintOf, SCAN_SPECS } from './scan/scanStems.js';
import { FLOWERS, buildFlower, setFlowerQuality, setHeadScale, setHeadColor, toHex, QUALITY_TYPES as FLOWER_QUALITY, HEAD_SCALE_MIN, HEAD_SCALE_MAX } from './flowers-next.js';
import { ROSE_CUT, buildRoseCutPlant } from './models3d/roseCut.js'; // 真 3D 切花玫瑰（单头）
import { buildRoseDounanPlant } from './models3d/roseDounan.js';
import { buildRoseMarketPlant } from './models3d/roseMarket.js';
import { buildRoseSpray } from './models3d/roseSpray.js'; // 真 3D 多头玫瑰（替换 flowers-next 的 buildSprayRose；原函数保留）
import { BLOOM_PLANTS, buildBloomPlant } from './models3d/bloomPlant.js';
import { buildParametricLily, refreshParametricLily, syncLilyDeformRest } from './models3d/lilyParametric.js';
import { MANISSA, buildManissaPlant } from './models3d/lilyManissa.js'; // 真 3D 黄天霸（一枝多头）
import { ORCHID, buildOrchidPlant } from './models3d/orchid.js'; // 真 3D 蝴蝶兰切花（替换程序模型 buildOrchid）
import { CAMELLIA, buildCamelliaPlant } from './models3d/camellia.js'; // 真 3D 山茶（替换程序模型；原 buildCamellia 留在 BASE_PLANTS 里不再调用）
import { TABLEDANCE, buildTabledancePlant } from './models3d/lilyTabledance.js';
import { SIBERIA, buildSiberiaPlant } from './models3d/lilySiberia.js';
import { DAISY } from './models3d/daisy.js';
import { GYPSOPHILA } from './models3d/gypsophila.js';
import { AZALEA } from './models3d/azalea.js';
import { HYDRANGEA, buildHydrangeaPlant } from './models3d/hydrangea.js';
import { REED, buildReedPlant } from './models3d/reed.js';
import { RATTAN, buildRattanPlant } from './models3d/rattan.js';
import { BAMBOO, buildBambooPlant } from './models3d/bamboo.js';
import { BRANCH, buildBranchPlant } from './models3d/branch.js';
import { PLUMTWIG, buildPlumTwigPlant } from './models3d/plumtwig.js';
import { LOTUS, buildLotusPlant } from './models3d/lotus.js';
import { DRIEDREED, buildDriedReedPlant } from './models3d/driedreed.js';
import { BUNNYTAIL, buildBunnyTailPlant } from './models3d/bunnytail.js';
import { NEEDLESPRIG, buildNeedleSprigPlant } from './models3d/needlesprig.js';
import { BIRD, buildBirdPlant } from './models3d/bird.js'; // 真 3D 鹤望兰（覆盖程序模型，id 仍是 bird）
import { CARNATION, buildCarnationPlant } from './models3d/carnation.js';
import { RUIYUNDIAN, buildRuiyundianPlant } from './models3d/ruiyundian.js'; // 真 3D 瑞云殿（白 / 粉），新 id
import { SPIDER_CHRYSANTHEMUM, buildSpiderChrysanthemumPlant } from './models3d/spiderChrysanthemum.js'; // 真 3D 黄蜘蛛菊，新 id
import { LOTUS_BUD, buildLotusBudPlant } from './models3d/lotusBud.js'; // 真 3D 青荷花苞（新 id lotus_bud）
import { XINZHONGSHI, buildXinzhongshiPlant } from './models3d/xinzhongshi.js'; // 真 3D 苋穗 / 龙胆
import { XZS_FILLERS, buildXzsFillerPlant } from './models3d/xinzhongshiFillers.js'; // 新中式配材：蓝盆花果球 / 细叶垂枝 / 白色小花簇 // 真 3D 青荷花苞（新 id lotus_bud）
import { CALLA, buildCallaPlant } from './models3d/calla.js'; // 真 3D 马蹄莲（替换 calla 的程序模型）
import { EUCALYPTUS, buildEucalyptusPlant } from './models3d/eucalyptus.js';
import { ASPIDISTRA, buildAspidistraPlant } from './models3d/aspidistra.js';
import { MONSTERA, buildMonsteraPlant } from './models3d/monstera.js'; // 真 3D 龟背叶切叶（新 id monstera_l / monstera_m / monstera_s）
import { ORCHIDLEAF, buildOrchidLeafPlant } from './models3d/orchidleaf.js';
import { modelDetail, MODEL3D_TYPES } from './model-detail.js';
/* ---------------- 材质 ---------------- */
const mc = new Map();
const cached = (k, f) => mc.get(k) || (mc.set(k, f()), mc.get(k));
const TX = {};
function tex() {
  if (!TX.leaf) Object.assign(TX, { leaf: leafTextures(), petal: petalTextures(), bark: barkTextures(), fuzz: fuzzTextures() });
  return TX;
}
const greenStem = (color = 0x5c7a42, rough = 0.55) => cached('gs' + color + rough, () => new THREE.MeshStandardMaterial({
  color, roughness: rough, vertexColors: true, normalMap: tex().fuzz.normal, normalScale: new THREE.Vector2(0.15, 0.15),
}));
const woodStem = (color = 0x7a6248) => cached('ws' + color, () => new THREE.MeshStandardMaterial({
  color, roughness: 0.9, vertexColors: true, map: tex().bark.map, normalMap: tex().bark.normal, normalScale: new THREE.Vector2(0.8, 0.8),
}));
const leafMat = (color, rough = 0.55, sheen = 0) => cached('lf' + color + rough + sheen, () => {
  const o = { color, roughness: rough, vertexColors: true, map: tex().leaf.map, normalMap: tex().leaf.normal, normalScale: new THREE.Vector2(0.7, 0.7) };
  return sheen ? new THREE.MeshPhysicalMaterial({ ...o, sheen, sheenRoughness: 0.6, sheenColor: new THREE.Color(0xdde8e2) }) : new THREE.MeshStandardMaterial(o);
});
const plainMat = (color, rough = 0.7, extra = {}) => cached('pl' + color + rough + JSON.stringify(extra), () => new THREE.MeshStandardMaterial({ color, roughness: rough, vertexColors: true, ...extra }));
const fuzzMat = (color) => cached('fz' + color, () => new THREE.MeshPhysicalMaterial({
  color, roughness: 0.95, vertexColors: true, map: tex().fuzz.map, normalMap: tex().fuzz.normal, sheen: 1, sheenRoughness: 0.8, sheenColor: new THREE.Color(0xffffff),
}));
// 可调色的主材质（每枝独立，用于颜色选择器）：花瓣带细纹、绒光、微弱自发光模拟透光
function petalMat(color, opts = {}) {
  const c = new THREE.Color(color);
  return new THREE.MeshPhysicalMaterial({
    color: c, vertexColors: true, map: tex().petal.map, normalMap: tex().petal.normal, normalScale: new THREE.Vector2(0.35, 0.35),
    roughness: 0.55, sheen: 0.35, sheenRoughness: 0.5, sheenColor: c.clone().lerp(new THREE.Color(0xffffff), 0.45),
    emissive: c.clone(), emissiveIntensity: 0.035, ...opts,
  });
}

/* ---------------- 通用部件 ---------------- */
const sub = (B, M) => ({
  add: (g, mat, m) => B.add(g, mat, m ? M.clone().multiply(m) : M),
  addObject: o => { o.applyMatrix4(M); B.addObject(o); },
});
const geoCache = new Map();
const gc = (k, f) => geoCache.get(k) || (geoCache.set(k, f()), geoCache.get(k));

function leafW(v, shape) {
  switch (shape) {
    case 'round': return Math.sqrt(Math.max(0.0, 1 - (2 * v - 1) ** 2)) * 0.98 + 0.02;
    case 'lance': return Math.pow(Math.sin(Math.PI * Math.pow(v, 0.62)), 0.9);
    case 'strap': return Math.min(1, v * 8) * Math.pow(1 - v, 0.55);
    case 'obovate': return Math.pow(Math.sin(Math.PI * Math.pow(v, 1.45)), 0.75);
    default: return Math.pow(Math.sin(Math.PI * v), 0.75);
  }
}
/** 叶：+Y 叶尖，+Z 正面；fold 中脉对折，curve 叶尖后垂，serr 锯齿，twist 扭转；背面颜色较浅 */
function leafGeo(o) {
  const { len, wid, shape = 'oval', fold = 0.25, curve = 0.12, serr = 0, teeth = 10, twist = 0, nu = 8, nv = 14, thick = 0.03, tone = [0.9, 0.92, 0.88] } = o;
  return gc('leaf' + JSON.stringify(o), () => paramSurface((u, v, out) => {
    const s = (u - 0.5) * 2;
    let w = leafW(v, shape);
    if (serr) w *= 1 - serr * Math.pow(Math.abs(Math.sin(v * Math.PI * teeth)), 3) * smooth(0.05, 0.2, v);
    const x = s * wid * 0.5 * w;
    const y = v * len * (1 - curve * 0.25 * v * v);
    const z = fold * Math.abs(x) - curve * len * v * v;
    const a = twist * v;
    out.set(x * Math.cos(a) - z * Math.sin(a), y, x * Math.sin(a) + z * Math.cos(a));
  }, nu, nv, {
    thickness: thick,
    color: (u, v, back) => {
      const k = 0.88 + 0.12 * smooth(0, 0.4, v);
      return back ? [tone[0] * 1.12, tone[1] * 1.12, tone[2] * 1.1] : [tone[0] * k, tone[1] * k, tone[2] * k];
    },
  }));
}
/** 花瓣：W(v) 轮廓；cup 横向内扣；reflex 瓣尖外翻；curl 瓣缘外卷；渐变：基部深、边缘浅 */
function petalGeo({ len, wid, shape = 'rose', cup = 0.5, reflex = 0, curl = 0, notch = 0, nu = 10, nv = 12, thick = 0.035, base = [0.6, 0.55, 0.55], tip = [1, 1, 1], back = 0.9, key = null }) {
  const make = () => paramSurface((u, v, out) => {
    const s = (u - 0.5) * 2;
    let w;
    if (shape === 'rose') w = 0.14 + 0.86 * (v < 0.62 ? Math.pow(Math.sin(Math.PI / 2 * v / 0.62), 0.7) : 0.55 + 0.45 * Math.sqrt(Math.max(0, 1 - ((v - 0.62) / 0.38) ** 2)));
    else if (shape === 'round') w = 0.12 + 0.88 * Math.pow(Math.sin(Math.PI * Math.pow(v, 1.25)), 0.55);
    else if (shape === 'strap') w = Math.min(1, 0.25 + v * 5) * (1 - 0.6 * smooth(0.8, 1, v));
    else if (shape === 'point') w = Math.pow(Math.sin(Math.PI * Math.pow(v, 0.8)), 0.8);
    else w = Math.pow(Math.sin(Math.PI * v), 0.7);
    const x = s * wid * 0.5 * w;
    const rf = Math.pow(Math.max(0, v - 0.5) / 0.5, 2);
    const e = Math.max(0, Math.abs(s) - 0.5) / 0.5;
    let y = v * len - reflex * rf * len * 0.12 - notch * (1 - s * s) * smooth(0.88, 1, v) * len * 0.08;
    if (shape === 'rose' || shape === 'round') y -= s * s * smooth(0.55, 1, v) * len * (shape === 'rose' ? 0.2 : 0.12);
    const z = cup * s * s * wid * 0.5 * (0.3 + 0.7 * v) - reflex * rf * len * 0.38 - curl * e * e * (0.3 + v) * wid * 0.3;
    out.set(x, y, z);
  }, nu, nv, {
    thickness: thick,
    color: (u, v, bk) => {
      const k = smooth(0, 0.85, v), ed = Math.abs(u - 0.5) * 2 * 0.15;
      const c = [0, 1, 2].map(i => Math.min(1, base[i] + (tip[i] - base[i]) * Math.min(1, k + ed)));
      return bk ? c.map(x => Math.min(1, x * back + 0.04)) : c;
    },
  });
  return key ? gc(key, make) : make();
}
const coneGeo = () => gc('cone', () => { const g = new THREE.ConeGeometry(0.1, 0.5, 7, 1); g.translate(0, 0.25, 0); return g; });
const cylGeo = (rt = 0.035, rb = 0.045, rad = 5) => gc('cyl' + rt + rb + rad, () => { const g = new THREE.CylinderGeometry(rt, rb, 1, rad, 1); g.translate(0, 0.5, 0); return g; });
const sphereGeo = (r = 1, w = 12, h = 8) => gc('sph' + r + w + h, () => new THREE.SphereGeometry(r, w, h));
const icoGeo = (r = 1, d = 1) => gc('ico' + r + d, () => new THREE.IcosahedronGeometry(r, d));

function instanced(geo, mat, mats, colors) {
  if (mat.vertexColors && !geo.attributes.color) {
    geo.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(geo.attributes.position.count * 3).fill(1), 3));
  }
  const m = new THREE.InstancedMesh(geo, mat, mats.length);
  mats.forEach((x, i) => m.setMatrixAt(i, x));
  if (colors) colors.forEach((c, i) => m.setColorAt(i, c));
  m.castShadow = true; m.receiveShadow = true;
  m.computeBoundingSphere();
  return m;
}
function randPerp(t, r) {
  const a = V3(r() - 0.5, r() - 0.5, r() - 0.5);
  return a.addScaledVector(t, -a.dot(t)).normalize();
}
const stemColor = t => { const k = 0.82 + 0.18 * t; return [k, k, k * 0.95]; };

/* =====================================================
   主花
   ===================================================== */

// 斗南玫瑰：约 26 片螺旋排列的分层花瓣、萼片、复叶、刺
function buildRose(L, r, accent) {
  const B = new Builder();
  const pm = petalMat(accent);
  const stemL = L - 4;
  const curve = naturalCurve(stemL, r, { bend: 0.035, wobble: 0.015 });
  const sm = greenStem(0x55703c);
  const sr = t => 0.32 - 0.1 * t;
  B.add(taperTube(curve, sr, 48, 10, { color: stemColor }), sm);
  // 刺
  const nThorn = Math.floor(stemL / 3.2);
  for (let i = 0; i < nThorn; i++) {
    const t = 0.08 + r() * 0.8, p = curve.getPointAt(t), tg = curve.getTangentAt(t), rd = randPerp(tg, r);
    const dir = rd.clone().addScaledVector(tg, -0.35).normalize();
    B.add(coneGeo(), plainMat(0x7a5a3a, 0.6), matAlong(p.addScaledVector(rd, sr(t) * 0.7), dir, 0, V3(1.3, 0.9 + r() * 0.5, 1.3)));
  }
  // 复叶（5 小叶）
  const lm = leafMat(0x3f5c31, 0.42);
  const leaflet = leafGeo({ len: 3.2, wid: 2, shape: 'oval', serr: 0.12, teeth: 9, fold: 0.18, curve: 0.08 });
  for (let i = 0; i < 3; i++) {
    const t = 0.34 + i * 0.16 + r() * 0.04, p = curve.getPointAt(t);
    const M = matYawPitch(p, r() * 6.28, 0.75 + r() * 0.3);
    const S = sub(B, M);
    const pet = new THREE.CatmullRomCurve3([V3(0, 0, 0), V3(0, 2, -0.3), V3(0, 4.2, -1.0)]);
    S.add(taperTube(pet, t2 => 0.08 - 0.03 * t2, 10, 5), sm);
    S.add(leaflet, lm, matYawPitch(pet.getPointAt(1), 0, 0.3, 0, 1));
    for (const [tt, side] of [[0.45, 1], [0.45, -1], [0.85, 1], [0.85, -1]]) {
      const q = pet.getPointAt(tt);
      S.add(leaflet, lm, new THREE.Matrix4().makeTranslation(q.x, q.y, q.z).multiply(new THREE.Matrix4().makeRotationZ(-side * 1.15)).multiply(new THREE.Matrix4().makeRotationX(-0.25)).multiply(new THREE.Matrix4().makeScale(0.8, 0.8, 0.8)));
    }
  }
  // 花头
  const top = curve.getPointAt(1), dir = curve.getTangentAt(1);
  const HM = matAlong(top, dir, r() * 6.28);
  const H = sub(B, HM);
  const rec = new THREE.LatheGeometry([[0.2, -0.4], [0.5, 0], [0.75, 0.5], [0.6, 0.9], [0, 1.0]].map(([x, y]) => new THREE.Vector2(x, y)), 20);
  H.add(rec, sm);
  const sepal = leafGeo({ len: 2.6, wid: 0.7, shape: 'lance', fold: 0.1, curve: 0.5, nv: 10, nu: 4, tone: [0.8, 0.85, 0.75] });
  for (let i = 0; i < 5; i++) H.add(sepal, lm, matYawPitch(V3(0, 0.7, 0), i * 1.2566 + 0.3, 1.9 + r() * 0.4));
  // 花心：紧包的芽心，遮住花托
  H.add(sphereGeo(1, 18, 14), pm, new THREE.Matrix4().makeTranslation(0, 1.55, 0).multiply(new THREE.Matrix4().makeScale(0.55, 0.85, 0.55)));
  const open = 0.72 + r() * 0.28, N = 26;
  for (let i = 0; i < N; i++) {
    const k = i / (N - 1);
    const len = 1.7 + k * 2.4 * (0.8 + open * 0.2), wid = len * (0.85 + 0.3 * k);
    const g = petalGeo({
      len, wid, shape: 'rose', cup: 0.95 - 0.45 * k, reflex: Math.pow(k, 1.6) * 1.1 * open, curl: 0.25 + 0.9 * k * open,
      base: [0.5 + 0.1 * k, 0.42 + 0.1 * k, 0.45 + 0.1 * k], tip: [1, 0.97, 0.96].map(x => x * (0.86 + 0.14 * k)), nu: 12, nv: 16,
    });
    const yaw = i * 2.39996, pitch = 0.06 + Math.pow(k, 1.4) * (0.75 + 0.55 * open);
    const r0 = 0.12 + k * 0.55;
    const pos = V3(-Math.sin(yaw) * r0, 0.85 + (1 - k) * 0.3, -Math.cos(yaw) * r0);
    H.add(g, pm, matYawPitch(pos, yaw, pitch, (r() - 0.5) * 0.15));
  }
  const head = top.clone().addScaledVector(dir, 2.6);
  return { B, head, headR: 3.6, stemR: 0.32, stemMat: sm, accent: [pm] };
}

// 山茶：三轮圆瓣 + 金黄雄蕊柱，革质亮叶
function buildCamellia(L, r, accent) {
  const B = new Builder();
  const pm = petalMat(accent, { roughness: 0.42 });
  const sm = woodStem(0x6b5640);
  const curve = naturalCurve(L - 2, r, { bend: 0.08, wobble: 0.03 });
  B.add(taperTube(curve, t => 0.34 - 0.16 * t, 40, 8, { vScale: 0.1 }), sm);
  const lm = leafMat(0x2c4a26, 0.28);
  const lg = leafGeo({ len: 6.5, wid: 3.2, shape: 'oval', serr: 0.04, teeth: 16, fold: 0.22, curve: 0.1, nv: 16 });
  const nl = 5 + Math.floor(r() * 3);
  for (let i = 0; i < nl; i++) {
    const t = 0.45 + (i / nl) * 0.5, p = curve.getPointAt(t);
    B.add(lg, lm, matYawPitch(p, i * 2.4 + r(), 0.9 + r() * 0.5, 0, 0.75 + 0.35 * r()));
  }
  const top = curve.getPointAt(1), dir = curve.getTangentAt(1);
  const fd = dir.clone().add(V3(0, 0, 0.35)).normalize();
  const H = sub(B, matAlong(top, fd, r() * 6));
  H.add(sphereGeo(0.7, 14, 10), plainMat(0x4a5e34, 0.6));
  const rows = [[7, 3.2, 3.0, 1.35, 0.35], [6, 2.6, 2.6, 0.95, 0.5], [5, 1.9, 2.0, 0.55, 0.7]];
  rows.forEach(([n, len, wid, pitch, cup], ri) => {
    for (let i = 0; i < n; i++) {
      const g = petalGeo({ len, wid, shape: 'rose', cup: cup * 0.8, reflex: ri === 0 ? 0.2 : 0.06, curl: 0.12, notch: 0.25, base: [0.55, 0.5, 0.52], tip: [1, 0.97, 0.97], nu: 14, nv: 14 });
      const yaw = (i / n) * Math.PI * 2 + ri * 0.45 + r() * 0.2;
      H.add(g, pm, matYawPitch(V3(-Math.sin(yaw) * 0.3, 0.5 + ri * 0.12, -Math.cos(yaw) * 0.3), yaw, pitch + (r() - 0.5) * 0.15, (r() - 0.5) * 0.2));
    }
  });
  // 雄蕊
  const fil = [], anth = [];
  for (let i = 0; i < 60; i++) {
    const a = i * 2.39996, rr = 0.15 + Math.sqrt(i / 60) * 0.55;
    const base = V3(Math.cos(a) * rr * 0.5, 0.7, Math.sin(a) * rr * 0.5);
    const d = V3(Math.cos(a) * rr * 0.5, 1, Math.sin(a) * rr * 0.5).normalize();
    const l = 1.4 + r() * 0.4;
    fil.push(matAlong(base, d, 0, V3(0.7, l, 0.7)));
    anth.push(matAlong(base.clone().addScaledVector(d, l), d, 0, V3(0.09, 0.07, 0.09)));
  }
  H.addObject(instanced(cylGeo(0.03, 0.04), plainMat(0xf2ead0, 0.6), fil));
  H.addObject(instanced(sphereGeo(1, 8, 6), plainMat(0xe0a91e, 0.5), anth));
  // 花苞
  const bp = curve.getPointAt(0.82), bd = randPerp(curve.getTangentAt(0.82), r).add(V3(0, 1, 0)).normalize();
  B.add(sphereGeo(1, 14, 10), pm, matAlong(bp.addScaledVector(bd, 0.9), bd, 0, V3(0.8, 1.05, 0.8)));
  return { B, head: top.clone().addScaledVector(fd, 1.2), headR: 4.2, stemR: 0.34, stemMat: sm, accent: [pm] };
}

// 蝴蝶兰：拱形花梗，5–7 朵（萼片 3 + 宽花瓣 2 + 唇瓣），顶端花苞
function orchidFlowerParts() {
  return gc('orchidParts', () => ({
    sepal: petalGeo({ len: 3.4, wid: 1.6, shape: 'point', cup: 0.25, reflex: 0.1, base: [0.85, 0.82, 0.86], tip: [1, 1, 1], nu: 8, nv: 10, thick: 0.04 }),
    petal: petalGeo({ len: 3.2, wid: 3.6, shape: 'round', cup: 0.2, reflex: 0.12, curl: 0.15, base: [0.8, 0.76, 0.82], tip: [1, 1, 1], nu: 12, nv: 12, thick: 0.04 }),
    lip: petalGeo({ len: 2.2, wid: 1.5, shape: 'point', cup: 1.2, reflex: 0.6, base: [0.55, 0.3, 0.42], tip: [0.75, 0.45, 0.6], nu: 8, nv: 10, thick: 0.04 }),
  }));
}
function buildOrchid(L, r, accent) {
  const B = new Builder();
  const pm = petalMat(accent, { roughness: 0.4, sheen: 0.5 });
  const sm = greenStem(0x4d5e33, 0.5);
  const ph = r() * 6.28, fx = Math.cos(ph), fz = Math.sin(ph);
  const up = L * 0.62, reach = L * 0.42;
  const pts = [V3(0, -0.4, 0), V3(0, 0.6, 0), V3(fx * 0.4, up * 0.5, fz * 0.4), V3(fx * 1.5, up, fz * 1.5)];
  for (let i = 1; i <= 4; i++) { const t = i / 4; pts.push(V3(fx * (1.5 + reach * t), up + Math.sin(t * Math.PI * 0.8) * 3 - t * t * 6, fz * (1.5 + reach * t))); }
  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
  B.add(taperTube(curve, t => 0.24 - 0.12 * t, 60, 8, { color: stemColor }), sm);
  const parts = orchidFlowerParts();
  const n = 5 + Math.floor(r() * 3);
  const yellow = plainMat(0xe8c24a, 0.5);
  let headP = null;
  for (let i = 0; i < n; i++) {
    const t = 0.52 + (i / (n + 1.5)) * 0.45, p = curve.getPointAt(t), tg = curve.getTangentAt(t);
    const side = i % 2 ? 1 : -1;
    const lat = V3(-fz, 0, fx).multiplyScalar(side);
    const face = V3(fx, -0.15, fz).addScaledVector(lat, 0.6).normalize();
    const s = 1 - i * 0.06;
    const ped = p.clone().addScaledVector(lat, 1.1).add(V3(0, -0.6, 0));
    B.add(taperTube(new THREE.CatmullRomCurve3([p, p.clone().addScaledVector(lat, 0.6).add(V3(0, 0.1, 0)), ped]), () => 0.07, 8, 5), sm);
    const z = face, y = V3(0, 1, 0).addScaledVector(z, -z.y).normalize(), x = new THREE.Vector3().crossVectors(y, z);
    const F = new THREE.Matrix4().makeBasis(x, y, z).setPosition(ped);
    F.multiply(new THREE.Matrix4().makeScale(s, s, s));
    const S = sub(B, F);
    const rz = a => new THREE.Matrix4().makeRotationZ(a);
    S.add(parts.sepal, pm, rz(0));
    S.add(parts.sepal, pm, rz(2.3)); S.add(parts.sepal, pm, rz(-2.3));
    S.add(parts.petal, pm, rz(1.2).multiply(new THREE.Matrix4().makeTranslation(0, 0, 0.05)));
    S.add(parts.petal, pm, rz(-1.2).multiply(new THREE.Matrix4().makeTranslation(0, 0, 0.05)));
    S.add(parts.lip, pm, rz(Math.PI).multiply(new THREE.Matrix4().makeTranslation(0, 0.1, 0.35)));
    S.add(sphereGeo(0.32, 10, 8), yellow, new THREE.Matrix4().makeTranslation(0, -0.2, 0.45));
    S.add(sphereGeo(0.25, 10, 8), plainMat(0xf4efe6, 0.4), new THREE.Matrix4().makeTranslation(0, 0.35, 0.4).multiply(new THREE.Matrix4().makeScale(1, 1.6, 1)));
    if (i === 0) headP = ped.clone();
  }
  for (let i = 0; i < 3; i++) {
    const t = 0.94 + i * 0.025, p = curve.getPointAt(Math.min(t, 1)), d = curve.getTangentAt(Math.min(t, 1));
    B.add(sphereGeo(1, 12, 8), pm, matAlong(p.addScaledVector(randPerp(d, r), 0.4), d, 0, V3(0.45 - i * 0.1, 0.7 - i * 0.12, 0.45 - i * 0.1)));
  }
  return { B, head: headP || curve.getPointAt(0.7), headR: 5, stemR: 0.24, stemMat: sm, accent: [pm] };
}

// 绣球：约 220 朵四瓣小花（实例化）组成的花球
function floretGeo() {
  return gc('floret', () => {
    const B = new Builder();
    const m = new THREE.MeshBasicMaterial();
    const pg = petalGeo({ len: 1.05, wid: 1.0, shape: 'round', cup: -0.25, reflex: 0.15, base: [0.8, 0.86, 0.76], tip: [1, 1, 1], nu: 6, nv: 6, thick: 0.03 });
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2 + Math.PI / 4 + (Math.random() - 0.5) * 0.15;
      B.add(pg, m, new THREE.Matrix4().makeRotationZ(a).multiply(new THREE.Matrix4().makeTranslation(0, 0.06, 0)).multiply(new THREE.Matrix4().makeRotationX(-0.2)));
    }
    const bead = new THREE.SphereGeometry(0.075, 8, 6);
    const n = bead.attributes.position.count;
    bead.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(n * 3).map((_, i) => [0.82, 0.86, 0.7][i % 3]), 3));
    B.add(bead, m, new THREE.Matrix4().makeTranslation(0, 0, 0.04));
    return B.build().children[0].geometry;
  });
}
function buildHydrangea(L, r, accent, q = 1) {
  const B = new Builder();
  const pm = petalMat(accent, { roughness: 0.55, emissiveIntensity: 0.05 });
  const sm = greenStem(0x667a46);
  const HR = 6.6;
  const curve = naturalCurve(L - HR * 1.2, r, { bend: 0.03, wobble: 0.01 });
  B.add(taperTube(curve, t => 0.55 - 0.15 * t, 32, 10, { color: stemColor }), sm);
  const lm = leafMat(0x46663a, 0.6);
  const lg = leafGeo({ len: 11, wid: 6.4, shape: 'oval', serr: 0.06, teeth: 14, fold: 0.2, curve: 0.18, nv: 18, nu: 10 });
  const lt = curve.getPointAt(0.8), ly = r() * 6;
  for (let i = 0; i < 2; i++) B.add(lg, lm, matYawPitch(lt, ly + i * Math.PI, 1.0 + r() * 0.2));
  const top = curve.getPointAt(1), dir = curve.getTangentAt(1);
  const HM = matAlong(top, dir, r() * 6);
  const H = sub(B, HM);
  H.add(icoGeo(1, 3), plainMat(0x6d7a5a, 0.9), new THREE.Matrix4().makeTranslation(0, HR * 0.72, 0).multiply(new THREE.Matrix4().makeScale(HR * 0.86, HR * 0.74, HR * 0.86)));
  const N = Math.round(230 * q), mats = [], cols = [];
  const qn = new THREE.Quaternion(), pos = V3(), nrm = V3(), Z = V3(0, 0, 1), qr = new THREE.Quaternion();
  for (let i = 0; i < N * 1.7 && mats.length < N; i++) {
    const y = 1 - (i / (N * 1.7 - 1)) * 2;
    if (y < -0.5) continue;
    const rad = Math.sqrt(1 - y * y), th = i * 2.39996 + r() * 0.2;
    nrm.set(Math.cos(th) * rad, y, Math.sin(th) * rad);
    pos.copy(nrm).multiplyScalar(HR * (0.95 + r() * 0.1));
    pos.y = pos.y * 0.86 + HR * 0.72;
    qn.setFromUnitVectors(Z, nrm.clone().add(V3(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(0.5)).normalize());
    qr.setFromAxisAngle(Z, r() * 6.28); qn.multiply(qr);
    const s = 1.05 + r() * 0.5;
    mats.push(new THREE.Matrix4().compose(pos.clone(), qn.clone(), V3(s, s, s)));
    const c = new THREE.Color(1, 1, 1).offsetHSL((r() - 0.5) * 0.05, 0, -r() * 0.14);
    if (r() < 0.12) c.lerp(new THREE.Color(0xd8e6c0), 0.4);
    cols.push(c);
  }
  H.addObject(instanced(floretGeo(), pm, mats, cols));
  return { B, head: top.clone().addScaledVector(dir, HR * 0.72), headR: HR, stemR: 0.55, stemMat: sm, accent: [pm] };
}

/* =====================================================
   配花
   ===================================================== */

// 小菊：可见花心（半球花盘 + 管状小花）+ 两轮舌状花瓣
function daisyHead() {
  return gc('daisyHead', () => {
    const disk = new Builder(), petals = new Builder();
    const m = new THREE.MeshBasicMaterial();
    const dome = new THREE.LatheGeometry([[0, 0.34], [0.25, 0.32], [0.45, 0.25], [0.58, 0.12], [0.62, 0], [0.4, -0.15], [0, -0.2]].map(([x, y]) => new THREE.Vector2(x, y)), 28);
    const n = dome.attributes.position.count, col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const y = dome.attributes.position.getY(i); const k = smooth(0.1, 0.34, y); col.set([0.9 - k * 0.3, 0.66 - k * 0.04, 0.12 + k * 0.08], i * 3); }
    dome.setAttribute('color', new THREE.BufferAttribute(col, 3));
    disk.add(dome, m);
    const dot = new THREE.IcosahedronGeometry(0.065, 1);
    const dn = dot.attributes.position.count;
    for (let i = 0; i < 46; i++) {
      const k = i / 46, col = k < 0.35 ? [0.55, 0.62, 0.2] : [0.92, 0.68, 0.12];
      dot.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(dn * 3).map((_, j) => col[j % 3]), 3));
      const rr = Math.sqrt(i / 46) * 0.56, a = i * 2.39996;
      const y = 0.34 * Math.cos(rr / 0.62 * Math.PI / 2) + 0.02;
      disk.add(dot, m, new THREE.Matrix4().makeTranslation(Math.cos(a) * rr, y, Math.sin(a) * rr));
    }
    for (let row = 0; row < 2; row++) {
      const pg = petalGeo({ len: row ? 1.25 : 1.5, wid: 0.42, shape: 'strap', cup: 0.35, reflex: 0.25, notch: 0.8, base: [0.82, 0.8, 0.7], tip: [1, 1, 1], nu: 5, nv: 9, thick: 0.025 });
      const nP = 14;
      for (let i = 0; i < nP; i++) {
        const yaw = (i / nP) * Math.PI * 2 + row * (Math.PI / nP);
        petals.add(pg, m, matYawPitch(V3(-Math.sin(yaw) * 0.5, 0.05 + row * 0.06, -Math.cos(yaw) * 0.5), yaw, row ? 1.15 : 1.42, 0));
      }
    }
    return { disk: disk.build().children[0].geometry, petals: petals.build().children[0].geometry };
  });
}
function buildChrysanthemum(L, r, accent) {
  const B = new Builder();
  const pm = petalMat(accent, { roughness: 0.55 });
  const sm = greenStem(0x56713f);
  const curve = naturalCurve(L * 0.68, r, { bend: 0.05 });
  B.add(taperTube(curve, t => 0.26 - 0.08 * t, 32, 8, { color: stemColor }), sm);
  const lm = leafMat(0x4a6838, 0.65);
  const lg = leafGeo({ len: 4, wid: 2.6, shape: 'oval', serr: 0.35, teeth: 3.5, fold: 0.15, curve: 0.15, nv: 14 });
  for (let i = 0; i < 5; i++) B.add(lg, lm, matYawPitch(curve.getPointAt(0.2 + i * 0.13), i * 2.3 + r(), 0.95 + r() * 0.3, 0, 0.8 + r() * 0.3));
  const dh = daisyHead(), dm = plainMat(0xffffff, 0.75, { normalMap: tex().fuzz.normal });
  const fork = curve.getPointAt(1), fd = curve.getTangentAt(1);
  const heads = 5 + Math.floor(r() * 3);
  let hc = V3();
  for (let i = 0; i < heads; i++) {
    const a = (i / heads) * Math.PI * 2 + r(), spread = i === 0 ? 0.3 : 2.2 + r() * 3;
    const rise = L * 0.3 - (i === 0 ? 0 : r() * 5);
    const end = fork.clone().addScaledVector(fd, rise).add(V3(Math.cos(a) * spread, 0, Math.sin(a) * spread));
    const mid = fork.clone().lerp(end, 0.55).add(V3(Math.cos(a) * spread * 0.25, 0, Math.sin(a) * spread * 0.25));
    const c = new THREE.CatmullRomCurve3([fork, mid, end]);
    B.add(taperTube(c, t => 0.13 - 0.04 * t, 12, 6), sm);
    if (i > 1) B.add(lg, lm, matYawPitch(c.getPointAt(0.4), a, 1.1, 0, 0.5));
    const s = i === 0 ? 1.35 : 1.0 + r() * 0.3;
    const M = matAlong(end, c.getTangentAt(1).add(V3(0, 0.6, 0)).normalize(), r() * 6, s);
    B.add(dh.disk, dm, M);
    B.add(dh.petals, pm, M);
    B.add(sphereGeo(0.3, 10, 8), sm, M.clone().multiply(new THREE.Matrix4().makeTranslation(0, -0.2, 0)));
    hc.add(end);
  }
  return { B, head: hc.multiplyScalar(1 / heads), headR: 4, stemR: 0.26, stemMat: sm, accent: [pm] };
}

// 满天星：多级分叉 + 数百朵小花
function buildGypsophila(L, r, accent, q = 1) {
  const B = new Builder();
  const pm = petalMat(accent, { roughness: 0.8, sheen: 0.4, emissiveIntensity: 0.1 });
  const sm = greenStem(0x7d8a68, 0.7);
  const flowers = [];
  const fq = new THREE.Quaternion();
  function grow(start, dir, len, rad, depth) {
    const p1 = start.clone().addScaledVector(dir, len * 0.5).add(V3((r() - 0.5) * len * 0.12, 0, (r() - 0.5) * len * 0.12));
    const end = start.clone().addScaledVector(dir, len).add(V3((r() - 0.5) * len * 0.2, 0, (r() - 0.5) * len * 0.2));
    const c = new THREE.CatmullRomCurve3([start, p1, end]);
    B.add(taperTube(c, t => rad * (1 - 0.35 * t), depth > 2 ? 10 : 5, depth > 2 ? 6 : 4), sm);
    if (depth === 0) {
      for (let k = 0; k < 4; k++) {
        const fp = end.clone().add(V3((r() - 0.5) * 0.9, (r() - 0.3) * 0.6, (r() - 0.5) * 0.9));
        fq.setFromEuler(new THREE.Euler(r() * 6, r() * 6, r() * 6));
        const s = 0.75 + r() * 0.5;
        flowers.push(new THREE.Matrix4().compose(fp, fq.clone(), V3(s, s * 0.75, s)));
      }
      return;
    }
    const kids = depth >= 3 ? 3 : 3;
    for (let k = 0; k < kids; k++) {
      const t = 0.55 + r() * 0.45, sp = c.getPointAt(t), a = r() * 6.28;
      const nd = c.getTangentAt(t).add(V3(Math.cos(a) * 0.75, 0.25, Math.sin(a) * 0.75)).normalize();
      grow(sp, nd, len * (0.5 + r() * 0.2), rad * 0.62, depth - 1);
    }
  }
  const mainL = L * 0.5;
  const main = naturalCurve(mainL, r, { bend: 0.04 });
  B.add(taperTube(main, t => 0.2 - 0.06 * t, 20, 6, { color: stemColor }), sm);
  const depth = q < 1 ? 3 : 4;
  for (let i = 0; i < 3; i++) {
    const t = 0.7 + i * 0.15, a = i * 2.1 + r();
    grow(main.getPointAt(Math.min(t, 1)), main.getTangentAt(Math.min(t, 1)).add(V3(Math.cos(a) * 0.5, 0.2, Math.sin(a) * 0.5)).normalize(), L * 0.32, 0.12, depth);
  }
  const g = gc('gypF', () => {
    const b = new THREE.IcosahedronGeometry(0.17, 1);
    const p = b.attributes.position;
    for (let i = 0; i < p.count; i++) { const v = V3(p.getX(i), p.getY(i), p.getZ(i)); const k = 1 + 0.18 * Math.sin(v.x * 40) * Math.sin(v.z * 40); p.setXYZ(i, v.x * k, v.y * k, v.z * k); }
    b.computeVertexNormals();
    return b;
  });
  B.addObject(instanced(g, pm, flowers));
  return { B, head: main.getPointAt(1).add(V3(0, L * 0.3, 0)), headR: L * 0.22, stemR: 0.2, stemMat: sm, accent: [pm] };
}

// 杜鹃枝：木质分枝，枝端轮生小叶 + 漏斗形五裂花
function azaleaFlower() {
  return gc('azF', () => {
    const b = new Builder(), m = new THREE.MeshBasicMaterial();
    const pg = petalGeo({ len: 2.3, wid: 1.7, shape: 'round', cup: 0.3, reflex: 0.4, curl: 0.2, base: [0.6, 0.45, 0.5], tip: [1, 1, 1], nu: 8, nv: 10, thick: 0.03 });
    for (let i = 0; i < 5; i++) { const y = i * 1.2566; b.add(pg, m, matYawPitch(V3(-Math.sin(y) * 0.25, 0.7, -Math.cos(y) * 0.25), y, 0.85, 0)); }
    const tube = new THREE.CylinderGeometry(0.4, 0.14, 0.9, 14, 1, true); tube.translate(0, 0.45, 0);
    b.add(tube, m);
    return b.build().children[0].geometry;
  });
}
function buildAzalea(L, r, accent) {
  const B = new Builder();
  const pm = petalMat(accent, { roughness: 0.5 });
  const sm = woodStem(0x6e5a44);
  const lm = leafMat(0x4a6a34, 0.5);
  const lg = leafGeo({ len: 2.8, wid: 1.2, shape: 'obovate', fold: 0.25, curve: 0.15, nv: 10, nu: 6 });
  const fg = azaleaFlower();
  const stamen = plainMat(0xf0d8dc, 0.5);
  const tips = [];
  function grow(start, dir, len, rad, depth) {
    const pts = [start.clone()]; let p = start.clone(), d = dir.clone();
    for (let i = 0; i < 4; i++) { d.add(V3((r() - 0.5) * 0.45, 0.06, (r() - 0.5) * 0.45)).normalize(); p = p.clone().addScaledVector(d, len / 4); pts.push(p); }
    const c = new THREE.CatmullRomCurve3(pts);
    B.add(taperTube(c, t => rad * (1 - 0.45 * t), 16, 7, { vScale: 0.12 }), sm);
    if (depth <= 0) { tips.push({ p, d: c.getTangentAt(1) }); return; }
    const kids = 2 + (r() < 0.5 ? 1 : 0);
    for (let k = 0; k < kids; k++) {
      const t = 0.5 + r() * 0.45, sp = c.getPointAt(t), a = r() * 6.28;
      grow(sp, c.getTangentAt(t).add(V3(Math.cos(a) * 0.8, 0.15, Math.sin(a) * 0.8)).normalize(), len * (0.45 + r() * 0.2), rad * 0.62, depth - 1);
    }
  }
  grow(V3(0, -0.4, 0), V3(0, 1, 0), L * 0.62, 0.38, 2);
  const hc = V3();
  for (const { p, d } of tips) {
    const M = matAlong(p, d, r() * 6);
    const S = sub(B, M);
    for (let i = 0; i < 6; i++) S.add(lg, lm, matYawPitch(V3(0, 0, 0), i * 1.05 + r() * 0.3, 1.0 + r() * 0.4));
    const nf = 2 + Math.floor(r() * 2);
    for (let f = 0; f < nf; f++) {
      const a = (f / nf) * 6.28 + r(), fd = V3(Math.cos(a) * 0.7, 1, Math.sin(a) * 0.7).normalize();
      const fp = fd.clone().multiplyScalar(0.5);
      S.add(fg, pm, matAlong(fp, fd, r() * 6, 1.1));
      for (let k = 0; k < 5; k++) {
        const sd = fd.clone().add(V3((r() - 0.5) * 0.4, 0, (r() - 0.5) * 0.4)).normalize();
        const c = new THREE.CatmullRomCurve3([fp.clone(), fp.clone().addScaledVector(sd, 1.4).add(V3(0, 0.2, 0)), fp.clone().addScaledVector(sd, 2.6).add(V3(0, 0.5, 0))]);
        S.add(taperTube(c, () => 0.025, 6, 3), stamen);
        S.add(sphereGeo(0.07, 6, 4), plainMat(0x8a5a3a, 0.6), new THREE.Matrix4().setPosition(c.getPointAt(1)));
      }
    }
    hc.add(p);
  }
  return { B, head: hc.multiplyScalar(1 / Math.max(1, tips.length)), headR: L * 0.2, stemR: 0.38, stemMat: sm, accent: [pm] };
}

/* =====================================================
   叶材
   ===================================================== */

// 尤加利（圆叶桉）：对生圆叶，十字交互排列
function buildEucalyptus(L, r, accent) {
  const B = new Builder();
  const lm = petalMat(accent, { map: tex().leaf.map, normalMap: tex().leaf.normal, normalScale: new THREE.Vector2(0.4, 0.4), roughness: 0.75, sheen: 0.8, sheenRoughness: 0.7, sheenColor: new THREE.Color(0xe8f0ee), emissiveIntensity: 0.02 });
  const sm = greenStem(0x7d6a54, 0.7);
  const curve = naturalCurve(L, r, { bend: 0.14, wobble: 0.03 });
  B.add(taperTube(curve, t => 0.26 - 0.18 * t, 40, 7, { color: stemColor }), sm);
  const lgFor = d => leafGeo({ len: d, wid: d * 1.02, shape: 'round', fold: 0.06, curve: 0.06, nu: 10, nv: 12, thick: 0.03, tone: [0.92, 0.95, 0.94] });
  const placePairs = (c, len, startT, sizeA, sizeB, yaw0) => {
    const count = Math.max(3, Math.floor(len / 2.4));
    for (let i = 0; i < count; i++) {
      const t = startT + (i / count) * (1 - startT), p = c.getPointAt(Math.min(t, 0.995));
      const d = sizeA + (sizeB - sizeA) * t;
      const g = lgFor(+d.toFixed(1));
      const yaw = yaw0 + i * Math.PI / 2;
      for (const sgn of [0, Math.PI]) B.add(g, lm, matYawPitch(p, yaw + sgn, 1.25 + r() * 0.35, (r() - 0.5) * 0.3));
    }
  };
  placePairs(curve, L, 0.15, 3.4, 1.4, r() * 6);
  for (const t of [0.42, 0.62]) {
    const bp = curve.getPointAt(t), a = r() * 6.28;
    const bl = L * 0.32;
    const side = new THREE.CatmullRomCurve3([bp, bp.clone().add(V3(Math.cos(a) * bl * 0.35, bl * 0.45, Math.sin(a) * bl * 0.35)), bp.clone().add(V3(Math.cos(a) * bl * 0.8, bl * 0.75, Math.sin(a) * bl * 0.8))]);
    B.add(taperTube(side, t2 => 0.13 - 0.08 * t2, 16, 5), sm);
    placePairs(side, bl, 0.2, 2.4, 1.2, r() * 6);
  }
  return { B, head: curve.getPointAt(0.75), headR: 5, stemR: 0.26, stemMat: sm, accent: [lm] };
}

// 叶兰：长叶柄 + 宽披针形大叶，向后拱
function buildAspidistra(L, r, accent) {
  const B = new Builder();
  const lm = petalMat(accent, { map: tex().leaf.map, normalMap: tex().leaf.normal, normalScale: new THREE.Vector2(0.8, 0.8), roughness: 0.32, sheen: 0, emissiveIntensity: 0.0 });
  const sm = greenStem(0x4f6a35, 0.45);
  const pl = L * 0.32;
  const pet = naturalCurve(pl, r, { bend: 0.05 });
  B.add(taperTube(pet, t => 0.3 - 0.08 * t, 16, 7, { color: stemColor }), sm);
  const lg = leafGeo({ len: L * 0.72, wid: 9, shape: 'lance', fold: 0.12, curve: 0.22 + r() * 0.1, twist: (r() - 0.5) * 0.5, nu: 12, nv: 26, thick: 0.03 });
  const p = pet.getPointAt(1), d = pet.getTangentAt(1);
  B.add(lg, lm, matAlong(p, d, r() * 6));
  return { B, head: p.clone().addScaledVector(d, L * 0.35), headR: 5, stemR: 0.3, stemMat: sm, accent: [lm] };
}

// 兰叶：一丛细长拱形叶
function buildOrchidLeaf(L, r, accent) {
  const B = new Builder();
  const lm = petalMat(accent, { map: tex().leaf.map, normalMap: tex().leaf.normal, normalScale: new THREE.Vector2(0.5, 0.5), roughness: 0.4, sheen: 0, emissiveIntensity: 0 });
  const sm = greenStem(0x5b6e3a, 0.6);
  B.add(taperTube(new THREE.CatmullRomCurve3([V3(0, -0.4, 0), V3(0, 1.2, 0)]), () => 0.45, 3, 10), sm);
  const n = 5 + Math.floor(r() * 2);
  for (let i = 0; i < n; i++) {
    const len = L * (0.7 + r() * 0.4);
    const g = leafGeo({ len: +len.toFixed(0), wid: 0.85, shape: 'strap', fold: 0.35, curve: 0.25 + r() * 0.3, twist: 0.8 + r() * 0.6, nu: 4, nv: 30, thick: 0.02, tone: [0.85, 0.9, 0.8] });
    B.add(g, lm, matYawPitch(V3(0, 0.6, 0), (i / n) * 6.28 + r() * 0.5, 0.1 + r() * 0.3));
  }
  return { B, head: V3(0, L * 0.55, 0), headR: 4, stemR: 0.45, stemMat: sm, accent: [lm] };
}

/* =====================================================
   线条
   ===================================================== */

// 芦苇穗（羽状）：主轴 + 数十分枝 + 数百小穗（实例化）
function plume(B, top, dir, PL, r, { color, hairColor, fluff = 1, phase }) {
  const pm = plainMat(color, 0.95);
  const rach = [];
  const side = V3(Math.cos(phase), 0, Math.sin(phase));
  for (let i = 0; i <= 6; i++) { const t = i / 6; rach.push(top.clone().addScaledVector(dir, PL * t).addScaledVector(side, PL * 0.35 * t * t).add(V3(0, -PL * 0.22 * t * t, 0))); }
  const rc = new THREE.CatmullRomCurve3(rach);
  B.add(taperTube(rc, t => 0.14 - 0.1 * t, 24, 5), pm);
  const strands = [], cols = [];
  const nb = Math.round(46 * fluff);
  for (let k = 0; k < nb; k++) {
    const t = 0.04 + (k / nb) * 0.94, p = rc.getPointAt(t), tg = rc.getTangentAt(t);
    const rd = randPerp(tg, r);
    const bd = tg.clone().multiplyScalar(0.85).addScaledVector(rd, 0.55).addScaledVector(side, 0.3).add(V3(0, -0.15, 0)).normalize();
    const bl = (2.5 + 4.2 * Math.sin(Math.PI * Math.min(1, t * 1.2))) * (0.8 + r() * 0.4) * Math.min(1, PL / 18) * (fluff > 1 ? 1.25 : 1);
    const bc = new THREE.CatmullRomCurve3([p, p.clone().addScaledVector(bd, bl * 0.5).add(V3(0, -0.15 * bl, 0)), p.clone().addScaledVector(bd, bl).add(V3(0, -0.4 * bl, 0))]);
    B.add(taperTube(bc, () => 0.035, 5, 3), pm);
    const ns = Math.round(16 * fluff);
    for (let s = 0; s < ns; s++) {
      const tt = 0.1 + (s / ns) * 0.9, sp = bc.getPointAt(tt), st = bc.getTangentAt(tt);
      const sd = st.clone().addScaledVector(randPerp(st, r), 0.7).normalize();
      const sl = (0.5 + r() * 0.5) * (fluff > 1 ? 1.6 : 1);
      strands.push(matAlong(sp, sd, 0, V3(0.7, sl, 0.7)));
      cols.push(new THREE.Color(hairColor).offsetHSL((r() - 0.5) * 0.03, 0, (r() - 0.5) * 0.12));
    }
  }
  B.addObject(instanced(cylGeo(0.02, 0.06, 4), plainMat(0xffffff, 1, { vertexColors: false }), strands, cols));
  return rc.getPointAt(0.5);
}
function buildReedGeneric(L, r, accent, dried) {
  const B = new Builder();
  const sm = plainMat(dried ? 0xcdb68a : 0x9aa86a, dried ? 0.8 : 0.5, { normalMap: tex().fuzz.normal });
  const phase = r() * 6.28;
  const PL = Math.min(dried ? 26 : 22, L * 0.36);
  const sl = L - PL * 0.75;
  const curve = naturalCurve(sl, r, { bend: 0.06, phase, wobble: 0.015 });
  const nodes = 6;
  B.add(taperTube(curve, t => (0.36 - 0.16 * t) * (1 + 0.12 * Math.exp(-Math.pow(((t * nodes) % 1) - 0.0, 2) / 0.002) + 0.12 * Math.exp(-Math.pow(((t * nodes) % 1) - 1, 2) / 0.002)), 90, 8, { color: stemColor }), sm);
  const lm = dried ? plainMat(0xc8ad7c, 0.85, { map: tex().leaf.map }) : leafMat(0x7d8f55, 0.55);
  for (let i = 0; i < (dried ? 2 : 3); i++) {
    const t = (i + 0.6) / nodes, p = curve.getPointAt(t);
    const g = leafGeo({ len: Math.round(L * (dried ? 0.22 : 0.34)), wid: 1.3, shape: 'strap', fold: 0.25, curve: 0.35, twist: dried ? 2.2 : 0.7, nu: 4, nv: 24, thick: 0.02, tone: [0.9, 0.9, 0.85] });
    B.add(g, lm, matYawPitch(p, phase + i * 2.6, 0.3 + r() * 0.3));
  }
  const top = curve.getPointAt(1), dir = curve.getTangentAt(1);
  const accentC = new THREE.Color(accent);
  const hp = plume(B, top, dir, PL, r, { color: dried ? 0xcbb48a : 0x9b8a6a, hairColor: accentC, fluff: dried ? 1.45 : 1, phase });
  return { B, head: hp, headR: PL * 0.4, stemR: 0.36, stemMat: sm, accent: [] };
}
const buildReed = (L, r, a) => buildReedGeneric(L, r, a, false);
const buildDriedReed = (L, r, a) => buildReedGeneric(L, r, a, true);

// 藤条：螺旋缠绕、逐渐变细的藤蔓 + 卷须
function buildRattan(L, r, accent) {
  const B = new Builder();
  const sm = new THREE.MeshStandardMaterial({ color: new THREE.Color(accent), roughness: 0.75, vertexColors: true, map: tex().bark.map, normalMap: tex().bark.normal, normalScale: new THREE.Vector2(0.6, 0.6) });
  const turns = 1.6 + r() * 1.2, R0 = 4 + r() * 4, ph = r() * 6.28;
  const lean = V3(Math.cos(ph), 0, Math.sin(ph)).multiplyScalar(L * 0.15);
  const pts = [V3(0, -0.4, 0), V3(0, 1, 0)];
  for (let i = 1; i <= 40; i++) {
    const t = i / 40, a = ph + t * turns * Math.PI * 2, rad = R0 * smooth(0, 0.25, t) * (1 - 0.35 * t);
    pts.push(V3(Math.cos(a) * rad, 1 + t * L * 0.88, Math.sin(a) * rad).addScaledVector(lean, t * t));
  }
  const c = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
  B.add(taperTube(c, t => 0.36 - 0.27 * t, 220, 8, { vScale: 0.12 }), sm);
  for (let k = 0; k < 3; k++) {
    const t = 0.35 + k * 0.2, p = c.getPointAt(t), tg = c.getTangentAt(t), rd = randPerp(tg, r);
    const tp = [p.clone()];
    for (let i = 1; i <= 16; i++) {
      const s = i / 16, a = s * 3.5 * Math.PI * 2, rr = 1.6 * (1 - s * 0.8);
      tp.push(p.clone().addScaledVector(rd, 2 + s * 4).add(V3(Math.cos(a) * rr, s * 4 + Math.sin(a) * rr, Math.sin(a * 0.5) * rr)));
    }
    B.add(taperTube(new THREE.CatmullRomCurve3(tp), t2 => 0.1 - 0.07 * t2, 60, 5), sm);
  }
  return { B, head: c.getPointAt(0.7), headR: R0, stemR: 0.36, stemMat: sm, accent: [sm] };
}

// 竹枝：有节竹秆 + 节上小枝 + 扇形竹叶
function buildBambooBranch(L, r, accent) {
  const B = new Builder();
  const sm = plainMat(0x7c8a4a, 0.42, { normalMap: tex().fuzz.normal, normalScale: new THREE.Vector2(0.1, 0.1) });
  const lm = petalMat(accent, { map: tex().leaf.map, normalMap: tex().leaf.normal, normalScale: new THREE.Vector2(0.6, 0.6), roughness: 0.5, sheen: 0, emissiveIntensity: 0.02 });
  const curve = naturalCurve(L, r, { bend: 0.08, wobble: 0.02 });
  const seg = 5.5 + r() * 2, nN = Math.floor(L / seg);
  B.add(taperTube(curve, t => {
    const f = (t * L / seg) % 1;
    return (0.38 - 0.18 * t) * (1 + 0.16 * Math.exp(-f * f / 0.0015) + 0.08 * Math.exp(-Math.pow(f - 1, 2) / 0.0008));
  }, Math.round(L * 3), 10, { color: t => [0.95 - 0.1 * t, 0.95, 0.9] }), sm);
  const lg = leafGeo({ len: 7.5, wid: 1.25, shape: 'lance', fold: 0.3, curve: 0.18, twist: 0.3, nu: 6, nv: 18, thick: 0.02 });
  for (let i = 2; i <= nN; i++) {
    const t = Math.min(0.99, (i * seg) / L), p = curve.getPointAt(t), tg = curve.getTangentAt(t);
    const yaw = (i % 2) * Math.PI + r() * 0.6;
    const out = V3(-Math.sin(yaw), 0.9, -Math.cos(yaw)).normalize();
    const tl = 3 + r() * 5;
    const tw = new THREE.CatmullRomCurve3([p, p.clone().addScaledVector(out, tl * 0.5).addScaledVector(tg, tl * 0.2), p.clone().addScaledVector(out, tl).addScaledVector(tg, tl * 0.3).add(V3(0, -0.5, 0))]);
    B.add(taperTube(tw, t2 => 0.09 - 0.05 * t2, 10, 5), sm);
    const e = tw.getPointAt(1), nl = 3 + Math.floor(r() * 3);
    for (let k = 0; k < nl; k++) B.add(lg, lm, matYawPitch(e, yaw + (k - nl / 2) * 0.45, 1.2 + r() * 0.6, (r() - 0.5) * 0.4, 0.8 + r() * 0.4));
  }
  const tp = curve.getPointAt(1);
  for (let k = 0; k < 3; k++) B.add(lg, lm, matYawPitch(tp, k * 2.1, 0.4 + r() * 0.3, 0, 0.7));
  return { B, head: curve.getPointAt(0.75), headR: 6, stemR: 0.38, stemMat: sm, accent: [lm] };
}

// 干枝：树皮纹理分叉枝 + 芽点
function buildBranch(L, r, accent) {
  const B = new Builder();
  const sm = new THREE.MeshStandardMaterial({ color: new THREE.Color(accent), roughness: 0.92, vertexColors: true, map: tex().bark.map, normalMap: tex().bark.normal });
  const budM = plainMat(0x7a5e44, 0.8);
  function grow(start, dir, len, rad, depth) {
    const pts = [start.clone()]; let p = start.clone(), d = dir.clone();
    for (let i = 0; i < 5; i++) { d.add(V3((r() - 0.5) * 0.45, 0.04, (r() - 0.5) * 0.45)).normalize(); p = p.clone().addScaledVector(d, len / 5); pts.push(p); }
    const c = new THREE.CatmullRomCurve3(pts);
    B.add(taperTube(c, t => rad * (1 - 0.55 * t) * (1 + 0.1 * Math.exp(-Math.pow(((t * 4) % 1) - 0.5, 2) / 0.004)), 24, 7, { vScale: 0.12 }), sm);
    B.add(icoGeo(1, 1), budM, matAlong(p, c.getTangentAt(1), 0, V3(rad * 0.9 + 0.08, rad * 1.6 + 0.12, rad * 0.9 + 0.08)));
    if (depth <= 0) return;
    const kids = depth === 2 ? 3 : 2;
    for (let k = 0; k < kids; k++) {
      const t = 0.35 + r() * 0.5, sp = c.getPointAt(t), a = r() * 6.28;
      grow(sp, c.getTangentAt(t).add(V3(Math.cos(a) * 0.9, 0.1, Math.sin(a) * 0.9)).normalize(), len * (0.38 + r() * 0.2) * (1 - t * 0.4), rad * 0.58, depth - 1);
    }
  }
  grow(V3(0, -0.4, 0), V3(0, 1, 0), L + 0.4, 0.45, 2);
  return { B, head: V3(0, L * 0.7, 0), headR: L * 0.15, stemR: 0.45, stemMat: sm, accent: [sm] };
}

/* =====================================================
   干花
   ===================================================== */

// 干莲蓬：倒圆锥莲蓬 + 莲子孔
function buildLotusPod(L, r, accent) {
  const B = new Builder();
  const pm = new THREE.MeshStandardMaterial({ color: new THREE.Color(accent), roughness: 0.85, vertexColors: true, map: tex().bark.map, normalMap: tex().fuzz.normal, normalScale: new THREE.Vector2(0.5, 0.5) });
  const curve = naturalCurve(L - 3.4, r, { bend: 0.06 });
  B.add(taperTube(curve, t => 0.42 - 0.08 * t, 40, 9, { color: stemColor }), pm);
  for (let i = 0; i < 30; i++) {
    const t = r() * 0.95, p = curve.getPointAt(t), tg = curve.getTangentAt(t), rd = randPerp(tg, r);
    B.add(coneGeo(), pm, matAlong(p.addScaledVector(rd, 0.35), rd, 0, V3(0.4, 0.3, 0.4)));
  }
  const top = curve.getPointAt(1), dir = curve.getTangentAt(1);
  const fd = dir.clone().add(V3(0, 0, 0.3 + r() * 0.3)).normalize();
  const H = sub(B, matAlong(top, fd, r() * 6));
  const prof = [[0.42, -0.2], [0.6, 0.3], [1.3, 1.3], [2.4, 2.4], [3.2, 2.95], [3.45, 3.15], [3.35, 3.32], [2.2, 3.44], [0, 3.48]];
  H.add(new THREE.LatheGeometry(prof.map(([x, y]) => new THREE.Vector2(x, y)), 48), pm);
  const holeM = plainMat(0x2e2218, 0.95), seedM = plainMat(0x4a3826, 0.6);
  const holes = [[0, 0]];
  for (let i = 0; i < 6; i++) holes.push([1.25, i * 1.047]);
  for (let i = 0; i < 11; i++) holes.push([2.4, i * 0.571 + 0.2]);
  holes.forEach(([rr, a], i) => {
    const x = Math.cos(a) * rr, z = Math.sin(a) * rr, y = 3.48 - rr * rr * 0.012 + 0.005;
    H.add(new THREE.CircleGeometry(0.36, 18), holeM, new THREE.Matrix4().makeTranslation(x, y, z).multiply(new THREE.Matrix4().makeRotationX(-Math.PI / 2)));
    if (r() < 0.6) H.add(sphereGeo(0.3, 12, 8), seedM, new THREE.Matrix4().makeTranslation(x, y - 0.12, z));
  });
  return { B, head: top.clone().addScaledVector(fd, 2), headR: 3.6, stemR: 0.42, stemMat: pm, accent: [pm] };
}

// 兔尾草：3–5 枝，绒毛椭球花序（绒光 + 细毛实例）
function buildBunnyTail(L, r, accent) {
  const B = new Builder();
  const sm = plainMat(0xb5a27c, 0.8);
  const tm = fuzzMat(new THREE.Color(accent).getHex());
  const hairs = [];
  const n = 3 + Math.floor(r() * 3);
  const hc = V3();
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.28 + r(), Li = L * (1 - i * 0.1) - 2.5;
    const spread = i ? 2 + r() * 2.5 : 0.4;
    const end = V3(Math.cos(a) * spread, Li, Math.sin(a) * spread);
    const c = new THREE.CatmullRomCurve3([V3(0, -0.4, 0), V3(0, 0.6, 0), V3(end.x * 0.35, Li * 0.55, end.z * 0.35), end]);
    B.add(taperTube(c, t => 0.11 - 0.04 * t, 24, 5), sm);
    const d = c.getTangentAt(1);
    const M = matAlong(end.clone().addScaledVector(d, 1.6), d, 0, V3(1.1, 1.8, 1.1));
    B.add(icoGeo(1, 4), tm, M);
    for (let k = 0; k < 90; k++) {
      const u = V3(r() - 0.5, r() - 0.5, r() - 0.5).normalize();
      const p = u.clone().applyMatrix4(M);
      const dir = p.clone().sub(V3().setFromMatrixPosition(M)).normalize();
      hairs.push(matAlong(p, dir, 0, V3(0.6, 0.35 + r() * 0.35, 0.6)));
    }
    hc.add(end);
  }
  B.addObject(instanced(cylGeo(0.01, 0.04, 3), tm, hairs));
  return { B, head: hc.multiplyScalar(1 / n), headR: 3, stemR: 0.2, stemMat: sm, accent: [tm] };
}

/* ---------------- 注册表 ---------------- */
const SW = {
  rose: ['#9e1b2c', '#c8334a', '#e8879a', '#f3c9c0', '#f1e7d2', '#e6b85c', '#8a5aa0', '#d96a3a'],
  camellia: ['#7a1020', '#e0566e', '#f3b3c0', '#f6f1e6'],
  orchid: ['#f7f4f0', '#f2b6cf', '#c55a9a', '#e9d36a'],
  hydrangea: ['#8fa6d6', '#b7a6d6', '#e6eef0', '#d97fa6', '#a6c48a'],
  mum: ['#f4efe2', '#f2d24a', '#e58fb2', '#b8a0d8', '#e8a35a'],
  gyp: ['#ffffff', '#f6d6e0', '#d9c8f0', '#e6d9b8'],
  azalea: ['#e03d86', '#f28bb3', '#f6f0ec', '#e2553a'],
  euca: ['#8fa8a0', '#a7b8a2', '#6f8a7a', '#c0b7a2'],
  aspid: ['#2f5228', '#4c6e36', '#6b8a45'],
  oleaf: ['#3f5f2e', '#5b7a3a', '#7d9050'],
  reed: ['#a89070', '#c2a986', '#8c7a8e'],
  dreed: ['#e8dcc0', '#f2ead8', '#d8c29a'],
  rattan: ['#8a6a48', '#b89a72', '#5a4634', '#d8cbb0'],
  bamboo: ['#4f7a34', '#6e8f48', '#a8a060'],
  branch: ['#6e5640', '#8c8070', '#4a3b2e', '#e2dccf'],
  lotus: ['#6e5a44', '#8c7a62', '#4a3f34', '#c9a050'],
  bunny: ['#f2ead8', '#e8c9a8', '#d9b8c9', '#f5f2ec'],
};
export const CATS = [['main', '主花'], ['filler', '配花'], ['foliage', '叶材'], ['line', '线条'], ['dried', '干花']];
/** 原有 17 种花材（v3.0） */
export const PLANTS = {
  rose: { name: '斗南玫瑰', en: 'Rose (Dounan)', cat: 'main', defLen: 32, colors: SW.rose, build: buildRose },
  camellia: { name: '山茶', en: 'Camellia', cat: 'main', defLen: 34, colors: SW.camellia, build: buildCamellia },
  orchid: { name: '蝴蝶兰', en: 'Phalaenopsis', cat: 'main', defLen: 42, colors: SW.orchid, build: buildOrchid },
  hydrangea: { name: '绣球', en: 'Hydrangea', cat: 'main', defLen: 24, colors: SW.hydrangea, build: buildHydrangea },
  chrysanthemum: { name: '小菊', en: 'Spray mum', cat: 'filler', defLen: 30, colors: SW.mum, build: buildChrysanthemum },
  gypsophila: { name: '满天星', en: "Baby's breath", cat: 'filler', defLen: 34, colors: SW.gyp, build: buildGypsophila },
  azalea: { name: '杜鹃枝', en: 'Azalea branch', cat: 'filler', defLen: 40, colors: SW.azalea, build: buildAzalea },
  eucalyptus: { name: '尤加利', en: 'Eucalyptus', cat: 'foliage', defLen: 42, colors: SW.euca, build: buildEucalyptus },
  aspidistra: { name: '叶兰', en: 'Aspidistra', cat: 'foliage', defLen: 48, colors: SW.aspid, build: buildAspidistra },
  orchidleaf: { name: '兰叶', en: 'Orchid grass', cat: 'foliage', defLen: 44, colors: SW.oleaf, build: buildOrchidLeaf },
  reed: { name: '芦苇', en: 'Reed plume', cat: 'line', defLen: 60, colors: SW.reed, build: buildReed },
  rattan: { name: '藤条', en: 'Rattan vine', cat: 'line', defLen: 55, colors: SW.rattan, build: buildRattan },
  bamboo: { name: '竹枝', en: 'Bamboo twig', cat: 'line', defLen: 58, colors: SW.bamboo, build: buildBambooBranch },
  branch: { name: '干枝', en: 'Dried branch', cat: 'line', defLen: 50, colors: SW.branch, build: buildBranch },
  lotus: { name: '干莲蓬', en: 'Dried lotus pod', cat: 'dried', defLen: 40, colors: SW.lotus, build: buildLotusPod },
  driedreed: { name: '干芦苇', en: 'Dried reed', cat: 'dried', defLen: 62, colors: SW.dreed, build: buildDriedReed },
  bunnytail: { name: '兔尾草', en: 'Bunny tail', cat: 'dried', defLen: 28, colors: SW.bunny, build: buildBunnyTail },
};

/** 全部花材：原有 17 种 + v3.1 新花材 7 种（键不重复） */
/** v3.1：原有 17 种（新花材并入前的快照）；PLANTS 字面量保持原样，方便 Codex 静态检查按 `export const PLANTS =` 解析 */
export const BASE_PLANTS = { ...PLANTS };
// 真 3D 多头玫瑰（src/models3d/roseSpray.js）：沿用原 id、ROSE_PALETTE（含双色）与 buildFlower 路径，只换 build
Object.assign(FLOWERS.sprayrose, { tag: '精细建模', en: 'Spray rose', build: buildRoseSpray });
Object.assign(PLANTS, FLOWERS); // v3.1 新花材（flowers-next.js）
Object.assign(PLANTS, CARNATION); // 真 3D 康乃馨覆盖旧程序模型
Object.assign(PLANTS, RUIYUNDIAN); // 真 3D 瑞云殿（src/models3d/ruiyundian.js），不覆盖小菊
Object.assign(PLANTS, SPIDER_CHRYSANTHEMUM); // 真 3D 黄蜘蛛菊（src/models3d/spiderChrysanthemum.js），不覆盖小菊
Object.assign(PLANTS, LOTUS_BUD); // 真 3D 青荷花苞（src/models3d/lotusBud.js）
Object.assign(PLANTS, XINZHONGSHI); // 真 3D 苋穗 / 龙胆（src/models3d/xinzhongshi.js）
Object.assign(PLANTS, XZS_FILLERS); // 新中式配材（src/models3d/xinzhongshiFillers.js） // 真 3D 青荷花苞（src/models3d/lotusBud.js）
// v3.2 扫描花材（ikebana-codex/scan-stems out-v2，真实尺寸 1 unit = 1 cm）。程序建模的「百合」保留，用 tag 区分。
// colors[0] = 「扫描原色」（不着色）；其余是 scan-stems README 里用过的四种着色（natural 模式）。
// defLen / 枝长范围按扫描的真实长度：枝长 = 入口到 head_0 花颈，剪口至少留在入口以下约 2 cm（见 solver.scanLenRange）。
PLANTS.lily.tag = '程序建模';
PLANTS.lily.note = '程序化百合：一枝四朵，开放度连续控制含苞、初开、盛开、外卷，同枝花头错开阶段。黄 / 粉 / 白走现有花色，花头大小仍只缩放花头。花瓣、花蕊和茎叶形态来自已确认的独立样板。黄天霸、Tabledance、西伯利亚仍是各自的品种模型。';
PLANTS.twlily = { name: '台湾百合', tag: '实物扫描', en: 'Lilium formosanum · scan', cat: 'main', defLen: 32, scan: true,
  colors: ['#f3efe4', '#e87fa8', '#f2c230', '#f0802c', '#8f55c8'], colorNames: ['扫描原色', '粉色', '黄色', '橙色', '紫色'] };
PLANTS.cindicum = { name: '小菊', tag: '实物扫描', en: 'Chrysanthemum indicum · scan', cat: 'filler', defLen: 10, scan: true,
  colors: ['#e9c23c', '#e87fa8', '#f4efe2', '#f0802c', '#8f55c8'], colorNames: ['扫描原色', '粉色', '白色', '橙色', '紫色'] };
PLANTS.chrysanthemum.tag = '程序建模';
Object.assign(PLANTS, ROSE_CUT); // 真 3D 切花玫瑰（src/models3d/roseCut.js）；数据经 appAliases 用 rose 条目
// K4 配花精细模型。雏菊与 FLOWERS.daisy、满天星/杜鹃与 BASE_PLANTS 是同一对象，就地覆盖 build，旧 id 仍走原来的构建入口。
Object.assign(PLANTS.daisy, DAISY.daisy);
Object.assign(PLANTS.gypsophila, GYPSOPHILA.gypsophila);
Object.assign(PLANTS.azalea, AZALEA.azalea);
Object.assign(PLANTS, MANISSA); // 真 3D 黄百合「黄天霸」（src/models3d/lilyManissa.js）；数据经 appAliases 用 lily_yellow 条目
Object.assign(PLANTS, TABLEDANCE, SIBERIA);
Object.assign(PLANTS, HYDRANGEA); // 精细建模绣球，覆盖原程序条目（id 仍是 hydrangea）
Object.assign(PLANTS, BIRD); // 真 3D 鹤望兰（src/models3d/bird.js）；换色仍是蓝 / 青 / 紫花瓣
PLANTS.calla = { ...PLANTS.calla, ...CALLA.calla }; // 马蹄莲沿用原 id / 颜色，只加 tag 与说明（src/models3d/calla.js）
Object.assign(PLANTS, ORCHID); // 真 3D 蝴蝶兰：沿用原 id orchid 与原颜色
Object.assign(PLANTS, CAMELLIA); // 真 3D 山茶（src/models3d/camellia.js）：沿用原 id camellia 与原颜色
Object.assign(PLANTS, EUCALYPTUS, ASPIDISTRA, ORCHIDLEAF); // K5 叶材精细建模，覆盖原来的程序叶
Object.assign(PLANTS, MONSTERA); // 真 3D 龟背叶（src/models3d/monstera.js），大 / 中 / 小三档叶龄
PLANTS.twlily.thumb = 'scans/twlily.thumb.png'; // 静态缩略图（不为卡片提前下载模型）
PLANTS.cindicum.thumb = 'scans/cindicum.thumb.png';
PLANTS.twlily.note = '3D 扫描枝（台湾百合 Lilium formosanum，floraZia 扫描，按 Flora of China 花被片长 13 cm 换算成真实尺寸，全高约 31 cm）。保留扫描花头与花颈下 2.5 cm 真茎，下面换成程序生成的茎，枝长、弯度与精细建模花材一样可调；叶按台湾百合的叶序沿整枝重新分布（窄线形、互生螺旋，越往上越短越稀，花下约 5 cm 光秃），水线以下自动摘除；花头大小、着色可调。上市季节、瓶插天数、处理要点、价格、物理手感参数：待确认（暂无可靠来源，物理按通用默认值）。与程序建模的「百合」不是同一条数据。';
PLANTS.cindicum.note = '3D 扫描枝（野菊 Chrysanthemum indicum，一段剪枝，9 个头状花序，按头状花序直径 2.5 cm 换算成真实尺寸，全高约 16 cm）。是否与花市「小菊」（多头小菊）同一商品：待确认（Codex 别名定稿里没有这一对），所以不共用「小菊」的数据。上市季节、瓶插天数、处理要点、价格、物理手感参数：待确认。';
// 花材库第二、三批（batch23）：CC0 扫描整枝，只有扫描原色（colors 只有一项），说明里写明比例依据；季节、价格等见 flower-data.json（无来源 =「待确认」）。
PLANTS.plum = { name: '梅枝', tag: '实物扫描', en: 'Prunus mume · scan', cat: 'line', defLen: 17, scan: true, batch23: true, colors: ['#f3ece2'], colorNames: ['扫描原色'],
  thumb: 'scans/plum.thumb.png', note: '3D 扫描枝（梅 Prunus mume，floraZia CC0 扫描，按扫描自带 1 cm 比例块换算，全高约 21 cm）。只有扫描原色，不支持换色 / 花头缩放。上市季节、价格等见数据条目（无来源的为「待确认」）。' };
PLANTS.pine = { name: '松枝', tag: '实物扫描', en: 'Pinus densiflora · scan', cat: 'line', defLen: 13, scan: true, batch23: true, colors: ['#3f5a2c'], colorNames: ['扫描原色'],
  thumb: 'scans/pine.thumb.png', note: '3D 扫描枝（赤松 Pinus densiflora 代用；花市「松枝」具体种待确认。扫描无比例块，按针叶长约 9 cm 换算，全高约 16 cm）。只有扫描原色，不支持换色 / 花头缩放。上市季节、价格等见数据条目（无来源的为「待确认」）。' };
PLANTS.snowwillow = { name: '雪柳', tag: '实物扫描', en: 'Spiraea thunbergii · scan', cat: 'line', defLen: 29, scan: true, batch23: true, colors: ['#f1eee2'], colorNames: ['扫描原色'],
  thumb: 'scans/snowwillow.thumb.png', note: '3D 扫描枝（珍珠绣线菊 Spiraea thunbergii，即日本花市的「雪柳」；国内商品「雪柳」是否同种待确认。按 1 cm 比例块换算，全长约 36 cm）。只有扫描原色，不支持换色 / 花头缩放。上市季节、价格等见数据条目（无来源的为「待确认」）。' };
PLANTS.wheat = { name: '麦穗', tag: '实物扫描', en: 'Triticum aestivum · scan', cat: 'dried', defLen: 35, scan: true, batch23: true, colors: ['#c8b878'], colorNames: ['扫描原色'],
  thumb: 'scans/wheat.thumb.png', note: '3D 扫描（小麦 Triticum aestivum 一株，按 1 cm 比例块换算，全高约 44 cm）。只有扫描原色，不支持换色 / 花头缩放。上市季节、价格等见数据条目（无来源的为「待确认」）。' };
PLANTS.lotuspod_scan = { name: '莲蓬', tag: '实物扫描', en: 'Nelumbo nucifera pod · scan', cat: 'dried', defLen: 25, scan: true, batch23: true, colors: ['#b9c27a'], colorNames: ['扫描原色'],
  thumb: 'scans/lotuspod_scan.thumb.png', note: '3D 扫描（莲 Nelumbo nucifera 的莲蓬，扫描无比例块，按莲蓬直径约 8 cm 换算，全高约 31 cm）。数据与「莲蓬（鲜）」共用。只有扫描原色，不支持换色 / 花头缩放。上市季节、价格等见数据条目（无来源的为「待确认」）。' };
PLANTS.pompon = { name: '乒乓菊', tag: '实物扫描', en: 'Chrysanthemum pompon · scan', cat: 'main', defLen: 28, scan: true, batch23: true, colors: ['#ece4e8'], colorNames: ['扫描原色'],
  thumb: 'scans/pompon.thumb.png', note: '3D 扫描枝（菊花 pompon 型，floraZia「イエギク」扫描，按 1 cm 比例块换算，全高约 35 cm）。只有扫描原色，不支持换色 / 花头缩放。上市季节、价格等见数据条目（无来源的为「待确认」）。' };
PLANTS.statice_scan = { name: '星辰花', tag: '实物扫描', en: 'Limonium sinuatum · scan', cat: 'filler', defLen: 17, scan: true, batch23: true, colors: ['#9a8ad0'], colorNames: ['扫描原色'],
  thumb: 'scans/statice_scan.thumb.png', note: '3D 扫描枝（星辰花 Limonium sinuatum，按 1 cm 比例块换算，全高约 21 cm）。数据与「勿忘我（补血草）」共用。只有扫描原色，不支持换色 / 花头缩放。上市季节、价格等见数据条目（无来源的为「待确认」）。' };
PLANTS.foxtail = { name: '狗尾草', tag: '实物扫描', en: 'Setaria · scan', cat: 'line', defLen: 25, scan: true, batch23: true, colors: ['#b8b860'], colorNames: ['扫描原色'],
  thumb: 'scans/foxtail.thumb.png', note: '3D 扫描（大狗尾草 Setaria faberi 代用狗尾草 S. viridis，按 1 cm 比例块换算，全高约 31 cm）。只有扫描原色，不支持换色 / 花头缩放。上市季节、价格等见数据条目（无来源的为「待确认」）。' };
Object.assign(PLANTS, REED, RATTAN, BAMBOO, BRANCH, LOTUS, DRIEDREED, BUNNYTAIL); // K6 线条 / 干花精细模型，覆盖同 id 的程序简易模型；不改 lotuspod_scan
Object.assign(PLANTS, NEEDLESPRIG);
Object.assign(PLANTS, PLUMTWIG, BLOOM_PLANTS);
// P1-5：没有静态图的程序花材用构建时生成的 public/thumbs/<id>.png（扫描花仍用 scans/*.thumb.png）
for (const [k, p] of Object.entries(PLANTS)) if (!p.thumb) p.thumb = `thumbs/${k}.png`;
export { FLOWERS, HEAD_SCALE_MIN, HEAD_SCALE_MAX };
/** 双色等多色预设（只有 FLOWERS 的玫瑰类有 palette）：返回 { id, name, color, color2? } 或 null */
export function presetOf(type, color) {
  const pal = PLANTS[type]?.palette;
  return pal && typeof color === 'string' ? pal.find(p => p.id === color) || null : null;
}
// 颜色靠近哪一个品种模型。目录里的「百合」不再按这个结果换几何（见 buildParametricLily）；
// 黄天霸 / Tabledance / 西伯利亚仍是独立花材。
export function lilyModelOf(color) {
  const presets = [
    ['manissa', '#f2c84a'],
    ['tabledance', '#f4b6c8'],
    ['siberia', '#f7f5f2'],
  ];
  if (color == null || color === '') return 'manissa';
  let c;
  try { c = new THREE.Color(color); } catch { return 'manissa'; }
  if (!c.isColor) return 'manissa';
  let best = 'manissa', dist = Infinity;
  for (const [id, hex] of presets) {
    const p = new THREE.Color(hex);
    const d = (c.r - p.r) ** 2 + (c.g - p.g) ** 2 + (c.b - p.b) ** 2;
    if (d < dist) { dist = d; best = id; }
  }
  return best;
}
/** 双色这类「构建时决定」的颜色：换色时需要重建。参数化百合改顶点色，不重建。 */
export const isBuildColor = (type, color) => !!presetOf(type, color)?.color2;

let QUALITY = 1;
/** 设置花材细节档位；返回是否发生变化（v3.0-C′：画质切换只重建受影响的花材） */
export function setPlantQuality(q) { const ch = q !== QUALITY; QUALITY = q; setFlowerQuality(q); return ch; }
/** 受画质档位影响（build 时用到 q）的花材 */
export const QUALITY_TYPES = new Set(['hydrangea', 'gypsophila', 'azalea', 'rose', ...FLOWER_QUALITY, ...MODEL3D_TYPES]);

/** 原有花材的构建（v3.0 行为不变） */
export function buildBasePlant(type, length, seed, color) {
  const def = BASE_PLANTS[type];
  const r = rng(seed);
  const res = def.build(length, r, color || def.colors[0], QUALITY);
  const g = res.B.build();
  g.userData = { head: res.head, headR: res.headR, stemR: res.stemR, stemMat: res.stemMat, accent: res.accent };
  if (res.focus) g.userData.focus = res.focus;
  if (res.focusDir) g.userData.focusDir = res.focusDir;
  if (res.smallMats && !modelDetail(QUALITY).castShadowSmall) {
    g.traverse((o) => {
      if (o.isMesh && res.smallMats.includes(o.material)) o.castShadow = false;
    });
  }
  return g;
}
/**
 * 新花材的花头是子 Group；应用的弯曲变形（physics.prepareDeform）只认植株根下的网格，
 * 所以构建后把每个网格的相对矩阵烤进（复制出的）几何，直接挂到根上。
 */
function flattenPlant(g) {
  g.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(g.matrixWorld).invert(), rel = new THREE.Matrix4(), m4 = new THREE.Matrix4();
  const meshes = [];
  g.traverse(o => { if (o.isMesh && o.parent !== g) meshes.push(o); });
  for (const m of meshes) {
    rel.multiplyMatrices(inv, m.matrixWorld);
    if (m.isInstancedMesh) {
      for (let i = 0; i < m.count; i++) { m.getMatrixAt(i, m4); m4.premultiply(rel); m.setMatrixAt(i, m4); }
      m.instanceMatrix.needsUpdate = true;
    } else {
      const old = m.geometry;
      m.geometry = old.clone().applyMatrix4(rel);
      m.geometry.computeBoundingSphere();
      old.dispose();
    }
    m.removeFromParent();
    m.position.set(0, 0, 0); m.quaternion.identity(); m.scale.set(1, 1, 1);
    g.add(m);
  }
  for (const c of [...g.children]) if (!c.isMesh && !c.children.length) c.removeFromParent();
  g.userData.heads = [];
  g.userData.flattened = true;
  return g;
}

/**
 * P2-8：所有花材统一的花头缩放。setHeadScale 已经缩放 head / headR（绕花头与茎的连接点）；
 * 多头百合另有逐朵的 headPoints，这里按同一规则（各自所在花簇的连接点）缩放位置和半径。
 * 不再删除 userData._legacy（以前只有部分分支删）：它保存原始顶点，保留后再次缩放仍以原形为基准。
 */
function applyHeadScale(g, hs) {
  if (hs === 1) return g;
  const pts0 = g.userData.headPoints?.map(h => ({ p: h.p.clone(), r: h.r }));
  setHeadScale(g, hs);
  if (pts0) {
    const scale = g.userData.headScale ?? hs; // setHeadScale 会把系数夹到允许范围
    const clusters = g.userData._legacy?.clusters || [];
    g.userData.headPoints = pts0.map(({ p, r }) => {
      let anchor = null, best = Infinity;
      for (const cl of clusters) {
        const d = cl.centroid.distanceToSquared(p);
        if (d < best) { best = d; anchor = cl.attachment; }
      }
      const q = anchor ? p.clone().sub(anchor).multiplyScalar(scale).add(anchor) : p;
      return { p: q, r: r * scale };
    });
  }
  return g;
}

/**
 * 构建一枝：返回 Group，userData 含 head/headR/stemR/stemMat/accent。
 * headScale（0.5–2，默认 1）只缩放花头，绕花头与茎的连接点，茎长不变；在弯曲变形之前应用。
 */
function tagModelDetail(g, detail) {
  g.userData.modelDetail = detail;
  return g;
}
const K6_BUILD = {
  reed: buildReedPlant, rattan: buildRattanPlant, bamboo: buildBambooPlant, branch: buildBranchPlant,
  lotus: buildLotusPlant, driedreed: buildDriedReedPlant, bunnytail: buildBunnyTailPlant,
};
export function buildPlant(type, length, seed, color, headScale = 1, opts = {}) {
  const hs = Number.isFinite(+headScale) ? +headScale : 1;
  // 第 5 参是细分描述（#13 model-detail.js）；真 3D 模型都读取它，缺省等于全细节。花头缩放只由 applyHeadScale 做一次。
  const detail = modelDetail(QUALITY);
  if (ROSE_CUT[type]) return applyHeadScale(tagModelDetail(buildRoseCutPlant(type, length, seed, color, detail), detail), hs);
  if (type === 'rose') return applyHeadScale(tagModelDetail(buildRoseDounanPlant(type, length, seed, color, detail), detail), hs);
  if (type === 'mrose') return applyHeadScale(tagModelDetail(buildRoseMarketPlant(type, length, seed, color, detail), detail), hs);
  if (Object.hasOwn(BLOOM_PLANTS, type)) return buildBloomPlant(type, length, color, hs, opts.opening);
  if (type === 'lily') {
    const g = buildParametricLily(length, color || PLANTS.lily.colors[0], hs, detail, opts.opening);
    g.userData.type = 'lily';
    return tagModelDetail(g, detail);
  }
  if (MANISSA[type]) return applyHeadScale(tagModelDetail(buildManissaPlant(type, length, seed, color, detail), detail), hs);
  if (TABLEDANCE[type]) return applyHeadScale(tagModelDetail(buildTabledancePlant(type, length, seed, color, detail), detail), hs);
  if (SIBERIA[type]) return applyHeadScale(tagModelDetail(buildSiberiaPlant(type, length, seed, color, detail), detail), hs);
  if (type === 'hydrangea') return applyHeadScale(tagModelDetail(buildHydrangeaPlant(type, length, seed, color, detail), detail), hs);
  if (NEEDLESPRIG[type]) return applyHeadScale(tagModelDetail(buildNeedleSprigPlant(type, length, seed, color, detail), detail), hs);
  if (type === 'plumtwig') return applyHeadScale(tagModelDetail(buildPlumTwigPlant(type, length, seed, color, detail), detail), hs);
  const k6 = K6_BUILD[type];
  if (k6) return applyHeadScale(tagModelDetail(k6(type, length, seed, color, detail), detail), hs);
  // 花头是子 Group，弯曲变形只认根上的网格，所以先按花头缩放再压平（与 flowers-next 相同）
  if (BIRD[type]) return flattenPlant(applyHeadScale(tagModelDetail(buildBirdPlant(type, length, seed, color, detail), detail), hs));
  if (CARNATION[type]) return applyHeadScale(tagModelDetail(buildCarnationPlant(type, length, seed, color, detail), detail), hs);
  if (RUIYUNDIAN[type]) return applyHeadScale(tagModelDetail(buildRuiyundianPlant(type, length, seed, color, detail), detail), hs);
  if (SPIDER_CHRYSANTHEMUM[type]) return applyHeadScale(tagModelDetail(buildSpiderChrysanthemumPlant(type, length, seed, color, detail), detail), hs);
  if (XZS_FILLERS[type]) return applyHeadScale(tagModelDetail(buildXzsFillerPlant(type, length, seed, color, detail), detail), hs);
  if (LOTUS_BUD[type]) return applyHeadScale(tagModelDetail(buildLotusBudPlant(type, length, seed, color, detail), detail), hs);
  if (XINZHONGSHI[type]) return applyHeadScale(tagModelDetail(buildXinzhongshiPlant(type, length, seed, color, detail), detail), hs);
  if (CALLA[type]) return flattenPlant(applyHeadScale(tagModelDetail(buildCallaPlant(type, length, seed, color, detail), detail), hs));
  if (ORCHID[type]) return applyHeadScale(tagModelDetail(buildOrchidPlant(type, length, seed, color, detail), detail), hs);
  if (CAMELLIA[type]) return applyHeadScale(tagModelDetail(buildCamelliaPlant(type, length, seed, color, detail), detail), hs);
  if (EUCALYPTUS[type]) return applyHeadScale(tagModelDetail(buildEucalyptusPlant(type, length, seed, color, detail), detail), hs);
  if (MONSTERA[type]) return applyHeadScale(tagModelDetail(buildMonsteraPlant(type, length, seed, color, detail), detail), hs);
  if (ASPIDISTRA[type]) return applyHeadScale(tagModelDetail(buildAspidistraPlant(type, length, seed, color, detail), detail), hs);
  if (ORCHIDLEAF[type]) return applyHeadScale(tagModelDetail(buildOrchidLeafPlant(type, length, seed, color, detail), detail), hs);
  if (isScanType(type)) {
    // v3.2 扫描花：GLB 懒加载；没下载完时返回占位（并开始下载）
    return buildScanPlant(type, length, { cutY: opts.cutY ?? length - SCAN_SPECS[type].neckY, stripCm: opts.stripCm ?? null, color: scanTintOf(type, color, PLANTS[type].colors), headScale: hs });
  }
  if (FLOWERS[type]) {
    const g = buildFlower(type, length, seed, color || FLOWERS[type].colors[0]);
    return flattenPlant(applyHeadScale(g, hs));
  }
  return applyHeadScale(buildBasePlant(type, length, seed, color), hs);
}
export function refreshPlantOpening(g, options, def) {
  if (g.userData.refreshBloom) return g.userData.refreshBloom(options, def);
  const result = refreshParametricLily(g, options);
  if (result.pose && def) syncLilyDeformRest(g, def);
  return result;
}

export function setPlantColor(g, color) {
  if (g?.userData?.refreshBloom) { refreshPlantOpening(g, { color }); return; }
  if (g?.userData?.lilyParametric) { refreshParametricLily(g, { color }); return; }
  // 双色等预设 id 在构建时已经上色
  if (typeof color !== 'string' || !/^#|^0x|^rgb/i.test(color)) return;
  if (g.userData.scan) { const t = g.userData.scan.type; setScanColor(g, scanTintOf(t, color, PLANTS[t].colors)); return; }
  if (g.userData.type && FLOWERS[g.userData.type]) { setHeadColor(g, toHex(color)); return; }
  const c = new THREE.Color(color);
  for (const m of g.userData.accent || []) {
    m.color.copy(c);
    if (m.emissive) m.emissive.copy(c);
    if (m.sheenColor && m.sheen > 0) m.sheenColor.copy(c).lerp(new THREE.Color(0xffffff), 0.45);
  }
}
