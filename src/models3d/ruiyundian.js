// 真 3D「瑞云殿」大菊（匙管 / 钩瓣型单头大菊），白、粉两款。1 unit = 1 cm，原点为茎基，+Y 向上。
// 形态依据（参考图描述见 PR）：
// - 花径约 17 cm，整体是蓬松的球 / 半球，正中露出一个小花心（白款绿、粉款黄）。
// - 花瓣约 300 枚（高档），按黄金角螺旋从花心向外排，分三类：
//   内层短瓣向心抱合；中层斜向外上、瓣端卷成大钩；外层长瓣近水平伸出后下垂，瓣端卷成钩或螺旋圈，长短参差。
// - 每枚花瓣是有宽度的带状管瓣：横截面 U 形浅槽（槽口朝卷曲中心），根窄、端部略宽成匙形，丝光材质。
// - 茎直立、顶端略弯让花头斜向外；叶互生（2/5 叶序），深裂菊叶（羽状 5 裂，裂片带钝齿）。
// 骨架（导出名、userData 结构）最初由 Codex gpt-6.1-sol 生成，几何部分由人工重写，见 PR。
import * as THREE from 'three';
import { Builder, paramSurface, taperTube, matAlong, matYawPitch, V3, rng, smooth } from '../geom.js';
import { applyOrganMaps, addBacklight } from './petal-material.js';

const TAU = Math.PI * 2;
const GOLDEN = Math.PI * (3 - Math.sqrt(5));
const lerp = (a, b, t) => a + (b - a) * t;

// 共用材质：茎 / 叶 / 花心按模块共享，不进 accent（换色不碰它们）；花瓣每枝一份
const stemMat = new THREE.MeshStandardMaterial({ color: 0x5f8a52, roughness: 0.7, vertexColors: true });
const leafMat = new THREE.MeshStandardMaterial({
  color: 0x3c6b3c,
  roughness: 0.62,
  vertexColors: true,
  side: THREE.DoubleSide,
});
applyOrganMaps(leafMat, 'leaf', 0.45);
const centerMats = {
  white: new THREE.MeshStandardMaterial({ color: 0x8fb34a, roughness: 0.8, vertexColors: true }),
  pink: new THREE.MeshStandardMaterial({ color: 0xd9a732, roughness: 0.8, vertexColors: true }),
};

/** 两款的形态差别：白款钩更大、卷圈更多；粉款钩小、瓣尖略深 */
const VARIANT = {
  white: { curl: 1, tipDark: 0, center: 'white' },
  pink: { curl: 0.55, tipDark: 0.16, center: 'pink' },
};

/* ---------------- 花瓣 ---------------- */

/**
 * 一枚带状管瓣，直接在花头局部坐标（花托中心为原点，+Y 为花轴）生成。
 * 中线在「径向-花轴」平面内用转角积分：a 为与花轴的夹角（0 向上，π/2 水平，π 向下）。
 * 瓣身曲率 bend（rad/cm，正值向花轴收），末端 curl（总转角，正值先向外再向上卷、负值向下卷）卷成半径 rad 的圈。
 * o: { phi, r0, y0, a0, len, bend, curl, rad, wid, nu, nv, tipDark, drift }
 */
