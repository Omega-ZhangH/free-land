// 真 3D 千穗谷（垂吊绿色尾穗苋 Amaranthus caudatus 'Viridis'，切花）。1 unit = 1 cm，入口点为原点，+Y 向上。
// 形态依据（作品原图 + Wikimedia Commons 花市切花 / 绿色品种图，参考图只留本地，不进仓库）：
// - 作品里是一簇从瓶口同一侧挂下来的绿穗：茎只比瓶口略高，4–5 条穗都挂向同一边，贴着瓶身往下坠。
// - 穗粗短（粗约 2.5–3.2 cm），长短错开（约 7–22 cm，不等差、不对称），由很细的绒粒密密堆成、表面毛茸茸，往穗尖收细成尖，
//   末端打一个小弯。
// - 颜色黄绿到嫩绿、深浅不一。
// - 不穿瓶：原点 = 瓶口入口点；穗先拱过瓶口沿，下垂段离瓶轴的距离按「贴瓶包络」只增不减
//   （瓶口附近越过 4.6 cm 竹筒口，往下越过窄口陶瓶 6.5 cm 的瓶腹，再加穗半径和余量）。
// - 切花把大叶都打掉了：只在穗基留两片很小的叶。
import * as THREE from 'three';
import { Builder, paramSurface, taperTube, V3, rng, smooth } from '../geom.js';
import { applyOrganMaps } from './petal-material.js';

const TAU = Math.PI * 2;

const stemMat = new THREE.MeshStandardMaterial({ color: 0x6e8f45, roughness: 0.6, vertexColors: true });
const leafMat = new THREE.MeshStandardMaterial({ color: 0x5f8a3a, roughness: 0.6, vertexColors: true });
applyOrganMaps(leafMat, 'leaf', 0.45);

function perp(T) {
  const a = Math.abs(T.y) < 0.9 ? V3(0, 1, 0) : V3(1, 0, 0);
  const e1 = new THREE.Vector3().crossVectors(T, a).normalize();
  const e2 = new THREE.Vector3().crossVectors(T, e1).normalize();
  return [e1, e2];
}

function basis(pos, dir, zHint, scale = 1) {
  const y = dir.clone().normalize();
  const z = zHint.clone().addScaledVector(y, -zHint.dot(y)).normalize();
  const x = new THREE.Vector3().crossVectors(y, z);
  const m = new THREE.Matrix4().makeBasis(x, y, z);
  m.scale(V3(scale, scale, scale));
  m.setPosition(pos);
  return m;
}

/**
 * 垂穗的中轴（v4）：原点是瓶口入口点，穗要挂到瓶口以下、贴着瓶身往下坠。
 * 从茎顶 p0 向外、略向上拱过瓶口沿，然后下垂 drop；下垂段离瓶轴的水平距离按「贴瓶包络」给：
 *   瓶口附近 nearR（越过瓶口 / 竹筒口外沿 4.6 cm + 穗半径），往下渐增到 bellyR（越过窄口陶瓶 6.5 cm 的瓶腹 + 穗半径），
 * 只增不减，所以不会回缩穿进瓶身。dir 是穗所在的方位（单位水平向量，从瓶轴量）。
 */
