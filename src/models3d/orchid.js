// 真 3D 蝴蝶兰切花（Phalaenopsis，花市整枝切花）：
// 下段直立的花梗，上段拱起后外垂；6–8 朵开放花沿拱段左右交替（花梗在弯曲平面内上下交替），
// 全部朝同一侧（局部 -X，正对观者）；顶端 2–3 个由大到小的花苞。切花不带叶。
// 单花 ≈ 9 cm 宽：背萼 1 + 侧萼 2 + 宽圆花瓣 2 + 唇瓣（两侧裂片上卷、黄色胼胝体）+ 蕊柱。
// 几何都在植株局部坐标：茎沿 +Y，拱向 +Z（与 physics.js Spine 的弯曲平面一致），
// 花面法线沿 X —— 枝弯曲变形只动 YZ，花面始终正对 X，不会被弯成侧面。
// solver 按镜头方位把整枝沿 X 镜像（scale.x = ±1），让花面朝向默认正面机位。
// 1 unit = 1 cm。
import * as THREE from 'three';
import { Builder, paramSurface, taperTube, V3, rng } from '../geom.js';
import { applyOrganMaps, addBacklight, addPaleMix, paleColor } from './petal-material.js';

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const geoCache = new Map();
const cachedGeo = (k, f) => geoCache.get(k) || (geoCache.set(k, f()), geoCache.get(k));

const stemMat = new THREE.MeshStandardMaterial({ color: 0x4a5a32, roughness: 0.55, vertexColors: true });
const pedMat = new THREE.MeshStandardMaterial({ color: 0x6f8f34, roughness: 0.5, vertexColors: true });
const calliMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.32, vertexColors: true, emissive: 0xffffff, emissiveIntensity: 0.38 });
const budMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.45, vertexColors: true, emissive: 0x2a3008, emissiveIntensity: 0.6 });
const columnMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.28, vertexColors: true, emissive: 0xfcfaf5, emissiveIntensity: 0.52 });
const lipMat = new THREE.MeshPhysicalMaterial({
  color: 0xffffff, vertexColors: true, roughness: 0.34, sheen: 0.12, sheenRoughness: 0.4,
  sheenColor: new THREE.Color(0xffffff), clearcoat: 0.16, clearcoatRoughness: 0.32,
  emissive: 0xffffff, emissiveIntensity: 0.42, side: THREE.DoubleSide,
});
for (const [k, m] of [['lip', lipMat], ['cal', calliMat]]) {
  m.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\n#if defined( USE_COLOR )\n  totalEmissiveRadiance *= vColor.rgb;\n#endif',
    );
  };
  m.customProgramCacheKey = () => `orchid-vc-emissive-${k}`;
}

function petalMaterial(color) {
  const m = new THREE.MeshPhysicalMaterial({
    // 纯白蜡质微透光：低粗糙度 + 蜡质清漆 + 丝绒柔光 sheen；结合法线环绕透射保留立体阴影与明暗层次
    color, vertexColors: true, roughness: 0.26, sheen: 0.92, sheenRoughness: 0.26,
    sheenColor: new THREE.Color(0xffffff), clearcoat: 0.58, clearcoatRoughness: 0.22,
    specularIntensity: 1.0, emissive: new THREE.Color(color), emissiveIntensity: 0.30, side: THREE.FrontSide,
  });
  applyOrganMaps(m, 'petal', 0.18);
  addBacklight(m, 0.42);
  addPaleMix(m);
  const prevCompile = m.onBeforeCompile;
  const prevKey = m.customProgramCacheKey;
  m.onBeforeCompile = (shader, renderer) => {
    if (prevCompile) prevCompile.call(m, shader, renderer);
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
  diffuseColor.rgb = min(vec3(1.0), diffuseColor.rgb * vec3(1.18, 1.20, 1.28));
#if defined( USE_COLOR )
  totalEmissiveRadiance *= min(vColor.rgb, vec3(1.0)) * (0.42 + 0.92 * pow(saturate(normal.z), 1.25));
#endif`,
      )
      .replace(
        '#include <lights_fragment_end>',
        `#if NUM_DIR_LIGHTS > 0
  float orchidNdl = dot(normal, directionalLights[0].direction);
  float orchidWrap = saturate((orchidNdl + 0.65) / 1.65);
  float orchidFront = saturate(normal.z);
  float orchidSss = 0.14 + 1.05 * pow(orchidWrap, 1.2) * (0.35 + 0.65 * pow(orchidFront, 0.9));
  reflectedLight.directDiffuse += diffuseColor.rgb * directionalLights[0].color * orchidSss;
#endif
#include <lights_fragment_end>`,
      );
  };
  m.customProgramCacheKey = () => `${prevKey ? prevKey.call(m) : ''}|orchid-waxy-sss`;
  return m;
}

