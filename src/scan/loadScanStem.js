// P14 runtime loader for converted scan stems (three r169).
// v3.2 app copy of ikebana-codex/scan-stems/loadScanStem.js. Only change: the body of loadScanStem() is split into
// instantiateScanStem(gltf, opts) (synchronous, used by the app's buildPlant once the GLB is cached) plus
// preloadScanStem(url) / scanStemGltf(url). Tinting, setStripBelow, setHeadColor and setHeadScale are unchanged.
//
//   import { configureScanStemLoader, loadScanStem, setHeadColor, setHeadScale } from './loadScanStem.js';
//   configureScanStemLoader({ renderer });                       // once (KTX2 needs the renderer)
//   const stem = await loadScanStem('/out/c-indicum.glb', { color: '#e8557a', headScale: 1.2 });
//   scene.add(stem);                                             // base at origin, stem along +Y, 1 unit = 1 cm
//   setHeadColor(stem, '#ffffff', { strength: 0.8 });            // recolour later
//   setHeadScale(stem, 0.9);                                     // rescale later (about each head's neck)
//   // v2 (P15, out-v2/*.glb): leaf stripping + natural tint
//   const s2 = await loadScanStem('/out-v2/c-indicum.glb', { stripBelowCm: 12, color: '#e58fb0' }); // tintMode 'natural'
//   setStripBelow(s2, 8);                                        // change the water line later (null = keep all)
//
// Returned THREE.Group (name '<slug>-scan-stem'):
//   stem                 Mesh/Group — stem, leaves, peduncles (shared material, untouched by tint)
//   heads                Group
//     head_0 … head_<n-1>  one node per bloom / capitulum, origin = neck (where it joins the stem); head_0 is the highest
//   userData: { slug, units:'cm', unitScale, height, headCount, heads:[Object3D], headScale, color, triangles, meta }
// Each head_i.userData.ikebanaScanStem holds { kind, axis, facing, diameterCm, lengthCm, triangles, tintLumRef }.
// v2 GLBs: stem > stem_trunk, peduncle_<i>, leaves > leaf_<k> (extras role + yRangeCm), heads carry _BASE_T.
import * as THREE from 'three';
const warned = new Set();
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

let gltfLoader = null;
const cache = new Map();

/**
 * Sets up the shared GLTFLoader. Pass either a ready `loader` (GLTFLoader with KTX2 support, e.g. the app's) or a
 * `renderer` (+ optional `transcoderPath`, default three's examples/jsm/libs/basis/ served at '/three-libs/basis/').
 */
export function configureScanStemLoader({ loader, renderer, transcoderPath = '/three-libs/basis/' } = {}) {
  if (loader) { gltfLoader = loader; return gltfLoader; }
  if (!renderer) throw new Error('configureScanStemLoader: pass { renderer } or { loader }');
  const ktx2 = new KTX2Loader().setTranscoderPath(transcoderPath).detectSupport(renderer);
  gltfLoader = new GLTFLoader().setKTX2Loader(ktx2).setMeshoptDecoder(MeshoptDecoder);
  return gltfLoader;
}

/**
 * Loads a converted scan stem.
 * @param {string} url  GLB written by convert-scan-stem.mjs
 * @param {{color?: THREE.ColorRepresentation|null, tintStrength?: number, headScale?: number, unitScale?: number,
 *          castShadow?: boolean, tintMode?: 'natural'|'flat', stripBelowCm?: number|null}} [opts]
 *   color        whole-head recolour (null/undefined = scan colours); luminance-preserving, green parts kept
 *   tintStrength 0..1 (default 1) mix between scan colour and tint
 *   headScale    uniform scale of every head about its neck (default 1)
 *   unitScale    1 = centimetres (app / P5 physics convention, default); 0.01 = metres (P12 flowers-proc)
 *   tintMode     'natural' (default for v2 GLBs: keeps scan shading, highlights → white, deeper colour at the petal
 *                base, anthers / disc florets keep their colour) | 'flat' (v1 behaviour, the only mode for v1 GLBs)
 *   stripBelowCm water line in cm above the cut end (model units, independent of unitScale): removes every leaf whose
 *                lowest point is below it, and every head (bud) attached below it (neck y < line, except head_0 = the
 *                top flower) together with its own peduncle; the shared stem (stem_trunk) is always kept.
 *                v2 GLBs only (v1 has no leaf nodes → warning, no-op).
 * @returns {Promise<THREE.Group>}
 */
export async function loadScanStem(url, opts = {}) {
  const gltf = await preloadScanStem(url);
  return instantiateScanStem(gltf, opts);
}

