// 真 3D 切花马蹄莲（Zantedeschia）：单片佛焰苞卷成喇叭、中间直立黄色肉穗、光滑无叶的粗茎。
// 单位 cm。花头局部坐标：+Y 为花轴，背脊（尖端所在一侧）在 -Z，喇叭口朝 +Z（斜上）。
// 参考照见 PR 描述（Wikimedia Commons：Z. aethiopica 白、Z. elliottiana 黄、Z. rehmannii 及杂交种粉 / 紫 / 酒红）。
import * as THREE from 'three';
import { Builder, paramSurface, taperTube, naturalCurve, V3, rng, smooth } from '../geom.js';
import { applyOrganMaps, addBacklight } from './petal-material.js';
import { measurePlant, toHex } from '../flowers-next.js';

const mats = new Map();
const cachedMat = (k, f) => mats.get(k) || (mats.set(k, f()), mats.get(k));
const geoCache = new Map();
const cachedGeo = (k, f) => geoCache.get(k) || (geoCache.set(k, f()), geoCache.get(k));
export const callaGeoCacheSize = () => geoCache.size;

/* ---------------- 形态参数（cm） ---------------- */
export const CALLA_SHAPE = Object.freeze({
  baseR: 0.56, // 佛焰苞基部筒半径（与茎顶相接）
  wrapBelow: 0.9, // 佛焰苞筒向下包住茎顶的长度
  wrap: 1.13, // 半展开角 / π：> 1 表示两侧边缘在正面基部互相重叠（卷成筒）
  spiral: 0.075, // 卷筒的螺旋量：右缘在外、左缘在内，重叠处不穿插
  backLen: 10.2, // 背脊中线（不含尖端）沿曲面的长度
  frontLen: 6.6, // 正面（喇叭口最低处）沿曲面的长度
  edgeLen: 3.6, // 两侧边缘（重叠处的边）长度
  tipLen: 1.3, // 尖端额外伸出量
  tipW: 0.34, // 尖端宽度（弧度，越小越尖）
  thickness: 0.06, // 苞片厚度：薄边
  spadixLen: 5.8, // 肉穗长
  spadixR: 0.34, // 肉穗半径
  stemR0: 0.6, // 茎基部半径（直径约 1.2 cm）
  stemR1: 0.5, // 茎顶半径
  headLean: -0.04, // 花轴相对茎顶切线向前倾的角度（弧度）
});
const S = CALLA_SHAPE;

/** 某条经线（角度 th，0 = 背脊，±π = 正面）从基部到苞缘的长度 */
function meridianLen(th) {
  const a = Math.abs(th) / Math.PI;
  // 背脊高、正面低，侧看苞缘是平滑的斜切口；越过正面（|th| > π，基部重叠的两片边缘）继续平滑降到边缘长度
  const k = Math.pow(1 - smooth(0, 1, Math.min(1, a)), 1.25);
  let L = S.frontLen + (S.backLen - S.frontLen) * k;
  L -= (S.frontLen - S.edgeLen) * smooth(0.82, S.wrap, a);
  // 尖端：背脊中线上一个窄的凸起，形成尖头
  L += S.tipLen * Math.exp(-((th / S.tipW) ** 2));
  return L;
}

/**
 * 经线剖面：沿弧长 l 积分与竖直方向的夹角 alpha（向外为正）。
 * 基部是直筒，往上张开成喇叭（正面张得多），离苞缘 1.6 cm 内再向外翻卷（外卷的苞缘 / 反卷的尖端）。
 */
function profileAngle(l, L, front, a) {
  // 下部 3–4 cm 是收紧的筒，往上张开成漏斗：背面开得少，两侧和正面开得多
  const flareMax = 0.5 + 0.36 * front ** 1.6;
  const flare = 0.03 + flareMax * smooth(0.9, 5.2, l) ** 1.2;
  // 苞缘外卷：离苞缘 2 cm 内越卷越多。正面的唇向外下翻成圆卷边，背脊尖端向后反卷
  const curlAmt = 1.3 + 0.5 * front;
  // 基部重叠的两片边缘不外卷（紧贴成筒），只有上方苞缘外卷
  const edgeFade = 1 - 0.75 * smooth(0.9, S.wrap, a);
  const reach = 2.0 + 1.4 * (1 - front); // 背面的「帽檐」向后翻的范围更长
  const curl = curlAmt * edgeFade * smooth(L - reach, L, l) ** 1.7;
  return flare + curl;
}

