// 绒球大丽花（米米菊）r12：近乎完美的密实球形花头 + 真实切花枝。
// 每片舌状花都是向外开口的卷筒（rolled quill）：口沿是连续的圆润卷边，无毛刺；
// 137.5° 黄金角螺旋排布，花瓣大小与开口程度由花心向外逐级增大；
// 花头球心严格位于花茎轴线（x=z=0）上。
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const C = new THREE.Vector3(0, 2.5, 0);     // 花头球心（花头局部坐标）
const N = 180;                               // 舌状花数量
const RS = 2.3;                              // 口沿所在的球面半径
const THETA_MAX = 2.6;                       // 最外圈到达的极角（弧度），再往下是总苞
const GOLDEN = Math.PI * (3 - Math.sqrt(5)); // 137.5°
const HEAD_SCALE = 1;
const tierOf = d => d?.tier || 'high';
const SEG = { high: [22, 7, 9], medium: [16, 5, 7], low: [11, 4, 5] }; // [环向, 每段壁, 卷边]
const smooth = (a, b, x) => { const t = THREE.MathUtils.clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// 真实花色（取自参考照片）：口沿洋红粉、外壁中粉、杯底近白
const RIM = new THREE.Color('#ea6fae'), OUTER = new THREE.Color('#f08cc0'), DEEP = new THREE.Color('#de7fb0'),
  PALE = new THREE.Color('#fbe6c4'), INNER = new THREE.Color('#f29fc8'), BUD = new THREE.Color('#e8b84a'), BUDTIP = new THREE.Color('#d9a030');
const petalMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.62, metalness: 0, side: THREE.DoubleSide, vertexColors: true });
const coreMat = new THREE.MeshStandardMaterial({ color: 0xb85a88, roughness: 0.9 });
const stemMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.58, vertexColors: true });
const bractMat = new THREE.MeshStandardMaterial({ color: 0x4f7a34, roughness: 0.7, side: THREE.DoubleSide });

/**
 * 一片卷筒舌瓣（局部坐标：+Y = 口朝向，+Z = 朝花心/极点一侧）。
 * 剖面：外壁自底部升到口沿 → 半圆卷边 → 内壁回到底部，围成封闭、圆滑的口沿。
 * open 0..1：0 为花心未开的闭合小筒，1 为完全张开的杯状卷筒。
 */