const resolved = new Map();
/** Starts (or reuses) the GLB download for url; resolves to the parsed gltf. */
export function preloadScanStem(url) {
  if (!gltfLoader) throw new Error('loadScanStem: call configureScanStemLoader({ renderer }) first');
  if (!cache.has(url)) {
    const p = gltfLoader.loadAsync(url);
    cache.set(url, p);
    p.then((g) => resolved.set(url, g), () => cache.delete(url)); // failed loads can be retried
  }
  return cache.get(url);
}
/** The parsed gltf if url has finished loading, else null (synchronous). */
export function scanStemGltf(url) { return resolved.get(url) || null; }
export const scanLoaderConfigured = () => !!gltfLoader;

/** Synchronous body of loadScanStem() for an already-parsed gltf (same options, same result). */
export function instantiateScanStem(gltf, opts = {}) {
  const src = gltf.scene.children.find((o) => o.userData?.ikebanaScanStem) || gltf.scene.children[0];
  const meta = src.userData.ikebanaScanStem || {};
  // 扫描 GLB 是 KHR_materials_unlit，且没有法线。在共享的源网格上转成受光材质并补法线，
  // 之后的实例共用茎叶材质；花头下面仍逐枝新建材质（换色互不影响）。
  ensureScanLit(src);
  const root = src.clone(true); // geometry + stem material shared between instances; head materials are per instance
  const group = new THREE.Group();
  group.name = `${meta.slug || src.name}-scan-stem`;
  group.add(root);
  root.name = meta.slug || root.name;
  const heads = [];
  root.traverse((o) => {
    if (o.isMesh) { o.castShadow = opts.castShadow ?? true; o.receiveShadow = opts.receiveShadow ?? true; }
    if (o.userData?.ikebanaScanStem?.role === 'flower_head') heads.push(o);
  });
  heads.sort((a, b) => a.userData.ikebanaScanStem.index - b.userData.ikebanaScanStem.index);
  const natural = (opts.tintMode ?? 'natural') === 'natural';
  let tintMode = 'flat';
  for (const head of heads) {
    const hi = head.userData.ikebanaScanStem || {};
    const lumRef = hi.tintLumRef ?? 0.5;
    head.traverse((o) => {
      if (!o.isMesh) return;
      // fresh material (cloning KTX2-textured glTF materials misbehaved in r169, see florazia-trial/viewer.js)
      const m0 = o.material;
      const m = litScanMaterial(m0, `${m0.name}#${head.name}`);
      if (natural && o.geometry.attributes._base_t) { installNaturalTint(m, lumRef, hi.kind); tintMode = 'natural'; } else installTint(m, lumRef);
      o.material = m;
    });
  }
  const unitScale = opts.unitScale ?? 1;
  group.scale.setScalar(unitScale);
  group.userData = {
    slug: meta.slug, units: unitScale === 1 ? 'cm' : `${unitScale} m-equivalent of 1 cm`, unitScale,
    height: meta.heightCm, headCount: heads.length, heads, meta, headScale: 1, color: null, triangles: countTriangles(group),
    tintMode, version: meta.version ?? 1, stripBelowCm: null, stripped: [],
  };
  if (opts.stripBelowCm != null) setStripBelow(group, opts.stripBelowCm);
  setHeadScale(group, opts.headScale ?? 1);
  setHeadColor(group, opts.color ?? null, { strength: opts.tintStrength ?? 1 });
  return group;
}

/** Recolours heads (all, or opts.heads = [indices]). color null → original scan colours. */
export function setHeadColor(stem, color, { strength = 1, heads } = {}) {
  const list = pick(stem, heads);
  for (const head of list) head.traverse((o) => {
    const u = o.isMesh && o.material.userData.tint;
    if (!u) return;
    if (color == null) u.uTintStrength.value = 0;
    else { u.uTint.value.set(color); u.uTintStrength.value = strength; }
  });
  stem.userData.color = color == null ? null : new THREE.Color(color).getHexString();
  return stem;
}

/** Uniformly scales heads (all, or opts.heads = [indices]) about their necks. */
export function setHeadScale(stem, s, { heads } = {}) {
  for (const head of pick(stem, heads)) scaleHeadAboutNeck(head, s);
  stem.userData.headScale = s;
  return stem;
}

/**
 * Florist-style stripping below the water line (cm, model units): removes leaf_<k> whose lowest point is below `cm`,
 * and head_<i> (+ its peduncle_<i>) attached below `cm` (neck y; head_0, the top flower, is never removed).
 * stem_trunk is never removed. null restores all.
 * Removed objects are detached (not just hidden) so raycasts / physics builders do not see them; they are kept in
 * stem.userData.stripped and re-attached by the next call. v2 GLBs only.
 */