/** 佛焰苞几何（局部坐标，未缩放）。nu × nv 由画质决定。 */
function spatheGeo(nu, nv) {
  return cachedGeo(`spathe-${nu}x${nv}`, () => {
    const STEPS = 64;
    const rr = new Float32Array(STEPS + 1);
    const yy = new Float32Array(STEPS + 1);
    return paramSurface(
      (u, v, out) => {
        const s = 2 * u - 1;
        // 两侧边缘附近加密（u 方向按余弦扭曲），让卷边和重叠处更圆滑
        const sw = Math.sign(s) * (0.75 * Math.abs(s) + 0.25 * Math.sin((Math.PI / 2) * Math.abs(s)));
        const th = sw * S.wrap * Math.PI;
        const front = 0.5 - 0.5 * Math.cos(Math.min(Math.PI, Math.abs(th)));
        const L = meridianLen(th) + S.wrapBelow;
        // 剖面积分（每个顶点单独积分；几何有缓存，所以只算一次）
        rr[0] = 0;
        yy[0] = -S.wrapBelow;
        for (let i = 1; i <= STEPS; i++) {
          const l = ((i - 0.5) / STEPS) * L - S.wrapBelow;
          const a = profileAngle(Math.max(0, l), L - S.wrapBelow, front, Math.abs(th) / Math.PI);
          rr[i] = rr[i - 1] + (Math.sin(a) * L) / STEPS;
          yy[i] = yy[i - 1] + (Math.cos(a) * L) / STEPS;
        }
        const f = v * STEPS;
        const i0 = Math.min(STEPS - 1, Math.floor(f));
        const t = f - i0;
        const dr = rr[i0] * (1 - t) + rr[i0 + 1] * t;
        const y = yy[i0] * (1 - t) + yy[i0 + 1] * t;
        // 卷筒螺旋：th 越大半径越大（右缘压在左缘外面）
        const rho = (S.baseR + dr) * (1 + S.spiral * (th / Math.PI));
        // 正面开口略向前探：喇叭口中心随高度向 +Z 偏移一点
        // 尖端略偏向一侧（自然的不对称）
        const tipK = Math.exp(-((th / (S.tipW * 1.6)) ** 2)) * smooth(S.backLen - 1, S.backLen + S.tipLen, y + S.wrapBelow);
        out.set(rho * Math.sin(th) + 0.45 * tipK, y, -rho * Math.cos(th));
      },
      nu,
      nv,
      {
        thickness: S.thickness,
        color: (u, v, back) => {
          const s = 2 * u - 1;
          const th = s * S.wrap * Math.PI;
          const L = meridianLen(th) + S.wrapBelow;
          const l = v * L - S.wrapBelow; // 距基部（茎顶）的弧长
          // 纵向脉纹：极淡的细条纹
          const vein = 1 - 0.028 * Math.pow(Math.abs(Math.cos(th * 9)), 10) * smooth(0.5, 3, l);
          // 苞缘略亮（薄、透光）
          const rim = 0.04 * smooth(L - 0.9, L, v * L) * (back ? 0.5 : 1);
          if (!back) {
            // 正面 = 喇叭内侧：喉部偏黄绿、略暗（彩色杂交种的深色喉部）
            const g = 1 - smooth(0.2, 3.4, l);
            const c = [1 - 0.13 * g, 1 - 0.1 * g, 1 - 0.42 * g];
            return c.map((x) => Math.min(1, x * vein + rim));
          }
          // 背面 = 外侧：基部带绿晕（任何花色都是绿色），向上褪成本色。绿晕量编码在 b 分量 > 1 的部分（见 addGreenMix）
          const g = Math.pow(1 - smooth(-0.6, 3.2, l), 1.4);
          const k = Math.min(1, (0.97 + 0.03 * vein) + rim);
          return [k, k, g > 0.002 ? 1 + 0.88 * g : k];
        },
      },
    );
  });
}