export function quillPetal(o) {
  const curlLen = Math.min(o.len * 0.7, Math.abs(o.curl) * o.rad);
  const bodyLen = o.len - curlLen;
  const kc = curlLen > 0 ? o.curl / curlLen : 0;
  // 细步积分中线，同时按曲率累积行权重：卷曲段行更密
  const M = 160;
  const R = new Float32Array(M + 1);
  const Y = new Float32Array(M + 1);
  const A = new Float32Array(M + 1);
  const T = new Float32Array(M + 1); // 已卷过的角度（用于螺旋侧移）
  const W = new Float32Array(M + 1);
  R[0] = o.r0;
  Y[0] = o.y0;
  A[0] = o.a0;
  const ds = o.len / M;
  for (let i = 1; i <= M; i++) {
    const s = (i - 0.5) * ds;
    const k = s < bodyLen ? -o.bend : -kc; // a 减小 = 向花轴（向上）转
    A[i] = A[i - 1] + k * ds;
    const a = (A[i] + A[i - 1]) / 2;
    R[i] = R[i - 1] + Math.sin(a) * ds;
    Y[i] = Y[i - 1] + Math.cos(a) * ds;
    T[i] = T[i - 1] + (s < bodyLen ? 0 : Math.abs(kc) * ds);
    W[i] = W[i - 1] + ds * (1 + 1.6 * Math.abs(k));
  }
  // 行 j → 细步索引（等权重）
  const rowAt = (v) => {
    const target = v * W[M];
    let lo = 0;
    let hi = M;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (W[mid] < target) lo = mid;
      else hi = mid;
    }
    const t = W[hi] > W[lo] ? (target - W[lo]) / (W[hi] - W[lo]) : 0;
    return [lo, hi, t];
  };
  const cp = Math.cos(o.phi);
  const sp = Math.sin(o.phi);
  const sign = Math.sign(o.curl) || 1;
  const surf = (u, v, out) => {
    const [i0, i1, t] = rowAt(v);
    const r = lerp(R[i0], R[i1], t);
    const y = lerp(Y[i0], Y[i1], t);
    const a = lerp(A[i0], A[i1], t);
    const tw = lerp(T[i0], T[i1], t);
    const sl = (i0 + t) / M; // 弧长比例
    const s = 2 * u - 1;
    // 宽度：根部窄（瓣爪），向上展开，端部略收成圆匙
    const w = o.wid * (0.35 + 0.65 * smooth(0, 0.2, sl)) * (1 - 0.45 * smooth(0.93, 1, sl) * s * s);
    // U 形槽：两缘向卷曲中心翘起
    const cup = w * 0.32 * s * s * smooth(0.05, 0.25, sl);
    const nr = -Math.cos(a) * sign;
    const ny = Math.sin(a) * sign;
    const rr = r + nr * cup;
    const yy = y + ny * cup;
    const lat = (s * w) / 2 + o.drift * tw;
    out.set(rr * cp - lat * sp, yy, rr * sp + lat * cp);
  };
  return paramSurface(surf, o.nu, o.nv, {
    thickness: 0,
    color: (u, v) => {
      const k = (0.88 + 0.12 * smooth(0, 0.35, v)) * (1 - o.tipDark * smooth(0.6, 1, v));
      return [k, k, k];
    },
  });
}

/* ---------------- 花心 ---------------- */