function tasselCurve(p0, dir, drop, nearR, bellyR, random) {
  const up = V3(0, 1, 0);
  const side = new THREE.Vector3().crossVectors(dir, up).normalize();
  const sway = (random() - 0.5) * 2;
  const at = (h, y, sw) => V3(dir.x * h, y, dir.z * h).addScaledVector(side, sw);
  const h0 = p0.x * dir.x + p0.z * dir.z;
  const pts = [p0.clone()];
  // v6：不再在瓶口上方拱起一大团——几乎平着伸到瓶口沿外，马上往下垂
  pts.push(at(h0 + 0.5 * (nearR - h0), p0.y + 0.15, 0));
  pts.push(at(nearR, p0.y - 0.7, 0));
  const n = Math.max(6, Math.round(drop / 2.2));
  for (let i = 1; i <= n; i++) {
    const t = i / n;
    const dy = drop * Math.pow(t, 1.05) + 0.7;
    const yy = p0.y - dy;
    // 越往下越贴瓶腹包络；瓶口以下 3–15 cm 从 nearR 过渡到 bellyR。
    // v6：下垂时带一点弯——左右摆两次，外侧（只往外、不往瓶身方向）轻微起伏
    const h = nearR + (bellyR - nearR) * smooth(3, 15, Math.max(0, -yy)) + 0.25 * t + 0.5 * Math.pow(Math.sin(t * Math.PI * 2.2 + sway), 2);
    pts.push(at(h, yy, sway * 0.8 * Math.sin(t * Math.PI) + 0.7 * Math.sin(t * Math.PI * 3 + sway * 2)));
  }
  // 穗尖：往外勾一点
  const last = pts[pts.length - 1];
  pts.push(last.clone().addScaledVector(dir, 0.7).addScaledVector(side, sway * 0.4).addScaledVector(up, -0.7));
  return new THREE.CatmullRomCurve3(pts, false, 'centripetal');
}

/** 一颗绒粒的矩阵：fuzz=true 时为沿外法线伸出的细长绒毛，否则为随机朝向的小粒 */
function grainM(pos, outv, s, fuzz, random) {
  if (fuzz) {
    const o = outv.clone().add(V3(random() - 0.5, random() - 0.5, random() - 0.5).multiplyScalar(0.5)).normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), o);
    return new THREE.Matrix4().compose(pos.clone().addScaledVector(o, s * 0.6), q, V3(s * 0.55, s * 1.3, s * 0.55));
  }
  return new THREE.Matrix4().compose(
    pos,
    new THREE.Quaternion().setFromEuler(new THREE.Euler(random() * TAU, random() * TAU, 0)),
    V3(s, s * (0.8 + 0.4 * random()), s),
  );
}