/** 肉穗：直立圆柱，基部有短柄、顶端圆钝，表面细颗粒（径向小起伏 + 点状顶点色） */
function spadixGeo(radial, rows) {
  return cachedGeo(`spadix-${radial}x${rows}`, () => {
    const pts = [];
    const len = S.spadixLen;
    const R = S.spadixR;
    const dome = R * 0.95; // 顶端半球段长度
    for (let i = 0; i <= rows; i++) {
      // 前 80% 行均匀铺在柱身，后 20% 行铺在顶端半球（圆钝，不是尖锥）
      const f = i / rows;
      let y;
      let r;
      if (f <= 0.8) {
        y = (f / 0.8) * (len - dome);
        const t = y / len;
        const stipe = 0.6 + 0.4 * smooth(0, 0.14, t); // 基部短柄略细
        r = R * stipe * (1 - 0.14 * smooth(0.3, 1, t));
      } else {
        const a = ((f - 0.8) / 0.2) * (Math.PI / 2);
        y = len - dome + Math.sin(a) * dome;
        r = R * 0.86 * Math.cos(a);
      }
      pts.push(new THREE.Vector2(Math.max(0.0001, r), y));
    }
    const g = new THREE.LatheGeometry(pts, radial);
    const p = g.attributes.position;
    const col = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const y = p.getY(i);
      const z = p.getZ(i);
      const ang = Math.atan2(z, x);
      // 小花密集排列的颗粒：两组螺旋交错成网点
      const n = Math.sin(ang * 17 + y * 15) * Math.sin(ang * 17 - y * 15);
      const k = 1 + 0.025 * n * smooth(0.2, 0.9, y);
      p.setXYZ(i, x * k, y, z * k);
      const b = 0.84 + 0.16 * (0.5 + 0.5 * n);
      // 下段（雌花）偏浅绿黄，上段（雄花、花粉）偏橙黄
      const lower = 1 - smooth(0.2, 1.6, y);
      const upper = smooth(len * 0.45, len, y);
      col.set([b * (1 - 0.12 * lower), b * (0.98 - 0.1 * upper + 0.02 * lower), b * (1 - 0.3 * upper + 0.2 * lower)], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.computeVertexNormals();
    return g;
  });
}

/* ---------------- 材质 ---------------- */
const SPATHE_GREEN = new THREE.Color(0x86ad5e);
/**
 * 顶点色解码：各分量 ≤ 1 的部分照常相乘；b 分量超出 1 的部分（0–1）是「绿晕量」，把颜色向固定的苞基绿混合。
 * 这样换色（material.color）只改苞片本色，佛焰苞外侧基部始终是绿色渐变（真花的样子）。
 * 与 addBacklight 的 onBeforeCompile 串联，program 缓存键包含两者。
 */
function addGreenMix(material) {
  const previous = material.onBeforeCompile;
  const previousKey = material.customProgramCacheKey;
  material.onBeforeCompile = (shader, renderer) => {
    if (previous) previous.call(material, shader, renderer);
    shader.uniforms.spatheGreen = { value: SPATHE_GREEN };
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 spatheGreen;')
      .replace(
        '#include <color_fragment>',
        `#if defined( USE_COLOR )
  float greenAmount = clamp(vColor.b - 1.0, 0.0, 1.0);
  diffuseColor.rgb *= min(vColor.rgb, vec3(1.0));
  diffuseColor.rgb = mix(diffuseColor.rgb, spatheGreen, greenAmount);
#endif`,
      );
  };
  material.customProgramCacheKey = () => `${previousKey ? previousKey.call(material) : ''}|calla-green`;
  return material;
}

function spatheMat(color) {
  const c = new THREE.Color(color);
  const m = new THREE.MeshPhysicalMaterial({
    color: c,
    vertexColors: true,
    roughness: 0.4,
    sheen: 0.5,
    sheenRoughness: 0.45,
    sheenColor: c.clone().lerp(new THREE.Color(0xffffff), 0.45),
    emissive: c.clone(),
    emissiveIntensity: 0.045, // setHeadColor 会把颜色写进 emissive，必须很低
    side: THREE.FrontSide,
  });
  applyOrganMaps(m, 'petal', 0.22);
  addBacklight(m, 0.3);
  addGreenMix(m);
  m.userData.role = 'petal';
  m.userData.owned = true;
  return m;
}
const spadixMat = () =>
  cachedMat('spadix', () => {
    const m = new THREE.MeshStandardMaterial({
      color: 0xf2c230,
      roughness: 0.78,
      vertexColors: true,
      emissive: 0xc08a10,
      emissiveIntensity: 0.22, // 在喉部阴影里仍保持亮黄
    });
    m.userData.role = 'spadix';
    return m;
  });
const stemMat = () =>
  cachedMat('stem', () => {
    const m = new THREE.MeshStandardMaterial({ color: 0x6f9a48, roughness: 0.42, vertexColors: true });
    applyOrganMaps(m, 'leaf', 0.08); // 只借一点细微法线起伏；茎本身光滑
    m.map = null;
    m.userData.role = 'stem';
    return m;
  });

/* ---------------- 整枝 ---------------- */
function segs(detail) {
  const ps = detail?.petalScale ?? 1;
  return {
    nu: Math.max(24, Math.round(84 * ps)),
    nv: Math.max(16, Math.round(56 * ps)),
    spRad: Math.max(12, Math.round(34 * ps)),
    spRows: Math.max(14, Math.round(44 * ps)),
    stemT: Math.max(20, Math.round(44 * ps)),
    stemR: Math.max(8, Math.round(14 * ps)),
  };
}

function buildCalla(length, random, color, detail) {
  const g = segs(detail);
  const sm = stemMat();
  const pm = spatheMat(color);
  // 茎：光滑、无叶、无节；轻微自然弯曲，默认弯向 +Z（喇叭口朝观者）
  const stemLen = Math.max(18, length - 1);
  const curve = naturalCurve(stemLen, random, {
    bend: 0.04,
    phase: Math.PI / 2 + (random() - 0.5) * 0.7,
    wobble: 0.006,
  });
  const stemColor = (t) => {
    const k = 0.9 + 0.1 * t; // 下部略深、靠花头略浅
    return [k * 0.97, k, k * 0.92];
  };
  const SB = new Builder();
  SB.add(taperTube(curve, (t) => S.stemR0 + (S.stemR1 - S.stemR0) * t, g.stemT, g.stemR, { color: stemColor }), sm);
  const group = SB.build();

  // 花头：花轴 = 茎顶切线向弯曲方向再前倾 headLean；局部 +Z（喇叭口）朝弯曲方向
  const top = curve.getPointAt(1);
  const tan = curve.getTangentAt(1).normalize();
  const lean = V3(tan.x, 0, tan.z);
  if (lean.lengthSq() < 1e-4) lean.set(0, 0, 1);
  lean.normalize();
  const yAxis = tan.clone().addScaledVector(lean, Math.tan(S.headLean)).normalize();
  const zAxis = lean.clone().addScaledVector(yAxis, -lean.dot(yAxis)).normalize();
  const xAxis = new THREE.Vector3().crossVectors(yAxis, zAxis).normalize();
  const head = new THREE.Group();
  head.name = 'flowerHead';
  head.userData.role = 'head';
  head.userData.baseScale = 1;
  head.userData.attachment = [top.x, top.y, top.z];
  head.position.copy(top);
  head.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(xAxis, yAxis, zAxis));
  group.add(head);

  const HB = new Builder();
  HB.add(spatheGeo(g.nu, g.nv), pm);
  // 肉穗：从筒底立起，偏背脊一侧，略向前倾，长约为佛焰苞的一半
  const spM = new THREE.Matrix4()
    .makeTranslation(0, -0.35, -0.12)
    .multiply(new THREE.Matrix4().makeRotationX(0.1));
  HB.add(spadixGeo(g.spRad, g.spRows), spadixMat(), spM);
  const hb = HB.build();
  while (hb.children.length) head.add(hb.children[0]);
  if (detail?.castShadowSmall === false) {
    head.traverse((o) => {
      if (o.isMesh && o.material === spadixMat()) o.castShadow = false;
    });
  }
  // 花头局部包围盒（setHeadScale / syncHeadPoint 用）
  const box = new THREE.Box3();
  for (const o of head.children) {
    o.geometry.computeBoundingBox();
    box.union(o.geometry.boundingBox);
  }
  head.userData.kind = 'open';
  head.userData.localCenter = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  head.userData.localRadius = 0.5 * Math.max(size.x, size.y, size.z);
  return { group, head, pm, sm, headR: 4.6, stemR: S.stemR0 };
}