/**
 * 一片花被（局部：+Y 为瓣长方向，+Z 朝观者）。
 * width(v)：w0 基部爪宽，最宽处 vMax，圆头 / 尖头由 tipRound 控制，claw 控制基部瓣爪收窄。
 * 横向微凹（cup>0 两侧向前翘）、纵向弓起（arch 中段前凸、瓣尖后翻）。
 * 顶点色：基部略带暖绿乳黄阴影，瓣脉微凹明暗，瓣心纯白透亮。
 */
function tepalGeo({ len, wid, w0 = 0.18, vMax = 0.55, tipRound = 1, claw = 1, cup = 0.12, arch = 0.1, nu = 12, nv = 12, baseTint = [0.85, 0.88, 0.75], vein = 0.045 }) {
  return paramSurface((u, v, o) => {
    const s = 2 * u - 1, e = Math.abs(s);
    const grow = v < vMax
      ? Math.pow(Math.sin((Math.PI / 2) * (v / vMax)), claw)
      : Math.pow(Math.max(0, 1 - ((v - vMax) / (1 - vMax)) ** 2), 0.5 * tipRound);
    const w = (w0 + (1 - w0) * grow) * wid * 0.5;
    const x = s * w;
    const y = v * len;
    const cupEnv = smooth(0.14, 0.45, v);
    const z = cup * wid * e * e * (0.35 + 0.65 * v) * cupEnv + arch * len * Math.sin(Math.PI * v) - arch * len * 0.55 * smooth(0.75, 1, v) * v
      + 0.016 * wid * Math.sin(s * 5 + v * 4) * smooth(0.75, 1, e);
    o.set(x, y, z);
  }, nu, nv, {
    thickness: 0.05,
    color: (u, v, back) => {
      const e = Math.abs(2 * u - 1);
      const base = 1 - smooth(0, 0.28, v);
      const rim = smooth(0.76, 1, Math.max(e, smooth(0.88, 1, v)));
      const midGroove = (1 - smooth(0, 0.20, e)) * smooth(0.04, 0.52, v) * (1 - smooth(0.65, 0.9, v));
      const vn = 1 - vein * Math.pow(Math.abs(Math.cos(u * Math.PI * 9)), 5) * (1 - 0.5 * rim) - 0.055 * midGroove;
      let c = [1, 1, 1];
      c = c.map((x, i) => x * (1 - base) + baseTint[i] * base);
      c = [c[0] * (1 - 0.085 * rim) * vn, c[1] * (1 - 0.09 * rim) * vn, c[2] * (1 - 0.065 * rim) * vn];
      if (back) c = c.map(x => x * 0.88);
      // 瓣心提白（白花更通透），基部、瓣脉与瓣缘保留自然立体明暗
      return paleColor(c, back ? 0 : 0.45 * (1 - rim) * smooth(0.22, 0.55, v) * (1 - 0.6 * midGroove));
    },
  });
}

