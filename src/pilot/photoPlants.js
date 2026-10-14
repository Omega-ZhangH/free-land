// 花材库第二、三批试点：用实拍叶子 / 花序 / 茎皮贴在弯曲的叶面上，而不是纯色程序叶片。
// 贴图与许可证在 public/pilot/（licenses.json）。几何沿用 app 的厘米、入口在原点、+Y 朝上。
// 共享贴图材质不放进 accent（accent 会随单枝释放）。
import * as THREE from 'three';
import { Builder, paramSurface, taperTube, naturalCurve, matYawPitch, rng, V3 } from '../geom.js';

const BASE = import.meta.env?.BASE_URL ?? './';
export const PILOT_IDS = ['monstera', 'nandina', 'pussywillow', 'redtwig'];
// 第四批（2026-10-14）：6 种叶材，方法与上面 4 种相同。
export const BATCH1_IDS = ['dypsis', 'dracaena', 'philodendron', 'asparagus', 'fern', 'fatsia'];
// 同批追加：花材数据里已有、但 app 里还没有模型的两种叶材（key 与 flower-data.json 相同，沿用其中有来源的字段）。
export const BATCH1_EXTRA_IDS = ['palmleaf', 'lotusleaf'];

const NOTE = '上市季节、价格：待确认。贴图来源与许可证见 public/pilot/licenses.json。';
export const PILOT_PLANTS = {
  monstera: {
    name: '龟背竹', tag: '照片贴图', en: 'Monstera deliciosa · photo', cat: 'foliage', defLen: 36, photo: true,
    colors: ['#3f5a36'], colorNames: ['照片原色'],
    note: `照片贴图（龟背竹 Monstera deliciosa 切叶；资料里的「龟背竟」按这一条）。${NOTE}`,
  },
  nandina: {
    name: '南天竹', tag: '照片贴图', en: 'Nandina domestica · photo', cat: 'foliage', defLen: 40, photo: true,
    colors: ['#6d7340'], colorNames: ['照片原色'],
    note: `照片贴图（南天竹 Nandina domestica，复叶与红果）。${NOTE}`,
  },
  pussywillow: {
    name: '银柳', tag: '照片贴图', en: 'Salix caprea catkin · photo', cat: 'line', defLen: 50, photo: true,
    colors: ['#c4bba8'], colorNames: ['照片原色'],
    note: `照片贴图（银色柔荑花序；照片为山羊柳 Salix caprea。国内花市「银柳」是否同种：待确认）。${NOTE}`,
  },
  redtwig: {
    name: '红瑞木', tag: '照片贴图', en: 'Cornus alba · photo', cat: 'line', defLen: 46, photo: true,
    colors: ['#8d5348'], colorNames: ['照片原色'],
    note: `照片贴图（红瑞木 Cornus alba，茎皮与叶来自同一张实拍）。${NOTE}`,
  },
  dypsis: {
    name: '散尾葵', tag: '照片贴图', en: 'Dypsis lutescens · photo', cat: 'foliage', defLen: 60, photo: true,
    colors: ['#748c20'], colorNames: ['照片原色'],
    note: `照片贴图（散尾葵 Dypsis lutescens 羽状叶）。${NOTE}`,
  },
  dracaena: {
    name: '巴西木叶', tag: '照片贴图', en: 'Dracaena fragrans · photo', cat: 'foliage', defLen: 44, photo: true,
    colors: ['#647868'], colorNames: ['照片原色'],
    note: `照片贴图（巴西木 Dracaena fragrans 单叶；照片为纯绿叶，非花市常见的金心品种）。${NOTE}`,
  },
  philodendron: {
    name: '春羽', tag: '照片贴图', en: 'Thaumatophyllum bipinnatifidum · photo', cat: 'foliage', defLen: 50, photo: true,
    colors: ['#4c7042'], colorNames: ['照片原色'],
    note: `照片贴图（春羽 Thaumatophyllum bipinnatifidum，旧名 Philodendron selloum；照片为幼叶，裂片比成株少）。${NOTE}`,
  },
  asparagus: {
    name: '文竹', tag: '照片贴图', en: 'Asparagus setaceus · photo', cat: 'foliage', defLen: 40, photo: true,
    colors: ['#66823d'], colorNames: ['照片原色'],
    note: `照片贴图（文竹 Asparagus setaceus，天门冬属）。${NOTE}`,
  },
  fern: {
    name: '蕨叶', tag: '照片贴图', en: 'Rumohra adiantiformis · photo', cat: 'foliage', defLen: 45, photo: true,
    colors: ['#2e582c'], colorNames: ['照片原色'],
    note: `照片贴图（高山羊齿 / 革叶蕨 Rumohra adiantiformis；肾蕨 Nephrolepis 未单独做）。季节与价格见花材数据「蕨叶（高山羊齿）」。贴图来源与许可证见 public/pilot/licenses.json。`,
  },
  fatsia: {
    name: '八角金盘', tag: '照片贴图', en: 'Fatsia japonica · photo', cat: 'foliage', defLen: 45, photo: true,
    colors: ['#86985e'], colorNames: ['照片原色'],
    note: `照片贴图（八角金盘 Fatsia japonica 掌状叶）。${NOTE}`,
  },
  palmleaf: {
    name: '蒲葵扇叶', tag: '照片贴图', en: 'Livistona chinensis · photo', cat: 'foliage', defLen: 55, photo: true,
    colors: ['#2f6a2c'], colorNames: ['照片原色'],
    note: '照片贴图（蒲葵 Livistona chinensis 扇形叶）。季节与价格见花材数据「蒲葵扇叶」。贴图来源与许可证见 public/pilot/licenses.json。',
  },
  lotusleaf: {
    name: '荷叶', tag: '照片贴图', en: 'Nelumbo nucifera leaf · photo', cat: 'foliage', defLen: 50, photo: true,
    colors: ['#8a9a7c'], colorNames: ['照片原色'],
    note: '照片贴图（莲 Nelumbo nucifera 盾状叶，叶柄在叶心）。季节与价格见花材数据「荷叶」。贴图来源与许可证见 public/pilot/licenses.json。',
  },
};
export const isPilotType = t => !!PILOT_PLANTS[t];

