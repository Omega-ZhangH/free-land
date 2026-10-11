// 程序化纹理（全部代码生成，1024×1024，开启 mipmap 与各向异性过滤）
// 像素在 Web Worker 池中并行计算；先返回占位纹理（底色 / 平法线），算好后原地更新
import * as THREE from 'three';
import { GENS, TEX_SIZE as S } from './texgen.js';

const registry = [];
let maxAniso = 8;
export function setMaxAnisotropy(n) { maxAniso = n; for (const t of registry) { t.anisotropy = n; t.needsUpdate = true; } }
function reg(t, srgb) {
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.anisotropy = maxAniso;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  registry.push(t);
  return t;
}
function placeholder(fill) {
  const c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d'); g.fillStyle = fill; g.fillRect(0, 0, S, S);
  return c;
}
const BASE = { wood: '#8a6a4c', linen: '#d6cab2', bamboo: '#b89c5c', rattan: '#8c6a40', ceramic: '#cdc5b6', leaf: '#e6e6e0', petal: '#f2f2f2', fuzz: '#ececea', bark: '#b4aa9e' };

export const texTimes = {};
const listeners = new Set();
/** 纹理像素原地更新后回调（按需渲染：需要重画一帧） */
export function onTexturesUpdated(fn) { listeners.add(fn); return () => listeners.delete(fn); }
const cache = {};
const pendingNames = new Set();
let resolveAll; let readyPromise = Promise.resolve();
let workers = null, rr = 0, useWorkers = true;
function pool() {
  if (workers || !useWorkers) return workers;
  try {
    const n = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - 1));
    workers = Array.from({ length: n }, () => {
      const w = new Worker(new URL('./texworker.js', import.meta.url), { type: 'module' });
      w.onmessage = e => apply(e.data.name, e.data.color, e.data.normal);
      w.onerror = () => { useWorkers = false; };
      return w;
    });
  } catch { useWorkers = false; workers = null; }
  return workers;
}
function apply(name, color, normal) {
  const e = cache[name]; if (!e) return;
  e.map.image.getContext('2d').putImageData(new ImageData(color, S, S), 0, 0);
  e.normal.image.getContext('2d').putImageData(new ImageData(normal, S, S), 0, 0);
  e.map.needsUpdate = true; e.normal.needsUpdate = true;
  texTimes[name] = Math.round(performance.now() - e.t0);
  pendingNames.delete(name);
  for (const fn of listeners) fn(name);
  if (!pendingNames.size && resolveAll) { const r = resolveAll; resolveAll = null; r(); }
}
function get(name) {
  if (cache[name]) return cache[name];
  const map = reg(new THREE.CanvasTexture(placeholder(BASE[name])), true);
  const normal = reg(new THREE.CanvasTexture(placeholder('#8080ff')), false);
  const e = cache[name] = { map, normal, t0: performance.now() };
  if (!pendingNames.size) readyPromise = new Promise(r => { resolveAll = r; });
  pendingNames.add(name);
  const ws = pool();
  if (ws && useWorkers) ws[rr++ % ws.length].postMessage({ name });
  else setTimeout(() => { const r = GENS[name](); apply(name, r.color, r.normal); }, 0);
  return e;
}
/** 所有已请求的纹理都生成完毕 */
export const texturesReady = () => readyPromise;
export const texturesPending = () => pendingNames.size;

export const woodTextures = () => get('wood');
export const linenTextures = () => get('linen');
export const bambooTextures = () => get('bamboo');
export const rattanTextures = () => get('rattan');
export const ceramicTextures = () => get('ceramic');
export const leafTextures = () => get('leaf');
export const petalTextures = () => get('petal');
export const fuzzTextures = () => get('fuzz');
export const barkTextures = () => get('bark');
