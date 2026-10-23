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
const calliMat = new THREE.MeshStandardMaterial({ color: 0xf5b800, roughness: 0.4, vertexColors: true, emissive: 0x6a4000, emissiveIntensity: 0.35 });
const budMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.45, vertexColors: true, emissive: 0x2a3008, emissiveIntensity: 0.6 });
const columnMat = new THREE.MeshStandardMaterial({ color: 0xfbf8f2, roughness: 0.45, vertexColors: true, emissive: 0x2a2824 });

function petalMaterial(color) {
  const m = new THREE.MeshPhysicalMaterial({
    // 蜡质半透明：低粗糙 + 薄清漆高光 + 柔光 sheen；emissive 模拟透光（次表面）提亮到照片的纯白
    color, vertexColors: true, roughness: 0.42, sheen: 0.8, sheenRoughness: 0.35,
    sheenColor: new THREE.Color(0xffffff), clearcoat: 0.25, clearcoatRoughness: 0.5,
    emissive: new THREE.Color(color), emissiveIntensity: 0.72, side: THREE.FrontSide,
  });
  applyOrganMaps(m, 'petal', 0.22);
  addBacklight(m, 0.4);
  addPaleMix(m);
  return m;
}

/**
 * 一片花被（局部：+Y 为瓣长方向，+Z 朝观者）。
 * width(v)：w0 基部爪宽，最宽处 vMax，圆头 / 尖头由 tipRound 控制。
 * 横向微凹（cup>0 两侧向前翘）、纵向弓起（arch 中段前凸、瓣尖后翻）。
 * 顶点色：基部略暗带乳黄，边缘一圈极淡灰紫（白花在浅背景上靠它和阴影出轮廓）。
 */
function tepalGeo({ len, wid, w0 = 0.18, vMax = 0.55, tipRound = 1, cup = 0.12, arch = 0.1, nu = 12, nv = 12, baseTint = [0.96, 0.95, 0.88], vein = 0.025 }) {
  return paramSurface((u, v, o) => {
    const s = 2 * u - 1, e = Math.abs(s);
    const grow = v < vMax ? Math.sin((Math.PI / 2) * (v / vMax)) : Math.pow(Math.max(0, 1 - ((v - vMax) / (1 - vMax)) ** 2), 0.5 * tipRound);
    const w = (w0 + (1 - w0) * grow) * wid * 0.5;
    const x = s * w;
    const y = v * len;
    const z = cup * wid * e * e * (0.4 + 0.6 * v) + arch * len * Math.sin(Math.PI * v) - arch * len * 0.6 * smooth(0.75, 1, v) * v
      + 0.015 * wid * Math.sin(s * 5 + v * 4) * smooth(0.75, 1, e);
    o.set(x, y, z);
  }, nu, nv, {
    thickness: 0.05,
    color: (u, v, back) => {
      const e = Math.abs(2 * u - 1);
      const base = 1 - smooth(0, 0.28, v);
      const rim = smooth(0.78, 1, Math.max(e, smooth(0.9, 1, v)));
      const vn = 1 - vein * Math.pow(Math.abs(Math.cos(u * Math.PI * 9)), 6) * (1 - rim);
      let c = [1, 1, 1];
      c = c.map((x, i) => x * (1 - base) + baseTint[i] * base);
      c = [c[0] * (1 - 0.05 * rim) * vn, c[1] * (1 - 0.06 * rim) * vn, c[2] * (1 - 0.02 * rim) * vn];
      if (back) c = c.map(x => x * 0.93);
      // 瓣心提白（白花更通透），瓣缘保留淡灰紫，阴影与轮廓靠它
      return paleColor(c, back ? 0 : 0.35 * (1 - rim) * smooth(0.15, 0.45, v));
    },
  });
}