/* ---------------- 贴图 ---------------- */
const texCache = new Map();
const matCache = new Map();
let started = false, pending = 0, ready = false;
const listeners = new Set();
function settle() {
  if (pending > 0) return;
  ready = true;
  for (const f of listeners) f(true);
}
function loadTex(file, { repeat = false } = {}) {
  if (texCache.has(file)) return texCache.get(file);
  const url = BASE + 'pilot/textures/' + file;
  let tex;
  if (typeof document === 'undefined') {
    tex = new THREE.Texture();
    texCache.set(file, tex);
    return tex;
  }
  pending++;
  tex = new THREE.TextureLoader().load(url, () => { pending--; settle(); }, undefined, () => {
    pending--; console.warn('试点贴图读取失败：', file); settle();
  });
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  if (repeat) { tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(2, 6); }
  texCache.set(file, tex);
  return tex;
}
/** 开始下载（幂等）。没有 document 时（单元测试）直接视为就绪。 */
export function ensurePilotTextures() {
  if (started) return;
  started = true;
  if (typeof document === 'undefined') { ready = true; return; }
  const files = [
    'monstera-leaf.png', 'nandina-sprig-0.png', 'nandina-sprig-1.png', 'nandina-berry-0.png', 'nandina-berry-1.png',
    'willow-catkin-1.png', 'dogwood-leaf.png',
    'dypsis-frond.png', 'dracaena-leaf.png', 'philo-leaf.png', 'asparagus-sprig.png', 'fern-frond.png', 'fatsia-leaf.png',
    'palm-fan.png', 'lotus-leaf.png',
  ];
  for (const f of [...files, ...EXTRA_FILES]) loadTex(f);
  loadTex('dogwood-bark.png', { repeat: true });
  if (pending === 0) settle();
}
export const pilotTexturesReady = () => ready || (started && pending === 0);
export function onPilotLoaded(fn) { listeners.add(fn); if (pilotTexturesReady()) fn(true); return () => listeners.delete(fn); }