export function setStripBelow(stem, cm) {
  const ud = stem.userData;
  for (const { obj, parent } of ud.stripped) parent.add(obj);
  ud.stripped = []; ud.stripBelowCm = cm ?? null; ud.strippedHeads = [];
  if (cm == null) return stem;
  const root = stem.children[0];
  const parts = []; root.traverse((o) => { const r = o.userData?.ikebanaScanStem?.role; if (r === 'leaf' || r === 'flower_head') parts.push(o); });
  if (!parts.some((o) => o.userData.ikebanaScanStem.role === 'leaf')) {
    if (!warned.has(ud.slug)) { warned.add(ud.slug); console.warn(`loadScanStem: ${ud.slug} has no leaf nodes (v1 GLB) — stripBelowCm ignored; use out-v2/*.glb`); }
    return stem;
  }
  const drop = [];
  for (const o of parts) {
    const e = o.userData.ikebanaScanStem;
    // leaves: lowest point below the line; heads: attachment (neck) below the line, and never head_0 (the top flower)
    const y0 = e.role === 'leaf' ? e.yRangeCm?.[0] : e.index === 0 ? null : e.neck?.[1];
    if (y0 == null || y0 >= cm) continue;
    drop.push(o);
    if (e.role === 'flower_head') {
      ud.strippedHeads.push(e.index);
      const ped = root.getObjectByName(e.peduncle || `peduncle_${e.index}`); if (ped) drop.push(ped);
    }
  }
  for (const o of drop) { ud.stripped.push({ obj: o, parent: o.parent }); o.removeFromParent(); }
  return stem;
}

/**
 * 压缩后的 GLB（gltfpack + KHR_mesh_quantization）里，花头节点自带「反量化」缩放，原点也移到了包围盒中心，
 * 不再是 scale 1、原点 = 花颈。所以缩放要乘在原始节点变换上，并以 extras 里的花颈（父节点坐标，cm）为支点；
 * 直接 scale.setScalar(s) 会抹掉反量化缩放，花头缩小并飘离茎顶。
 */
export function scaleHeadAboutNeck(head, s) {
  const ud = head.userData;
  if (!ud.baseScale) { ud.baseScale = head.scale.clone(); ud.basePosition = head.position.clone(); }
  const n = ud.ikebanaScanStem?.neck;
  const neck = Array.isArray(n) && n.length === 3 ? new THREE.Vector3(n[0], n[1], n[2]) : ud.basePosition;
  head.scale.copy(ud.baseScale).multiplyScalar(s);
  head.position.copy(ud.basePosition).sub(neck).multiplyScalar(s).add(neck);
  return head;
}

function pick(stem, idx) { const all = stem.userData.heads || []; return idx ? idx.map((i) => all[i]).filter(Boolean) : all; }

const litCache = new WeakMap();
function makeLitScanMaterial(material, name) {
  const m = new THREE.MeshStandardMaterial({
    name: name || material.name || '',
    map: material.map || null,
    color: material.color ? material.color.getHex() : 0xffffff,
    side: material.side,
    transparent: !!material.transparent,
    opacity: material.opacity ?? 1,
    alphaTest: material.alphaTest || 0,
    depthWrite: material.depthWrite !== false,
    roughness: 0.92,
    metalness: 0,
    envMapIntensity: 1,
  });
  m.userData.scanLit = true;
  m.toneMapped = true;
  return m;
}
/**
 * 不受光的扫描材质 → 高粗糙度的标准材质，贴图仍当颜色贴图。
 * 不传 name：同一张源材质只转换一次（茎叶在实例之间共用）。
 * 传入 name：花头逐枝新建，换色互不影响。
 */
export function litScanMaterial(material, name) {
  if (!material) return material;
  if (name) return makeLitScanMaterial(material, name);
  if (material.userData?.scanLit) return material;
  if (litCache.has(material)) return litCache.get(material);
  const m = makeLitScanMaterial(material, material.name);
  litCache.set(material, m);
  return m;
}

/** 给缓存里的源场景补法线，并把每个网格的材质换成受光材质（同一次加载只做一遍）。 */
function ensureScanLit(root) {
  root.traverse((o) => {
    if (!o.isMesh) return;
    const geo = o.geometry;
    if (geo && !geo.getAttribute('normal')) geo.computeVertexNormals();
    const next = litScanMaterial(o.material);
    if (next && next !== o.material) o.material = next;
  });
}

