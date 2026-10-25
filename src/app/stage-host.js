// v3.2 微缩展台（src/stage，agent bc-9aa333e4）接入：默认首屏场景。原「工作室木桌」仍可在「场景」里切换。
// 做法：展台的 renderer / 环境 / 灯光接管按 INTEGRATION.md；app 的器皿和花枝仍在世界原点（台面 = y 0），
// 所以把展台根节点整体下移 plinthTopY（台面对齐 y 0），并按器皿占地等比放大底座，
// 求解、拾取、手柄、导出等全部沿用原来的世界坐标，不需要把器皿挂到 anchor 下。
// 不跟随指针倾斜（会和拖花枝 / 转视角的手势打架）；展台的风（0.18）跟随 app 的「微风」开关。
// 机位用整束花的包围球（framing.frameSpherePose），方位仍是四分之三侧；光线用展台自己的预设，默认午后（单独存，不改工作室的光线设置）。
import * as THREE from 'three';
import { loadPost } from '../stage/post-loader.js';
import { createStage, STAGE_ID, STAGE_NAME, PLINTH_IDS, PLINTH_LABELS } from '../stage/index.js';
import { renderer, scene, camera, controls, room, hostLights, sceneHook, frameHooks, beforeRender, invalidate, setView, view, applyLight, applyQuality, arrangementSphere, frameState, hitMat } from './renderer.js';
import { stemsRoot } from './solver.js';
import { frameSpherePose } from './framing.js';
import { $, $$, qs, toast } from './util.js';
import { settings } from './settings.js';
import { app, objects } from './store.js';
import { isMobile, isMobileGpu } from './util.js';
import { SCENES, DEFAULT_SCENE, LEGACY_SCENE, normalizeScene, parseScenePrefs, stageTierFor, stageCapsFor, heroPose, STAGE_TIMES, SCENE_PREF_KEY as PREF_KEY, stageFitScale, photoFrameBounds, studyFrameBounds, isPhotoScene } from './scene-prefs.js';
import { directionalViewDepth, MING_KEY_SHADOW_PAD, MING_ROOM } from '../stage/photo-stages.js';
import { xinzhongshiFrameBounds, xinzhongshiPose, xinzhongshiFitScale, placeXzsSoftbox } from '../stage/xinzhongshi.js';

export { STAGE_ID, STAGE_NAME, PLINTH_IDS, PLINTH_LABELS };
export { SCENES, DEFAULT_SCENE, parseScenePrefs, stageTierFor, heroPose };

const prefs = (() => { let raw = null; try { raw = localStorage.getItem(PREF_KEY); } catch { /* ignore */ } return parseScenePrefs(raw); })();
if (SCENES[normalizeScene(qs.get('scene'))]) prefs.scene = normalizeScene(qs.get('scene'));
if (PLINTH_IDS.includes(qs.get('plinth'))) prefs.plinth = qs.get('plinth');
if (STAGE_TIMES.includes(qs.get('light'))) prefs.time = qs.get('light');
// v3.4：展台高档要用后处理 → 模块一加载就并行下载后处理 chunk（首帧前大多已就绪；手机默认的低档不下载）
if (prefs.scene === 'miniature' && stageTierFor(app.quality, isMobile) === 'high') loadPost().catch(() => {});
const savePrefs = () => { try { localStorage.setItem(PREF_KEY, JSON.stringify(prefs)); } catch { /* ignore */ } };

let windOn = false;
let stage = null, tier = null, k = 1, footprint = { hw: 10.5, hd: 7.6 }, keyLight = null;
const rootOf = () => stage?.exhibit.parent;
const photoScene = isPhotoScene;
function applyCameraLimit(name = prefs.scene) {
  controls.maxDistance = photoScene(name) ? 980 : 420;
}