function photoMat(file) {
  if (matCache.has(file)) return matCache.get(file);
  const m = new THREE.MeshBasicMaterial({ map: loadTex(file), alphaTest: 0.42, side: THREE.DoubleSide });
  m.toneMapped = false;
  m.name = file;
  matCache.set(file, m);
  return m;
}
function stemMat(hex) {
  const k = 'stem' + hex;
  if (matCache.has(k)) return matCache.get(k);
  const m = new THREE.MeshStandardMaterial({ color: hex, roughness: 0.84, metalness: 0 });
  matCache.set(k, m);
  return m;
}
function barkMat() {
  if (matCache.has('bark')) return matCache.get('bark');
  const map = loadTex('dogwood-bark.png', { repeat: true });
  const m = new THREE.MeshStandardMaterial({ map, roughness: 0.72, metalness: 0, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.42 });
  matCache.set('bark', m);
  return m;
}

const cards = new Map();
/** 叶面：宽 w、长 h（厘米），中部向 +Z 鼓起。贴图 v=1 在叶尖。 */
function card(w, h, cup) {
  w = Math.round(w * 10) / 10; h = Math.round(h * 10) / 10; cup = Math.round(cup * 10) / 10;
  const k = `${w}|${h}|${cup}`;
  if (cards.has(k)) return cards.get(k);
  const g = paramSurface((u, v, out) => {
    const x = (u - 0.5) * w;
    const y = v * h;
    const across = 1 - (u * 2 - 1) ** 2;
    const z = cup * across * Math.sin(Math.PI * v);
    out.set(x, y, z);
  }, 7, 10, { thickness: 0 });
  cards.set(k, g);
  return g;
}
function put(B, geo, mat, pos, yaw, pitch, roll = 0) {
  B.add(geo, mat, matYawPitch(pos, yaw, pitch, roll));
}

function finish(B, { head, headR, stemR, stemMat: sm, type }) {
  const g = B.build();
  g.userData = { head, headR, stemR, wallR: stemR, stemMat: sm, accent: [], photo: true, type };
  return g;
}

function buildMonstera(L, r) {
  const s = L / 36;
  const B = new Builder();
  const sm = stemMat(0x3e5c38);
  const pet = L * 0.46;
  const curve = naturalCurve(pet, r, { bend: 0.05, wobble: 0.01 });
  B.add(taperTube(curve, t => (0.55 - 0.12 * t) * Math.max(0.8, s), 12, 7), sm);
  const h = L * 0.62, w = h * 0.632;
  const p = curve.getPointAt(0.92);
  put(B, card(w, h, h * 0.07), photoMat('monstera-leaf.png'), p, r() * 0.25, 0.38 + r() * 0.08, (r() - 0.5) * 0.16);
  const head = p.clone().add(V3(0, h * 0.55, h * 0.05));
  return finish(B, { head, headR: w * 0.48, stemR: 0.55, stemMat: sm, type: 'monstera' });
}

function buildNandina(L, r) {
  const s = L / 40;
  const B = new Builder();
  const sm = stemMat(0x5d6a38);
  const curve = naturalCurve(L, r, { bend: 0.05, wobble: 0.015 });
  B.add(taperTube(curve, t => (0.2 - 0.08 * t) * Math.max(0.75, s), 20, 5), sm);
  // 复叶是整段实拍，不是单片小叶拼出来的
  const sprigs = [photoMat('nandina-sprig-0.png'), photoMat('nandina-sprig-1.png')];
  const aspects = [280 / 360, 280 / 360];
  const heights = [16.5, 13.5, 11];
  let i = 0;
  for (const t of [0.42, 0.62, 0.8]) {
    const p = curve.getPointAt(t);
    const h = heights[i] * s, w = h * aspects[i % 2];
    const geo = card(w, h, h * 0.05);
    const yaw = (i - 1) * 0.55;
    put(B, geo, sprigs[i % 2], p, yaw, 0.4 + r() * 0.08, (r() - 0.5) * 0.15);
    put(B, geo, sprigs[(i + 1) % 2], p, yaw + 0.62, 0.48 + r() * 0.08, (r() - 0.5) * 0.12);
    i++;
  }
  const top = curve.getPointAt(0.94);
  const berries = [photoMat('nandina-berry-0.png'), photoMat('nandina-berry-1.png')];
  for (let i = 0; i < 26; i++) {
    const ang = i * 2.399;
    const ring = i % 6;
    const rad = (0.35 + ring * 0.28) * s;
    const pos = top.clone().add(V3(Math.cos(ang) * rad, -ring * 0.42 * s, Math.sin(ang) * rad));
    const d = 2.8 * s;
    put(B, card(d, d, d * 0.2), berries[i % 2], pos, ang * 0.15, 0.42, r() * 0.4);
  }
  return finish(B, { head: top, headR: 4.5 * s, stemR: 0.2, stemMat: sm, type: 'nandina' });
}