/** 沿中轴排串珠花簇；返回花簇数 */
function addTassel(B, mat, curve, thick, cfg, random) {
  const len = curve.getLength();
  const rings = Math.max(8, Math.round(len / cfg.spacing));
  const bead = cfg.bead;
  // 芯：细管，就是节间那段细颈（v7：半径约为当地团块的 0.3–0.4 倍）
  B.add(
    taperTube(curve, (t) => thick * 0.5 * (0.08 + 0.92 * smooth(0, 0.03, t) * Math.pow(1 - t, 0.75)) * 0.55 + 0.05, Math.max(24, rings), 6, {
      color: () => [0.7, 0.75, 0.65],
    }),
    mat,
  );
  let n = 0;
  let lastNode = -1;
  const p = new THREE.Vector3();
  for (let i = 0; i < rings; i++) {
    const t = (i + 0.5) / rings;
    curve.getPointAt(t, p);
    const T = curve.getTangentAt(t);
    const [e1, e2] = perp(T);
    // v5：粗细从穗基往穗尖逐渐收细，末端收成尖
    const taper = smooth(0, 0.03, t) * Math.pow(1 - t, 0.75);
    const rr = thick * 0.5 * (0.08 + 0.92 * taper);
    // v7：一节一节鼓起来的疙瘩——节长随穗粗细缩放，越往穗尖越短，节间明显收细
    const nodeLen = cfg.nodeLen * (thick / 3.4) * (1 - 0.35 * t);
    const nodePos = (t * len) / Math.max(0.7, nodeLen) + cfg.phase;
    const nodeIndex = Math.floor(nodePos);
    const ph = nodePos - nodeIndex;
    // v7：节间收细到团块粗细的约 0.38 倍（细穗同样按自己的团块算，所以也能看出分节）。
    // 每颗团块：大小交替 + 随机，两个横向轴独立缩放、略偏心——不是正圆珠。
    const hash = (k) => { const x = Math.sin(k * 12.9898 + cfg.phase * 78.233) * 43758.5453; return x - Math.floor(x); };
    const bump = Math.pow(Math.sin(Math.PI * ph), 1.6);
    const nodeScale = (nodeIndex % 2 ? 0.82 : 1.12) * (0.9 + 0.2 * hash(nodeIndex));
    const NODE = 1.9;
    const ex = 0.8 + 0.4 * hash(nodeIndex + 0.37), ey = 2 - ex; // 团块横截面椭圆
    const ox = (hash(nodeIndex + 0.71) - 0.5) * 0.3 * bump, oy = (hash(nodeIndex + 0.13) - 0.5) * 0.3 * bump; // 偏心
    const root = smooth(0, 0.2, t);
    const rootFill = 0.38 + 0.62 * root;
    // v8：每节一团绒——不规则椭团（长宽比 1.2–1.8、主轴朝向随机），表面全部由绒粒堆出；
    // 里面只留一颗很小的暗芯当骨架，被绒粒完全盖住，看不到光滑球面
    if (ph >= 0.5 && nodeIndex !== lastNode) {
      lastNode = nodeIndex;
      const Rb = rr * NODE * nodeScale * 0.85 * rootFill;
      const ar = 1.2 + 0.6 * hash(nodeIndex + 0.53);
      const A = Rb * Math.pow(ar, 2 / 3), Bq = Rb * Math.pow(ar, -1 / 3) * (0.9 + 0.2 * hash(nodeIndex + 0.29)), C = (Rb * Rb * Rb) / (A * Bq);
      const phi = (hash(nodeIndex + 0.91) - 0.5) * 1.6; // 主轴偏离穗轴的角度（随机朝向）
      const psi = hash(nodeIndex + 0.47) * TAU; // 绕穗轴转
      const rd = e1.clone().multiplyScalar(Math.cos(psi)).addScaledVector(e2, Math.sin(psi));
      const ax = T.clone().multiplyScalar(Math.cos(phi)).addScaledVector(rd, Math.sin(phi)).normalize();
      const ay = rd.clone().multiplyScalar(Math.cos(phi)).addScaledVector(T, -Math.sin(phi)).normalize();
      const az = ax.clone().cross(ay);
      const c = p.clone().addScaledVector(e1, ox * rr).addScaledVector(e2, oy * rr);
      const core = new THREE.Matrix4().makeBasis(ax, ay, az).scale(V3(A * 0.5, Bq * 0.5, C * 0.5));
      core.setPosition(c);
      B.add(cfg.blob, mat, core);
      const area = 4 * Math.PI * Math.pow((Math.pow(A * Bq, 1.6) + Math.pow(A * C, 1.6) + Math.pow(Bq * C, 1.6)) / 3, 1 / 1.6);
      const N = Math.max(10, Math.round(area * cfg.density));
      const u = new THREE.Vector3();
      for (let j = 0; j < N; j++) {
        const z = 2 * random() - 1, th = random() * TAU, w = Math.sqrt(1 - z * z);
        u.set(w * Math.cos(th), w * Math.sin(th), z);
        const dep = 0.7 + 0.3 * Math.sqrt(random()); // 少数埋在里面填实
        const pos = c.clone().addScaledVector(ax, u.x * A * dep).addScaledVector(ay, u.y * Bq * dep).addScaledVector(az, u.z * C * dep);
        const outv = ax.clone().multiplyScalar(u.x / A).addScaledVector(ay, u.y / Bq).addScaledVector(az, u.z / C).normalize();
        const s = cfg.beadR * (0.5 + 0.5 * taper) * (0.7 + 0.6 * random()) * (0.62 + 0.38 * root);
        const fz = random() < cfg.fuzz;
        B.add(fz ? cfg.hair : bead[j % bead.length], mat, grainM(pos, outv, s, fz, random));
        n++;
      }
    }
    // 绒粒数按该处周长给（鼓包多、节间少），总数从 v5 匀出来
    // 团块里面已被团块绒粒盖住，只在节间铺绒（省面数）
    const k = bump > 0.55 ? 0 : Math.max(2, Math.round(cfg.perRing * (0.25 + 0.75 * taper) * 0.62 * rootFill));
    const a0 = random() * TAU + i * cfg.twist; // v6：绕穗轴扭转
    for (let j = 0; j < k; j++) {
      const a = a0 + (j / k) * TAU + (random() - 0.5) * 0.6;
      // 绒粒密密堆在穗表层：大多在外层，少数埋在里面填实
      const rad = rr * NODE * 0.38 * rootFill * (0.78 + 0.22 * Math.sqrt(random())); // 节间也盖绒，粗细 ~0.38×
      const nx = Math.cos(a), ny = Math.sin(a);
      const pos = p
        .clone()
        .addScaledVector(e1, (nx * ex + ox) * rad)
        .addScaledVector(e2, (ny * ey + oy) * rad)
        .addScaledVector(T, (random() - 0.5) * cfg.spacing);
      const s = cfg.beadR * (0.45 + 0.55 * taper) * (0.7 + 0.6 * random()) * (0.62 + 0.38 * root) * 0.6; // 节间绒粒小一些
      const outv = e1.clone().multiplyScalar(nx).addScaledVector(e2, ny).normalize();
      const fz = random() < cfg.fuzz;
      const m = grainM(pos, outv, s, fz, random);
      B.add(fz ? cfg.hair : bead[(i + j) % bead.length], mat, m);
      n++;
    }
  }
  return n;
}