function create(q) {
  tier = stageTierFor(q, isMobile);
  stage = createStage({ renderer, scene, camera, quality: tier, caps: stageCapsFor(tier, isMobileGpu), onChange: () => invalidate(2) });
  windOn = !!settings.wind; stage.setWind(windOn ? 0.18 : 0);
  stage.setTilt(false);
  keyLight = rootOf().children.find(o => o.isDirectionalLight && o.castShadow) || null;
  applyLook();
}
/** 微缩展台用底座；木展台 / 中式几架用摄影棚造型。台面都对齐世界 y = 0。 */
function measureFootprint() {
  // 中式几架 stand 有 xz 平移，不能用包围盒（会把半深撑到后墙），用声明的台面半宽半深
  if (photoScene(prefs.scene) && Number.isFinite(stage.halfW) && Number.isFinite(stage.halfD)) {
    footprint = { hw: stage.halfW, hd: stage.halfD };
    return;
  }
  const box = new THREE.Box3();
  for (const c of stage.exhibit.children) if (c !== stage.anchor && c.isGroup && c.children.length) box.expandByObject(c);
  if (!box.isEmpty()) footprint = { hw: Math.max(box.max.x, -box.min.x), hd: Math.max(box.max.z, -box.min.z) };
}
function applyLook() {
  if (!stage) return;
  applyCameraLimit();
  const r = rootOf();
  r.scale.setScalar(1); r.position.set(0, 0, 0); r.updateMatrixWorld(true);
  if (photoScene(prefs.scene)) {
    stage.setSceneLook(prefs.scene);
    stage.setTimeOfDay(prefs.time);
    measureFootprint();
    fit();
  } else {
    stage.setSceneLook('miniature');
    stage.setTimeOfDay(prefs.time);
    applyPlinth(prefs.plinth);
  }
}
function destroy() {
  if (!stage) return;
  // 展台 dispose 不释放灯光的阴影贴图（每次重建漏 1 张纹理）—— 宿主这里补上
  const lights = []; rootOf()?.traverse(o => { if (o.isLight && o.shadow) lights.push(o); });
  stage.dispose();
  for (const l of lights) l.shadow.dispose();
  stage = null; keyLight = null;
}

/** 底座：切换后按器皿占地放大，台面对齐 y = 0 */
function applyPlinth(id) {
  const r = rootOf();
  r.scale.setScalar(1); r.position.set(0, 0, 0); r.updateMatrixWorld(true);
  prefs.plinth = stage.setPlinth(id);
  // 底座（不含 anchor 下的东西）在比例 1 时的占地
  measureFootprint();
  fit();
  return prefs.plinth;
}
/** 器皿占地半径（cm） */
let vrCache = { v: null, r: 5 };
function vesselRadius() {
  const v = app.vessel; if (!v?.group) return 5;
  if (vrCache.v !== v) { const b = new THREE.Box3().setFromObject(v.group); vrCache = { v, r: Math.max(b.max.x, -b.min.x, b.max.z, -b.min.z) }; }
  return vrCache.r;
}
const _b = new THREE.Box3();
const _flowerBox = new THREE.Box3();
const _lightPos = new THREE.Vector3();
const _targetPos = new THREE.Vector3();
const _corner = new THREE.Vector3();

