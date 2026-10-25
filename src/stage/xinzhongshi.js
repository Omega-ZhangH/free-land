// 新中式摄影场景：深灰无缝弧墙与黑色明式小几。
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { HorizontalBlurShader } from 'three/examples/jsm/shaders/HorizontalBlurShader.js';
import { VerticalBlurShader } from 'three/examples/jsm/shaders/VerticalBlurShader.js';

/** 几架缩放：Will 反馈旧几（66×52×70）相对花器太大。按实拍比例整体缩到 0.6，再由 stage-host 按器皿直径微调。 */
export const XZS_STAND_SCALE = 0.6;
export const XINZHONGSHI = Object.freeze({ id: 'xinzhongshi', topY: 42, topW: 39.6, topD: 31.2, height: 42 });
/** 台面宽 ≈ 器皿最大直径的倍数。Round 2（Will）：台面只比罐身略宽 → 1.3×；台面深按 topD/topW 同比，且至少比器皿每边多 1.6 cm。 */
export const XZS_TOP_PER_DIAM = 1.3;
export function xinzhongshiFitScale(vesselRadius, { topW = XINZHONGSHI.topW, topD = XINZHONGSHI.topD, perDiam = XZS_TOP_PER_DIAM } = {}) {
  const r = Math.max(+vesselRadius || 0, 3);
  return Math.min(2.2, Math.max(0.35, (perDiam * 2 * r) / topW, (r + 1.6) / (topD / 2)));
}

/**
 * 新中式摄影场景的取景包围盒（世界坐标，台面高度为 0）。
 * groundFraction 只保留台面到地面的一小段，让腿脚落在画面外。
 */
export function xinzhongshiFrameBounds({ tabletopY = 0, groundY = -62, vesselTop = 36, bouquetTop = vesselTop, bouquetRadius = 12, tableHalfW = 17.4, tableHalfD = 13.7, groundFraction = 0.35 } = {}) {
  const top = Math.max(tabletopY, vesselTop, bouquetTop);
  const bottom = tabletopY + (groundY - tabletopY) * groundFraction;
  const halfW = Math.max(Math.abs(tableHalfW), Math.abs(bouquetRadius));
  const halfD = Math.max(Math.abs(tableHalfD), Math.abs(bouquetRadius));
  const center = [0, (top + bottom) * 0.5, 0];
  const radius = 0.5 * Math.hypot(halfW * 2, top - bottom, halfD * 2);
  return { top, bottom, halfW, halfD, center, radius };
}

/**
 * 新中式默认机位（纯函数）：窄视场长焦、轻微俯视，按竖直与水平两个方向把取景盒放进画面里
 * 「不被 UI 挡住」的那一段：竖屏顶部有视图按钮、底部有统计条，横屏只留少量边。
 * 返回 { pos, target, fov, dist, band }，band 是取景盒在画面中占的 NDC 纵向范围。
 */
export function xinzhongshiPose(view, bounds, aspect = 1, { fov = 26, elev = 7 } = {}) {
  const portrait = aspect < 0.9;
  const band = portrait ? { top: 0.3, bottom: 0.16 } : { top: 0.14, bottom: 0.1 };
  const D2R = Math.PI / 180;
  const tv = Math.tan(fov * D2R / 2), th = tv * aspect;
  const h = bounds.top - bounds.bottom;
  const fracV = 1 - band.top - band.bottom;
  // 宽度只按台面前沿算（台面宽是 halfW*2），横向留 8% 边
  const distV = (h / 2) / (tv * fracV);
  const distH = bounds.halfW / (th * 0.92);
  const dist = Math.max(distV, distH) + bounds.halfD;
  // 取景盒中心要落在可见带中心：NDC 偏移 c = bottom - top
  const c = band.bottom - band.top;
  const cy = (bounds.top + bounds.bottom) / 2 - c * (dist - bounds.halfD) * tv;
  const target = [0, cy, 0];
  const az = (view === 'side' ? 90 : 6) * D2R, e = elev * D2R;
  const horiz = Math.cos(e) * dist;
  return { pos: [Math.sin(az) * horiz, cy + Math.sin(e) * dist, Math.cos(az) * horiz], target, fov, dist, band };
}

function mat(color, roughness = 0.72, metalness = 0) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

/**
 * 牙板外轮廓（x 从 -w 到 w，y 从 0 到 h）：上沿平直；下沿照参考图做
 * 「腿边垂牙 → 内卷的卷云钩 → 抬高的平缓壸门弧 → 正中一个下垂的如意尖」。
 * 用一整条闭合 Shape 画，不用挖洞，曲线更顺。
 */