/**
 * 唇瓣中裂片与中央唇盘（局部：基部在喉部，向前+Z、向下-Y伸展，尖端向上翘起带双卷须）：
 * 基部喉腔深紫红衬托上方白色蕊柱；唇盘中心亮金黄带紫红斑纹；中裂片呈菱状盾形，白底配黄基与紫红中脉。
 */
function lipMidGeo(seg) {
  return paramSurface((u, v, o) => {
    const s = 1 - 2 * u, e = Math.abs(s);
    const throatEnv = 1 - smooth(0.0, 0.26, v);
    const discEnv = Math.exp(-(((v - 0.36) / 0.15) ** 2));
    const midBlade = Math.exp(-(((v - 0.70) / 0.18) ** 2));
    const tipCirri = smooth(0.82, 1, v);
    const halfW = 0.44 * throatEnv + 0.48 * discEnv + 0.78 * midBlade + 0.26 * tipCirri * Math.pow(e, 0.7);
    const x = s * halfW;
    // v=0 在蕊柱后上方 (y≈+0.26)，向下延伸至 y≈-1.65，末端与卷须向上翘起
    const y = 0.26 - 1.95 * v + 0.18 * e * e * discEnv + 0.34 * smooth(0.75, 1, v) + 0.32 * e * e * tipCirri;
    // 沿 +Z 显著前伸（从 z=0.42 伸展至 z=1.65），形成位于花瓣前方的唇瓣主体
    const z = 0.42 + 1.08 * Math.sin(0.55 * Math.PI * v) + 0.16 * e * e * midBlade + 0.36 * Math.pow(smooth(0.72, 1, v), 1.4);
    o.set(x, y, z);
  }, Math.max(12, Math.round(18 * seg)), Math.max(14, Math.round(22 * seg)), {
    thickness: 0.05,
    color: (u, v, back) => {
      const e = Math.abs(1 - 2 * u);
      // 1. 喉部深红紫底衬（v < 0.22，环抱并衬托前方白色蕊柱，使白蕊柱在花心正中清晰醒目）
      const throatArch = (1 - smooth(0.0, 0.22, v)) * (0.65 + 0.35 * Math.pow(Math.abs(Math.sin(u * Math.PI * 6)), 1.5));
      // 2. 唇瓣中央与中裂片基部饱和金黄（接近 #f2c200，线性空间约 [0.96, 0.53, 0.0]）
      const yel = Math.min(1, 1.55 * smooth(0.08, 0.20, v) * (1 - smooth(0.54, 0.72, v)) * (1 - 0.18 * smooth(0.72, 1, e)));
      let c = [1 - 0.04 * yel, 1 - 0.47 * yel, 1 - 1.0 * yel];
      // 3. 唇盘两侧放射紫红条纹 + 中裂片中央紫红纵纹（接近 #8a1f5c，线性空间约 [0.27, 0.015, 0.11]）
      const discStripes = Math.pow(0.5 + 0.5 * Math.sin((v * 8.5 + e * 2.2) * Math.PI), 1.7)
        * smooth(0.14, 0.22, v) * (1 - smooth(0.44, 0.54, v)) * smooth(0.24, 0.38, e) * (1 - smooth(0.78, 0.94, e));
      const midLine = (1 - smooth(0.0, 0.22, e)) * smooth(0.48, 0.56, v) * (1 - smooth(0.78, 0.88, v));
      const st = Math.min(1, 0.95 * throatArch + 1.65 * discStripes + 1.35 * midLine);
      c = [c[0] * (1 - st) + 0.27 * st, c[1] * (1 - st) + 0.015 * st, c[2] * (1 - st) + 0.11 * st];
      if (back) c = c.map(x => x * 0.92);
      return c;
    },
  });
}

/**
 * 唇瓣侧裂片（单侧，side = +1 右侧 / -1 左侧）：
 * 从唇瓣基部向外展开并向上弧形翻起（+Y），围成马蹄形兜状；
 * 上部外翼纯白，下前缘与基部金黄，朝向观者的内壁带有清晰的红紫色放射条纹。
 */