function syncMingFlowerLights() {
  if (!stage || prefs.scene !== 'chinese_ming_table') return;
  stemsRoot.updateMatrixWorld(true);
  _flowerBox.setFromObject(stemsRoot);
  if (_flowerBox.isEmpty() && app.vessel?.group) {
    app.vessel.group.updateMatrixWorld(true);
    _flowerBox.setFromObject(app.vessel.group);
  }
  stage.syncFlowerLights?.(_flowerBox);
}
/** 整束花（含器皿）的最高点与最大半径（世界坐标，cm） */
function bouquetExtent() {
  let top = app.vessel?.visualH || app.vessel?.height || 20, rad = vesselRadius();
  for (const o of objects.values()) { if (!o.plant || !o.localBox) continue; o.plant.updateMatrixWorld(); const b = _b.copy(o.localBox).applyMatrix4(o.plant.matrixWorld); if (!b.isEmpty()) { top = Math.max(top, b.max.y); rad = Math.max(rad, b.max.x, -b.min.x, b.max.z, -b.min.z); } }
  return { top, rad };
}
/** 按器皿放大底座、对齐台面、把主光阴影的正交视锥扩到整束花（原来只按底座 +16 cm，高花枝的上半截会没有阴影） */
export function fit() {
  if (stage) {
    const r = rootOf(), vr = vesselRadius();
    // 新中式：几架按器皿直径缩放（台面宽 ≈ 1.8× 最大直径），可放大也可缩小；其他场景只放大。
    k = prefs.scene === 'xinzhongshi'
      ? xinzhongshiFitScale(vr, { topW: footprint.hw * 2, topD: footprint.hd * 2 })
      : stageFitScale(vr, footprint.hw, footprint.hd);
    r.scale.setScalar(k);
    // 几架在房间里靠真后墙；根节点 xz 反向平移，让台面中心仍对齐世界原点上的器皿
    if (prefs.scene === 'chinese_ming_table') {
      r.position.set(-MING_ROOM.standX * k, -stage.plinthTopY * k, -MING_ROOM.standZ * k);
    } else {
      r.position.set(0, -stage.plinthTopY * k, 0);
    }
    r.updateMatrixWorld(true);
    if (prefs.scene === 'xinzhongshi') {
      const sb = r.getObjectByName('xinzhongshi-softbox');
      if (sb?.userData.worldOffset) placeXzsSoftbox(sb, stage.plinthTopY, k);
    }
    if (keyLight) {
      const { top, rad } = bouquetExtent();
      const photo = photoScene(prefs.scene);
      const ming = prefs.scene === 'chinese_ming_table';
      // 摄影棚的主光阴影只罩住台面附近。木展台 far = 240，影子停在台子旁边。
      // 中式几架再把 far 收到桌面外侧几厘米：瓶和花的影子落在几面上，不再沿同一张贴图落到地面。
      const reach = photo
        ? Math.max(52, Math.hypot(footprint.hw, footprint.hd) * k + 18)
        : Math.max(Math.hypot(footprint.hw, footprint.hd) * k + 16, rad + 12, top * 0.62 + 14);
      const c = keyLight.shadow.camera;
      c.left = -reach; c.right = reach; c.top = reach; c.bottom = -reach;
      c.near = 10;
      c.far = photo ? (ming ? mingKeyShadowFar() : 240) : Math.max(240, 150 * k + top * 1.5 + 40);
      c.updateProjectionMatrix();
      const floorLight = stage.mingFloorKey;
      if (floorLight) {
        const fc = floorLight.shadow.camera;
        if (ming) {
          const floorReach = Math.max(96, Math.hypot(footprint.hw, footprint.hd) * k + 48);
          fc.left = -floorReach; fc.right = floorReach; fc.top = floorReach; fc.bottom = -floorReach;
          fc.near = 10;
          fc.far = Math.max(480, c.far + 160);
          fc.updateProjectionMatrix();
          floorLight.shadow.needsUpdate = true;
        }
      }
    }
    armMingBouquet();
    applyMingCeladon();
    syncMingFlowerLights();
  }
  // 花束长高到超出当前取景时，用包围球再适配（工作室、展台都算；用户自己转过视角就不动）
  // 拖动花枝 / 高度手柄时不动镜头（否则手柄会从指针下面跑开），松手后再补拉远
  const topNow = bouquetExtent().top;
  if (!view.tween && !view.manual && !app.drag && topNow > frameState.bouquetTop + 1) {
    setView(view.current);
    if (frameState.bouquetTop < topNow) frameState.bouquetTop = topNow;
  }
  invalidate(2);
}

for (const ev of ['pointerup', 'pointercancel']) window.addEventListener(ev, () => setTimeout(() => { if (!app.drag) fit(); }, 0));