function buildWillow(L, r) {
  const s = L / 50;
  const B = new Builder();
  const sm = stemMat(0x6b5340);
  const curve = naturalCurve(L, r, { bend: 0.045, wobble: 0.012 });
  B.add(taperTube(curve, t => (0.28 - 0.1 * t) * Math.max(0.8, s), 20, 6), sm);
  const cat = photoMat('willow-catkin-1.png');
  const ch = 5.4 * s, cw = ch * 0.533;
  const geo = card(cw, ch, ch * 0.16);
  const n = 14;
  for (let i = 0; i < n; i++) {
    const t = 0.18 + (i / (n - 1)) * 0.78;
    const p = curve.getPointAt(Math.min(0.98, t));
    const yaw = (i % 2 ? 0.55 : -0.35) + (r() - 0.5) * 0.2;
    put(B, geo, cat, p, yaw, 0.38 + r() * 0.1, (r() - 0.5) * 0.15);
    put(B, geo, cat, p, yaw + 0.7, 0.48 + r() * 0.08, (r() - 0.5) * 0.12);
  }
  return finish(B, { head: curve.getPointAt(0.9), headR: 3.2 * s, stemR: 0.28, stemMat: sm, type: 'pussywillow' });
}

function buildDogwood(L, r) {
  const s = L / 46;
  const B = new Builder();
  const sm = barkMat();
  const curve = naturalCurve(L, r, { bend: 0.07, wobble: 0.02 });
  B.add(taperTube(curve, t => (0.34 - 0.12 * t) * Math.max(0.8, s), 18, 6), sm);
  const leafM = photoMat('dogwood-leaf.png');
  const lh = 6.2 * s, lw = lh * 0.676;
  const lg = card(lw, lh, lh * 0.05);
  const placeLeaves = (c, yaw0, from, to, n) => {
    for (let i = 0; i < n; i++) {
      const t = from + (i / Math.max(1, n - 1)) * (to - from);
      const p = c.getPointAt(Math.min(0.98, t));
      const yaw = yaw0 + (i % 2) * 0.45;
      put(B, lg, leafM, p, yaw, 0.46, 0.1);
      put(B, lg, leafM, p, yaw + Math.PI, 0.46, -0.1);
    }
  };
  placeLeaves(curve, r() * 3, 0.28, 0.9, 4);
  for (const sh of [{ t: 0.42, yaw: 0.6, len: L * 0.38 }, { t: 0.62, yaw: 3.4, len: L * 0.32 }]) {
    const o = curve.getPointAt(sh.t);
    const dir = V3(Math.cos(sh.yaw), 0.72, Math.sin(sh.yaw)).normalize();
    const end = o.clone().addScaledVector(dir, sh.len);
    const mid = o.clone().lerp(end, 0.5).add(V3(0, sh.len * 0.08, 0));
    const sc = new THREE.CatmullRomCurve3([o, mid, end]);
    B.add(taperTube(sc, t => (0.18 - 0.08 * t) * s, 10, 5), sm);
    placeLeaves(sc, sh.yaw, 0.35, 0.9, 2);
  }
  return finish(B, { head: curve.getPointAt(0.86), headR: 5 * s, stemR: 0.34, stemMat: sm, type: 'redtwig' });
}