/** 唇瓣：中裂片向下，两侧裂片向前上卷成兜；基部黄、带红紫细纹 */
function lipGeo(seg) {
  return paramSurface((u, v, o) => {
    const s = 2 * u - 1, e = Math.abs(s);
    // 宽度：基部窄，侧裂片处（v≈0.35）宽，中裂片（v>0.55）收窄成菱形
    const w = 0.35 + 1.25 * Math.exp(-(((v - 0.35) / 0.2) ** 2)) + 0.55 * Math.exp(-(((v - 0.78) / 0.14) ** 2));
    const x = s * w * 0.5;
    const y = -v * 2.6;
    const z = 1.5 * e * e * Math.exp(-(((v - 0.35) / 0.25) ** 2)) + 0.25 * Math.sin(Math.PI * v) + 0.35 * smooth(0.7, 1, v);
    o.set(x, y, z);
  }, Math.max(8, Math.round(16 * seg)), Math.max(8, Math.round(16 * seg)), {
    thickness: 0.06,
    color: (u, v, back) => {
      const e = Math.abs(2 * u - 1);
      const yel = Math.min(1, 1.3 * Math.exp(-(((v - 0.33) / 0.24) ** 2)) * (1 - 0.3 * e));
      const stripe = Math.pow(Math.abs(Math.sin(u * Math.PI * 9)), 10) * smooth(0.05, 0.2, v) * (1 - smooth(0.5, 0.65, v));
      let c = [1 - 0.02 * yel, 1 - 0.25 * yel, 1 - 0.98 * yel];
      // 红紫细纹（照片里侧裂片与胼胝体上的品红条纹）
      const st = Math.min(1, stripe * 2.2 + 0.25 * smooth(0.55, 0.8, e) * (1 - smooth(0.5, 0.7, v)));
      c = [c[0] * (1 - st) + 0.78 * st, c[1] * (1 - st) + 0.12 * st, c[2] * (1 - st) + 0.42 * st];
      if (back) c = c.map(x => x * 0.92);
      return c;
    },
  });
}

/** 单朵花的局部几何（中心在原点，花面朝 +Z，背萼朝 +Y），按画质分段 */
function bloomParts(seg) {
  return cachedGeo('bloom' + seg, () => {
    const n = k => Math.max(6, Math.round(k * seg));
    return {
      dorsal: tepalGeo({ len: 4.3, wid: 2.5, w0: 0.22, vMax: 0.5, tipRound: 0.8, cup: 0.18, arch: 0.08, nu: n(16), nv: n(18) }),
      lateral: tepalGeo({ len: 4.1, wid: 2.4, w0: 0.22, vMax: 0.48, tipRound: 0.8, cup: 0.18, arch: 0.07, nu: n(16), nv: n(18) }),
      petal: tepalGeo({ len: 4.6, wid: 5.2, w0: 0.12, vMax: 0.6, tipRound: 1, cup: 0.2, arch: 0.1, nu: n(26), nv: n(22), vein: 0.03 }),
      lip: lipGeo(seg),
    };
  });
}
const rotZ = a => new THREE.Matrix4().makeRotationZ(a);
const tr = (x, y, z) => new THREE.Matrix4().makeTranslation(x, y, z);

function addBloom(B, F, parts, pm) {
  const add = (g, mat, m) => B.add(g, mat, F.clone().multiply(m));
  // 角度从 +Y 起逆时针（rotZ 正角把 +Y 转向 -X）
  const D = Math.PI / 180;
  add(parts.dorsal, pm, tr(0, 0.25, -0.15).multiply(rotZ(0)));
  add(parts.lateral, pm, tr(0, -0.2, -0.2).multiply(rotZ(145 * D)));
  add(parts.lateral, pm, tr(0, -0.2, -0.2).multiply(rotZ(-145 * D)));
  // 宽花瓣：几乎水平、略上扬，压在萼片前面
  add(parts.petal, pm, tr(0, 0.15, 0.05).multiply(rotZ(78 * D)));
  add(parts.petal, pm, tr(0, 0.15, 0.05).multiply(rotZ(-78 * D)));
  add(parts.lip, pm, tr(0, -0.3, 0.55).multiply(new THREE.Matrix4().makeScale(1.4, 1.35, 1.3)));
  // 蕊柱：白色短柱，朝前下方；顶上黄色胼胝体在唇瓣基部
  const col = cachedGeo('column', () => new THREE.CapsuleGeometry(0.2, 0.35, 4, 8));
  add(col, columnMat, tr(0, 0.05, 0.45).multiply(new THREE.Matrix4().makeRotationX(0.9)));
  const cal = cachedGeo('callus', () => new THREE.SphereGeometry(0.32, 10, 8).scale(1.3, 0.8, 0.8));
  add(cal, calliMat, tr(0, -0.85, 1.0).multiply(new THREE.Matrix4().makeScale(1.25, 1.25, 1.25)));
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
    // 花框架：面朝 -X（略带 +Z 外向、微俯视角），背萼朝上；交替轻微偏转
    const face = V3(-1, 0.04 + 0.04 * (r() - 0.5), 0.12 * side + 0.06).normalize();
    const up0 = V3(0, 1, 0).addScaledVector(tg, 0.15 * side);
    const up = up0.addScaledVector(face, -up0.dot(face)).normalize();
    const xAx = new THREE.Vector3().crossVectors(up, face);
    const roll = (r() - 0.5) * 0.2;
    const F = new THREE.Matrix4().makeBasis(xAx, up, face).setPosition(end.clone().addScaledVector(face, 0.3))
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
  if (detail?.castShadowSmall === false) g.traverse(o => { if (o.isMesh && (o.material === calliMat || o.material === columnMat)) o.castShadow = false; });
  return g;
}