/** 主光阴影的 far：盖住几面最远角，停在地面上的瓶影之前。 */
function mingKeyShadowFar() {
  const r = rootOf();
  _lightPos.setFromMatrixPosition(keyLight.matrixWorld);
  _targetPos.setFromMatrixPosition(keyLight.target.matrixWorld);
  let maxD = _targetPos.distanceTo(_lightPos);
  const top = stage.plinthTopY;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      _corner.set(sx * footprint.hw, top, sz * footprint.hd);
      r.localToWorld(_corner);
      maxD = Math.max(maxD, directionalViewDepth(_lightPos, _targetPos, _corner));
    }
  }
  return maxD + MING_KEY_SHADOW_PAD;
}
const CELADON = new THREE.Color(0xa9c5be);
/** 中式几架里花器改成青瓷 #A9C5BE。只改这一场景，离开时把原釉色和贴图还回去。足部露胎不动。 */
function applyMingCeladon() {
  const g = app.vessel?.group;
  if (!g) return;
  const on = prefs.scene === 'chinese_ming_table';
  if (g.userData.mingCeladon === on) return;
  g.traverse((o) => {
    if (!o.isMesh || !o.material?.vertexColors || !o.geometry?.attributes?.color) return;
    const attr = o.geometry.attributes.color;
    if (!o.userData.glazeSrc) o.userData.glazeSrc = new Float32Array(attr.array);
    const mat = o.material;
    if (on) {
      if (mat.map && o.userData.mingMap === undefined) {
        o.userData.mingMap = mat.map;
        mat.map = null;
        mat.needsUpdate = true;
      }
      // 影青要看得出清漆。高光摊开一点，避免窄角聚光在瓶肩上打出一块纯白。
      if (o.userData.mingCoat === undefined) {
        o.userData.mingCoat = {
          clearcoatRoughness: mat.clearcoatRoughness,
          specularIntensity: mat.specularIntensity,
          clearcoat: mat.clearcoat,
        };
        if (mat.clearcoat !== undefined) mat.clearcoat = 0.55;
        if (mat.clearcoatRoughness !== undefined) mat.clearcoatRoughness = 0.18;
        if (mat.specularIntensity !== undefined) mat.specularIntensity = 0.35;
      }
      const src = o.userData.glazeSrc;
      const arr = attr.array;
      for (let i = 0; i < arr.length; i += 3) {
        arr[i] = src[i] * 0.08 + CELADON.r * 0.92;
        arr[i + 1] = src[i + 1] * 0.08 + CELADON.g * 0.92;
        arr[i + 2] = src[i + 2] * 0.08 + CELADON.b * 0.92;
      }
    } else {
      attr.array.set(o.userData.glazeSrc);
      if (o.userData.mingMap) {
        mat.map = o.userData.mingMap;
        delete o.userData.mingMap;
        mat.needsUpdate = true;
      }
      if (o.userData.mingCoat) {
        mat.clearcoatRoughness = o.userData.mingCoat.clearcoatRoughness;
        if (o.userData.mingCoat.specularIntensity !== undefined) mat.specularIntensity = o.userData.mingCoat.specularIntensity;
        if (o.userData.mingCoat.clearcoat !== undefined) mat.clearcoat = o.userData.mingCoat.clearcoat;
        delete o.userData.mingCoat;
      }
    }
    attr.needsUpdate = true;
  });
  g.userData.mingCeladon = on;
}
/** 瓶和花不写入地面那张阴影贴图。只在地面光的阴影相机上跳过，主光仍让它们落在几面上。 */
function armMeshFloorSkip(mesh) {
  if (!mesh?.isMesh || mesh.userData.mingFloorSkip) return;
  mesh.userData.mingFloorSkip = true;
  const prevBefore = mesh.onBeforeShadow;
  const prevAfter = mesh.onAfterShadow;
  mesh.onBeforeShadow = function (renderer, object, camera, shadowCamera, geometry, depthMaterial, group) {
    const floorCam = stage?.mingFloorKey?.shadow?.camera;
    if (floorCam && shadowCamera === floorCam && prefs.scene === 'chinese_ming_table') {
      depthMaterial.userData._flColorWrite = depthMaterial.colorWrite;
      depthMaterial.userData._flDepthWrite = depthMaterial.depthWrite;
      depthMaterial.colorWrite = false;
      depthMaterial.depthWrite = false;
      depthMaterial.userData._flSkip = true;
    }
    prevBefore.call(this, renderer, object, camera, shadowCamera, geometry, depthMaterial, group);
  };
  mesh.onAfterShadow = function (renderer, object, camera, shadowCamera, geometry, depthMaterial, group) {
    if (depthMaterial.userData._flSkip) {
      depthMaterial.colorWrite = depthMaterial.userData._flColorWrite;
      depthMaterial.depthWrite = depthMaterial.userData._flDepthWrite;
      depthMaterial.userData._flSkip = false;
    }
    prevAfter.call(this, renderer, object, camera, shadowCamera, geometry, depthMaterial, group);
  };
}
function mingSavedEm(mat) {
  return mat.userData.mingEmSaved ?? mat.emissiveIntensity;
}
/** 山茶叶是共用材质，自发光 0.6 会在书房里绿得发荧光。只在这一场景改成暗灰绿，离开时还回去。 */
function isCamelliaLeaf(mat) {
  if (!mat?.color || mat.clearcoat === undefined) return false;
  if (mingSavedEm(mat) < 0.5) return false;
  const c = mat.userData.mingColorSaved || mat.color;
  // 颜色在线性空间里，0x3c7633 的 g 大约 0.18，不能按 0–1 的 sRGB 去比。
  return c.g > c.r * 1.35 && c.g > c.b * 1.25 && c.g > c.r + 0.04;
}
/** 近白花瓣的自发光低于 0.2，会被关掉，画面里只剩一小块亮芯。光泽和背光仍然关，避免红边。 */
function isWhitePetal(mat) {
  if (!mat?.color || mat.sheen === undefined) return false;
  if (mingSavedEm(mat) >= 0.2) return false;
  const c = mat.color;
  const max = Math.max(c.r, c.g, c.b);
  const min = Math.min(c.r, c.g, c.b);
  return max > 0.9 && max - min < 0.08;
}
function isPalePetal(mat) {
  if (!mat?.color || mat.sheen === undefined) return false;
  if (mingSavedEm(mat) >= 0.2) return false;
  const c = mat.color;
  const max = Math.max(c.r, c.g, c.b);
  return max > 0.72;
}
function armMingBouquet() {
  const ming = prefs.scene === 'chinese_ming_table';
  const crowded = app.state.stems.length > 6;
  // 每朵花下留一簇暗绿叶。不要把茎上的叶子画出来，否则会沿瓶颈排成一列。
  let leafBudget = 12;
  const visit = (root) => {
    if (!root) return;
    let leafN = 0;
    let camellia = false;
    root.traverse((o) => {
      if (o.isMesh) {
        if (o.material === hitMat) {
          o.castShadow = false;
          o.receiveShadow = false;
          return;
        }
        if (ming) {
          o.castShadow = true;
          if (!o.material?.userData?.submerged) o.receiveShadow = true;
        }
      }
      if (o.userData?.stats?.leaves) {
        leafN = o.userData.stats.leaves;
        camellia = true;
      }
      if (ming) armMeshFloorSkip(o);
      const mats = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
      for (const mat of mats) {
        if (!mat || mat.emissiveIntensity === undefined) continue;
        if (ming) {
          if (mat.userData.mingEmSaved === undefined) mat.userData.mingEmSaved = mat.emissiveIntensity;
          if (isCamelliaLeaf(mat)) {
            if (!mat.userData.mingColorSaved) {
              mat.userData.mingColorSaved = mat.color.clone();
              if (mat.emissive) mat.userData.mingEmColorSaved = mat.emissive.clone();
              if (mat.clearcoat !== undefined) mat.userData.mingCoatSaved = mat.clearcoat;
              if (mat.roughness !== undefined) mat.userData.mingRoughSaved = mat.roughness;
            }
            mat.color.setHex(0x3c5340);
            if (mat.emissive) mat.emissive.setHex(0x1a2a1c);
            mat.emissiveIntensity = 0.08;
            if (mat.clearcoat !== undefined) mat.clearcoat = 0.08;
            if (mat.roughness !== undefined) mat.roughness = 0.8;
          } else if (mat.userData.mingEmSaved < 0.2) {
            const origCol = mat.userData.mingColorSaved || mat.color;
            const isGreenLeaf = (origCol && origCol.g > origCol.r * 1.05) || mat.name?.includes('leaf');
            if (!isGreenLeaf && !isWhitePetal(mat) && !isPalePetal(mat) && mat.sheen !== undefined) {
              if (!mat.userData.mingColorSaved) {
                mat.userData.mingColorSaved = mat.color.clone();
                if (mat.emissive) mat.userData.mingEmColorSaved = mat.emissive.clone();
                if (mat.roughness !== undefined) mat.userData.mingRoughSaved = mat.roughness;
              }
              if (mat.userData.mingSheenSaved === undefined) mat.userData.mingSheenSaved = mat.sheen;
              if (mat.sheenColor && !mat.userData.mingSheenColorSaved) {
                mat.userData.mingSheenColorSaved = mat.sheenColor.clone();
              }
              mat.color.copy(mat.userData.mingColorSaved);
              if (mat.emissive) mat.emissive.setHex(0x7a1020);
              mat.emissiveIntensity = 0.12;
              if (mat.roughness !== undefined) mat.roughness = 0.65;
              mat.sheen = 0.35;
              if (mat.sheenColor) mat.sheenColor.setHex(0xffb0b0);
            } else if (!isGreenLeaf) {
              mat.emissiveIntensity = isWhitePetal(mat) ? 0.14 : (isPalePetal(mat) ? 0.1 : 0.04);
              if (mat.sheen !== undefined) {
                if (mat.userData.mingSheenSaved === undefined) mat.userData.mingSheenSaved = mat.sheen;
                mat.sheen = 0.45;
              }
            }
            if (!isGreenLeaf && mat.userData.backlightStrength !== undefined) {
              if (mat.userData.mingBackSaved === undefined) mat.userData.mingBackSaved = mat.userData.backlightStrength;
              mat.userData.backlightStrength = 0.25;
              if (mat.userData.backlightUniform) mat.userData.backlightUniform.value = 0.25;
            }
          }
        } else if (mat.userData.mingEmSaved !== undefined) {
          mat.emissiveIntensity = mat.userData.mingEmSaved;
          delete mat.userData.mingEmSaved;
          if (mat.userData.mingColorSaved) {
            mat.color.copy(mat.userData.mingColorSaved);
            delete mat.userData.mingColorSaved;
          }
          if (mat.userData.mingEmColorSaved && mat.emissive) {
            mat.emissive.copy(mat.userData.mingEmColorSaved);
            delete mat.userData.mingEmColorSaved;
          }
          if (mat.userData.mingCoatSaved !== undefined) {
            mat.clearcoat = mat.userData.mingCoatSaved;
            delete mat.userData.mingCoatSaved;
          }
          if (mat.userData.mingRoughSaved !== undefined) {
            mat.roughness = mat.userData.mingRoughSaved;
            delete mat.userData.mingRoughSaved;
          }
          if (mat.userData.mingSheenSaved !== undefined) {
            mat.sheen = mat.userData.mingSheenSaved;
            delete mat.userData.mingSheenSaved;
          }
          if (mat.userData.mingSheenColorSaved && mat.sheenColor) {
            mat.sheenColor.copy(mat.userData.mingSheenColorSaved);
            delete mat.userData.mingSheenColorSaved;
          }
          if (mat.userData.mingBackSaved !== undefined) {
            mat.userData.backlightStrength = mat.userData.mingBackSaved;
            if (mat.userData.backlightUniform) mat.userData.backlightUniform.value = mat.userData.mingBackSaved;
            delete mat.userData.mingBackSaved;
          }
        }
      }
      if (o.isMesh && o.geometry?.index && isCamelliaLeaf(o.material) && leafN > 1) {
        const total = o.geometry.index.count;
        if (o.userData.mingDrawFull === undefined) o.userData.mingDrawFull = total;
        if (ming && crowded) {
          const per = Math.floor(total / leafN);
          // 花下四片叶都留着。茎上的叶子在这段索引前面，不画，避免沿瓶颈排成一列。
          const ruff = Math.min(4, leafN);
          const keep = leafBudget > 0 ? ruff : 0;
          const start = Math.max(0, total - per * ruff);
          o.geometry.setDrawRange(start, keep ? per * keep : 0);
        } else if (o.userData.mingDrawFull !== undefined) {
          o.geometry.setDrawRange(0, o.userData.mingDrawFull);
        }
      } else if (!ming && o.isMesh && o.userData.mingDrawFull !== undefined) {
        o.geometry.setDrawRange(0, o.userData.mingDrawFull);
        delete o.userData.mingDrawFull;
      }
    });
    if (ming && camellia && leafBudget > 0) leafBudget -= 1;
  };
  visit(app.vessel?.group);
  for (const o of objects.values()) visit(o.root);
}
/** 展台机位（renderer.viewPose 调用）；工作室场景返回 null。取景用整束花的包围球。 */
function stageView(v, aspect) {
  if (!stage) return null;
  const sph = arrangementSphere();
  frameState.bouquetTop = sph.maxY;
  if (photoScene(prefs.scene)) {
    const ext = bouquetExtent();
    if (prefs.scene === 'xinzhongshi') {
      // 台面在世界 y=0；按真实台面、花束与腿脚的世界范围取景。
      const groundY = -stage.plinthTopY * k;
      const b = xinzhongshiFrameBounds({
        tabletopY: 0,
        groundY,
        vesselTop: app.vessel?.visualH || app.vessel?.height || 36,
        bouquetTop: ext.top,
        bouquetRadius: ext.rad,
        tableHalfW: footprint.hw * k,
        tableHalfD: footprint.hd * k,
        groundFraction: 0.16,
      });
      const p = xinzhongshiPose(v, b, aspect);
      return { pos: new THREE.Vector3(...p.pos), target: new THREE.Vector3(...p.target), fov: p.fov };
    }
    const ming = prefs.scene === 'chinese_ming_table';
    const b = ming
      ? studyFrameBounds({
        bouquetTop: ext.top,
        bouquetRadius: ext.rad,
        head: 8,
        standH: stage.plinthTopY * k,
      })
      : photoFrameBounds({
        standH: stage.plinthTopY * k,
        bouquetTop: ext.top,
        bouquetRadius: ext.rad,
        halfTop: Math.max(footprint.hw, footprint.hd) * k,
      });
    const margin = ming ? (aspect < 0.9 ? 0.1 : 0.07) : (aspect < 0.9 ? 0.14 : 0.12);
    const az = ming && v === 'front' ? 0 : undefined;
    const p = frameSpherePose(v, { center: b.center, radius: b.radius, aspect, margin, ...(az === undefined ? {} : { az }) });
    return { pos: new THREE.Vector3(...p.pos), target: new THREE.Vector3(...p.target), fov: p.fov };
  }
  const p = frameSpherePose(v, { center: sph.center, radius: sph.radius, aspect, margin: 0.24 });
  return { pos: new THREE.Vector3(...p.pos), target: new THREE.Vector3(...p.target), fov: p.fov };
}