export function apronShape(width, height, depth) {
  const w = width / 2, h = height;
  const s = new THREE.Shape();
  s.moveTo(-w, h); s.lineTo(w, h); s.lineTo(w, 0);
  // 右半边下沿，从腿边往中间画；左半边用镜像点
  const half = [
    // [类型, 控制点..., 终点]，x 为正（右侧），画完再镜像
    ['l', [0.9 * w, 0]],
    ['b', [0.86 * w, 0], [0.82 * w, 0.06 * h], [0.82 * w, 0.2 * h]],        // 垂牙内侧往上
    ['b', [0.82 * w, 0.36 * h], [0.9 * w, 0.4 * h], [0.86 * w, 0.5 * h]],   // 卷云：向外鼓出
    ['b', [0.83 * w, 0.58 * h], [0.76 * w, 0.56 * h], [0.75 * w, 0.48 * h]], // 卷云钩的回卷
    ['b', [0.72 * w, 0.62 * h], [0.62 * w, 0.68 * h], [0.5 * w, 0.66 * h]], // 接入壸门弧
    ['b', [0.34 * w, 0.64 * h], [0.2 * w, 0.62 * h], [0.12 * w, 0.58 * h]], // 平缓弧
    ['b', [0.07 * w, 0.5 * h], [0.04 * w, 0.4 * h], [0, 0.34 * h]],         // 如意尖
  ];
  for (const [t, ...pts] of half) {
    if (t === 'l') s.lineTo(pts[0][0], pts[0][1]);
    else s.bezierCurveTo(pts[0][0], pts[0][1], pts[1][0], pts[1][1], pts[2][0], pts[2][1]);
  }
  // 左半边：倒着走镜像曲线
  for (let i = half.length - 1; i >= 1; i--) {
    const [, ...pts] = half[i];
    const prevEnd = half[i - 1][half[i - 1].length - 1];
    const c1 = pts[1], c2 = pts[0];
    s.bezierCurveTo(-c1[0], c1[1], -c2[0], c2[1], -prevEnd[0], prevEnd[1]);
  }
  s.lineTo(-w, 0); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: 0.25, bevelSize: 0.2, bevelSegments: 2, curveSegments: 20 });
  g.translate(0, 0, -depth / 2);
  return g;
}

// 小几造型尺寸（cm，未缩放的“设计稿”）；实际几架 = 这些值 × XZS_STAND_SCALE（台面 39.6×31.2，高 42）
export const XZS_TABLE = Object.freeze({ topY: 70, topW: 66, topD: 52, topT: 2.6, waistH: 3.4, inset: 3.2, apronH: 15, leg: 3.6 });

/** 圆角方料：倒圆的棱才能把环境里的长条柔光箱反成一道沿边的细长高光。 */
function rbox(w, h, d, r, seg = 3) {
  return new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2 - 0.01, h / 2 - 0.01, d / 2 - 0.01));
}

/** 蓝灰清漆：底色是带蓝的深灰（不是黑），清漆层几乎镜面，掠射角把环境里的蓝灰墙和长条灯反出来。 */
export const XZS_LACQUER = Object.freeze({ base: 0x1d2129, edge: 0x20252e, roughness: 0.4, clearcoatRoughness: 0.04, env: 2.2 });

