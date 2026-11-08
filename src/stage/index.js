// 自由兰 · 微缩展台
// 宿主传入自己的 renderer / scene / camera。本模块只加无缝背景、灯、底座和果冻倾斜。
// 花和器皿由宿主放进 stage.anchor，不要在这里做。

import * as THREE from 'three';
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';
import { loadPost, postModule } from './post-loader.js'; // v3.4：后处理懒加载（见 post.js）
import { createTextureSet } from './textures.js';
import { createCausticPatch } from './jelly.js';
import { buildPlinth, disposePlinth } from './plinths.js';
import { PHOTO_LIGHTS, PHOTO_TIME, MING_ROOM, mingWindowCookie, buildPhotoStage, buildEnvScene, disposePhotoStage } from './photo-stages.js';

export { makeJellyWaterMaterial } from './jelly.js';
export { PLINTH_IDS, PLINTH_LABELS } from './plinths.js';

export const STAGE_ID = 'miniature';
export const STAGE_NAME = '微缩展台';

const TIMES = {
  morning: {
    bg: 0xf1efe8,
    hemiSky: 0xe7eef8, hemiGround: 0xcbbda4, hemi: 0.55,
    key: 0xfff6ea, keyI: 2.15, elev: 66, az: -34,
    fill: 0xe3ebf8, fillI: 0.4,
    rim: 0xfffaf2, rimI: 0.22,
    env: 0.5, exp: 1.0,
    shadow: 0.72,
  },
  afternoon: {
    bg: 0xf7f1e6,
    hemiSky: 0xfff6e8, hemiGround: 0xd7c2a6, hemi: 0.38,
    key: 0xfff4e6, keyI: 1.85, elev: 66, az: -30,
    fill: 0xffd7b0, fillI: 0.7,
    rim: 0xfff8ee, rimI: 0.16,
    env: 0.34, exp: 1.12,
    shadow: 0.95,
  },
  night: {
    bg: 0x241f1a,
    hemiSky: 0x465066, hemiGround: 0x2a1c14, hemi: 0.28,
    key: 0xffc48a, keyI: 1.75, elev: 50, az: 18,
    fill: 0xffe0b4, fillI: 0.16,
    rim: 0x8aa0c8, rimI: 0.14,
    env: 0.2, exp: 1.1,
    shadow: 0.9,
  },
};

const CREAM_GRADE = {
  uniforms: {
    tDiffuse: { value: null },
    uAmount: { value: 0.85 },
    uCorner: { value: 0 },
  },
  vertexShader: /* glsl */`
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse;
    uniform float uAmount;
    uniform float uCorner;
    varying vec2 vUv;
    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      vec2 p = (vUv - 0.5) * vec2(1.04, 1.18);
      float vig = smoothstep(0.22, 0.9, length(p));
      float luma = dot(c.rgb, vec3(0.30, 0.52, 0.18));
      float backdrop = smoothstep(0.72, 0.9, luma);
      vec3 lifted = min(c.rgb + vec3(0.04, 0.038, 0.032), vec3(1.0));
      vec3 color = mix(c.rgb, lifted, backdrop);
      vec3 gain = mix(vec3(1.0), vec3(0.97, 0.95, 0.91), vig);
      float ming = smoothstep(0.24, 0.92, length(p));
      gain *= mix(1.0, 0.46, ming * uCorner);
      gl_FragColor = vec4(color * gain, c.a);
    }
  `,
};

const MAX_TILT = THREE.MathUtils.degToRad(5.5);
const SPRING_K = 62;
const SPRING_C = 4.8;
let rectAreaLtcReady = false;

function studioEnvironment() {
  const env = new THREE.Scene();
  const geo = new THREE.BoxGeometry();
  geo.deleteAttribute('uv');
  const room = new THREE.Mesh(
    geo,
    new THREE.MeshStandardMaterial({ color: 0xf4efe6, roughness: 1, metalness: 0, side: THREE.BackSide }),
  );
  room.scale.set(28, 18, 28);
  room.position.y = 7;
  env.add(room);
  const panel = (color, x, y, z, sx, sy, sz) => {
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color }));
    m.position.set(x, y, z);
    m.scale.set(sx, sy, sz);
    env.add(m);
  };
  panel(0xfff8ee, 0, 15.2, 0, 12, 0.4, 12);
  panel(0xffd8a8, -12, 7, 1, 0.35, 7, 8);
  panel(0xe6eef6, 2, 6, 12.5, 9, 5, 0.3);
  panel(0xf7f1e6, 0, 2, -12, 10, 3, 0.3);
  return env;
}

function placeDirectional(light, elevDeg, azDeg, dist, target) {
  const elev = THREE.MathUtils.degToRad(elevDeg);
  const az = THREE.MathUtils.degToRad(azDeg);
  const hy = Math.sin(elev) * dist;
  const h = Math.cos(elev) * dist;
  light.position.set(Math.sin(az) * h, hy, Math.cos(az) * h);
  light.target.position.copy(target);
}

/** v3.4：各档默认能力。桌面高档 = v3.3 原样；caps 可由宿主覆盖（手机高档关 GTAO / 景深、阴影 1024、像素比上限）。 */
export function defaultStageCaps(q) {
  return q === 'low'
    ? { post: false, gtao: false, dof: false, smaa: false, grade: false, shadowMap: 1024, dprCap: 1 }
    : { post: true, gtao: true, dof: true, smaa: true, grade: true, shadowMap: 2048, dprCap: 2 };
}

/**
 * @param {{ renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, quality?: 'high'|'low', caps?: object, onChange?: () => void }} opts
 * onChange：后处理 chunk 异步加载完成、管线接上时回调（宿主按需渲染要重画一帧）
 */