/* ---------------- 第四批：6 种叶材 ---------------- */
// 叶面网格沿用 card()（7×10 段，单面无厚度）：每片叶只有 ~140 个三角形，贴图里的缺刻 / 小叶靠 alphaTest 镂空，不另建几何。
/** 单叶：叶柄 + 一张叶面（龟背竹的做法）。aspect = 贴图宽/高。 */
function singleLeaf(L, r, { type, file, aspect, stem, petFrac, leafFrac, pitch, cup, stemR, defLen }) {
  const s = L / defLen;
  const B = new Builder();
  const sm = stemMat(stem);
  const curve = naturalCurve(L * petFrac, r, { bend: 0.05, wobble: 0.01 });
  B.add(taperTube(curve, t => (stemR - stemR * 0.25 * t) * Math.max(0.8, s), 12, 6), sm);
  const h = L * leafFrac, w = h * aspect;
  const p = curve.getPointAt(0.97);
  put(B, card(w, h, h * cup), photoMat(file), p, r() * 0.25, pitch + r() * 0.08, (r() - 0.5) * 0.16);
  const head = p.clone().add(V3(0, h * 0.5, h * 0.08));
  return finish(B, { head, headR: Math.max(w, h) * 0.45, stemR, stemMat: sm, type });
}
const buildDracaena = (L, r) => singleLeaf(L, r, { type: 'dracaena', file: 'dracaena-leaf.png', aspect: 173 / 512, stem: 0x55684f, petFrac: 0.22, leafFrac: 0.8, pitch: 0.22, cup: 0.04, stemR: 0.4, defLen: 44 });
const buildPhilodendron = (L, r) => singleLeaf(L, r, { type: 'philodendron', file: 'philo-leaf.png', aspect: 453 / 512, stem: 0x4c7042, petFrac: 0.5, leafFrac: 0.56, pitch: 0.4, cup: 0.06, stemR: 0.5, defLen: 50 });
const buildFatsia = (L, r) => singleLeaf(L, r, { type: 'fatsia', file: 'fatsia-leaf.png', aspect: 512 / 480, stem: 0x7c8f50, petFrac: 0.55, leafFrac: 0.48, pitch: 0.55, cup: 0.08, stemR: 0.42, defLen: 45 });

/** 羽状叶：叶轴 + 两张交叉的整叶照片（南天竹复叶的做法）。 */
function frond(L, r, { type, file, aspect, stem, petFrac, leafFrac, pitch, stemR, defLen }) {
  const s = L / defLen;
  const B = new Builder();
  const sm = stemMat(stem);
  const curve = naturalCurve(L * petFrac, r, { bend: 0.06, wobble: 0.012 });
  B.add(taperTube(curve, t => (stemR - stemR * 0.3 * t) * Math.max(0.8, s), 14, 6), sm);
  const h = L * leafFrac, w = h * aspect;
  const p = curve.getPointAt(0.97);
  const m = photoMat(file);
  const yaw = r() * 0.3;
  put(B, card(w, h, h * 0.06), m, p, yaw, pitch + r() * 0.06, (r() - 0.5) * 0.1);
  put(B, card(w * 0.92, h * 0.92, h * 0.05), m, p, yaw + 0.9, pitch + 0.1 + r() * 0.06, (r() - 0.5) * 0.1);
  const head = p.clone().add(V3(0, h * 0.5, h * 0.12));
  return finish(B, { head, headR: Math.max(w, h * 0.5), stemR, stemMat: sm, type });
}
const buildDypsis = (L, r) => frond(L, r, { type: 'dypsis', file: 'dypsis-frond.png', aspect: 238 / 512, stem: 0x8a8c3a, petFrac: 0.35, leafFrac: 0.72, pitch: 0.3, stemR: 0.38, defLen: 60 });
const buildFern = (L, r) => frond(L, r, { type: 'fern', file: 'fern-frond.png', aspect: 370 / 512, stem: 0x3e5a30, petFrac: 0.32, leafFrac: 0.7, pitch: 0.35, stemR: 0.18, defLen: 45 });

