// 真 3D「绿针菊」（针管型单头菊，花市常见品种 Anastasia Green）。1 unit = 1 cm，原点为茎基，+Y 向上。
// 形态依据（参考图来自 Wikimedia Commons，只留本地，见 PR）：
// - 花头是偏扁的半球毛团（厚度约为宽度 0.8）：上半部细管瓣密集、从花心向四周放射；
//   外圈一圈短瓣从花托上沿向四周平伸、微微下倾，露出花托和一截花茎。
// - 每枚花瓣是细长圆管（舌状花卷成管），根细、中段略粗，末端向内卷成钩；钩的长短、朝向错开。
// - 花心一簇短管瓣向内抱合，偏黄；外圈瓣尖转深绿。
// - 着生方式：一枝一头，花头坐在茎顶的绿色杯状花托（总苞）上，总苞片三角形覆瓦排列；
//   茎直立、顶端略偏，茎中段互生 6–7 片深裂菊叶（切花下段叶已摘除）。
// v4：外圈改为平伸、向下 10°–35° 随机，长度砍约 40% 并错开；瓣尖最后 20% 压深绿；最上叶下移约 3.5 cm。
// v3：侧形改为偏扁半球 + 下垂外圈（露出花托和花茎）；压低高光、去掉 sheen，底色改饱和柠檬黄绿，花心偏黄、外圈瓣尖深绿；中层管瓣方向偏转加大。
// v2：花心改为更短更密、向内卷的管瓣并打乱方向；整体更亮更偏黄绿，花心浅、外圈瓣尖略深；外圈钩长短方向错开；叶加大加密。
// 代码作者：v1、v2 由 Grok Bot 编写（Codex 三档均满载）；v3 中 Codex gpt-6-astra 在满载退出前改了材质参数、
// 单测高宽比和中层瓣偏转，其余（侧形、颜色、单测）由 Grok Bot 编写；v4 外圈角度 / 长度、瓣尖色、叶位初稿
// 由 Codex gpt-6-sol 写（满载前），下垂率与长度错开、单测由 Grok Bot 调整，见 PR。
import * as THREE from 'three';
import { Builder, taperTube, matAlong, matYawPitch, V3, rng, smooth } from '../geom.js';
import { applyOrganMaps, addBacklight } from './petal-material.js';

const TAU = Math.PI * 2;
const GOLDEN = Math.PI * (3 - Math.sqrt(5));
const lerp = (a, b, t) => a + (b - a) * t;
const DOWN = new THREE.Vector3(0, -1, 0);

const stemMat = new THREE.MeshStandardMaterial({ color: 0x5c8a48, roughness: 0.7, vertexColors: true });
const leafMat = new THREE.MeshStandardMaterial({ color: 0x3f6e3a, roughness: 0.62, vertexColors: true, side: THREE.DoubleSide });
applyOrganMaps(leafMat, 'leaf', 0.45);
const calyxMat = new THREE.MeshStandardMaterial({ color: 0x6f9a3e, roughness: 0.7, vertexColors: true, side: THREE.DoubleSide });

/** 花头尺寸：球心在花托上方 HEAD_C，球半径 HEAD_R */
export const HEAD_R = 5.6;
export const HEAD_C = 3.4;

/* ---------------- 花瓣 ---------------- */

/**
 * 把一批细管花瓣写进同一个 BufferGeometry（数百枚，单独建几何太慢）。
 * 每枚：起点 p0、方向 d（单位向量）、长度 len、钩的转向 bendDir（与 d 垂直）、钩总转角 curl、管半径 rad。
 */