export function createStage({ renderer, scene, camera, quality = 'high', caps: capsIn = null, onChange = null } = {}) {
  if (!renderer || !scene || !camera) throw new Error('createStage 需要 renderer、scene、camera');
  const q = quality === 'low' ? 'low' : 'high';
  const caps = { ...defaultStageCaps(q), ...(capsIn || {}) };
  const reducedQuery = typeof window !== 'undefined' && window.matchMedia
    ? window.matchMedia('(prefers-reduced-motion: reduce)')
    : null;
  let reduced = !!reducedQuery?.matches;
  const onReduce = () => { reduced = !!reducedQuery.matches; };
  reducedQuery?.addEventListener?.('change', onReduce);

  const prev = {
    pixelRatio: renderer.getPixelRatio(),
    toneMapping: renderer.toneMapping,
    exposure: renderer.toneMappingExposure,
    shadow: renderer.shadowMap.enabled,
    shadowType: renderer.shadowMap.type,
    outputColorSpace: renderer.outputColorSpace,
    environment: scene.environment,
    environmentIntensity: scene.environmentIntensity,
    background: scene.background ? scene.background.clone() : null,
    render: renderer.render,
  };

  const dprCap = caps.dprCap;
  const dpr = Math.min(window.devicePixelRatio || 1, dprCap);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = TIMES.afternoon.exp;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.setPixelRatio(dpr);
  const viewSize = new THREE.Vector2();
  renderer.getSize(viewSize);
  if (viewSize.x > 0 && viewSize.y > 0) renderer.setSize(viewSize.x, viewSize.y, false);

  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy() || 1);
  const textures = createTextureSet(maxAniso, q);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = studioEnvironment();
  const envRT = pmrem.fromScene(envScene, 0.04); // v3.2 宿主修复：留住 RT，dispose 时整个释放（只 dispose .texture 不会释放 RT 纹理）
  const envTex = envRT.texture;
  envScene.traverse((o) => {
    o.geometry?.dispose();
    o.material?.dispose?.();
  });
  pmrem.dispose();
  scene.environment = envTex;
  scene.environmentIntensity = TIMES.afternoon.env;
  scene.background = new THREE.Color(TIMES.afternoon.bg);

  const root = new THREE.Group();
  root.name = 'freeland-miniature-stage';

  const hemi = new THREE.HemisphereLight(TIMES.afternoon.hemiSky, TIMES.afternoon.hemiGround, TIMES.afternoon.hemi);
  const key = new THREE.DirectionalLight(TIMES.afternoon.key, TIMES.afternoon.keyI);
  key.castShadow = true;
  key.shadow.mapSize.set(caps.shadowMap, caps.shadowMap);
  key.shadow.bias = -0.00018;
  key.shadow.normalBias = 0.025;
  key.shadow.radius = q === 'low' ? 0.45 : 0.28;
  key.shadow.blurSamples = q === 'low' ? 4 : 4;
  key.shadow.intensity = TIMES.afternoon.shadow;
  const shadowCam = key.shadow.camera;
  shadowCam.near = 12;
  shadowCam.far = 220;
  shadowCam.left = -28;
  shadowCam.right = 28;
  shadowCam.top = 28;
  shadowCam.bottom = -28;
  const keyTarget = new THREE.Vector3(0, 14, 0);
  const fill = new THREE.DirectionalLight(TIMES.afternoon.fill, TIMES.afternoon.fillI);
  const rim = new THREE.SpotLight(TIMES.afternoon.rim, TIMES.afternoon.rimI, 0, Math.PI / 3, 0.5, 0);
  rim.name = 'ming-rim-spot';
  rim.castShadow = false;
  root.add(hemi, key, key.target, fill);
  scene.add(rim, rim.target);

  // 中式几架专用：不照亮物体（强度 0），只给地面那张阴影贴图。瓶和花不写入这张图。
  const floorKey = new THREE.DirectionalLight(0xfff6ee, 0);
  floorKey.name = 'ming-floor-key';
  floorKey.castShadow = false;
  floorKey.visible = false;
  floorKey.shadow.mapSize.copy(key.shadow.mapSize);
  floorKey.shadow.bias = key.shadow.bias;
  floorKey.shadow.normalBias = key.shadow.normalBias;
  floorKey.shadow.radius = 14;
  floorKey.shadow.intensity = 1;
  floorKey.shadow.camera.near = 10;
  floorKey.shadow.camera.far = 480;
  root.add(floorKey, floorKey.target);

  // 只打在花上的窄角聚光（书房主光）。开启投影，在墙面投出一道清晰的花影。
  const flowerSpot = new THREE.SpotLight(0xfff6ee, 0, 0, 0.28, 0.5, 0);
  flowerSpot.name = 'ming-flower-spot';
  flowerSpot.castShadow = true;
  const flowerShadowMap = Math.max(2048, caps.shadowMap);
  flowerSpot.shadow.mapSize.set(flowerShadowMap, flowerShadowMap);
  flowerSpot.shadow.bias = -0.008;
  flowerSpot.shadow.normalBias = 0.35;
  flowerSpot.shadow.radius = 1.8;
  flowerSpot.shadow.camera.near = 25;
  flowerSpot.shadow.camera.far = 240;
  flowerSpot.shadow.focus = 1;
  const flowerSpotTarget = new THREE.Object3D();
  flowerSpotTarget.name = 'ming-flower-spot-target';
  flowerSpot.target = flowerSpotTarget;
  scene.add(flowerSpot, flowerSpotTarget);
  const brass = new THREE.MeshStandardMaterial({ color: 0xb08a4b, metalness: 0.82, roughness: 0.24 });
  const track = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 1.8, 16, 16), brass);
  track.name = 'ming-brass-track-spot-fixture';
  track.position.set(12, 158, 90);
  track.rotation.z = Math.PI / 2;
  track.castShadow = false;
  track.visible = false;
  root.add(track);

  // 左侧格子窗是主光。面光约 5500K；另一盏聚光只负责把窗格软软地投在墙上。
  // LTC 贴图只需初始化一次，重复创建会让 renderer 的纹理计数持续增长。
  if (!rectAreaLtcReady) {
    RectAreaLightUniformsLib.init();
    rectAreaLtcReady = true;
  }
  const windowLight = new THREE.RectAreaLight(0xfff0e4, 0, MING_ROOM.windowW, MING_ROOM.windowH);
  windowLight.name = 'ming-window-light';
  root.add(windowLight);
  // 同一张淡窗格，斜着投到后墙和地面。格要大、边要虚，别收成花旁边的一块贴纸。
  const latticeMap = mingWindowCookie();
  const latticeFloorMap = mingWindowCookie({ cols: 10, rows: 8, barX: 22, barY: 26 });
  const latticeSpot = new THREE.SpotLight(0xffe4c2, 0, 980, 0.48, 0.55, 2);
  latticeSpot.name = 'ming-lattice-spot';
  latticeSpot.castShadow = false;
  latticeSpot.map = latticeMap;
  const latticeTarget = new THREE.Object3D();
  latticeTarget.name = 'ming-lattice-target';
  latticeSpot.target = latticeTarget;
  root.add(latticeSpot, latticeTarget);
  const latticeFloor = new THREE.SpotLight(0xffe4c2, 0, 860, 0.55, 0.5, 2);
  latticeFloor.name = 'ming-lattice-floor';
  latticeFloor.castShadow = false;
  latticeFloor.map = latticeFloorMap;
  const latticeFloorTarget = new THREE.Object3D();
  latticeFloorTarget.name = 'ming-lattice-floor-target';
  latticeFloor.target = latticeFloorTarget;
  root.add(latticeFloor, latticeFloorTarget);

  const mingFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(260, 260),
    new THREE.ShadowMaterial({ opacity: 0.5, color: 0x140e0a }),
  );
  mingFloor.rotation.x = -Math.PI / 2;
  mingFloor.position.y = -0.08;
  mingFloor.receiveShadow = true;
  mingFloor.castShadow = false;
  mingFloor.material.depthWrite = false;
  mingFloor.material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      'gl_FragColor = vec4( color, opacity * ( 1.0 - getShadowMask() ) );',
      // 场景图里第一盏投影方向光是主光（含瓶花），第二盏才是地面光（只有几架）。
      `float mingFloorShadow = 1.0;
#if NUM_DIR_LIGHT_SHADOWS > 1
	DirectionalLightShadow mingFloorDir = directionalLightShadows[ 1 ];
	mingFloorShadow = getShadow( directionalShadowMap[ 1 ], mingFloorDir.shadowMapSize, mingFloorDir.shadowIntensity, mingFloorDir.shadowBias, mingFloorDir.shadowRadius, vDirectionalShadowCoord[ 1 ] );
#endif
	gl_FragColor = vec4( color, opacity * ( 1.0 - mingFloorShadow ) );`,
    );
  };
  mingFloor.material.customProgramCacheKey = () => 'ming-floor-shadow-v1';
  mingFloor.renderOrder = 1;
  mingFloor.visible = false;
  mingFloor.name = 'ming-floor-shadow';
  root.add(mingFloor);

  const shadowFade = { uInner: { value: 18 }, uOuter: { value: 30 } };
  const shadowCatcher = new THREE.Mesh(
    new THREE.PlaneGeometry(120, 120),
    new THREE.ShadowMaterial({ opacity: 0.22, color: 0x4a3424 }),
  );
  shadowCatcher.rotation.x = -Math.PI / 2;
  shadowCatcher.position.y = 0;
  shadowCatcher.receiveShadow = true;
  shadowCatcher.name = 'stage-shadow';
  shadowCatcher.material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shadowFade);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vFlWorld;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n  vFlWorld = (modelMatrix * vec4(transformed, 1.0)).xyz; // v3.2 宿主修复：关阴影时 worldPosition 未定义（着色器编译失败）');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vFlWorld;\nuniform float uInner;\nuniform float uOuter;')
      .replace(
        'gl_FragColor = vec4( color, opacity * ( 1.0 - getShadowMask() ) );',
        'float flFade = 1.0 - smoothstep(uInner, uOuter, length(vFlWorld.xz));\n\tgl_FragColor = vec4( color, opacity * ( 1.0 - getShadowMask() ) * flFade );',
      );
  };
  shadowCatcher.material.customProgramCacheKey = () => 'fl-shadow-catcher-v2';
  root.add(shadowCatcher);

  const blobCanvas = document.createElement('canvas');
  blobCanvas.width = blobCanvas.height = 256;
  const bg = blobCanvas.getContext('2d');
  const grd = bg.createRadialGradient(128, 128, 18, 128, 128, 124);
  grd.addColorStop(0, 'rgba(58,38,22,0.78)');
  grd.addColorStop(0.22, 'rgba(58,38,22,0.34)');
  grd.addColorStop(0.55, 'rgba(58,38,22,0.08)');
  grd.addColorStop(1, 'rgba(58,38,22,0)');
  bg.fillStyle = grd;
  bg.fillRect(0, 0, 256, 256);
  const blobMap = new THREE.CanvasTexture(blobCanvas);
  blobMap.colorSpace = THREE.SRGBColorSpace;
  const contact = new THREE.Mesh(
    new THREE.CircleGeometry(0.5, 48),
    new THREE.MeshBasicMaterial({ map: blobMap, transparent: true, depthWrite: false, toneMapped: false }),
  );
  contact.rotation.x = -Math.PI / 2;
  contact.position.y = 0.012;
  contact.renderOrder = 1;
  contact.name = 'stage-contact';
  root.add(contact);

  const exhibit = new THREE.Group();
  exhibit.name = 'freeland-exhibit';
  const anchor = new THREE.Group();
  anchor.name = 'freeland-vessel-anchor';
  exhibit.add(anchor);
  root.add(exhibit);
  scene.add(root);

  const caustics = createCausticPatch();
  exhibit.add(caustics.mesh);

  let plinth = null;
  let plinthId = 'wood';
  let look = 'miniature';
  let photo = null;
  let photoEnvRT = null;
  let topY = 0;
  let halfW = 16;
  let halfD = 12;
  let timeName = 'afternoon';
  let lightAngle = 0;
  let wind = 0.18;
  let dofAmount = q === 'low' || !caps.dof ? 0 : 0.12;
  let tiltEnabled = true;
  let angX = 0, angZ = 0, velX = 0, velZ = 0;
  let elapsed = 0;
  let liftY = 0;
  let liftV = 0;

  function applyFootprint() {
    contact.scale.set(halfW * 2 * 1.12, halfD * 2 * 1.12, 1);
    caustics.mesh.position.y = topY + 0.06;
    anchor.position.set(0, topY, 0);
    const reach = Math.hypot(halfW, halfD) + 16;
    shadowCam.left = -reach;
    shadowCam.right = reach;
    shadowCam.top = reach;
    shadowCam.bottom = -reach;
    shadowCam.near = 10;
    shadowCam.far = 240;
    shadowCam.updateProjectionMatrix();
    const pad = Math.hypot(halfW, halfD);
    shadowFade.uInner.value = pad - 0.6;
    shadowFade.uOuter.value = pad + 1.15;
  }

  function bakePhotoEnv(id) {
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envScene = buildEnvScene(id);
    const rt = pmrem.fromScene(envScene, 0.04);
    envScene.traverse((o) => {
      o.geometry?.dispose();
      o.material?.dispose?.();
    });
    pmrem.dispose();
    return rt;
  }
  function usePhotoEnv(id) {
    const next = bakePhotoEnv(id);
    const old = photoEnvRT;
    photoEnvRT = next;
    scene.environment = next.texture;
    old?.dispose();
  }
  function clearPhoto() {
    if (photo) {
      disposePhotoStage(photo);
      photo = null;
    }
    if (photoEnvRT) {
      if (scene.environment === photoEnvRT.texture) scene.environment = envTex;
      photoEnvRT.dispose();
      photoEnvRT = null;
    }
    shadowCatcher.visible = true;
    contact.visible = true;
  }
  let lastFlowerBox = null;
  function syncFlowerLights(flowerBox) {
    if (flowerBox && !flowerBox.isEmpty()) {
      lastFlowerBox = flowerBox.clone();
    }
    if (look !== 'chinese_ming_table') return;
    const L = PHOTO_LIGHTS.chinese_ming_table;
    const mul = PHOTO_TIME[timeName] || PHOTO_TIME.afternoon;
    const b = (flowerBox && !flowerBox.isEmpty()) ? flowerBox : lastFlowerBox;
    const tx = b ? (b.min.x + b.max.x) * 0.5 : 0;
    const ty = b ? b.max.y : 40;
    const tz = b ? (b.min.z + b.max.z) * 0.5 : 0;

    flowerSpotTarget.position.set(tx, ty, tz);
    flowerSpotTarget.updateMatrixWorld(true);
    rim.target.position.set(tx, ty, tz);
    rim.target.updateMatrixWorld(true);

    // 主光：从花的前方偏左约 30°（方位角）、斜向下约 35°（俯角）照向花头
    const keyAzRad = THREE.MathUtils.degToRad(L.keyAimAz ?? -30);
    const keyElevRad = THREE.MathUtils.degToRad(L.keyAimElev ?? 35);
    const keyDist = 120;
    const keyHoriz = Math.cos(keyElevRad) * keyDist;
    flowerSpot.position.set(
      tx + Math.sin(keyAzRad) * keyHoriz,
      ty + Math.sin(keyElevRad) * keyDist,
      tz + Math.cos(keyAzRad) * keyHoriz,
    );
    flowerSpot.updateMatrixWorld(true);
    flowerSpot.color.set(L.keySpotColor ?? 0xfff2e0);
    flowerSpot.intensity = (L.keySpotI ?? 5.5) * mul.key;
    flowerSpot.decay = 0;
    flowerSpot.distance = 0;
    flowerSpot.penumbra = 0.55;
    flowerSpot.castShadow = true;

    const spanY = b ? Math.max(18, b.max.y - b.min.y) : 45;
    const spanX = b ? Math.max(14, b.max.x - b.min.x) : 28;
    const spanR = Math.hypot(spanX * 0.65, spanY * 0.95) + 14;
    flowerSpot.angle = Math.max(L.keySpotAngle ?? 0.28, Math.min(0.42, Math.atan2(spanR, keyDist)));

    // 真后墙世界 z：根节点把几架平移回原点后，墙在 stand 背后 standGap + halfD 处
    const stageRoot = exhibit.parent;
    const rootK = stageRoot?.scale?.x || 1;
    const wallZ = (stageRoot?.position?.z || 0) + MING_ROOM.backZ * rootK;

    const sc = flowerSpot.shadow.camera;
    sc.near = Math.max(25, Math.floor(keyDist - Math.max(spanX, spanY) * 0.7 - 12));
    const wallDist = Math.max(8, tz - wallZ);
    sc.far = Math.ceil(keyDist + Math.max(75, wallDist * 2.2 + 40));
    flowerSpot.shadow.focus = 1;
    sc.updateProjectionMatrix();
    flowerSpot.shadow.needsUpdate = true;

    // 轮廓光：花的侧后上方，位于真后墙和花之间，往前打向花头；强度约为主光的 36%
    const minFlowerZ = b ? Math.min(tz, b.min.z) : tz;
    const rimZ = Math.max(wallZ + 2.5, Math.min(tz - 9, minFlowerZ - 3, wallZ + Math.max(6, wallDist * 0.4)));
    const rimX = tx + 8;
    const rimY = ty + 7;
    rim.position.set(rimX, rimY, rimZ);
    rim.updateMatrixWorld(true);
    rim.color.set(L.rim);
    rim.intensity = flowerSpot.intensity * (L.rimRatio ?? 0.36);
    rim.angle = L.rimAngle ?? 0.35;
    rim.penumbra = L.rimPenumbra ?? 0.5;
    rim.distance = 65;
    rim.decay = 0;
    rim.castShadow = false;
  }

  function applyPhotoLight(id) {
    const L = PHOTO_LIGHTS[id] || PHOTO_LIGHTS.wood_plinth;
    const mul = PHOTO_TIME[timeName] || PHOTO_TIME.afternoon;
    scene.background.set(L.bg);
    if (mul.bg !== 1) scene.background.multiplyScalar(mul.bg);
    hemi.color.set(L.hemiSky);
    hemi.groundColor.set(L.hemiGround);
    hemi.intensity = L.hemi * (0.65 + 0.35 * mul.fill);
    key.color.set(L.key);
    key.intensity = L.keyI * mul.key;
    fill.color.set(L.fill);
    fill.intensity = L.fillI * mul.fill;
    rim.color.set(L.rim);
    rim.intensity = L.rimI * mul.key;
    scene.environmentIntensity = L.env;
    renderer.toneMappingExposure = L.exp * mul.exp;
    key.shadow.intensity = L.shadow;
    key.shadow.radius = q === 'low' ? Math.max(L.shadowRadius, 3) : L.shadowRadius;
    const az = L.az + lightAngle;
    if (id === 'xinzhongshi') {
      // 新中式：一盏大柔光箱（RectAreaLight）+ 环境图里的柔光箱/灯条负责照明与高光；
      // 方向光只留很弱的方向感、不投影，阴影交给台面上的接触阴影。关闭明式书房的窗格灯、地面灯与花影灯。
      key.castShadow = false;
      renderer.toneMapping = THREE.NeutralToneMapping;
      const sb = photo?.stand?.softbox;
      if (sb) { sb.color.set(L.softbox ?? 0xfff6ec); sb.intensity = (L.softboxI ?? 6) * mul.key; }
      photo?.stand?.contact?.setQuality?.(q);
      windowLight.intensity = 0;
      latticeSpot.intensity = 0;
      latticeFloor.intensity = 0;
      flowerSpot.intensity = 0;
      flowerSpot.castShadow = false;
      rim.intensity = 0;
      keyTarget.set(0, 58, 0);
      placeDirectional(key, L.elev, L.az + lightAngle, 190, keyTarget);
      placeDirectional(fill, L.fillElev, L.fillAz, 210, keyTarget);
      fill.castShadow = false;
      rim.castShadow = false;
    } else if (id === 'chinese_ming_table') {
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      // 明亮书房：hemi/窗光/柔和方向光托起室内；仅 flowerSpot 投花影到真墙
      key.castShadow = false;
      key.intensity = L.keyI * mul.key;
      hemi.intensity = L.hemi * (0.65 + 0.35 * mul.fill);
      fill.intensity = L.fillI * mul.fill;
      const winX = -MING_ROOM.halfW + 22;
      key.position.set(winX - 30, MING_ROOM.windowY + 20, MING_ROOM.windowZ - 8);
      keyTarget.set(6, 108, 0);
      fill.position.set(210, 150, 140);
      fill.target.position.set(-20, 40, 0);
      windowLight.color.set(L.windowColor ?? 0xffe8c8);
      windowLight.intensity = (L.windowI ?? 1.5) * mul.fill;
      windowLight.width = MING_ROOM.windowW;
      windowLight.height = MING_ROOM.windowH;
      windowLight.position.set(winX, MING_ROOM.windowY, MING_ROOM.windowZ);
      // lookAt 用世界坐标。根节点平移之后，目标要跟着地面一起降。
      const lift = root.position.y;
      windowLight.lookAt(30, 46 + lift, -170);
      // 左窗洗墙洗地：抬亮，墙地跟亮，花影仍由 flowerSpot 投下
      latticeSpot.intensity = 32000;
      latticeSpot.angle = 0.5;
      latticeSpot.penumbra = 0.75;
      latticeSpot.distance = 980;
      latticeSpot.position.set(winX + 36, MING_ROOM.windowY - 18, MING_ROOM.windowZ + 16);
      latticeTarget.position.set(-262, 150, MING_ROOM.backZ + 4);
      latticeFloor.intensity = 180000;
      latticeFloor.angle = 0.55;
      latticeFloor.penumbra = 0.18;
      latticeFloor.distance = 860;
      latticeFloor.position.set(winX + 48, MING_ROOM.windowY - 36, MING_ROOM.windowZ + 48);
      latticeFloorTarget.position.set(-150, 2, 30);
      // 初始默认配置（随后由 syncFlowerLights 按实际插花 Box3 顶部中心动态更新）
      // 花在世界原点（几架经 fit 抵消后中心在原点），不再对准已删除的 hero 墙
      flowerSpot.color.set(L.keySpotColor ?? 0xffc896);
      flowerSpot.intensity = (L.keySpotI ?? 2.2) * mul.key;
      flowerSpot.angle = L.keySpotAngle ?? 0.24;
      flowerSpot.penumbra = 0.5;
      const flowerX = 0, flowerY = 138, flowerZ = 0;
      flowerSpotTarget.position.set(flowerX, flowerY, flowerZ);
      const keyElevDeg = L.keySpotElev ?? 45;
      const keyElevRad = THREE.MathUtils.degToRad(keyElevDeg);
      const keyDistH = 80;
      const keySide = 10;
      const keyDz = Math.sqrt(Math.max(0, keyDistH * keyDistH - keySide * keySide));
      const keyDy = keyDistH * Math.tan(keyElevRad);
      flowerSpot.position.set(flowerX + keySide, flowerY + keyDy, flowerZ + keyDz);
      track.position.set(flowerSpot.position.x, flowerSpot.position.y + 10, flowerSpot.position.z);
      track.lookAt(flowerSpotTarget.position);
      const rimElevRad = THREE.MathUtils.degToRad(L.rimElev);
      const rimAzRad = THREE.MathUtils.degToRad(L.rimAz + lightAngle * 0.25);
      const rimDist = 160;
      const rimH = Math.cos(rimElevRad) * rimDist;
      rim.position.set(
        flowerX + Math.sin(rimAzRad) * rimH,
        flowerY + Math.sin(rimElevRad) * rimDist,
        flowerZ + Math.cos(rimAzRad) * rimH,
      );
      rim.target.position.set(flowerX, flowerY, flowerZ);
      syncFlowerLights();
    } else {
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      key.castShadow = true;
      windowLight.intensity = 0;
      latticeSpot.intensity = 0;
      latticeFloor.intensity = 0;
      flowerSpot.intensity = 0;
      flowerSpot.castShadow = false;
      rim.angle = Math.PI / 2;
      rim.penumbra = 0;
      rim.distance = 0;
      keyTarget.set(0, topY + 18, 0);
      placeDirectional(key, L.elev, az, 190, keyTarget);
      placeDirectional(fill, L.fillElev, L.fillAz + lightAngle * 0.25, 210, keyTarget);
      placeDirectional(rim, L.rimElev, L.rimAz + lightAngle * 0.25, 180, keyTarget);
      rim.updateMatrixWorld(true);
      rim.target.updateMatrixWorld(true);
    }
    key.target.position.copy(keyTarget);
    shadowCam.updateProjectionMatrix();
    syncMingFloor(id);
  }
  function syncMingFloor(id) {
    const ming = id === 'chinese_ming_table';
    floorKey.visible = false;
    floorKey.castShadow = false;
    floorKey.intensity = 0;
    mingFloor.visible = false;
    if (photo?.cyc?.isMesh) photo.cyc.receiveShadow = true;
    else if (photo?.cyc) {
      photo.cyc.traverse((o) => {
        if (o.isMesh && (o.name === 'ming-wall' || o.name === 'ming-wall-side')) {
          o.receiveShadow = true;
        }
      });
    }
    if (!ming) return;
  }
  /**
   * miniature：四种底座 + 原展台光线。
   * wood_plinth / chinese_ming_table：木展台或中式几架 + 无缝背景 + 该场景的灯。
   */
  function setSceneLook(id) {
    const next = PHOTO_LIGHTS[id] ? id : 'miniature';
    if (next === 'miniature') {
      const hadPhoto = !!photo || look !== 'miniature';
      clearPhoto();
      look = 'miniature';
      syncMingFloor('miniature');
      if (!plinth) setPlinth(plinthId || 'wood');
      if (hadPhoto) applyTime(timeName);
      return look;
    }
    if (plinth) {
      exhibit.remove(plinth.group);
      disposePlinth(plinth);
      plinth = null;
    }
    clearPhoto();
    look = next;
    photo = buildPhotoStage(next, q);
    exhibit.add(photo.stand.group);
    root.add(photo.cyc);
    topY = photo.topY;
    halfW = photo.halfW;
    halfD = photo.halfD;
    shadowCatcher.visible = false;
    contact.visible = false;
    usePhotoEnv(next);
    applyPhotoLight(next);
    applyFootprint();
    return look;
  }

  function setPlinth(id) {
    if (look !== 'miniature') {
      if (typeof id === 'string' && id) plinthId = id;
      return plinthId;
    }
    if (plinth) {
      exhibit.remove(plinth.group);
      disposePlinth(plinth);
    }
    plinth = buildPlinth(id, textures, q);
    plinthId = plinth.id;
    topY = plinth.topY;
    halfW = plinth.halfW;
    halfD = plinth.halfD;
    exhibit.add(plinth.group);
    applyFootprint();
    return plinthId;
  }

  function applyTime(name) {
    const L = TIMES[name] || TIMES.afternoon;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    timeName = TIMES[name] ? name : 'afternoon';
    scene.background.set(L.bg);
    hemi.color.set(L.hemiSky);
    hemi.groundColor.set(L.hemiGround);
    hemi.intensity = L.hemi;
    key.color.set(L.key);
    key.intensity = L.keyI;
    key.castShadow = true;
    flowerSpot.intensity = 0;
    flowerSpot.castShadow = false;
    fill.color.set(L.fill);
    fill.intensity = L.fillI;
    rim.color.set(L.rim);
    rim.intensity = L.rimI;
    rim.angle = Math.PI / 2;
    rim.penumbra = 0;
    rim.distance = 0;
    scene.environmentIntensity = L.env;
    renderer.toneMappingExposure = L.exp;
    key.shadow.intensity = L.shadow;
    key.shadow.radius = q === 'low' ? 0.45 : 0.28;
    keyTarget.set(0, 14, 0);
    const az = L.az + lightAngle;
    placeDirectional(key, L.elev, az, 150, keyTarget);
    placeDirectional(fill, 18, az + 156, 170, keyTarget);
    placeDirectional(rim, 24, az + 200, 160, keyTarget);
    rim.updateMatrixWorld(true);
    rim.target.updateMatrixWorld(true);
    shadowCam.updateProjectionMatrix();
    caustics.setTint(timeName === 'night' ? 0xffe0b0 : 0xfff6e4);
  }

  function setTimeOfDay(name) {
    if (TIMES[name]) timeName = name;
    if (look === 'miniature') applyTime(timeName);
    else applyPhotoLight(look);
  }
  function setLightAngle(deg) {
    lightAngle = THREE.MathUtils.clamp(Number(deg) || 0, -80, 80);
    applyTime(timeName);
  }
  function setWind(amount) {
    wind = THREE.MathUtils.clamp(Number(amount) || 0, 0, 1);
  }
  function setDepthOfField(value) {
    if (value === true) dofAmount = 0.18;
    else if (value === false) dofAmount = 0;
    else dofAmount = THREE.MathUtils.clamp(Number(value) || 0, 0, 1);
    if (!caps.dof) dofAmount = 0;
    if (bokeh) bokeh.enabled = q !== 'low' && dofAmount > 0.01;
  }
  function setTilt(enabled) { tiltEnabled = !!enabled; }

  setPlinth('wood');
  applyTime('afternoon');

  let composer = null;
  let bokeh = null;
  let gtao = null;
  let gradePass = null;
  let smaa = null;
  let passes = [];
  let disposed = false;
  let lastW = 0, lastH = 0, lastPr = 0;
  const usePost = q !== 'low' && caps.post;
  let postState = usePost ? 'pending' : 'off';
  const originalRender = renderer.render.bind(renderer);
  let insideRender = false;
  // 新中式接触阴影：主画面渲染前先更新台面阴影贴图（用未被后处理接管的原始 render）
  let contactBusy = false;
  function contactPass(s, c) {
    const cs = photo?.stand?.contact;
    if (contactBusy || !cs || look !== 'xinzhongshi' || s !== scene || c !== camera) return;
    contactBusy = true;
    try {
      const hide = [photo.cyc, caustics.mesh, ...photo.stand.group.children.filter(o => o !== cs.group)];
      cs.update(renderer, scene, hide, originalRender);
    } finally { contactBusy = false; }
  }
  renderer.render = function withContact(s, c) {
    if (scene.userData.directRender) return originalRender(s, c);
    contactPass(s, c);
    return originalRender(s, c);
  };
  function attachPost(mod) {
    if (disposed || composer) return;
    const size = renderer.getSize(new THREE.Vector2());
    ({ composer, gtao, bokeh, smaa, gradePass, passes } = mod.buildComposer({
      renderer, scene, camera, width: size.x || viewSize.x, height: size.y || viewSize.y,
      grade: CREAM_GRADE, dofOn: dofAmount > 0.01, caps,
    }));
    lastW = lastH = lastPr = 0;
    renderer.render = function patched(s, c) {
      if (scene.userData.directRender) return originalRender(s, c);
      if (!insideRender && s === scene && c === camera) {
        contactPass(s, c);
        insideRender = true;
        try { composer.render(); }
        finally { insideRender = false; }
        return;
      }
      return originalRender(s, c);
    };
    postState = 'on';
  }
  if (usePost) {
    // 已下载过就同步接上（与 v3.3 相同）；首次加载时先直接渲染，chunk 到了再接上后处理
    const m = postModule();
    if (m) attachPost(m);
    else loadPost().then((mm) => { if (!disposed) { attachPost(mm); onChange?.(); } }).catch((e) => { postState = 'failed'; console.warn('后处理加载失败，展台按无后处理渲染', e); });
  }

  const focusTarget = new THREE.Vector3();
  function syncComposerSize() {
    if (!composer) return;
    renderer.getSize(viewSize);
    const pr = renderer.getPixelRatio();
    if (viewSize.x === lastW && viewSize.y === lastH && pr === lastPr) return;
    lastW = viewSize.x; lastH = viewSize.y; lastPr = pr;
    composer.setPixelRatio(pr);
    composer.setSize(viewSize.x, viewSize.y);
  }

  const _qPitch = new THREE.Quaternion();
  const _qRoll = new THREE.Quaternion();
  const _right = new THREE.Vector3();
  const _view = new THREE.Vector3();
  const _corner = new THREE.Vector3();
  const corners = [[1, 1], [1, -1], [-1, 1], [-1, -1]];

  function stepSpring(current, vel, target, dt, wobble) {
    if (!wobble) {
      const next = THREE.MathUtils.damp(current, target, 18, dt);
      return [next, (next - current) / Math.max(dt, 1e-4)];
    }
    const a = (target - current) * SPRING_K - vel * SPRING_C;
    const nv = vel + a * dt;
    return [current + nv * dt, nv];
  }

  function update(dt, pointer) {
    if (gtao) gtao.blendIntensity = look === 'chinese_ming_table' ? 0.16 : 0.55;
    if (gradePass?.uniforms?.uCorner) gradePass.uniforms.uCorner.value = look === 'chinese_ming_table' ? 0.42 : 0;
    const step = Math.min(0.05, Math.max(0, Number(dt) || 0));
    elapsed += reduced ? 0 : step;
    const wobble = tiltEnabled && !reduced;
    let tx = 0, tz = 0;
    if (wobble && pointer && Number.isFinite(pointer.x) && Number.isFinite(pointer.y)) {
      const px = THREE.MathUtils.clamp(pointer.x, -1.2, 1.2);
      const py = THREE.MathUtils.clamp(pointer.y, -1.2, 1.2);
      tz = -px * MAX_TILT;
      tx = py * MAX_TILT * 0.72;
    }
    [angX, velX] = stepSpring(angX, velX, tx, step, wobble);
    [angZ, velZ] = stepSpring(angZ, velZ, tz, step, wobble);

    camera.updateMatrixWorld();
    _right.setFromMatrixColumn(camera.matrixWorld, 0);
    _right.y = 0;
    if (_right.lengthSq() < 1e-6) _right.set(1, 0, 0);
    _right.normalize();
    _view.setFromMatrixColumn(camera.matrixWorld, 2).negate();
    _view.y = 0;
    if (_view.lengthSq() < 1e-6) _view.set(0, 0, 1);
    _view.normalize();
    _qPitch.setFromAxisAngle(_right, angX);
    _qRoll.setFromAxisAngle(_view, angZ);
    exhibit.quaternion.copy(_qPitch).multiply(_qRoll);

    let minY = 0;
    for (const [sx, sz] of corners) {
      _corner.set(sx * halfW, 0, sz * halfD).applyQuaternion(exhibit.quaternion);
      if (_corner.y < minY) minY = _corner.y;
    }
    const nextLift = -minY + 0.02;
    liftV = step > 0 ? (nextLift - liftY) / step : 0;
    liftY = nextLift;
    exhibit.position.y = liftY;

    const jelly = anchorHasJelly();
    const causticI = jelly ? (q === 'low' ? 0.38 : 0.82) : 0;
    caustics.setIntensity(reduced ? causticI * 0.65 : causticI);
    caustics.setTime(reduced ? 0.4 : elapsed);

    if (bokeh && bokeh.enabled) {
      if (look === 'chinese_ming_table') {
        // 焦点在花上（世界坐标）。前景书案只轻轻虚一点，砖缝和案上物件还要认得出来。
        focusTarget.set(8, 52, 8);
        // 焦点在花上。孔径停在很轻的一档：只有最前景书案边缘会软一点。
        // 再加大，圈椅、窗格和立轴会一起糊掉，山水变成空白。
        bokeh.uniforms.aperture.value = 0.000008 + dofAmount * 0.000045;
        bokeh.uniforms.maxblur.value = 0.003 + dofAmount * 0.01;
      } else {
        focusTarget.set(0, topY + 1.2, 0);
        bokeh.uniforms.aperture.value = 0.000012 + dofAmount * 0.000045;
        bokeh.uniforms.maxblur.value = 0.00035 + dofAmount * 0.0011;
      }
      const dist = camera.position.distanceTo(focusTarget);
      bokeh.uniforms.focus.value = dist;
      bokeh.uniforms.aspect.value = camera.aspect || 1;
    }
    syncComposerSize();

    const moving = Math.hypot(velX, velZ) > 0.012
      || Math.abs(angX - tx) > 0.0015
      || Math.abs(angZ - tz) > 0.0015
      || (wind > 0.02 && !reduced)
      || (jelly && !reduced);
    return moving;
  }

  function anchorHasJelly() {
    let yes = false;
    anchor.traverse((o) => {
      if (yes || !o.material) return;
      for (const m of [].concat(o.material)) {
        if (m?.userData?.isJelly) yes = true;
      }
    });
    return yes;
  }

  function getSwayImpulse() {
    const t = elapsed;
    const w = reduced ? 0 : wind;
    return {
      x: velX,
      z: velZ,
      tiltX: angX,
      tiltZ: angZ,
      y: liftV,
      speed: Math.hypot(velX, velZ),
      wind: w,
      time: t,
    };
  }

  function render() {
    if (!composer) {
      renderer.render(scene, camera);
      return;
    }
    insideRender = true;
    try { composer.render(); }
    finally { insideRender = false; }
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    reducedQuery?.removeEventListener?.('change', onReduce);
    renderer.render = prev.render;
    scene.remove(root, flowerSpot, flowerSpotTarget, rim, rim.target);
    flowerSpot.shadow?.dispose();
    clearPhoto();
    if (plinth) disposePlinth(plinth);
    plinth = null;
    track.geometry.dispose();
    track.material.dispose();
    caustics.dispose();
    shadowCatcher.geometry.dispose();
    shadowCatcher.material.dispose();
    mingFloor.geometry.dispose();
    mingFloor.material.dispose();
    latticeMap?.dispose();
    latticeFloorMap?.dispose();
    contact.geometry.dispose();
    contact.material.dispose();
    blobMap.dispose();
    textures.dispose();
    envRT.dispose();
    composer?.dispose();
    bokeh?.dispose();
    gtao?.dispose();
    smaa?.dispose();
    scene.environment = prev.environment;
    scene.environmentIntensity = prev.environmentIntensity;
    if (prev.background) scene.background = prev.background;
    renderer.toneMapping = prev.toneMapping;
    renderer.toneMappingExposure = prev.exposure;
    renderer.shadowMap.enabled = prev.shadow;
    renderer.shadowMap.type = prev.shadowType;
    renderer.outputColorSpace = prev.outputColorSpace;
    renderer.setPixelRatio(prev.pixelRatio);
    renderer.getSize(viewSize);
    if (viewSize.x > 0) renderer.setSize(viewSize.x, viewSize.y, false);
  }

  return {
    setPlinth,
    setSceneLook,
    setTimeOfDay,
    setLightAngle,
    setDepthOfField,
    setTilt,
    setWind,
    syncFlowerLights,
    update,
    getSwayImpulse,
    render,
    dispose,
    exhibit,
    anchor,
    get plinthTopY() { return topY; },
    get halfW() { return halfW; },
    get halfD() { return halfD; },
    get mingFloorKey() { return floorKey; },
    get flowerSpot() { return flowerSpot; },
    get rimLight() { return rim; },
    get quality() { return q; },
    getState() {
      return {
        look,
        plinth: look === 'miniature' ? plinthId : look,
        time: timeName,
        lightAngle,
        wind,
        depthOfField: dofAmount,
        tilt: tiltEnabled,
        quality: q,
        caps: { ...caps },
        post: postState,
        passes: [...passes],
        shadowMap: key.shadow.mapSize.x,
        plinthTopY: topY,
        reducedMotion: reduced,
      };
    },
  };
}