/**
 * Luminance-preserving tint: rgb' = mix(rgb, tint * lum(rgb) / lumRef, strength * (1 - greenMask)).
 * lumRef = mean linear luminance of the head's flower colour (from the converter), so the average petal comes out
 * at the tint colour while the scan's shading/veins stay; green parts (calyx, involucre, pistil) keep their colour.
 */
function installTint(material, lumRef) {
  const uniforms = { uTint: { value: new THREE.Color(1, 1, 1) }, uTintStrength: { value: 0 }, uLumRef: { value: Math.max(0.05, lumRef) } };
  material.userData.tint = uniforms;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uTint;\nuniform float uTintStrength;\nuniform float uLumRef;')
      .replace('#include <map_fragment>', `#include <map_fragment>
      {
        vec3 c0 = diffuseColor.rgb;
        float lum = dot(c0, vec3(0.2126, 0.7152, 0.0722));
        float greenMask = smoothstep(0.015, 0.06, c0.g - max(c0.r, c0.b) * 1.05);
        vec3 tinted = uTint * clamp(lum / uLumRef, 0.0, 1.8);
        diffuseColor.rgb = mix(c0, tinted, uTintStrength * (1.0 - greenMask));
      }`);
  };
  material.customProgramCacheKey = () => 'ikebana-scan-stem-tint-v1-lit';
}

/**
 * Natural tint (v2): keeps the scan's shading as a multiplier, pushes above-average brightness towards white instead
 * of clipping, and deepens / saturates the colour towards the petal base using the per-vertex _BASE_T baked by
 * build-v2.mjs (0 = base of bloom / centre of capitulum → 1 = tips; −1 = anthers / disc florets, left as scanned).
 *   body   = mix(tint, deep(tint), baseZone(t)),   deep = pow(tint, 1+0.9·d)·(1−0.3·d)
 *   col    = body · min(s,1);  col = mix(col, mix(body, white, 0.7), smoothstep(1, 1.9, s));   s = lum/lumRef
 *   tips   lightened a little (mix 25 % towards white over t 0.8 → 1)
 */
function installNaturalTint(material, lumRef, kind) {
  const grad = kind === 'capitulum' || kind === 'bud' ? new THREE.Vector2(0.15, 0.9) : new THREE.Vector2(0.05, 0.5);
  const uniforms = { uTint: { value: new THREE.Color(1, 1, 1) }, uTintStrength: { value: 0 }, uLumRef: { value: Math.max(0.05, lumRef) },
    uGrad: { value: grad }, uBaseDepth: { value: 0.75 }, uTipLight: { value: 0.25 } };
  material.userData.tint = uniforms;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float _base_t;\nvarying float vBaseT;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBaseT = _base_t;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uTint;\nuniform float uTintStrength;\nuniform float uLumRef;\nuniform vec2 uGrad;\nuniform float uBaseDepth;\nuniform float uTipLight;\nvarying float vBaseT;')
      .replace('#include <map_fragment>', `#include <map_fragment>
      {
        vec3 c0 = diffuseColor.rgb;
        float lum = dot(c0, vec3(0.2126, 0.7152, 0.0722));
        float greenMask = smoothstep(0.0, 0.09, c0.g - max(c0.r, c0.b) * 1.05);
        float keep = 1.0 - smoothstep(-0.7, -0.3, vBaseT);
        float t = clamp(vBaseT, 0.0, 1.0);
        float s = clamp(lum / uLumRef, 0.0, 2.2);
        float baseZone = 1.0 - smoothstep(uGrad.x, uGrad.y, t);
        vec3 deep = pow(max(uTint, vec3(1e-4)), vec3(1.0 + 0.9 * uBaseDepth)) * (1.0 - 0.3 * uBaseDepth);
        vec3 body = mix(uTint, deep, baseZone);
        body = mix(body, mix(uTint, vec3(1.0), 0.45), uTipLight * smoothstep(0.8, 1.0, t));
        vec3 col = body * min(s, 1.0);
        col = mix(col, mix(body, vec3(1.0), 0.7), smoothstep(1.0, 1.9, s));
        diffuseColor.rgb = mix(c0, col, uTintStrength * (1.0 - greenMask) * (1.0 - keep));
      }`);
  };
  material.customProgramCacheKey = () => 'ikebana-scan-stem-tint-natural-v2-lit';
}

function countTriangles(obj) {
  let n = 0;
  obj.traverse((o) => { if (o.isMesh) { const g = o.geometry; n += (g.index ? g.index.count : g.attributes.position.count) / 3; } });
  return n;
}