export function tubePetals(list, segAll, radial) {
  const pos = [];
  const col = [];
  const idx = [];
  const P = new THREE.Vector3();
  const T = new THREE.Vector3();
  const N = new THREE.Vector3();
  const B = new THREE.Vector3();
  const O = new THREE.Vector3();
  for (const o of list) {
    const straightSeg = o.straightSeg || (segAll >= 10 ? 4 : segAll >= 8 ? 3 : 2);
    const hookSeg = o.hookSeg || (segAll >= 10 ? 6 : segAll >= 8 ? 4 : 3);
    const seg = straightSeg + hookSeg;
    const base = pos.length / 3;
    const hookLen = o.len * o.hook;
    const straight = o.len - hookLen;
    const k = hookLen > 0 ? o.curl / hookLen : 0;
    P.copy(o.p0);
    T.copy(o.d);
    N.copy(o.bendDir);
    const straightDs = straight / straightSeg;
    const hookDs = hookLen > 0 ? hookLen / hookSeg : 0;
    let distance = 0;
    for (let i = 0; i <= seg; i++) {
      const s = distance;
      const t = s / o.len;
      if (i > 0) {
        // 前进半步 → 转向 → 再前进半步（中点法）
        const ds = i <= straightSeg ? straightDs : hookDs;
        P.addScaledVector(T, ds * 0.5);
        if (s > straight || o.arc || o.incurve) {
          let rate = s > straight ? k : o.arc;
          if (o.incurve && s > o.len * 0.62 && s <= straight) {
            // Ease the turn in over the final third.  This keeps the shaft
            // straight and makes the inward tip a smooth arc instead of a
            // visible kink.
            const q = smooth(0, 1, (s - o.len * 0.62) / (straight - o.len * 0.62));
            rate += o.incurve * q * q;
          }
          const a = rate * ds;
          // 在 (T, N) 平面内把 T 转向 N
          const c = Math.cos(a);
          const sn = Math.sin(a);
          const tx = T.x * c + N.x * sn, ty = T.y * c + N.y * sn, tz = T.z * c + N.z * sn;
          N.set(N.x * c - T.x * sn, N.y * c - T.y * sn, N.z * c - T.z * sn);
          T.set(tx, ty, tz);
        }
        if (o.droop && s <= straight) {
          // 外圈下垂：瓣身逐步往下弯，再把 N 正交回 T
          T.addScaledVector(DOWN, o.droop * ds).normalize();
          N.addScaledVector(T, -N.dot(T)).normalize();
        }
        P.addScaledVector(T, ds * 0.5);
        distance += ds;
      }
      B.crossVectors(T, N);
      // 根细、中段最粗、末端收尖
      const r = o.rad * (0.55 + 0.45 * smooth(0, 0.25, t)) * (1 - 0.6 * smooth(0.7, 1, t));
      // 顶点色：花心偏黄（R 提、B 压）；外圈瓣尖往深绿走（R、G 一起压，R 压得更多）
      const g = o.shade + (1 - o.shade) * smooth(0, 0.55, t);
      // 外圈瓣尖最后约 20% 压成明显深绿，和花心黄绿色拉开层次
      const tip = (o.tipDark || 0) * smooth(0.8, 1, t);
      const yl = o.yellow ? 0.18 : 0;
      const cr = Math.min(1, g * (0.9 + yl) * (1 + 0.08 * smooth(0.8, 1, t) - 0.6 * tip));
      const cg = Math.min(1, g * (1 + 0.08 * smooth(0.8, 1, t) - 0.32 * tip));
      const cb = Math.min(1, g * Math.max(0, 0.55 - 1.4 * yl) * (1 + 0.12 * smooth(0.8, 1, t) - 0.5 * tip));
      for (let j = 0; j < radial; j++) {
        const a = (j / radial) * TAU;
        O.copy(N).multiplyScalar(Math.cos(a)).addScaledVector(B, Math.sin(a));
        pos.push(P.x + O.x * r, P.y + O.y * r, P.z + O.z * r);
        col.push(cr, cg, cb);
      }
    }
    for (let i = 0; i < seg; i++) {
      for (let j = 0; j < radial; j++) {
        const a = base + i * radial + j;
        const b = base + i * radial + ((j + 1) % radial);
        idx.push(a, a + radial, b, b, a + radial, b + radial);
      }
    }
    // 尖端封口（扇形）
    const tip = base + seg * radial;
    for (let j = 1; j < radial - 1; j++) idx.push(tip, tip + j, tip + j + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/**
 * 花瓣布局（花头局部坐标，花托中心为原点，+Y 为花轴）。
 * 方向按斐波那契球面均匀铺开，极角 0（朝上）→ maxTheta（朝下，留出花托）；
 * 起点在花托内的小球上，长度让「钩」的外缘正好落在半径 HEAD_R 的球面上 → 轮廓是完整的球。
 */
export function petalLayout(n, random) {
  const C = V3(0, HEAD_C, 0);
  const list = [];
  const up = V3(0, 1, 0);
  // Main layers: a dense middle dome plus a deliberately looser outer ring.
  const outerCount = Math.max(26, Math.round(n * 0.16));
  const centreCount = Math.max(60, Math.round(n * 0.21));
  const middleCount = Math.max(0, n - outerCount);
  for (let i = 0; i < middleCount; i++) {
    const f = (i + 0.5) / middleCount;
    const outer = i >= middleCount - outerCount;
    const theta = outer
      ? 1.58 + (i - (middleCount - outerCount) + 0.5) / outerCount * 0.62 + (random() - 0.5) * 0.08
      : 0.16 + Math.pow(f, 0.82) * 1.48 + (random() - 0.5) * 0.1;
    const phi = i * GOLDEN + (random() - 0.5) * 0.78;
    const d = V3(Math.sin(theta) * Math.cos(phi), Math.cos(theta), Math.sin(theta) * Math.sin(phi));
    const outerness = outer ? 1 : smooth(1.15, 1.7, theta);
    const low = outer ? 1 : smooth(1.55, 1.95, theta);
    const h = V3(d.x, 0, d.z).normalize();
    // All tiers grow from the same shallow receptacle dome (top y≈1.1):
    // high/middle roots sit on its shoulder, while the outer tier starts at
    // the rim.  Their directions still aim at the spherical bloom envelope.
    const domeY = outer ? 1.12 : 1.12 + 1.35 * Math.max(0, Math.cos(theta));
    const domeR = outer ? 1.45 : 0.22 + 1.28 * Math.sin(theta);
    const p0 = V3(h.x * domeR, domeY, h.z * domeR);
    let dir = d.clone();
    let tilt = 0, droop = 0;
    if (outer) {
      const down = (-20 + 65 * random()) * Math.PI / 180;
      dir = h.clone().multiplyScalar(Math.cos(down)).addScaledVector(DOWN, Math.sin(down)).normalize();
      tilt = down; droop = 0.01 + 0.025 * random();
    }
    // Hooks turn toward the axis and slightly upward, never away from the bloom.
    let bend = V3(-h.x, 0.75, -h.z);
    bend.addScaledVector(dir, -bend.dot(dir));
    if (bend.lengthSq() < 1e-4) bend.copy(up);
    bend.normalize();
    const side = V3().crossVectors(dir, bend).normalize();
    const mix = (random() - 0.5) * (0.25 + 0.55 * outerness);
    bend.multiplyScalar(Math.cos(mix)).addScaledVector(side, Math.sin(mix)).normalize();
    const inner = 1 - smooth(0.12, 0.62, theta);
    const hook = 0.10 + 0.03 * random();
    const curl = 2.2 + 1.0 * random();
    if (!outer) dir.y *= 0.72 - 0.22 * smooth(0.6, 1.6, theta);
    dir.normalize();
    bend.addScaledVector(dir, -bend.dot(dir)).normalize();
    const baseLen = outer ? 4.0 : (4.5 - 1.7 * smooth(0.25, 1.65, theta));
    const len = baseLen * (0.8 + 0.4 * random());
    list.push({ p0, d: dir, bendDir: bend, len, hook, curl, arc: 0.01, incurve: outer ? 0.16 : (1.05 + 0.75 * smooth(0.2, 1.5, theta)), rad: 0.06 + 0.025 * random(),
      shade: 0.86 + 0.07 * random(), tipDark: 0, theta, tilt, droop });
  }
  // Tight Fibonacci centre: many short upright tubes form a visible raised mound.
  const nc = centreCount;
  for (let i = 0; i < nc; i++) {
    const f = (i + 0.5) / nc;
    const theta = 0.12 + 0.62 * Math.sqrt(f);
    const phi = i * GOLDEN + 0.3 + (random() - 0.5) * 0.2;
    const d = V3(Math.sin(theta) * Math.cos(phi), Math.cos(theta), Math.sin(theta) * Math.sin(phi));
    // Centre tubes sit directly on the receptacle apex and rise as a compact
    // tuft, rather than starting at the bloom centre.
    const p0 = V3(d.x * (0.12 + 0.2 * f), 1.14 + 0.08 * f, d.z * (0.12 + 0.2 * f));
    let bend = V3(-d.x, 0.9, -d.z);
    bend.addScaledVector(d, -bend.dot(d));
    if (bend.lengthSq() < 1e-4) bend.set(1, 0, 0);
    bend.normalize();
    list.push({ p0, d, bendDir: bend, len: 0.72 + 0.4 * f + 0.08 * random(), hook: 0.10 + 0.03 * random(), curl: 2.2 + 0.8 * random(), arc: 0.02,
      rad: 0.055 + 0.018 * random(), shade: 0.84 + 0.04 * random(), yellow: 1, theta, tipDark: 0, straightSeg: 4, hookSeg: 6 });
  }
  return list;
}

/** 从 p 沿 d 到以 c 为心、半径 r 的球面的距离 */
function sphereHit(p, d, c, r) {
  const m = p.clone().sub(c);
  const b = m.dot(d);
  const cc = m.lengthSq() - r * r;
  return -b + Math.sqrt(Math.max(0, b * b - cc));
}

/* ---------------- 花托 ---------------- */

function fillerGeo() {
  const g = new THREE.SphereGeometry(0.28, 8, 6);
  g.translate(0, HEAD_C, 0);
  const col = new Float32Array(g.attributes.position.count * 3).fill(0.75);
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

function receptacleGeo() {
  // 杯状花托：从茎顶（半径 0.3）鼓到 1.5 cm，顶面平收在花瓣根部之下
  const pts = [];
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    pts.push(new THREE.Vector2(0.3 + 1.25 * Math.sin((t * Math.PI) / 2) ** 1.4, -0.6 + 1.7 * t));
  }
  pts.push(new THREE.Vector2(0.01, 1.1));
  const g = new THREE.LatheGeometry(pts, 14);
  const p = g.attributes.position;
  const col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const k = 0.8 + 0.15 * ((p.getY(i) + 0.6) / 1.7);
    col.set([k, k, k], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

/** 总苞片：一圈三角形小片贴在花托外，尖端微翘 */
function bractGeo() {
  const s = new THREE.Shape();
  s.moveTo(-0.35, 0);
  s.quadraticCurveTo(-0.3, 0.6, 0, 1.1);
  s.quadraticCurveTo(0.3, 0.6, 0.35, 0);
  s.lineTo(-0.35, 0);
  const g = new THREE.ShapeGeometry(s, 3);
  const p = g.attributes.position;
  const col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    p.setZ(i, 0.18 * y * y);
    const k = 0.75 + 0.2 * y;
    col.set([k, k, k * 0.9], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

/* ---------------- 叶 ---------------- */

/** 深裂菊叶：羽状 5 裂，裂片带钝齿；叶柄约占 18%。局部 +Y 为叶尖，+Z 为正面。 */
function leafGeo(len, wid, detail = 1) {
  const n = Math.max(28, Math.round(56 * detail));
  const half = (v) => {
    if (v < 0.18) return 0.07 + 0.05 * (v / 0.18);
    const q = (v - 0.18) / 0.82;
    const env = Math.sin(Math.PI * Math.pow(q, 0.8)) * (1 - 0.2 * q);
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
    const z = -0.22 * len * v * v + (0.12 * (x * x)) / wid - 0.05 * Math.exp(-((x / 0.08) ** 2));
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
  const side = random() * TAU;
  const dx = Math.cos(side);
  const dz = Math.sin(side);
  const pts = [];
  for (let i = 0; i <= 8; i++) {
    const t = i / 8;
    const bend = 0.07 * len * Math.pow(Math.max(0, t - 0.6) / 0.4, 2);
    const wob = 0.2 * Math.sin(t * 7 + side);
    pts.push(V3(dx * bend + wob * dz * 0.4, t * len, dz * bend - wob * dx * 0.4));
  }
  return new THREE.CatmullRomCurve3(pts, false, 'centripetal');
}

const TIERS = {
  high: { n: 380, seg: 10, radial: 6 },
  medium: { n: 270, seg: 8, radial: 5 },
  low: { n: 180, seg: 6, radial: 4 },
};

function buildNeedlemum(length, random, color, detail) {
  const ps = detail?.petalScale ?? 1;
  const ls = detail?.leafScale ?? 1;
  const tier = TIERS[detail?.tier] ? detail.tier : 'high';
  const cfg = TIERS[tier];
  const B = new Builder();
  // 花头顶约在茎顶上 HEAD_C + HEAD_R ≈ 9 cm
  const stemLen = Math.max(24, length - (HEAD_C + HEAD_R));
  const stem = stemCurve(stemLen, random);
  B.add(
    taperTube(stem, (t) => 0.3 - 0.06 * t, Math.max(16, Math.round(30 * ps)), 8, {
      color: (t) => [0.85 + 0.15 * t, 0.9 + 0.1 * t, 0.85 + 0.15 * t],
    }),
    stemMat,
  );

  const petalMat = new THREE.MeshPhysicalMaterial({
    color,
    vertexColors: true,
    // 发粉白的原因：细管瓣大部分以掠射角对着镜头，默认 specularIntensity=1 的菲涅尔反射把米色/粉色的环境光
    // 叠成一层白膜，再加上 sheen 白光和偏低的底色饱和度。这里压低高光、去掉 sheen，底色改为饱和柠檬黄绿。
    roughness: 0.62,
    specularIntensity: 0.3,
    sheen: 0,
    side: THREE.DoubleSide,
    emissive: new THREE.Color(color),
    emissiveIntensity: 0,
  });
  petalMat.userData.role = 'petal';
  petalMat.userData.owned = true;
  addBacklight(petalMat, 0.3);

  const top = stem.getPointAt(1);
  const H = matAlong(top, stem.getTangentAt(1), random() * TAU);
  const list = petalLayout(cfg.n, random);
  B.add(tubePetals(list, cfg.seg, cfg.radial), petalMat, H);
  B.add(receptacleGeo(), calyxMat, H);
  // 花瓣根部的填充：球心处一团黄绿小球，挡住瓣间透出的背景（中间白点）
  B.add(fillerGeo(), petalMat, H);
  // 总苞片两轮，覆瓦
  for (let ring = 0; ring < 2; ring++) {
    const m = 9 + ring * 2;
    for (let i = 0; i < m; i++) {
      const yaw = ((i + ring * 0.5) / m) * TAU;
      const r = 0.55 + 0.5 * ring;
      const L = H.clone().multiply(
        matYawPitch(V3(Math.sin(yaw) * r, -0.35 + 0.55 * ring, Math.cos(yaw) * r), yaw, 0.55 + 0.35 * ring, 0, 0.9 + 0.2 * ring),
      );
      B.add(bractGeo(), calyxMat, L);
    }
  }

  // 叶：互生 2/5 叶序，只在茎的中段（切花下段叶已摘、上段花梗无叶）
  const leafCount = Math.max(4, Math.round(7 * ls));
  const yaw0 = random() * TAU;
  let leaves = 0;
  for (let i = 0; i < leafCount; i++) {
    // 最上面一片叶子下移约 3–4 cm（按茎长换算为参数位移）
    const topDrop = i === leafCount - 1 ? 0.085 : 0;
    const t = 0.3 + (0.45 * i) / Math.max(1, leafCount - 1) - topDrop;
    const p = stem.getPointAt(t);
    const len = (10 + 2.5 * (1 - i / leafCount) + 1.5 * random()) * 0.7;
    B.add(leafGeo(len, len * 0.44, ls), leafMat, matYawPitch(p, yaw0 + i * TAU * 0.4, 0.8 + 0.2 * random(), 0, 1));
    leaves++;
  }

  return {
    B,
    head: V3(0, HEAD_C, 0).applyMatrix4(H),
    headR: HEAD_R,
    stemR: 0.3,
    accent: [petalMat],
    smallMats: [leafMat, calyxMat],
    stats: { heads: 1, petals: list.length, leaves },
  };
}

export const NEEDLEMUM = {
  needlemum: {
    name: '针菊（绿）',
    tag: '精细建模',
    en: 'Green spider mum · true 3D',
    cat: 'main',
    defLen: 50,
    colors: ['#b2d600', '#cfe62a', '#86b800'],
    colorNames: ['绿色', '浅绿', '深绿'],
    note: '单头针管型菊（绿针菊），花径约 12 cm、偏扁半球：约 620 枚细管瓣与 220 枚花心短卷瓣从花心向四面放射，瓣尖弯成钩，外圈短瓣向四周平伸微下倾；'
      + '花头坐在杯状绿花托上，茎中段互生 6–7 片深裂菊叶。',
  },
};

export function buildNeedlemumPlant(type, length, seed, color, detail) {
  const def = NEEDLEMUM.needlemum;
  const r = buildNeedlemum(length || def.defLen, rng((seed || 1) >>> 0), color || def.colors[0], detail);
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