function centerGeo() {
  // 微凸的管状小花盘：半球上加细小颗粒起伏
  const g = new THREE.SphereGeometry(0.8, 18, 7, 0, TAU, 0, Math.PI / 2);
  const p = g.attributes.position;
  const col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const bump = 1 + 0.06 * Math.sin(x * 23) * Math.sin(z * 23);
    p.setXYZ(i, x * bump, y * 0.55 * bump, z * bump);
    const k = 0.75 + 0.25 * (y / 0.8);
    col.set([k, k, k], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

/* ---------------- 叶 ---------------- */

/** 深裂菊叶：羽状 5 裂（两对侧裂片 + 顶裂片），裂片带钝齿；叶柄约占 18%。局部 +Y 为叶尖，+Z 为正面。 */
function leafGeo(len, wid, detail = 1) {
  const n = Math.max(28, Math.round(56 * detail));
  const half = (v) => {
    if (v < 0.18) return 0.07 + 0.05 * (v / 0.18);
    const q = (v - 0.18) / 0.82;
    const env = Math.sin(Math.PI * Math.pow(q, 0.8)) * (1 - 0.2 * q);
    // 三段裂片（下对、中对、顶裂）之间的深缺刻
    const lobe = Math.pow(Math.abs(Math.sin(Math.PI * 2.5 * q + 0.15)), 0.55);
    const teeth = 0.06 * Math.abs(Math.sin(Math.PI * 9 * q));
    return Math.max(0.06, env * (0.28 + 0.72 * lobe) - teeth * env);
  };
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  for (let i = 0; i <= n; i++) shape.lineTo(half(i / n) * wid, (i / n) * len);
  for (let i = n; i >= 0; i--) shape.lineTo(-half(i / n) * wid, (i / n) * len);
  const g = new THREE.ShapeGeometry(shape, 1);
  const p = g.attributes.position;
  const uv = new Float32Array(p.count * 2);
  const col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const v = y / len;
    // 叶片向下拱、两侧略上翻，中脉下凹
    const z = -0.22 * len * v * v + 0.12 * (x * x) / wid - 0.05 * Math.exp(-((x / 0.08) ** 2));
    p.setXYZ(i, x, y, z);
    uv.set([x / wid + 0.5, v], i * 2);
    const vein = Math.exp(-((x / 0.06) ** 2));
    const k = 0.78 + 0.22 * v;
    col.set([k * (0.85 + 0.25 * vein), k * (0.95 + 0.1 * vein), k * (0.85 + 0.2 * vein)], i * 3);
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

/* ---------------- 整枝 ---------------- */

function stemCurve(len, random) {
  // 直立，顶端 1/5 弯向一侧，让花头斜向外约 22°
  const side = random() * TAU;
  const dx = Math.cos(side);
  const dz = Math.sin(side);
  const pts = [];
  for (let i = 0; i <= 8; i++) {
    const t = i / 8;
    const bend = 0.12 * len * Math.pow(Math.max(0, t - 0.55) / 0.45, 2);
    const wob = 0.25 * Math.sin(t * 7 + side);
    pts.push(V3(dx * bend + wob * dz * 0.4, t * len, dz * bend - wob * dx * 0.4));
  }
  return new THREE.CatmullRomCurve3(pts, false, 'centripetal');
}

/** 每枚花瓣的参数：f 为螺旋序号比例（0 花心 → 1 最外） */
function petalParams(f, phi, random, vary, tier) {
  const nu = 3;
  const nvs = tier === 'high' ? [8, 14, 20] : tier === 'medium' ? [7, 12, 17] : [5, 9, 13];
  const jitter = (a) => (random() - 0.5) * a;
  const r0 = 0.95 + 0.7 * Math.sqrt(f);
  const y0 = 0.5 - 1.2 * f * f;
  if (f < 0.25) {
    // 内层：短匙管，向心抱合，钩尖压向花心
    const q = f / 0.25;
    return {
      phi, r0, y0, nu, nv: nvs[0],
      a0: 0.3 + 0.3 * q + jitter(0.12),
      len: 3.4 + 2.6 * q + jitter(0.5),
      bend: 0.1,
      curl: (1.4 + 1.0 * random()) * (0.6 + 0.4 * vary.curl),
      rad: 0.55 + 0.2 * q,
      wid: 0.52 + 0.16 * q,
      drift: 0.04,
    };
  }
  if (f < 0.7) {
    // 中层：斜向外上，瓣端卷成大钩（白款多向外下卷，粉款向内收成爪）
    const q = (f - 0.25) / 0.45;
    const out = vary.curl > 0.8 ? random() < 0.6 : random() < 0.25;
    const mag = (out ? 3.4 + 2.2 * random() : 2.4 + 1.4 * random()) * vary.curl;
    return {
      phi, r0, y0, nu, nv: nvs[1],
      a0: 0.3 + 1.0 * q + jitter(0.2),
      len: 5.8 + 3.0 * q + jitter(1.2),
      bend: 0.02 - 0.08 * q,
      curl: out ? -mag : mag,
      rad: 0.8 + 0.35 * random(),
      wid: 0.68 + 0.14 * q,
      drift: 0.06,
    };
  }
  // 外层：近水平伸出后下垂，长短参差，瓣端卷成钩 / 螺旋圈
  const q = (f - 0.7) / 0.3;
  const long = random();
  return {
    phi, r0, y0, nu, nv: nvs[2],
    a0: 1.2 + 0.6 * q + jitter(0.25),
    len: 6.5 + 5.5 * long * long + 1.5 * q,
    bend: -(0.08 + 0.08 * random()),
    curl: (3.2 + 3.6 * random()) * (0.45 + 0.55 * vary.curl),
    rad: 0.7 + 0.35 * random(),
    wid: 0.72 + 0.16 * random(),
    drift: 0.09,
  };
}

function buildRuiyundian(length, random, color, detail, variant) {
  const ps = detail?.petalScale ?? 1;
  const ls = detail?.leafScale ?? 1;
  const tier = detail?.tier || 'high';
  const vary = VARIANT[variant];
  const B = new Builder();
  // 花头最高点约在茎顶上 6 cm，与 defLen 同口径
  // 修复：原先下限 24（即枝长 < 30 时茎长不变），摆进矮器皿后默认枝长 ~21，导致加减高度都无效、误报「接近水平」
  const stemLen = Math.max(4, length - 6);
  const stem = stemCurve(stemLen, random);
  B.add(
    taperTube(stem, (t) => 0.28 - 0.06 * t, Math.max(16, Math.round(30 * ps)), 8, {
      color: (t) => [0.85 + 0.15 * t, 0.9 + 0.1 * t, 0.85 + 0.15 * t],
    }),
    stemMat,
  );

  const petalMat = new THREE.MeshPhysicalMaterial({
    color,
    vertexColors: true,
    roughness: 0.4,
    sheen: 0.55,
    sheenRoughness: 0.4,
    sheenColor: new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.45),
    clearcoat: 0.25,
    clearcoatRoughness: 0.35,
    side: THREE.DoubleSide,
    // setPlantColor 会同时写 emissive，强度保持很低
    emissive: new THREE.Color(color),
    emissiveIntensity: 0.03,
  });
  petalMat.userData.role = 'petal';
  petalMat.userData.owned = true;
  applyOrganMaps(petalMat, 'petal', 0.25);
  addBacklight(petalMat, 0.3);

  // 花头：沿茎顶切线
  const top = stem.getPointAt(1);
  const H = matAlong(top, stem.getTangentAt(1), random() * TAU);
  const N = tier === 'high' ? 300 : tier === 'medium' ? 270 : 210;
  let petals = 0;
  for (let k = 0; k < N; k++) {
    const f = (k + 0.5) / N;
    const phi = k * GOLDEN + (random() - 0.5) * 0.08;
    const o = petalParams(f, phi, random, vary, tier);
    o.tipDark = vary.tipDark;
    B.add(quillPetal(o), petalMat, H);
    petals++;
  }
  B.add(centerGeo(), centerMats[vary.center], H.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0.35, 0)));

  // 叶：互生，2/5 叶序，只长在茎的中上段（下段插在瓶里会被摘）
  const leafCount = Math.max(3, Math.round(6 * ls));
  const yaw0 = random() * TAU;
  let leaves = 0;
  for (let i = 0; i < leafCount; i++) {
    const t = 0.38 + (0.42 * i) / Math.max(1, leafCount - 1);
    const p = stem.getPointAt(t);
    const up = 1 - i / Math.max(1, leafCount - 1);
    const len = 6.5 + 3 * up + random();
    const geo = leafGeo(len, len * 0.36, ls);
    B.add(geo, leafMat, matYawPitch(p, yaw0 + i * TAU * 0.4, 0.75 + 0.2 * random(), 0, 1));
    leaves++;
  }

  return {
    B,
    head: V3(0, 2.2, 0).applyMatrix4(H),
    headR: 8.5,
    stemR: 0.28,
    accent: [petalMat],
    smallMats: [leafMat],
    stats: { heads: 1, petals, leaves },
  };
}