export const CALLA = {
  calla: {
    tag: '精细建模',
    note:
      '马蹄莲（Zantedeschia）真 3D 精细建模：单片佛焰苞基部卷成筒、向上张成喇叭，苞缘外卷，背脊尖端反卷；' +
      '中间直立黄色肉穗；茎光滑无叶（切花马蹄莲的茎上不带叶）。5 色可换：白（Z. aethiopica）与黄 / 粉 / 紫 / 酒红杂交种。' +
      '实物花头高约 11–13 cm，茎粗约 1.2 cm。',
  },
};

const triCount = (root) => {
  let n = 0;
  root.traverse((o) => {
    if (o.isMesh) n += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3;
  });
  return n;
};

/** 与 flowers-next.js 的 buildFlower 返回同样结构（含花头子 Group），buildPlant 之后再 flattenPlant */
export function buildCallaPlant(type, length, seed, color, detail) {
  const len = length || 52;
  const s = (seed ?? 1) >>> 0;
  const hex = toHex(color || '#f6f3ee');
  const r = buildCalla(len, rng(s), hex, detail);
  const g = r.group;
  g.userData = {
    head: new THREE.Vector3(),
    headR: r.headR,
    headR0: r.headR,
    stemR: r.stemR,
    stemMat: r.sm,
    accent: [r.pm],
    heads: [r.head],
    headScale: 1,
    headColor: hex,
    preset: null,
    type,
    length: len,
    seed: s,
    height: 0,
    bbox: null,
    detailTier: detail?.tier || 'high',
  };
  // 花头中心（根坐标）
  g.updateWorldMatrix(true, true);
  g.userData.head.copy(r.head.localToWorld(r.head.userData.localCenter.clone()));
  measurePlant(g);
  g.userData.stats = { spathes: 1, spadix: 1, leaves: 0, heads: 1, triangles: triCount(g) };
  return g;
}