export function buildXinzhongshiStage() {
  const T = XZS_TABLE, L = XZS_LACQUER, S = XZS_STAND_SCALE;
  const outer = new THREE.Group(); outer.name = 'xinzhongshi-stage';
  const root = new THREE.Group(); root.name = 'xinzhongshi-stand-body'; root.scale.setScalar(S); outer.add(root);
  const lacquer = (color) => new THREE.MeshPhysicalMaterial({
    color, roughness: L.roughness, metalness: 0, clearcoat: 1, clearcoatRoughness: L.clearcoatRoughness,
    envMapIntensity: L.env, specularIntensity: 0.6, specularColor: new THREE.Color(0xc4ccd6),
  });
  const black = lacquer(L.base);
  const edge = lacquer(L.edge);
  black.name = 'xinzhongshi-lacquer'; edge.name = 'xinzhongshi-lacquer-edge';
  // 台面：冰盘沿，上沿直、下沿内收；四边倒圆，前沿接住顶上长条柔光箱的反光
  const top = new THREE.Mesh(rbox(T.topW, T.topT, T.topD, 1.2, 5), edge);
  top.position.y = T.topY - T.topT / 2; top.name = 'xinzhongshi-tabletop'; top.castShadow = top.receiveShadow = true; root.add(top);
  const lip = new THREE.Mesh(rbox(T.topW - 1.6, 1.2, T.topD - 1.6, 0.45), black);
  lip.position.y = T.topY - T.topT - 0.6; lip.name = 'xinzhongshi-lip'; root.add(lip);
  // 束腰：明显内收
  const waistW = T.topW - 2 * T.inset - 2, waistD = T.topD - 2 * T.inset - 2;
  const waistY = T.topY - T.topT - 1.2 - T.waistH / 2;
  const waist = new THREE.Mesh(rbox(waistW, T.waistH, waistD, 0.4), black);
  waist.position.y = waistY; waist.name = 'xinzhongshi-waist'; waist.castShadow = waist.receiveShadow = true; root.add(waist);
  // 托腮（束腰下一道略出的线脚）
  const aw = T.topW - 2 * T.inset, ad = T.topD - 2 * T.inset;
  const tuo = new THREE.Mesh(rbox(aw + 0.6, 1, ad + 0.6, 0.42), edge);
  const tuoY = waistY - T.waistH / 2 - 0.5;
  tuo.position.y = tuoY; tuo.name = 'xinzhongshi-tuosai'; root.add(tuo);
  // 牙板：四面，下沿是卷云壸门
  const apronTop = tuoY - 0.5, apronY = apronTop - T.apronH, th = 1.6;
  const legX = aw / 2 - T.leg / 2, legZ = ad / 2 - T.leg / 2;
  for (const [len, axis, off] of [[aw, 'z', ad / 2 - th / 2], [ad, 'x', aw / 2 - th / 2]]) {
    for (const side of [-1, 1]) {
      const m = new THREE.Mesh(apronShape(len, T.apronH, th), black);
      if (axis === 'z') { m.position.set(0, apronY, side * off); m.rotation.y = side < 0 ? Math.PI : 0; }
      else { m.position.set(side * off, apronY, 0); m.rotation.y = side * Math.PI / 2; }
      m.name = 'xinzhongshi-apron'; m.castShadow = m.receiveShadow = true; root.add(m);
    }
  }
  // 方腿直落（倒圆棱，竖向细高光），足端内翻马蹄
  const legH = apronTop - 2.4;
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    const leg = new THREE.Mesh(rbox(T.leg, legH, T.leg, 0.7), edge);
    leg.position.set(x * legX, 2.4 + legH / 2, z * legZ); leg.name = 'xinzhongshi-leg'; leg.castShadow = leg.receiveShadow = true; root.add(leg);
    const foot = new THREE.Mesh(rbox(T.leg + 0.6, 2.4, T.leg + 0.6, 0.6), black);
    foot.position.set(x * (legX - 0.5), 1.2, z * (legZ - 0.5)); foot.name = 'xinzhongshi-hoof'; foot.castShadow = foot.receiveShadow = true; root.add(foot);
  }
  // 一盏大柔光箱（RectAreaLight 只照不投影）：左前上方、斜向花束，宽 150 高 110 cm。
  // 位置按“台面 y=0 的世界坐标”给出，stage-host 按几架缩放 k 反算回本地坐标（灯不随几架变小）。
  const topY = T.topY * S;
  const softbox = new THREE.RectAreaLight(0xfff6ec, 0, 150, 110);
  softbox.name = 'xinzhongshi-softbox';
  softbox.userData.worldOffset = [-70, 120, 150]; softbox.userData.aim = [0, 30, 0];
  placeXzsSoftbox(softbox, topY, 1);
  outer.add(softbox);
  // 台面上的柔和接触阴影（向上正交深度图 + 两遍模糊），代替方向光阴影
  const contact = createXzsContactShadow({ width: (T.topW - 0.4) * S, depth: (T.topD - 0.4) * S, height: 40 });
  contact.group.position.y = topY + 0.04;
  outer.add(contact.group);
  return { group: outer, topY, halfW: T.topW * S / 2, halfD: T.topD * S / 2, softbox, contact };
}

/** 柔光箱放回固定的世界位置：父节点缩放 k、台面在本地 topY。 */
export function placeXzsSoftbox(softbox, topY, k = 1) {
  const [x, y, z] = softbox.userData.worldOffset, [ax, ay, az] = softbox.userData.aim;
  softbox.position.set(x / k, topY + y / k, z / k);
  softbox.updateMatrixWorld();
  const p = new THREE.Vector3(ax / k, topY + ay / k, az / k);
  softbox.parent?.updateMatrixWorld?.(true);
  if (softbox.parent) softbox.parent.localToWorld(p);
  softbox.lookAt(p);
}