/* ---------------- 场景切换 ---------------- */
const realizedScene = () => (stage ? (stage.getState().look || 'miniature') : 'studio');
export const currentScene = () => prefs.scene;
export function setScene(name, { reframe = true, save = true } = {}) {
  name = normalizeScene(name);
  if (!SCENES[name]) name = DEFAULT_SCENE;
  const same = name === realizedScene() && name === prefs.scene;
  prefs.scene = name;
  if (save) savePrefs();
  if (!same) {
    const wantStage = name !== 'studio';
    if (wantStage && !stage) create(app.quality);
    else if (!wantStage && stage) destroy();
    else if (stage) applyLook();
    room.visible = !wantStage;
    for (const l of hostLights) {
      l.visible = !wantStage;
      if (wantStage) l.castShadow = false;
    }
    applyCameraLimit(name);
    applyLight(wantStage ? prefs.time : settings.light); // 展台用展台自己的光线预设（默认午后），工作室用原设置
    applyQuality(app.quality, { rebuild: false }); // 像素比 / 阴影开关按 app 画质设回（展台创建时改写过）
  }
  $$('#scene-seg button').forEach(b => { const a = b.dataset.scene === name; b.classList.toggle('active', a); b.setAttribute('aria-pressed', String(a)); });
  $('#plinth-field')?.classList.toggle('hidden', name !== LEGACY_SCENE);
  paintPlinthButtons();
  if (reframe) setView(view.current, true);
  armMingBouquet();
  applyMingCeladon();
  syncMingFlowerLights();
  invalidate(2);
  return name;
}
export function setPlinth(id) {
  if (!PLINTH_IDS.includes(id)) id = prefs.plinth || 'wood';
  // Plinths are hosted by the procedural stage. Keep the public API useful
  // from photo scenes without changing the selected scene: mount that stage
  // look in-place, then let the next scene change restore its photo look.
  if (photoScene(prefs.scene)) {
    if (!stage) create(app.quality);
    stage.setSceneLook('miniature');
    stage.setTimeOfDay(prefs.time);
  }
  if (!stage) { savePrefs(); paintPlinthButtons(); return prefs.plinth; }
  const got = applyPlinth(id);
  savePrefs(); paintPlinthButtons();
  setView(view.current, true);
  return got;
}
function paintPlinthButtons() { $$('#plinth-seg button').forEach(b => { const a = b.dataset.plinth === prefs.plinth; b.classList.toggle('active', a); b.setAttribute('aria-pressed', String(a)); }); }