function lipLobeGeo(seg, side) {
  return paramSurface((u, v, o) => {
    // v ∈ [0,1] 从基部向侧裂片顶端（向外再向上翻起）；w ∈ [-1,1] 为叶片横宽（-1=下前缘, +1=上后缘）
    const w = (2 * u - 1) * side;
    const widthProfile = Math.sin(Math.pow(v, 0.62) * Math.PI) * (0.42 + 0.24 * smooth(0.15, 0.7, v));
    // 沿 v 的中心弧线：先向外（±X）向前（+Z），随后显著向上翻起（+Y）并略向内抱合
    const cx = side * (0.18 + 0.78 * Math.sin(v * 0.68 * Math.PI));
    const cy = -0.50 + 0.92 * Math.pow(v, 1.3);
    const cz = 0.64 + 0.56 * Math.sin(v * 0.75 * Math.PI);
    // 横向展开：内表面显著敞开朝向正前方观者（+Z），使侧裂片内侧红紫条纹与黄边从正面一览无余
    const x = cx + side * (0.16 * (1 - Math.abs(w)) * v - 0.12 * w * widthProfile);
    const y = cy + 0.38 * w * widthProfile;
    const z = cz - 0.24 * w * widthProfile + 0.14 * (1 - w * w) * v;
    o.set(x, y, z);
  }, Math.max(12, Math.round(16 * seg)), Math.max(16, Math.round(22 * seg)), {
    thickness: 0.045,
    color: (u, v, back) => {
      // b ∈ [0,1]：0 为侧裂片下前缘（金黄），1 为上后缘（纯白）
      const b = side > 0 ? u : 1 - u;
      // 下前缘与侧裂片基部饱和金黄色（接近 #f2c200，与唇瓣中央黄心连成一片）
      const yelRim = (1 - smooth(0.16, 0.56, b)) * smooth(0.04, 0.20, v) * (1 - 0.18 * smooth(0.86, 1, v));
      const yelBase = (1 - smooth(0.22, 0.62, v)) * (1 - smooth(0.48, 0.86, b));
      const yel = Math.min(1, 1.45 * yelRim + 1.35 * yelBase);
      let c = [1 - 0.04 * yel, 1 - 0.47 * yel, 1 - 1.0 * yel];
      // 内壁红紫色条纹（加粗加深至接近 #8a1f5c，位于侧裂片朝向观者的内壁中下部）
      const stripeWave = Math.pow(0.5 + 0.5 * Math.sin((v * 9.0 - b * 1.5) * Math.PI), 1.8);
      const stripeMask = smooth(0.06, 0.16, v) * (1 - smooth(0.74, 0.88, v)) * smooth(0.04, 0.15, b) * (1 - smooth(0.72, 0.88, b));
      const st = Math.min(1, 1.85 * stripeWave * stripeMask);
      c = [c[0] * (1 - st) + 0.27 * st, c[1] * (1 - st) + 0.015 * st, c[2] * (1 - st) + 0.11 * st];
      if (back) c = c.map(x => x * 0.93);
      return c;
    },
  });
}