/**
 * 接触阴影：正交相机从台面往上看，把台面上方 height 内的物体按距离写成黑度，再横竖模糊两遍，
 * 贴回台面。离台面越近越黑、越远越淡越虚，像大柔光箱下的真实阴影。
 * 手机友好：贴图 256²（低档 128²），低档每 3 帧更新一次。
 */
export function createXzsContactShadow({ width = 64, depth = 50, height = 46, res = 256, blur = 2.4, darkness = 1.25, opacity = 0.78 } = {}) {
  const group = new THREE.Group(); group.name = 'xinzhongshi-contact';
  const rt = new THREE.WebGLRenderTarget(res, res); rt.texture.generateMipmaps = false;
  const rtBlur = new THREE.WebGLRenderTarget(res, res); rtBlur.texture.generateMipmaps = false;
  const planeMat = new THREE.MeshBasicMaterial({ map: rt.texture, transparent: true, opacity, depthWrite: false, toneMapped: false, color: 0x060a12 });
  planeMat.onBeforeCompile = (sh) => {
    // 贴图只存黑度（alpha），颜色用材质色
    sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', '#ifdef USE_MAP\n  diffuseColor.a *= texture2D( map, vMapUv ).a;\n#endif');
  };
  planeMat.customProgramCacheKey = () => 'xzs-contact-v2';
  // 朝上的平面；相机朝上看时图像上方是 +z，所以把 v 翻过来对齐
  const pg = new THREE.PlaneGeometry(width, depth).rotateX(-Math.PI / 2);
  const uv = pg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i));
  const plane = new THREE.Mesh(pg, planeMat);
  plane.renderOrder = 2; plane.name = 'xinzhongshi-contact-plane';
  group.add(plane);
  const blurPlane = new THREE.Mesh(new THREE.PlaneGeometry(width, depth).rotateX(Math.PI / 2));
  blurPlane.position.y = height * 0.5; blurPlane.visible = false; group.add(blurPlane);
  const cam = new THREE.OrthographicCamera(-width / 2, width / 2, depth / 2, -depth / 2, 0, height);
  cam.rotation.x = Math.PI / 2; group.add(cam);
  const depthMat = new THREE.MeshDepthMaterial();
  depthMat.userData.darkness = { value: darkness };
  depthMat.onBeforeCompile = (sh) => {
    sh.uniforms.darkness = depthMat.userData.darkness;
    sh.fragmentShader = 'uniform float darkness;\n' + sh.fragmentShader.replace(
      'gl_FragColor = vec4( vec3( 1.0 - fragCoordZ ), opacity );',
      'gl_FragColor = vec4( vec3( 0.0 ), pow( 1.0 - fragCoordZ, 1.6 ) * darkness );',
    );
  };
  depthMat.depthTest = depthMat.depthWrite = false;
  depthMat.side = THREE.DoubleSide;
  const hb = new THREE.ShaderMaterial({ ...HorizontalBlurShader, uniforms: THREE.UniformsUtils.clone(HorizontalBlurShader.uniforms), depthTest: false });
  const vb = new THREE.ShaderMaterial({ ...VerticalBlurShader, uniforms: THREE.UniformsUtils.clone(VerticalBlurShader.uniforms), depthTest: false });
  let frame = 0, every = 1;
  function blurPass(renderer, render, amount) {
    blurPlane.visible = true;
    blurPlane.material = hb; hb.uniforms.tDiffuse.value = rt.texture; hb.uniforms.h.value = amount / 256;
    renderer.setRenderTarget(rtBlur); render(blurPlane, cam);
    blurPlane.material = vb; vb.uniforms.tDiffuse.value = rtBlur.texture; vb.uniforms.v.value = amount / 256;
    renderer.setRenderTarget(rt); render(blurPlane, cam);
    blurPlane.visible = false;
  }
  /** hide：拍深度图时要藏起来的物体（小几本身、背景）。render 是未被后处理接管的原始 renderer.render。 */
  function update(renderer, scene, hide = [], render = renderer.render.bind(renderer)) {
    if (frame++ % every) return;
    const bg = scene.background, ov = scene.overrideMaterial, prevRT = renderer.getRenderTarget();
    const vis = hide.map(o => o.visible); hide.forEach(o => { o.visible = false; });
    plane.visible = false;
    scene.background = null; scene.overrideMaterial = depthMat;
    const clear = renderer.getClearAlpha(); renderer.setClearAlpha(0);
    renderer.setRenderTarget(rt); renderer.clear(); render(scene, cam);
    scene.overrideMaterial = null;
    blurPass(renderer, render, blur);
    blurPass(renderer, render, blur * 0.45);
    renderer.setRenderTarget(prevRT); renderer.setClearAlpha(clear);
    hide.forEach((o, i) => { o.visible = vis[i]; });
    plane.visible = true; scene.background = bg; scene.overrideMaterial = ov;
  }
  function setQuality(q) { every = q === 'low' ? 3 : 1; const r = q === 'low' ? 128 : res; rt.setSize(r, r); rtBlur.setSize(r, r); }
  function dispose() { rt.dispose(); rtBlur.dispose(); planeMat.dispose(); depthMat.dispose(); hb.dispose(); vb.dispose(); plane.geometry.dispose(); blurPlane.geometry.dispose(); }
  return { group, plane, update, setQuality, dispose };
}