export function makeQuill(rm, depth, open, seg, budTint = 0) {
  const [U, KW, KL] = seg, th = Math.max(0.035, rm * 0.09);
  const prof = []; // [t(0..1 沿壁), side(0 外,1 卷边,2 内)]
  for (let k = 0; k <= KW; k++) prof.push([k / KW, 0]);
  for (let k = 1; k < KL; k++) prof.push([k / KL, 1]);
  for (let k = KW; k >= 0; k--) prof.push([k / KW, 2]);
  const K = prof.length, pos = new Float32Array(U * K * 3), col = new Float32Array(U * K * 3);
  const closeAmt = 1 - open; // 花心闭合程度
  const radiusAt = t => {
    let r = rm * Math.pow(t, 0.45);                  // 卷成圆锥形的筒
    r *= 1 + 0.16 * open * t * t * t;                                 // 口沿微微外翻
    r *= 1 - 0.62 * closeAmt * smooth(0.35, 1, t);                    // 花心小筒收口
    return r;
  };
  const c = new THREE.Color();
  for (let iu = 0; iu < U; iu++) {
    const u = iu / U * Math.PI * 2, cu = Math.cos(u), su = Math.sin(u);
    // cos(u)=1 指向花心一侧：这一侧口沿更低，杯口朝花心微张（卷筒的开缝侧）
    const H = depth * (1 - (0.16 * open + 0.05) * Math.pow((1 + cu) / 2, 1.5));
    const rTop = radiusAt(1);
    for (let k = 0; k < K; k++) {
      const [t, side] = prof[k];
      let r, y;
      if (side === 0) { r = radiusAt(t); y = H * t; }
      else if (side === 2) { r = Math.max(0, radiusAt(t) - th); y = th + (H - th) * t; }
      else { const a = t * Math.PI; r = rTop - th / 2 + (th / 2) * Math.cos(a); y = H + (th / 2) * Math.sin(a) * 1.2; }
      const i = (iu * K + k) * 3;
      const tail = 1 + (0.05 + 0.08 * open) * Math.pow(Math.max(0, -cu), 2.2); // 背侧（远离花心）收成水滴尖
      pos[i] = r * su * (1 - 0.06 * open); pos[i + 1] = y; pos[i + 2] = r * cu * (cu < 0 ? tail : 1);
      // 着色：外壁中粉、近底更深；卷边亮粉；内壁杯底近白→口沿粉，最深处略暗（遮蔽）
      if (side === 0) c.copy(DEEP).lerp(OUTER, smooth(0, 0.7, t));
      else if (side === 1) c.copy(RIM);
      else { c.copy(PALE).lerp(INNER, smooth(0.0, 0.55, t)).lerp(RIM, smooth(0.85, 1, t) * 0.6); c.multiplyScalar(0.72 + 0.28 * smooth(0.05, 0.7, t)); }
      if (budTint > 0) { const b = BUD.clone().lerp(BUDTIP, side === 1 ? 0.6 : 0.2); c.lerp(b, budTint); }
      col[i] = c.r; col[i + 1] = c.g; col[i + 2] = c.b;
    }
  }
  const idx = [];
  for (let iu = 0; iu < U; iu++) {
    const a = iu * K, b = ((iu + 1) % U) * K;
    for (let k = 0; k < K - 1; k++) idx.push(a + k, b + k, a + k + 1, b + k, b + k + 1, a + k + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

/** 黄金角螺旋布局。返回每片花瓣的法向、朝向、口径、深度与开度。 */
export function pomponLayout(seed = 1) {
  const pole = new THREE.Vector3(0, 1, 0), dirs = [];
  const cmax = 1 - Math.cos(THETA_MAX);
  for (let i = 0; i < N; i++) {
    const t = (i + 0.5) / N, z = 1 - cmax * Math.pow(t, 1.55), theta = Math.acos(z), phi = i * GOLDEN;
    dirs.push({ t, theta, phi, n: new THREE.Vector3(Math.sin(theta) * Math.cos(phi), z, Math.sin(theta) * Math.sin(phi)) });
  }
  // 口径由局部间距决定：取 4 个最近邻的平均距离，蜂窝式相切、略有交叠，不留缝
  const rnd = i => { const x = Math.sin((i + 1) * 12.9898 + seed * 78.233) * 43758.5453; return x - Math.floor(x); };
  const florets = dirs.map((d, i) => {
    const ds = dirs.map((e, j) => j === i ? Infinity : d.n.distanceTo(e.n) * RS).sort((a, b) => a - b);
    const nn = (ds[0] + ds[1] + ds[2] + ds[3]) / 4;
    const open = 0.12 + 0.88 * smooth(0.0, 0.42, d.t);
    const rm = 0.52 * nn * (0.97 + 0.06 * rnd(i));
    const depth = rm * (1.5 + 0.7 * open);
    const radial = new THREE.Vector3(d.n.x, 0, d.n.z); if (radial.lengthSq() < 1e-9) radial.set(1, 0, 0); radial.normalize();
    const towardPole = pole.clone().addScaledVector(d.n, -d.n.dot(pole)); // 球面上指向极点的切向
    if (towardPole.lengthSq() < 1e-9) towardPole.copy(radial).negate(); towardPole.normalize();
    const tilt = 0.06 - 0.10 * smooth(1.2, 2.5, d.theta);                 // 外圈口略朝上
    const mouthAxis = d.n.clone().multiplyScalar(Math.cos(tilt)).addScaledVector(towardPole, Math.sin(tilt)).normalize();
    return { index: i, t: d.t, theta: d.theta, phi: d.phi, normal: d.n, towardPole, mouthAxis, rm, depth, open, scale: open };
  });
  return { florets, closedBuds: florets.filter(f => f.open < 0.35) };
}

export function buildPomponDahliaHead(seed = 1, detail) {
  const tier = tierOf(detail), seg = SEG[tier] || SEG.high, group = new THREE.Group();
  const { florets } = pomponLayout(seed), axes = [];
  // 内核球只填充花瓣底部之间的缝隙：半径小于所有花瓣底部，绝不穿进杯内
  const coreR = Math.min(...florets.map(f => RS - f.depth * 0.92)) - 0.03;
  const core = new THREE.Mesh(new THREE.SphereGeometry(coreR, 24, 16), coreMat);
  core.position.copy(C); group.add(core);
  for (const f of florets) {
    const y = f.mouthAxis, z = f.towardPole.clone().projectOnPlane(y).normalize(), x = new THREE.Vector3().crossVectors(y, z).normalize();
    const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
    const budTint = 1 - smooth(0.0, 0.035, f.t);
    const m = new THREE.Mesh(makeQuill(f.rm, f.depth, f.open, seg, budTint), petalMat);
    m.quaternion.copy(q);
    // 口沿落在半径 RS 的球面上：底部沉入花头内部
    m.position.copy(C).addScaledVector(f.normal, (RS - f.depth * 0.92) * HEAD_SCALE);
    m.userData.mouthAxis = y.clone(); m.userData.closedBud = f.open < 0.35;
    m.userData.cupWidth = f.rm * 2; m.userData.cupDepth = f.depth; m.userData.petal = true;
    group.add(m); axes.push(y.clone());
  }
  group.userData.stats = { heads: 1, florets: N, rows: 1 };
  group.userData.floretMouthAxes = axes;
  group.userData.centre = C.clone();
  return group;
}

// —— 真实切花枝 ——
function stemGeometry(top, tier) {
  const radial = tier === 'low' ? 8 : tier === 'medium' ? 12 : 16, rows = tier === 'low' ? 18 : 40;
  const nodeY = top * 0.48, cutDrop = 0.32; // 斜切口：一侧比另一侧低 cutDrop
  const pos = [], col = [], idx = [], green = new THREE.Color('#5d8c3e'), dark = new THREE.Color('#4a7432'), blush = new THREE.Color('#7a5a40');
  const rOf = y => { const t = y / top; let r = 0.30 - 0.07 * t; r += 0.05 * Math.exp(-Math.pow((y - nodeY) / 0.35, 2)); return r; };
  for (let j = 0; j <= rows; j++) {
    const v = j / rows;
    for (let i = 0; i <= radial; i++) {
      const a = i / radial * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
      let y = v * top; if (j === 0) y = cutDrop * (1 + ca) / 2;           // 斜切底口
      const rib = 1 + 0.035 * Math.cos(a * 6);                            // 细纵棱
      const r = rOf(y) * rib;
      pos.push(r * ca, y, r * sa);
      const c = green.clone().lerp(dark, 0.5 + 0.5 * Math.cos(a * 6));
      c.lerp(blush, 0.35 * Math.exp(-Math.pow((y - nodeY) / 0.5, 2)) + 0.15 * smooth(top - 3, top, y));
      col.push(c.r, c.g, c.b);
    }
  }
  for (let j = 0; j < rows; j++) for (let i = 0; i < radial; i++) {
    const a = j * (radial + 1) + i, b = a + radial + 1;
    idx.push(a, a + 1, b, a + 1, b + 1, b);
  }
  // 斜切面：外圈表皮绿 → 维管环浅绿白 → 中空髓腔（大丽花茎中空）
  const ring = [[1, '#5f8a42'], [0.82, '#d9e6b8'], [0.62, '#c4d69c'], [0.5, '#6f6a4a'], [0, '#3f3a2a']];
  const base = pos.length / 3;
  for (const [s, hex] of ring) {
    const cc = new THREE.Color(hex);
    for (let i = 0; i <= radial; i++) {
      const a = i / radial * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), r = rOf(0) * s;
      const y = cutDrop * (1 + r * ca / rOf(0)) / 2 + (s < 0.5 ? 0.06 * (1 - s / 0.5) : 0);
      pos.push(r * ca, y, r * sa); col.push(cc.r, cc.g, cc.b);
    }
  }
  for (let k = 0; k < ring.length - 1; k++) for (let i = 0; i < radial; i++) {
    const a = base + k * (radial + 1) + i, b = a + radial + 1;
    idx.push(a, b, a + 1, a + 1, b, b + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx); g.computeVertexNormals();
  return { g, nodeY, rOf };
}
// 叶片剪掉后留下的一对短叶柄残桩（花店切花常见处理）
function petioleStub(r, angle, y) {
  const g = new THREE.CylinderGeometry(0.07, 0.11, 0.55, 8, 1);
  g.translate(0, 0.275, 0); g.rotateZ(-1.0); g.rotateY(angle); g.translate(Math.cos(angle) * r * 0.8, y, -Math.sin(angle) * r * 0.8);
  return g;
}
// 总苞片：外层 6 枚绿色小苞片，向下反卷
function bracts(y0, n = 6) {
  const gs = [];
  for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2 + 0.3, s = new THREE.Shape();
    s.moveTo(-0.13, 0); s.quadraticCurveTo(-0.16, 0.32, 0, 0.62); s.quadraticCurveTo(0.16, 0.32, 0.13, 0); s.lineTo(-0.13, 0);
    const g = new THREE.ShapeGeometry(s, 4);
    const p = g.attributes.position; for (let k = 0; k < p.count; k++) { const yy = p.getY(k); p.setZ(k, 0.25 * yy * yy); }
    g.rotateX(-Math.PI / 2 - 0.55); // 由花头下缘向外下方反卷
    g.translate(0, 0, 0.42); g.rotateY(a); g.translate(0, y0, 0);
    g.computeVertexNormals(); gs.push(g);
  }
  return mergeGeometries(gs);
}

export const POMPON_DAHLIA = { pomponDahlia: { name: '绒球大丽花', tag: '3D', en: 'Pompon dahlia', cat: 'main', defLen: 40, colors: ['#e45a9f'], colorNames: ['粉'], note: '绒球型大丽花（米米菊）：向外开口的卷筒舌瓣按 137.5° 黄金角密排成近乎完美的圆球，花瓣由花心向外逐级变大、张开；带斜切口的真实切花枝。' } };

export function buildPomponDahliaPlant(type, length, seed, color, detail) {
  const L = length || POMPON_DAHLIA.pomponDahlia.defLen, tier = tierOf(detail);
  const plant = new THREE.Group();
  const head = buildPomponDahliaHead(seed, detail); head.position.y = L; plant.add(head);
  const top = L + 1.2; // 茎顶插入花头内部
  const { g, nodeY, rOf } = stemGeometry(top, tier);
  const stubs = mergeGeometries([petioleStub(rOf(nodeY), 0.4, nodeY), petioleStub(rOf(nodeY), 0.4 + Math.PI, nodeY)]);
  stubs.deleteAttribute('uv'); stubs.deleteAttribute('normal'); stubs.computeVertexNormals();
  const stem = new THREE.Mesh(g, stemMat); stem.userData.stem = true; plant.add(stem);
  plant.add(new THREE.Mesh(stubs, bractMat));
  const receptacle = new THREE.Mesh(new THREE.SphereGeometry(0.42, 14, 10), bractMat); receptacle.scale.set(1, 0.7, 1); receptacle.position.y = L + 0.55; plant.add(receptacle);
  plant.add(new THREE.Mesh(bracts(L + 0.62), bractMat));
  plant.userData = { ...plant.userData, head: new THREE.Vector3(0, L + C.y, 0), headR: 2.5, stemR: 0.28, type: 'pomponDahlia', stats: head.userData.stats, flattened: true, heads: [], accent: [] };
  return plant;
}