/** 黄色双裂胼胝体（位于唇瓣中心盆底、蕊柱正下方，带醒目红紫斑点） */
function callusGeo() {
  return cachedGeo('callus', () => {
    const g = new THREE.SphereGeometry(0.32, 16, 12);
    const p = g.attributes.position, col = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const nx = x / 0.32, ny = y / 0.32, nz = z / 0.32;
      // 双隆起马鞍形胼胝体：中央纵沟微凹，两侧饱满圆润
      const cleft = 1 - 0.34 * Math.exp(-((nx / 0.30) ** 2)) * smooth(-0.2, 0.5, nz);
      p.setXYZ(i, x * 1.32, y * 0.85 * cleft, z * 0.92 * cleft);
      // 饱和金黄底色（#f2c200）+ 正面深红紫斑点与中央凹槽（#8a1f5c）
      const sp = Math.pow(0.5 + 0.5 * Math.sin(nx * 8.5) * Math.cos(ny * 8.5), 2.0) * smooth(0.0, 0.42, nz) * smooth(0.18, 0.52, Math.abs(nx));
      const st = Math.min(1, sp * 1.65 + 0.65 * (1 - cleft));
      col.set([0.96 * (1 - st) + 0.27 * st, 0.53 * (1 - st) + 0.015 * st, 0.0 * (1 - st) + 0.11 * st], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.computeVertexNormals();
    return g;
  });
}

/** 白色蕊柱（短圆柱微弯，顶端圆润白色药帽，位于两片上翻侧裂片之间、黄心正上方） */
function columnGeo() {
  return cachedGeo('column', () => {
    const g = new THREE.CapsuleGeometry(0.25, 0.42, 6, 12);
    const p = g.attributes.position, col = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const t = (y + 0.44) / 0.88; // 0=基部, 1=前端药帽
      const widen = 1 + 0.24 * smooth(0.5, 0.92, t);
      p.setXYZ(i, x * widen, y, z * widen + 0.05 * Math.sin(t * Math.PI));
      // 药帽正面纯白明亮，外周带极细暖色暗缘以在浅色背景中清晰勾勒白色蕊柱轮廓
      const rim = smooth(0.55, 0.95, Math.abs(x) / 0.25) * (1 - smooth(0.65, 0.92, t));
      const shade = 1 - 0.18 * rim;
      col.set([shade, shade * 0.98, shade * 0.95], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.computeVertexNormals();
    return g;
  });
}

/** 单朵花的局部几何（中心在原点，花面朝 +Z，背萼朝 +Y），按画质分段 */
function bloomParts(seg) {
  return cachedGeo('bloom' + seg, () => {
    const n = k => Math.max(6, Math.round(k * seg));
    return {
      dorsal: tepalGeo({ len: 4.3, wid: 2.5, w0: 0.22, vMax: 0.5, tipRound: 0.8, cup: 0.16, arch: 0.08, nu: n(16), nv: n(18) }),
      lateral: tepalGeo({ len: 4.1, wid: 2.4, w0: 0.22, vMax: 0.48, tipRound: 0.8, cup: 0.16, arch: 0.07, nu: n(16), nv: n(18) }),
      petal: tepalGeo({ len: 4.6, wid: 5.1, w0: 0.10, vMax: 0.62, tipRound: 1, claw: 1.45, cup: 0.16, arch: 0.09, nu: n(26), nv: n(22), vein: 0.045 }),
      lipMid: lipMidGeo(seg),
      lipLobeR: lipLobeGeo(seg, 1),
      lipLobeL: lipLobeGeo(seg, -1),
    };
  });
}
const rotZ = a => new THREE.Matrix4().makeRotationZ(a);
const tr = (x, y, z) => new THREE.Matrix4().makeTranslation(x, y, z);

function addBloom(B, F, parts, pm) {
  const add = (g, mat, m) => B.add(g, mat, F.clone().multiply(m));
  // 角度从 +Y 起逆时针（rotZ 正角把 +Y 转向 -X）
  const D = Math.PI / 180;
  add(parts.dorsal, pm, tr(0, 0.26, -0.20).multiply(rotZ(0)));
  add(parts.lateral, pm, tr(0, -0.22, -0.24).multiply(rotZ(142 * D)));
  add(parts.lateral, pm, tr(0, -0.22, -0.24).multiply(rotZ(-142 * D)));
  // 宽花瓣：基部略向两侧收爪，位于蕊柱与唇瓣后方平面，不遮挡花心
  add(parts.petal, pm, tr(-0.20, 0.20, -0.05).multiply(rotZ(76 * D)));
  add(parts.petal, pm, tr(0.20, 0.20, -0.05).multiply(rotZ(-76 * D)));
  // 唇瓣（中裂片 + 两侧向上翻起的侧裂片）：位于花中心下方，比花瓣更靠前（+Z）
  const lipTf = tr(0, -0.05, 0.22).multiply(new THREE.Matrix4().makeScale(1.18, 1.15, 1.18));
  add(parts.lipMid, lipMat, lipTf);
  add(parts.lipLobeR, lipMat, lipTf);
  add(parts.lipLobeL, lipMat, lipTf);
  // 蕊柱：白色短柱，位于两片侧裂片之间、黄色胼胝体正上方，向前突出
  add(columnGeo(), columnMat, tr(0, 0.04, 0.92).multiply(new THREE.Matrix4().makeRotationX(1.32)));
  add(callusGeo(), calliMat, tr(0, -0.46, 0.98).multiply(new THREE.Matrix4().makeScale(1.12, 1.1, 1.1)));
}

/** 花苞：卵形略尖，淡乳绿，向外弯 */
function budGeo(seg) {
  return cachedGeo('bud' + seg, () => {
    const g = new THREE.SphereGeometry(1, Math.max(8, Math.round(14 * seg)), Math.max(6, Math.round(10 * seg)));
    const p = g.attributes.position, col = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i), t = (y + 1) / 2;
      const k = 1 - 0.75 * Math.pow(t, 1.6); // 上端渐尖
      p.setXYZ(i, p.getX(i) * k * 0.62, y, p.getZ(i) * k * 0.62);
      const gr = 1 - t; // 基部偏绿
      col.set([0.8 - 0.2 * gr, 0.86 - 0.08 * gr, 0.42 - 0.12 * gr], i * 3); // 黄绿花苞
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.computeVertexNormals();
    return g;
  });
}

export const ORCHID = {
  orchid: {
    name: '蝴蝶兰',
    tag: '精细建模',
    en: 'Phalaenopsis · true 3D',
    cat: 'main',
    defLen: 42,
    colors: ['#f7f4f0', '#f2b6cf', '#c55a9a', '#e9d36a'],
    note: '真 3D 蝴蝶兰切花：拱形花梗，6–8 朵 ≈9 cm 的花朝同一面，顶端花苞渐小；切花不带叶。',
  },
};

function buildOrchid(L, r, color, detail) {
  const seg = detail?.petalScale ?? 1;
  const B = new Builder();
  const pm = petalMaterial(color);
  // 花梗：下 ~50% 直立，之后拱起、外伸、末端下垂（在 YZ 平面）
  const P = (y, z) => V3((r() - 0.5) * 0.3, y * L, z * L);
  const pts = [V3(0, -0.4, 0), V3(0, 0.25 * L, 0.0), P(0.48, 0.03), P(0.62, 0.1), P(0.7, 0.22), P(0.7, 0.36), P(0.64, 0.5), P(0.55, 0.6)];
  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
  B.add(taperTube(curve, t => 0.3 - 0.15 * t, Math.max(30, Math.round(70 * seg)), 8), stemMat);
  const parts = bloomParts(seg);
  const nOpen = (detail?.tier === 'low' ? 6 : 7) + (r() < 0.5 ? 0 : 1) - (detail?.tier === 'low' ? 1 : 0);
  const t0 = 0.5, t1 = 0.9;
  const headPoints = [];
  const X = V3(1, 0, 0);
  for (let i = 0; i < nOpen; i++) {
    const t = t0 + (t1 - t0) * (i / Math.max(1, nOpen - 1)) * (1 - 0.04 * i / nOpen);
    const p = curve.getPointAt(t), tg = curve.getTangentAt(t);
    // 弯曲平面内垂直于茎的方向（指向拱外侧 = 上方）
    const nrm = new THREE.Vector3().crossVectors(tg, X).normalize();
    if (nrm.y < 0) nrm.negate();
    const side = i % 2 ? -1 : 1;
    const sc = 1.1 * (1 - 0.18 * (i / Math.max(1, nOpen - 1)));
    // 花梗（子房）：从茎上伸出 ~3 cm，弯向观者（-X）再转向花
    const ped = 2.4 * sc;
    const end = p.clone().addScaledVector(nrm, side * ped * 0.55).addScaledVector(tg, ped * 0.55).add(V3(-ped * 0.75, 0, 0));
    const mid = p.clone().addScaledVector(nrm, side * ped * 0.35).addScaledVector(tg, ped * 0.25).add(V3(-ped * 0.2, 0, 0));
    B.add(taperTube(new THREE.CatmullRomCurve3([p, mid, end]), k => 0.11 - 0.03 * k, 8, 5), pedMat);
    // 花框架：面朝 -X（略带 +Z 外向、微仰正对镜头），背萼朝上（预留向地性偏角抵消斜插下垂）；交替轻微偏转
    const face = V3(-1, 0.18 + 0.04 * (r() - 0.5), 0.14 + 0.08 * side).normalize();
    const up0 = V3(0, 1, -0.32).addScaledVector(tg, 0.12 * side);
    const up = up0.addScaledVector(face, -up0.dot(face)).normalize();
    const xAx = new THREE.Vector3().crossVectors(up, face);
    const roll = (r() - 0.5) * 0.14;
    const F = new THREE.Matrix4().makeBasis(xAx, up, face).setPosition(end.clone().addScaledVector(face, 0.35))
      .multiply(rotZ(roll)).multiply(new THREE.Matrix4().makeScale(sc, sc, sc));
    addBloom(B, F, parts, pm);
    headPoints.push({ p: end.clone(), r: 4.6 * sc });
  }
  // 顶端花苞 2–3 个，渐小
  const nBud = detail?.tier === 'low' ? 2 : 3;
  for (let i = 0; i < nBud; i++) {
    const t = 0.93 + i * 0.03;
    const p = curve.getPointAt(Math.min(1, t)), tg = curve.getTangentAt(Math.min(1, t));
    const nrm = new THREE.Vector3().crossVectors(tg, X).normalize();
    const side = i % 2 ? -1 : 1;
    const s = [1.5, 1.15, 0.8][i];
    const d = nrm.clone().multiplyScalar(side * 0.9).add(tg).add(V3(-0.7, 0, 0)).normalize();
    const end = p.clone().addScaledVector(d, 1.6 * s);
    B.add(taperTube(new THREE.LineCurve3(p, end), () => 0.08, 2, 5), pedMat);
    const q = new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), d);
    B.add(budGeo(seg), budMat, new THREE.Matrix4().compose(end.clone().addScaledVector(d, s * 0.9), q, V3(s, s, s)));
  }
  return { B, head: headPoints[0].p.clone(), headPoints, headR: 6, stemR: 0.3, stats: { open: nOpen, buds: nBud, leaves: 0 }, pm };
}

export function buildOrchidPlant(type, length, seed, color, detail) {
  const def = ORCHID[type] || ORCHID.orchid;
  const res = buildOrchid(length || def.defLen, rng((seed || 1) >>> 0), color || def.colors[0], detail);
  const g = res.B.build();
  g.userData = {
    head: res.head, headR: res.headR, stemR: res.stemR, stemMat, accent: [res.pm], type,
    headPoints: res.headPoints, stats: res.stats, faceAxis: [-1, 0, 0], detailTier: detail?.tier || 'high',
  };
  g.traverse(o => {
    if (!o.isMesh) return;
    if (o.material === lipMat || o.material === calliMat || o.material === columnMat) {
      o.receiveShadow = false;
      o.renderOrder = 1;
      if (detail?.castShadowSmall === false || o.material !== lipMat) o.castShadow = false;
    }
  });
  return g;
}