/** 背景：中心亮、四周暗；最外圈等于 scene.background，任何方向都看不出边。 */
export const XZS_BG = Object.freeze({ center: 0x3d4647, mid: 0x272d2f, edge: 0x121415, glow: [26, 108, -105], reach: 175 });

/**
 * 无缝弧形背景（cyclorama）：前方地面 → 四分之一圆弧 → 后墙，一整块连续网格，墙在机位对面（-z）。
 * 用不受光照的顶点色渐变（toneMapped=false），地面和墙的亮度连续过渡，不会出现明暗分界；
 * 渐变到外圈正好等于背景色，所以边缘也看不见。
 */
export function buildXinzhongshiCyclorama() {
  const group = new THREE.Group(); group.name = 'xinzhongshi-cyclorama';
  const halfX = 520, radius = 70, wallZ = -110, floorFront = 420, wallTop = 420;
  // 截面（z, y），按弧长均匀取点
  const prof = [];
  const zArc0 = wallZ + radius;
  for (let i = 0; i <= 30; i++) prof.push([floorFront - (floorFront - zArc0) * i / 30, 0]);
  for (let i = 1; i <= 32; i++) { const a = i / 32 * Math.PI / 2; prof.push([zArc0 - radius * Math.sin(a), radius * (1 - Math.cos(a))]); }
  for (let i = 1; i <= 30; i++) prof.push([wallZ, radius + (wallTop - radius) * i / 30]);
  const cols = 41, n = prof.length;
  const pos = [], col = [], idx = [];
  const cC = new THREE.Color(XZS_BG.center), cM = new THREE.Color(XZS_BG.mid), cE = new THREE.Color(XZS_BG.edge), c = new THREE.Color();
  const [gx, gy, gz] = XZS_BG.glow;
  for (let j = 0; j < cols; j++) {
    const x = -halfX + 2 * halfX * j / (cols - 1);
    for (const [z, y] of prof) {
      pos.push(x, y, z);
      // 椭圆径向衰减（横向放宽），下方额外压暗；两段插值：中心→中间色→外圈
      const below = Math.max(0, gy - y) * 0.6 + Math.max(0, z - gz) * 0.35;
      const d = Math.min(1, Math.hypot((x - gx) * 0.7, (y - gy) * 0.9 + below, 0) / XZS_BG.reach);
      const t = d * d * (3 - 2 * d);
      if (t < 0.45) c.copy(cC).lerp(cM, t / 0.45); else c.copy(cM).lerp(cE, (t - 0.45) / 0.55);
      col.push(c.r, c.g, c.b);
    }
  }
  for (let j = 0; j < cols - 1; j++) for (let i = 0; i < n - 1; i++) {
    const a = j * n + i, b = a + 1, d = a + n, e = d + 1;
    idx.push(a, d, b, b, d, e);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geometry.setIndex(idx); geometry.computeVertexNormals();
  const material = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, side: THREE.DoubleSide, fog: false });
  const cyc = new THREE.Mesh(geometry, material);
  cyc.name = 'xinzhongshi-wall'; cyc.receiveShadow = false; cyc.castShadow = false; group.add(cyc);
  return group;
}

export function disposeXinzhongshiStage(built) {
  built?.contact?.dispose?.();
  const roots = [built?.group, built?.cyc]; const gs = new Set(); const ms = new Set();
  roots.forEach(r => r?.traverse(o => { if (o.geometry) gs.add(o.geometry); if (o.material) ms.add(o.material); }));
  gs.forEach(g => g.dispose?.()); ms.forEach(m => m.dispose?.());
  roots.forEach(r => r?.removeFromParent?.());
}