/* ---------------- 接到 renderer 的钩子 ---------------- */
sceneHook.active = () => !!stage;
sceneHook.light = name => { if (!stage) return; prefs.time = STAGE_TIMES.includes(name) ? name : prefs.time; savePrefs(); stage.setTimeOfDay(prefs.time); };
sceneHook.quality = q => { if (stage && stageTierFor(q, isMobile) !== tier) { destroy(); create(q); } };
sceneHook.view = stageView;
sceneHook.time = () => prefs.time;
sceneHook.base = () => (stage ? stage.plinthTopY * k : 0);
sceneHook.label = () => (stage ? (SCENES[prefs.scene] || '微缩展台') : '');
beforeRender.push(() => {
  if (!stage) return;
  armMingBouquet();
  applyMingCeladon();
  syncMingFlowerLights();
});
frameHooks.push((t, dt) => {
  if (!stage) return false;
  if (!!settings.wind !== windOn) { windOn = !!settings.wind; stage.setWind(windOn ? 0.18 : 0); }
  armMingBouquet();
  applyMingCeladon();
  syncMingFlowerLights();
  return stage.update(dt, null);
});

/* ---------------- 「场景」面板 ---------------- */
export function initSceneUI() {
  $$('#scene-seg button').forEach(b => {
    b.setAttribute('aria-pressed', String(b.classList.contains('active')));
    b.onclick = () => { if (currentScene() !== b.dataset.scene) setScene(b.dataset.scene); };
  });
  $$('#plinth-seg button').forEach(b => {
    b.setAttribute('aria-pressed', String(b.classList.contains('active')));
    b.onclick = () => { setPlinth(b.dataset.plinth); toast(`底座：${PLINTH_LABELS[prefs.plinth]}`); };
  });
}
export const scenePrefs = () => ({ ...prefs });
export const stageTime = () => prefs.time;
/** 调试 / 测试 */
export const stageInfo = () => (stage ? { ...stage.getState(), scale: k, rootY: rootOf().position.y, shadowReach: keyLight?.shadow.camera.right ?? null } : null);