const NOTE_COMMON = '单头匙管 / 钩瓣型大菊，花径约 17 cm：约 300 枚带状管瓣按螺旋排开，内层向心抱合，中层瓣端卷成大钩，'
  + '外层长瓣下垂、瓣尖卷成钩或螺旋圈；茎上互生深裂菊叶。';

export const RUIYUNDIAN = {
  ruiyundian_white: {
    name: '瑞云殿（白）',
    tag: '精细建模',
    en: 'Ruiyundian mum · white · true 3D',
    cat: 'main',
    defLen: 50,
    colors: ['#f7f5ee', '#f4d7e8', '#eab3d8'],
    colorNames: ['白色', '浅粉', '粉色'],
    note: NOTE_COMMON + '白款：纯白丝光，绿色小花心，钩卷更多。',
  },
  ruiyundian_pink: {
    name: '瑞云殿（粉）',
    tag: '精细建模',
    en: 'Ruiyundian mum · pink · true 3D',
    cat: 'main',
    defLen: 50,
    colors: ['#eab3d8', '#f4d7e8', '#d98fbe'],
    colorNames: ['粉色', '浅粉', '深粉'],
    note: NOTE_COMMON + '粉款：浅粉，瓣尖略深，黄色小花心，钩较小。',
  },
};

export function buildRuiyundianPlant(type, length, seed, color, detail) {
  const def = RUIYUNDIAN[type] || RUIYUNDIAN.ruiyundian_white;
  const variant = type === 'ruiyundian_pink' ? 'pink' : 'white';
  const r = buildRuiyundian(length || def.defLen, rng((seed || 1) >>> 0), color || def.colors[0], detail, variant);
  const g = r.B.build();
  g.userData = {
    head: r.head,
    headR: r.headR,
    stemR: r.stemR,
    stemMat,
    accent: r.accent,
    type,
    stats: r.stats,
    detailTier: detail?.tier || 'high',
    flattened: true,
    heads: [],
  };
  if (detail?.castShadowSmall === false) {
    g.traverse((o) => {
      if (o.isMesh && r.smallMats.includes(o.material)) o.castShadow = false;
    });
  }
  return g;
}