/** 文竹：细茎上分层平展的叶状枝（照片裁出的一整段小枝），越往上越小。 */
function buildAsparagus(L, r) {
  const s = L / 40;
  const B = new Builder();
  const sm = stemMat(0x5f7a3a);
  const curve = naturalCurve(L, r, { bend: 0.06, wobble: 0.02 });
  B.add(taperTube(curve, t => (0.16 - 0.06 * t) * Math.max(0.75, s), 20, 5), sm);
  const m = photoMat('asparagus-sprig.png');
  const tiers = [0.4, 0.55, 0.7, 0.84, 0.96];
  tiers.forEach((t, i) => {
    const p = curve.getPointAt(t);
    const w = (15 - i * 2) * s, h = w * 384 / 512;
    put(B, card(w, h, h * 0.04), m, p, i * 2.1 + r() * 0.4, 1.15 + r() * 0.15, (r() - 0.5) * 0.2);
  });
  return finish(B, { head: curve.getPointAt(0.9), headR: 7 * s, stemR: 0.16, stemMat: sm, type: 'asparagus' });
}

/** 叶柄接在叶面中间的叶（扇叶 / 盾状叶）：叶面按 anchor（自下而上的比例）下移，让叶柄顶端落在照片里的着生点。 */
function centredLeaf(L, r, { type, file, aspect, stem, petFrac, leafFrac, anchor, pitch, cup, stemR, defLen }) {
  const s = L / defLen;
  const B = new Builder();
  const sm = stemMat(stem);
  const curve = naturalCurve(L * petFrac, r, { bend: 0.04, wobble: 0.01 });
  B.add(taperTube(curve, t => (stemR - stemR * 0.25 * t) * Math.max(0.8, s), 12, 6), sm);
  const h = L * leafFrac, w = h * aspect;
  const geo = card(w, h, h * cup).clone().translate(0, -h * anchor, 0);
  const p = curve.getPointAt(0.99);
  put(B, geo, photoMat(file), p, r() * 0.3, pitch + r() * 0.06, (r() - 0.5) * 0.1);
  geo.dispose?.();
  const head = p.clone().add(V3(0, h * 0.2, 0));
  return finish(B, { head, headR: Math.max(w, h) * 0.5, stemR, stemMat: sm, type });
}
const buildPalmLeaf = (L, r) => centredLeaf(L, r, { type: 'palmleaf', file: 'palm-fan.png', aspect: 512 / 322, stem: 0x5d7a3a, petFrac: 0.62, leafFrac: 0.5, anchor: 0.25, pitch: 0.3, cup: 0.05, stemR: 0.45, defLen: 55 });
const buildLotusLeaf = (L, r) => centredLeaf(L, r, { type: 'lotusleaf', file: 'lotus-leaf.png', aspect: 512 / 396, stem: 0x6f8457, petFrac: 0.92, leafFrac: 0.42, anchor: 0.43, pitch: 1.25, cup: 0.08, stemR: 0.4, defLen: 50 });

const BUILD = { monstera: buildMonstera, nandina: buildNandina, pussywillow: buildWillow, redtwig: buildDogwood,
  dypsis: buildDypsis, dracaena: buildDracaena, philodendron: buildPhilodendron, asparagus: buildAsparagus, fern: buildFern, fatsia: buildFatsia,
  palmleaf: buildPalmLeaf, lotusleaf: buildLotusLeaf };

export function buildPilotPlant(type, length, seed) {
  ensurePilotTextures();
  const L = Math.max(8, length || PILOT_PLANTS[type].defLen);
  return BUILD[type](L, rng((seed || 1) >>> 0));
}

/* ---------------- 其他批次的注册入口 ---------------- */
// 后续批次放在各自的文件里（如 photoPlants2.js），通过这里登记，尽量不改上面的试点代码。
const EXTRA_FILES = [];
export const photoKit = { card, put, photoMat, stemMat, finish, loadTex };
export function registerPhotoPlants(defs, builders, files = []) {
  Object.assign(PILOT_PLANTS, defs);
  Object.assign(BUILD, builders);
  EXTRA_FILES.push(...files);
}
