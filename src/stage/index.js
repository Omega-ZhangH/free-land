// 自由兰 · 微缩展台
// 宿主传入自己的 renderer / scene / camera。本模块只加无缝背景、灯、底座和果冻倾斜。
// 花和器皿由宿主放进 stage.anchor，不要在这里做。

import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js';
import { BokehPass } from 'three/examples/jsm/postprocessing/BokehPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { createTextureSet } from './textures.js';
import { createCausticPatch } from './jelly.js';
import { buildPlinth, disposePlinth } from './plinths.js';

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
      gl_FragColor = vec4(color * gain, c.a);
    }
  `,
};

const MAX_TILT = THREE.MathUtils.degToRad(5.5);
const SPRING_K = 62;
const SPRING_C = 4.8;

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

/**
 * @param {{ renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, quality?: 'high'|'low' }} opts
 */
export function createStage({ renderer, scene, camera, quality = 'high' } = {}) {
  if (!renderer || !scene || !camera) throw new Error('createStage 需要 renderer、scene、camera');
  const q = quality === 'low' ? 'low' : 'high';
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

  const dprCap = q === 'low' ? 1 : 2;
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
  key.shadow.mapSize.set(q === 'low' ? 1024 : 2048, q === 'low' ? 1024 : 2048);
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
  const rim = new THREE.DirectionalLight(TIMES.afternoon.rim, TIMES.afternoon.rimI);
  root.add(hemi, key, key.target, fill, rim, rim.target);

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
  let topY = 0;
  let halfW = 16;
  let halfD = 12;
  let timeName = 'afternoon';
  let lightAngle = 0;
  let wind = 0.18;
  let dofAmount = q === 'low' ? 0 : 0.12;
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

  function setPlinth(id) {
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
    timeName = TIMES[name] ? name : 'afternoon';
    scene.background.set(L.bg);
    hemi.color.set(L.hemiSky);
    hemi.groundColor.set(L.hemiGround);
    hemi.intensity = L.hemi;
    key.color.set(L.key);
    key.intensity = L.keyI;
    fill.color.set(L.fill);
    fill.intensity = L.fillI;
    rim.color.set(L.rim);
    rim.intensity = L.rimI;
    scene.environmentIntensity = L.env;
    renderer.toneMappingExposure = L.exp;
    key.shadow.intensity = L.shadow;
    const az = L.az + lightAngle;
    placeDirectional(key, L.elev, az, 150, keyTarget);
    placeDirectional(fill, 18, az + 156, 170, keyTarget);
    placeDirectional(rim, 24, az + 200, 160, keyTarget);
    shadowCam.updateProjectionMatrix();
    caustics.setTint(timeName === 'night' ? 0xffe0b0 : 0xfff6e4);
  }

  function setTimeOfDay(name) { applyTime(name); }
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
    if (bokeh) bokeh.enabled = q !== 'low' && dofAmount > 0.01;
  }
  function setTilt(enabled) { tiltEnabled = !!enabled; }

  setPlinth('wood');
  applyTime('afternoon');

  let composer = null;
  let bokeh = null;
  let gtao = null;
  let smaa = null;
  const usePost = q !== 'low';
  if (usePost) {
    const pr = renderer.getPixelRatio();
    const rt = new THREE.WebGLRenderTarget(
      Math.max(1, Math.floor(viewSize.x * pr)),
      Math.max(1, Math.floor(viewSize.y * pr)),
      // 抗锯齿走后面的 SMAA。这里不再叠一层 MSAA，软件光栅下会把整帧拖死。
      { type: THREE.HalfFloatType, samples: 0 },
    );
    composer = new EffectComposer(renderer, rt);
    composer.addPass(new RenderPass(scene, camera));
    gtao = new GTAOPass(scene, camera, rt.width, rt.height, undefined, {
      radius: 9,
      distanceExponent: 2.2,
      thickness: 0.6,
      distanceFallOff: 0.35,
      scale: 0.7,
      samples: 8,
      screenSpaceRadius: false,
    }, {
      lumaPhi: 10,
      depthPhi: 2,
      normalPhi: 3,
      radius: 5,
      rings: 2,
      samples: 8,
    });
    gtao.blendIntensity = 0.55;
    const gtaoSetSize = gtao.setSize.bind(gtao);
    gtao.setSize = (w, h) => gtaoSetSize(Math.max(1, Math.floor(w * 0.5)), Math.max(1, Math.floor(h * 0.5)));
    composer.addPass(gtao);
    bokeh = new BokehPass(scene, camera, { focus: 200, aperture: 0.00002, maxblur: 0.0006 });
    bokeh.enabled = dofAmount > 0.01;
    composer.addPass(bokeh);
    smaa = new SMAAPass(rt.width, rt.height);
    composer.addPass(smaa);
    composer.addPass(new OutputPass());
    composer.addPass(new ShaderPass(CREAM_GRADE));
  }

  const focusTarget = new THREE.Vector3();
  let lastW = 0, lastH = 0, lastPr = 0;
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

  let insideRender = false;
  if (usePost) {
    const originalRender = renderer.render.bind(renderer);
    renderer.render = function patched(s, c) {
      if (!insideRender && s === scene && c === camera) {
        insideRender = true;
        try { composer.render(); }
        finally { insideRender = false; }
        return;
      }
      return originalRender(s, c);
    };
  }

  function update(dt, pointer) {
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
      focusTarget.set(0, topY + 1.2, 0);
      const dist = camera.position.distanceTo(focusTarget);
      bokeh.uniforms.focus.value = dist;
      bokeh.uniforms.aperture.value = 0.000012 + dofAmount * 0.000045;
      bokeh.uniforms.maxblur.value = 0.00035 + dofAmount * 0.0011;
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
    if (!usePost) {
      renderer.render(scene, camera);
      return;
    }
    insideRender = true;
    try { composer.render(); }
    finally { insideRender = false; }
  }

  let disposed = false;
  function dispose() {
    if (disposed) return;
    disposed = true;
    reducedQuery?.removeEventListener?.('change', onReduce);
    if (usePost) renderer.render = prev.render;
    scene.remove(root);
    if (plinth) disposePlinth(plinth);
    plinth = null;
    caustics.dispose();
    shadowCatcher.geometry.dispose();
    shadowCatcher.material.dispose();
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
    setTimeOfDay,
    setLightAngle,
    setDepthOfField,
    setTilt,
    setWind,
    update,
    getSwayImpulse,
    render,
    dispose,
    exhibit,
    anchor,
    get plinthTopY() { return topY; },
    get quality() { return q; },
    getState() {
      return {
        plinth: plinthId,
        time: timeName,
        lightAngle,
        wind,
        depthOfField: dofAmount,
        tilt: tiltEnabled,
        quality: q,
        plinthTopY: topY,
        reducedMotion: reduced,
      };
    },
  };
}