/** 宽卵形全缘叶：叶尖略下垂，主脉 + 侧脉（顶点色）；局部 +Y 叶尖，+Z 正面 */
function leafGeo(len, wid, nu, nv) {
  return paramSurface(
    (u, v, out) => {
      const s = 2 * u - 1;
      const w = 0.5 * wid * Math.pow(Math.sin(Math.PI * Math.min(1, 0.05 + 0.98 * v)), 0.7) * (1 - 0.25 * v);
      out.set(s * w, v * len, Math.abs(s) * w * 0.18 - 0.25 * len * v * v);
    },
    nu,
    nv,
    {
      thickness: 0.03,
      color: (u, v, back) => {
        const s = 2 * u - 1;
        const mid = Math.abs(s) < 0.08 ? 0.18 : 0;
        // 侧脉：从主脉斜向叶缘
        const lat = 0.08 * Math.pow(0.5 + 0.5 * Math.cos((v * 7 - Math.abs(s) * 1.2) * TAU), 8);
        const k = (0.84 + 0.1 * v + mid + lat) * (back ? 1.2 : 1);
        return [k, k, k * 0.92];
      },
    },
  );
}

function buildAmaranthus(length, random, color, detail) {
  const ps = detail?.petalScale ?? 1;
  const ls = detail?.leafScale ?? 1;
  const tier = detail?.tier || 'high';
  const B = new Builder();
  // 原点 = 瓶口入口点：茎只比瓶口高几厘米，穗从瓶口一侧挂下来
  const stemLen = Math.max(4.5, length - 2);
  // v5：穗朝向固定在正面（观众方向 +Z），不随种子变
  const lean = Math.PI / 2;
  const lx = Math.cos(lean);
  const lz = Math.sin(lean);
  const stem = new THREE.CatmullRomCurve3(
    [
      V3(0, -0.4, 0),
      V3(lx * 0.15, stemLen * 0.4, lz * 0.15),
      V3(lx * 0.4, stemLen * 0.8, lz * 0.4),
      V3(lx * 0.9, stemLen, lz * 0.9),
    ],
    false,
    'centripetal',
  );
  const stemR = 0.42;
  // 茎：粗壮，上部颜色略浅
  B.add(
    taperTube(stem, (t) => stemR * (1 - 0.3 * t), Math.max(18, Math.round(30 * ps)), tier === 'low' ? 7 : 10, {
      color: (t) => [0.9 + 0.1 * t, 0.92 + 0.08 * t, 0.9],
    }),
    stemMat,
  );

  const tasselMat = new THREE.MeshStandardMaterial({
    color,
    vertexColors: true,
    roughness: 0.82,
    emissive: new THREE.Color(color),
    emissiveIntensity: 0.03,
  });
  tasselMat.userData.role = 'petal';
  tasselMat.userData.owned = true;

  const cfg =
    tier === 'high'
      ? { spacing: 0.31, perRing: 5, density: 1.95, beadR: 0.42, nodeLen: 2.4, twist: 0.35, fuzz: 0.45 }
      : tier === 'medium'
        ? { spacing: 0.38, perRing: 4, density: 1.2, beadR: 0.46, nodeLen: 2.4, twist: 0.35, fuzz: 0.25 }
        : { spacing: 0.5, perRing: 3, density: 0.6, beadR: 0.55, nodeLen: 2.5, twist: 0.35, fuzz: 0.15 };
  // v7：团块芯（低模椭球，球面法线；顶点轻微起伏，不是正圆）
  cfg.blob = (() => {
    const g = new THREE.IcosahedronGeometry(1, 0);
    const pos = g.attributes.position;
    const c = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const k = 1 + 0.12 * Math.sin(pos.getX(i) * 5.1 + pos.getY(i) * 3.7) * Math.cos(pos.getZ(i) * 4.3);
      pos.setXYZ(i, pos.getX(i) * k, pos.getY(i) * k, pos.getZ(i) * k);
      const v = 0.5 + 0.05 * Math.sin(i * 1.7); // v8：骨架芯更暗，藏在绒粒下面，衬出表面绒粒
      c.set([v, v, v * 0.95], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    // 球面法线（平滑着色，不显棱面）
    const nrm = new Float32Array(pos.count * 3);
    const q = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) { q.fromBufferAttribute(pos, i).normalize(); nrm.set([q.x, q.y, q.z], i * 3); }
    g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
    return g;
  })();
  // 花簇：低多边形小球（球面法线，平滑着色），三种深浅轮换
  cfg.bead = [0, 1, 2].map((k) => {
    const g = new THREE.OctahedronGeometry(1, 0); // v5：细绒粒，8 面小粒（球面法线，平滑着色）
    const c = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < g.attributes.position.count; i++) {
      const v = 0.82 + 0.1 * k + 0.08 * Math.sin(i * 2.3 + k);
      c.set([v, v, v * 0.95], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    // 法线取球面方向：小粒看起来是圆的，不显棱角
    const nrm = g.attributes.position.array.slice();
    g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
    return g;
  });

  // v8：绒毛用 4 面四面体（比八面体省一半面数，可以铺得更密）
  cfg.hair = (() => {
    const g = new THREE.TetrahedronGeometry(1, 0);
    const n = g.attributes.position.count;
    const c = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const v = 0.86 + 0.1 * Math.sin(i * 1.3); c.set([v, v, v * 0.95], i * 3); }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(g.attributes.position.array.slice(), 3));
    return g;
  })();

  const top = stem.getPointAt(1);
  const tOfY = (y) => Math.min(0.999, Math.max(0, (y + 0.4) / (stemLen + 0.4)));
  let clusters = 0;
  let tassels = 0;
  // v4：一簇穗都从茎顶挂到瓶口同一侧（lean 方向 ±0.75 rad，不对称），贴着瓶身往下坠；
  // 粗短、一节一节，长短错开（22/16/12.5/9.5/7 cm，不等差）。
  const dmax = 24;
  const defs = [
    // v6：粗细拉开——主穗最粗，最细的约为主穗一半
    { dy: 0.2, yaw: -0.12, drop: 22, thick: 3.4 },
    { dy: 0.6, yaw: 0.34, drop: 16, thick: 2.8 },
    { dy: 1.0, yaw: -0.5, drop: 12.5, thick: 2.3 },
    { dy: 1.3, yaw: 0.66, drop: 9.5, thick: 2.0 },
  ];
  if (tier !== 'low') defs.push({ dy: 1.7, yaw: -0.75, drop: 7, thick: 1.7 });
  defs.forEach((sd) => {
    const p = stem.getPointAt(tOfY(Math.max(3, stemLen - sd.dy))); // 穗基至少高出瓶口 3 cm，粗穗基部不压到瓶口沿
    const yaw = lean + sd.yaw;
    const dir = V3(Math.cos(yaw), 0, Math.sin(yaw));
    // 按新团块的最大横向外半径算：0.5·thick × 1.9 × 最大 1.23（交替大节）× 椭圆 1.2 + 偏心 0.15，
    // 再加八面体 / 细绒外伸；瓶口、瓶腹各留余量（植株倾斜到 8° 也不碰瓶）。
    const rad = 1.45 * sd.thick + 2 * cfg.beadR;
    const c = tasselCurve(p, dir, Math.min(dmax, sd.drop * (0.92 + 0.16 * random())), 4.6 + rad + 1.6, 6.5 + rad + 2.6, random);
    cfg.phase = random();
    clusters += addTassel(B, tasselMat, c, sd.thick, cfg, random);
    tassels++;
  });

  // 叶：切花把大叶都打掉了，只在穗基留 2 片很小的叶（长约 2.5 cm）
  const nLeaves = ls >= 0.75 ? 2 : 1;
  const lnu = tier === 'high' ? 6 : 5;
  const lnv = tier === 'high' ? 6 : 5;
  let leaves = 0;
  for (let i = 0; i < nLeaves; i++) {
    const p = stem.getPointAt(tOfY(Math.max(0.5, stemLen - 2.4 - i * 1.0)));
    const yaw = lean + Math.PI + 0.6 + i * 2.4;
    const out = V3(Math.cos(yaw), 0, Math.sin(yaw));
    const dir = out.clone().multiplyScalar(0.9).add(V3(0, 0.35, 0));
    const side = new THREE.Vector3().crossVectors(out, V3(0, 1, 0));
    const face = V3(0, 1, 0).addScaledVector(out, -0.6).addScaledVector(side, (random() - 0.5) * 1.2);
    B.add(leafGeo(2.5, 1.5, lnu, lnv), leafMat, basis(p, dir, face));
    leaves++;
  }

  return {
    B,
    head: top.clone().add(V3(Math.cos(lean) * 7, -8, Math.sin(lean) * 7)),
    headR: 6,
    stemR,
    accent: [tasselMat],
    smallMats: [leafMat],
    stats: { heads: tassels, tassels, clusters, leaves },
  };
}

export const AMARANTHUS = {
  amaranthus: {
    name: '千穗谷（垂吊绿）',
    tag: '精细建模',
    en: 'Hanging amaranth · true 3D',
    cat: 'main',
    defLen: 6,
    colors: ['#a9c45a', '#b8cf6a', '#8fae4e'],
    colorNames: ['黄绿', '嫩绿', '绿色'],
    note: '真 3D 垂吊绿色尾穗苋（Amaranthus caudatus，千穗谷）切花：从瓶口同一侧挂下来的一簇黄绿色粗短绒穗：4–5 条、长约 7–22 cm 长短错开，由很细的绒粒密密堆成、表面毛茸茸，往穗尖收细成尖，贴着瓶身往下坠、末端打弯；去掉了大叶，只在穗基留两片小叶。品种、花期、价格 待确认。',
  },
};

export function buildAmaranthusPlant(type, length, seed, color, detail) {
  const def = AMARANTHUS[type] || AMARANTHUS.amaranthus;
  const r = buildAmaranthus(length || def.defLen, rng((seed || 1) >>> 0), color || def.colors[0], detail);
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
