// 花材库第二、三批试点：用实拍叶子 / 花序 / 茎皮贴在弯曲的叶面上，而不是纯色程序叶片。
// 贴图与许可证在 public/pilot/（licenses.json）。几何沿用 app 的厘米、入口在原点、+Y 朝上。
// 共享贴图材质不放进 accent（accent 会随单枝释放）。
import * as THREE from 'three';
import { Builder, paramSurface, taperTube, naturalCurve, matYawPitch, rng, V3 } from '../geom.js';

const BASE = import.meta.env?.BASE_URL ?? './';
export const PILOT_IDS = ['euca_willow', 'monstera', 'nandina', 'pussywillow', 'redtwig'];

const NOTE = '上市季节、价格：待确认。贴图来源与许可证见 public/pilot/licenses.json。';
export const PILOT_PLANTS = {
  euca_willow: {
    name: '柳叶尤加利', tag: '照片贴图', en: 'Eucalyptus nicholii · photo', cat: 'foliage', defLen: 42, photo: true,
    colors: ['#7c7a45'], colorNames: ['照片原色'],
    note: `照片贴图枝（柳叶尤加利 Eucalyptus nicholii，窄叶）。与程序建模的圆叶「尤加利」不是同一品种。${NOTE}`,
  },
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
    'euca-sprig-0.png', 'euca-sprig-1.png', 'euca-sprig-2.png',
    'monstera-leaf.png', 'nandina-leaflet.png', 'nandina-berry-0.png', 'nandina-berry-1.png',
    'willow-catkin-1.png', 'dogwood-leaf.png',
  ];
  for (const f of files) loadTex(f);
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

function buildEuca(L, r) {
  const s = L / 42;
  const B = new Builder();
  const sm = stemMat(0x6a6844);
  const curve = naturalCurve(L, r, { bend: 0.16, wobble: 0.02, droop: 0.04 });
  B.add(taperTube(curve, t => (0.22 - 0.1 * t) * Math.max(0.75, s), 22, 6), sm);
  const sprigs = [photoMat('euca-sprig-0.png'), photoMat('euca-sprig-1.png'), photoMat('euca-sprig-2.png')];
  const sizes = [[11.5, 0.94], [9.2, 1.19], [7.6, 1.07]];
  let i = 0;
  for (const t of [0.24, 0.40, 0.56, 0.72, 0.86]) {
    const p = curve.getPointAt(t);
    const [h0, aspect] = sizes[i % 3];
    const h = h0 * s, w = h * aspect;
    const geo = card(w, h, h * 0.08);
    const yaw = r() * 6.28;
    put(B, geo, sprigs[i % 3], p, yaw, 0.72 + r() * 0.25, (r() - 0.5) * 0.4);
    put(B, geo, sprigs[(i + 1) % 3], p, yaw + 1.15, 0.85 + r() * 0.2, (r() - 0.5) * 0.3);
    i++;
  }
  return finish(B, { head: curve.getPointAt(0.78), headR: 6 * s, stemR: 0.22, stemMat: sm, type: 'euca_willow' });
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
  put(B, card(w, h, h * 0.07), photoMat('monstera-leaf.png'), p, r() * 0.4, 0.28 + r() * 0.12, (r() - 0.5) * 0.25);
  const head = p.clone().add(V3(0, h * 0.55, h * 0.05));
  return finish(B, { head, headR: w * 0.48, stemR: 0.55, stemMat: sm, type: 'monstera' });
}

function buildNandina(L, r) {
  const s = L / 40;
  const B = new Builder();
  const sm = stemMat(0x5d6a38);
  const curve = naturalCurve(L, r, { bend: 0.05, wobble: 0.015 });
  B.add(taperTube(curve, t => (0.2 - 0.08 * t) * Math.max(0.75, s), 20, 5), sm);
  const leafM = photoMat('nandina-leaflet.png');
  const lh = 5.4 * s, lw = lh * 0.457;
  const lg = card(lw, lh, lh * 0.06);
  const shoots = [
    { t: 0.34, yaw: 0.4, len: L * 0.28 },
    { t: 0.52, yaw: 2.3, len: L * 0.32 },
    { t: 0.70, yaw: 4.2, len: L * 0.26 },
  ];
  for (const sh of shoots) {
    const o = curve.getPointAt(sh.t);
    const dir = V3(Math.cos(sh.yaw), 0.55, Math.sin(sh.yaw)).normalize();
    const mid = o.clone().addScaledVector(dir, sh.len * 0.5);
    const end = o.clone().addScaledVector(dir, sh.len);
    const sc = new THREE.CatmullRomCurve3([o, mid, end]);
    B.add(taperTube(sc, t => (0.1 - 0.04 * t) * s, 8, 4), sm);
    for (let i = 0; i < 4; i++) {
      const p = sc.getPointAt(0.3 + i * 0.18);
      put(B, lg, leafM, p, sh.yaw + 1.2, 1.05, 0.15);
      put(B, lg, leafM, p, sh.yaw - 1.2, 1.05, -0.15);
    }
  }
  const top = curve.getPointAt(0.94);
  const berries = [photoMat('nandina-berry-0.png'), photoMat('nandina-berry-1.png')];
  for (let i = 0; i < 26; i++) {
    const ang = i * 2.399;
    const ring = i % 6;
    const rad = (0.35 + ring * 0.28) * s;
    const pos = top.clone().add(V3(Math.cos(ang) * rad, -ring * 0.42 * s, Math.sin(ang) * rad));
    const d = 1.15 * s;
    put(B, card(d, d, d * 0.12), berries[i % 2], pos, ang, 1.05, r() * 0.5);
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
  const ch = 3.6 * s, cw = ch * 0.533;
  const geo = card(cw, ch, ch * 0.18);
  const n = 16;
  for (let i = 0; i < n; i++) {
    const t = 0.22 + (i / (n - 1)) * 0.74;
    const p = curve.getPointAt(Math.min(0.98, t));
    const yaw = i * Math.PI + (i % 2) * 0.35 + (r() - 0.5) * 0.2;
    put(B, geo, cat, p, yaw, 1.25 + r() * 0.15, (r() - 0.5) * 0.2);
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
      const yaw = yaw0 + i * Math.PI / 2;
      put(B, lg, leafM, p, yaw, 1.12, 0.1);
      put(B, lg, leafM, p, yaw + Math.PI, 1.12, -0.1);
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

const BUILD = { euca_willow: buildEuca, monstera: buildMonstera, nandina: buildNandina, pussywillow: buildWillow, redtwig: buildDogwood };

export function buildPilotPlant(type, length, seed) {
  ensurePilotTextures();
  const L = Math.max(8, length || PILOT_PLANTS[type].defLen);
  return BUILD[type](L, rng((seed || 1) >>> 0));
}
