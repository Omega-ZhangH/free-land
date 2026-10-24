// 新中式花器：青花将军罐、磨砂玻璃锥形瓶、绿地青花大圆罐
// 遵循与 vessels.js 完全一致的物理/求解器契约，单位：厘米，+Y 向上
import * as THREE from 'three';
import { VESSELS } from './vessels.js';

const V2 = (x, y) => new THREE.Vector2(x, y);

/** 沿 y 升序的分段线性插值 */
function interp(pts) {
  return y => {
    if (y <= pts[0][0]) return pts[0][1];
    for (let i = 1; i < pts.length; i++) {
      if (y <= pts[i][0]) {
        const [y0, r0] = pts[i - 1], [y1, r1] = pts[i];
        return r0 + (r1 - r0) * (y - y0) / (y1 - y0);
      }
    }
    return pts[pts.length - 1][1];
  };
}

function shadowAll(g) {
  g.traverse(o => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return g;
}

/* ---------------- 纹样 Canvas 缓存与生成 ---------------- */
const TEX_CACHE = {};

function createSafeCanvas(w, h) {
  if (typeof document === 'undefined' || !document.createElement) return null;
  try {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  } catch {
    return null;
  }
}


/** 外壁：先用样条把稀疏母线点加密成平滑轮廓，再按弧长重排 uv.v（纹样不再被少数长段拉伸） */
function latheSmooth(pts, seg, n = 72) {
  const sp = new THREE.SplineCurve(pts).getSpacedPoints(n);
  const geo = new THREE.LatheGeometry(sp, seg);
  const acc = [0];
  for (let i = 1; i < sp.length; i++) acc.push(acc[i - 1] + sp[i].distanceTo(sp[i - 1]));
  const uv = geo.attributes.uv, total = acc[acc.length - 1];
  for (let k = 0; k < uv.count; k++) uv.setY(k, acc[k % sp.length] / total);
  uv.needsUpdate = true;
  return geo;
}

/* 纹样随机数：固定种子，保证每次生成同一张贴图 */
function texRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 横向无缝：同一笔在 x-W / x / x+W 各画一次 */
function wrapDraw(ctx, W, fn) {
  for (const ox of [-W, 0, W]) {
    ctx.save();
    ctx.translate(ox, 0);
    fn();
    ctx.restore();
  }
}

function finishTex(canvas, key) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace; // 不设的话 canvas 颜色按线性读，整体发灰发白
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 4;
  TEX_CACHE[key] = tex;
  return tex;
}


/** 磨砂玻璃粗糙度贴图：0.3~0.6 的细颗粒噪声 */
function getFrostTexture() {
  if (TEX_CACHE.frost) return TEX_CACHE.frost;
  const N = 256;
  const canvas = createSafeCanvas(N, N);
  const ctx = canvas && canvas.getContext ? canvas.getContext('2d') : null;
  if (!ctx || typeof ctx.createImageData !== 'function') return null;
  const img = ctx.createImageData(N, N), R = texRng(9);
  for (let i = 0; i < N * N; i++) {
    const v = 150 + Math.floor(R() * 90);
    img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v;
    img.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 4);
  TEX_CACHE.frost = tex;
  return tex;
}

/**
 * 青花瓶（f88b91a0）：冷白瓷地 + 满绘。实拍里的「青」是偏灰的青绿（发色样本约 #4f7d5c ~ #6f9c84），
 * 不是钴蓝；要改钴蓝只改 QH_INK / QH_FILL 两个常量。
 * 纹样按实拍：大片实心叶、勾线小花攒成的绣球团、勾线牡丹、折枝梅、细茎卷须，铺满腹部；口、足各两道弦纹。
 */
const QH_INK = '#3f6e52';
const QH_FILL = '#5f8f6f';
function getQinghuaTexture() {
  if (TEX_CACHE.qinghua) return TEX_CACHE.qinghua;
  const W = 2048, H = 1024;
  const canvas = createSafeCanvas(W, H);
  if (!canvas) return null;
  const ctx = canvas.getContext ? canvas.getContext('2d') : null;
  if (!ctx || typeof ctx.beginPath !== 'function') return null;
  let R = texRng(20261020);
  ctx.fillStyle = '#eef3ef';
  ctx.fillRect(0, 0, W, H);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const flower5 = (x, y, r, rot, filled) => {
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const a = rot + (i / 5) * Math.PI * 2;
      ctx.moveTo(x, y);
      ctx.arc(x + Math.cos(a) * r * 0.55, y + Math.sin(a) * r * 0.55, r * 0.48, a - 1.9, a + 1.9);
      ctx.closePath();
    }
    ctx.fillStyle = filled ? QH_FILL : '#eef3ef';
    ctx.fill();
    ctx.strokeStyle = QH_INK;
    ctx.lineWidth = Math.max(1.6, r * 0.09);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x, y, r * 0.18, 0, Math.PI * 2);
    ctx.fillStyle = QH_INK;
    ctx.fill();
    for (let i = 0; i < 8; i++) { // 花蕊短线
      const a = rot + i * 0.785;
      ctx.moveTo(x + Math.cos(a) * r * 0.2, y + Math.sin(a) * r * 0.2);
      ctx.lineTo(x + Math.cos(a) * r * 0.36, y + Math.sin(a) * r * 0.36);
    }
    ctx.lineWidth = 1.4;
    ctx.stroke();
  };
  const leaf = (x, y, len, ang, wid, filled = true) => {
    const c = Math.cos(ang), s = Math.sin(ang);
    const P = (u, v) => [x + c * u - s * v, y + s * u + c * v];
    ctx.beginPath();
    ctx.moveTo(...P(0, 0));
    ctx.bezierCurveTo(...P(len * 0.3, -wid), ...P(len * 0.75, -wid * 0.8), ...P(len, 0));
    ctx.bezierCurveTo(...P(len * 0.75, wid * 0.8), ...P(len * 0.3, wid), ...P(0, 0));
    ctx.fillStyle = filled ? QH_FILL : '#eef3ef';
    ctx.fill();
    ctx.strokeStyle = QH_INK;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.beginPath(); // 叶脉留白
    ctx.moveTo(...P(len * 0.08, 0));
    ctx.lineTo(...P(len * 0.85, 0));
    ctx.strokeStyle = filled ? '#dfe9e2' : QH_INK;
    ctx.lineWidth = 1.6;
    ctx.stroke();
  };
  const stem = (pts, w) => {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length - 1; i++) {
      const mx = (pts[i][0] + pts[i + 1][0]) / 2, my = (pts[i][1] + pts[i + 1][1]) / 2;
      ctx.quadraticCurveTo(pts[i][0], pts[i][1], mx, my);
    }
    const L = pts[pts.length - 1];
    ctx.lineTo(L[0], L[1]);
    ctx.strokeStyle = QH_INK;
    ctx.lineWidth = w;
    ctx.stroke();
  };
  const hydrangea = (cx, cy, rad) => { // 勾线小花攒成的团
    const n = Math.round(rad * rad / 260);
    for (let i = 0; i < n; i++) {
      const a = i * 2.39996, rr = rad * Math.sqrt((i + 0.5) / n);
      flower5(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr * 0.92, 15 + R() * 4, R() * 6, false);
    }
  };
  const peony = (cx, cy, rad) => { // 勾线牡丹：三层波边花瓣
    for (let layer = 0; layer < 3; layer++) {
      const rr = rad * (1 - layer * 0.28), n = 7 + layer;
      ctx.beginPath();
      for (let i = 0; i <= n * 8; i++) {
        const a = (i / (n * 8)) * Math.PI * 2;
        const w = rr * (0.82 + 0.18 * Math.abs(Math.sin(a * n / 2)));
        const x = cx + Math.cos(a) * w, y = cy + Math.sin(a) * w * 0.8;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fillStyle = layer === 1 ? '#d9e6dd' : '#eef3ef';
      ctx.fill();
      ctx.strokeStyle = QH_INK;
      ctx.lineWidth = 2.4;
      ctx.stroke();
      for (let i = 0; i < n; i++) { // 瓣上细纹
        const a = (i / n) * Math.PI * 2 + layer;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * rr * 0.55, cy + Math.sin(a) * rr * 0.44);
        ctx.lineTo(cx + Math.cos(a) * rr * 0.8, cy + Math.sin(a) * rr * 0.64);
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }
    ctx.beginPath();
    ctx.arc(cx, cy, rad * 0.16, 0, Math.PI * 2);
    ctx.fillStyle = QH_FILL;
    ctx.fill();
  };

  // 口沿、颈、足的弦纹带（v=0 在足，v=1 在口；canvas y 向下所以足在下）
  ctx.fillStyle = QH_FILL;
  for (const [y, h] of [[8, 14], [34, 6], [H - 70, 8], [H - 52, 18], [H - 24, 6]]) ctx.fillRect(0, y, W, h);
  // 颈部一圈小叶卷草
  for (let i = 0; i < 48; i++) {
    const x = (i / 48) * W;
    leaf(x, 66, 30, -0.5 + (i % 2) * 1.0 + 0.0, 9);
  }

  // 腹部满绘：8 组主题横向排开，彼此用茎叶连起来
  const motifs = [];
  for (let i = 0; i < 8; i++) {
    motifs.push({ x: (i + 0.5) * (W / 8) + (R() - 0.5) * 60, y: 260 + (i % 2) * 300 + (R() - 0.5) * 60, kind: i % 4 });
  }
  wrapDraw(ctx, W, () => {
    R = texRng(77); // 每次 wrap 重置，三份完全相同 → 横向无缝
    // 先画茎和大叶（底层），再画花
    for (const m of motifs) {
      const pts = [[m.x - 120, H - 110], [m.x - 40 + R() * 80, m.y + 200], [m.x + (R() - 0.5) * 60, m.y + 60], [m.x, m.y]];
      stem(pts, 7);
      for (let k = 0; k < 9; k++) {
        const t = 0.1 + k * 0.1;
        const px = pts[0][0] + (m.x - pts[0][0]) * t + (R() - 0.5) * 40;
        const py = pts[0][1] + (m.y - pts[0][1]) * t;
        leaf(px, py, 110 + R() * 80, (k % 2 ? -0.6 : -2.5) + (R() - 0.5) * 0.8, 30 + R() * 18, R() < 0.8);
      }
      // 卷须与小折枝梅
      for (let k = 0; k < 3; k++) {
        const bx = m.x + (R() - 0.5) * 200, by = m.y + (R() - 0.5) * 200;
        stem([[m.x, m.y + 40], [bx, by + 40], [bx + 30, by]], 3);
        flower5(bx + 30, by, 20 + R() * 8, R() * 6, false);
        flower5(bx + 60, by - 26, 13, R() * 6, false);
        ctx.beginPath();
        ctx.arc(bx + 6, by - 30, 6, 0, Math.PI * 2);
        ctx.strokeStyle = QH_INK; ctx.lineWidth = 2; ctx.stroke();
      }
    }
    for (const m of motifs) {
      if (m.kind === 0 || m.kind === 2) hydrangea(m.x, m.y, 150 + R() * 30);
      else peony(m.x, m.y, 125 + R() * 25);
    }
    // 空隙里补小花小叶，保证满绘
    for (let i = 0; i < 160; i++) {
      const x = R() * W, y = 120 + R() * (H - 230);
      if (R() < 0.5) flower5(x, y, 16 + R() * 10, R() * 6, R() < 0.25);
      else leaf(x, y, 50 + R() * 40, R() * 6.28, 15, true);
    }
  });
  return finishTex(canvas, 'qinghua');
}

/**
 * 绿地青花大圆罐（4effc36d）：饱和苹果绿釉地（实拍样本约 #6aa23a）+ 满布白梅：
 * 深灰蓝老干横斜穿过罐身，白梅五瓣带浅蓝勾边与蓝蕊，大小错落，约占 40% 面积。
 */
function getGreenQinghuaTexture() {
  if (TEX_CACHE.green_qinghua) return TEX_CACHE.green_qinghua;
  const W = 2048, H = 1024;
  const canvas = createSafeCanvas(W, H);
  if (!canvas) return null;
  const ctx = canvas.getContext ? canvas.getContext('2d') : null;
  if (!ctx || typeof ctx.beginPath !== 'function') return null;
  let R = texRng(4);
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, '#4f8a24');
  grad.addColorStop(0.15, '#64a032');
  grad.addColorStop(0.5, '#78b43e');
  grad.addColorStop(0.85, '#5e9a2e');
  grad.addColorStop(1, '#3f7a1e');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // 口沿 / 足：白圈 + 蓝弦纹
  ctx.fillStyle = '#e8eef2';
  ctx.fillRect(0, 0, W, 16);
  ctx.fillRect(0, H - 26, W, 26);
  ctx.fillStyle = '#3d5878';
  ctx.fillRect(0, 16, W, 5);
  ctx.fillRect(0, H - 32, W, 5);

  const branch = (x0, y0, ang, len, w, depth) => {
    let x = x0, y = y0, a = ang;
    const seg = 10;
    const pts = [[x, y]];
    for (let i = 0; i < seg; i++) {
      a += (R() - 0.5) * 0.7;
      x += Math.cos(a) * len / seg;
      y += Math.sin(a) * len / seg;
      pts.push([x, y]);
    }
    for (let i = 1; i < pts.length; i++) { // 老干：灰蓝，越往梢越细
      const t = i / pts.length;
      ctx.beginPath();
      ctx.moveTo(...pts[i - 1]);
      ctx.lineTo(...pts[i]);
      ctx.strokeStyle = '#34465e';
      ctx.lineWidth = w * (1 - 0.6 * t);
      ctx.stroke();
      ctx.strokeStyle = '#8fa2b8'; // 枝上浅色皴线
      ctx.lineWidth = Math.max(1, w * 0.18 * (1 - 0.6 * t));
      ctx.stroke();
    }
    const out = [];
    for (let i = 2; i < pts.length; i++) {
      if (depth > 0 && R() < 0.3) out.push(() => branch(pts[i][0], pts[i][1], a + (R() < 0.5 ? -1 : 1) * (0.6 + R() * 0.6), len * 0.5, w * 0.55, depth - 1));
      if (R() < 0.45) blossoms.push([pts[i][0] + (R() - 0.5) * 70, pts[i][1] + (R() - 0.5) * 70, w]);
    }
    blossoms.push([x, y, w]);
    out.forEach(f => f());
  };
  const plum = (x, y, r, rot) => {
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const a = rot + (i / 5) * Math.PI * 2;
      ctx.moveTo(x + Math.cos(a) * r * 0.25, y + Math.sin(a) * r * 0.25);
      ctx.arc(x + Math.cos(a) * r * 0.58, y + Math.sin(a) * r * 0.58, r * 0.44, 0, Math.PI * 2);
    }
    ctx.fillStyle = '#f7fafc';
    ctx.fill();
    ctx.strokeStyle = '#7d97b8';
    ctx.lineWidth = Math.max(1.4, r * 0.07);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x, y, r * 0.2, 0, Math.PI * 2);
    ctx.fillStyle = '#5a76a0';
    ctx.fill();
    for (let i = 0; i < 7; i++) { // 蓝点蕊
      const a = rot + i * 0.9;
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * r * 0.36, y + Math.sin(a) * r * 0.36, r * 0.05, 0, Math.PI * 2);
      ctx.fill();
    }
  };
  const blossoms = [];
  wrapDraw(ctx, W, () => {
    blossoms.length = 0;
    R = texRng(4); // 每次 wrap 重置，三份完全相同 → 横向无缝
    const R0 = R;
    // 5 株老梅：从下部斜向上横穿
    for (let i = 0; i < 6; i++) {
      const x = (i / 6) * W + R0() * 80;
      branch(x, H - 40 - R0() * 260, -0.75 - R0() * 0.5, 700 + R0() * 260, 26 + R0() * 8, 2);
    }
    for (const [x, y, w] of blossoms) plum(x, y, 28 + R() * 24 + w * 0.3, R() * 6);
    for (let i = 0; i < 90; i++) { // 散落小梅、花苞
      const x = R() * W, y = 60 + R() * (H - 140);
      if (R() < 0.7) plum(x, y, 12 + R() * 14, R() * 6);
      else { ctx.beginPath(); ctx.arc(x, y, 7, 0, Math.PI * 2); ctx.fillStyle = '#f7fafc'; ctx.fill(); ctx.strokeStyle = '#7d97b8'; ctx.lineWidth = 1.5; ctx.stroke(); }
    }
  });
  return finishTex(canvas, 'green_qinghua');
}

/* =========================================================================
   1. 青花将军罐 (qinghua_guan)
   圈足小、丰肩、短直颈、口沿明显凸唇，高 30cm，口内径 5cm，丰肩外径 9.5cm
   ========================================================================= */
export function buildQinghuaGuan() {
  const H = 30.0;
  const bottomY = 1.4;
  const mouthR = 5.0;
  const maxR = 9.5;
  const baseR = 5.2;
  const waterMax = 27.5;

  const innerPts = [
    [1.4, 4.6],
    [2.5, 4.7],
    [5.0, 5.3],
    [8.5, 6.3],
    [12.0, 7.4],
    [15.0, 8.4],
    [18.0, 9.0],
    [20.5, 8.8],
    [23.0, 7.8],
    [25.0, 6.2],
    [26.5, 4.85],
    [28.5, 4.8],
    [29.2, 4.9],
    [30.0, 5.0],
  ];
  const innerR = interp(innerPts);

  // 外壁轮廓（口沿凸唇更明显：外扩至 r=5.95 形成厚实圆滚凸唇）
  const outerP = [
    [5.2, 0.0],
    [5.2, 1.2],
    [5.3, 2.5],
    [5.8, 5.0],
    [6.8, 8.5],
    [7.9, 12.0],
    [8.9, 15.0],
    [9.5, 18.0], // 丰肩
    [9.3, 21.0],
    [8.4, 23.5],
    [6.8, 25.5],
    [5.4, 26.5], // 短直颈
    [5.35, 28.2],
    [5.95, 29.2], // 更加明显的凸唇
    [5.75, 29.8],
    [5.0, 30.0],  // 口沿顶
  ].map(([r, y]) => V2(r, y));

  const innerP = [
    [5.0, 30.0],
    [4.9, 29.2],
    [4.8, 28.2],
    [4.85, 26.5],
    [6.2, 25.0],
    [7.8, 23.0],
    [8.8, 20.5],
    [9.0, 18.0],
    [8.4, 15.0],
    [7.4, 12.0],
    [6.3, 8.5],
    [5.3, 5.0],
    [4.7, 2.5],
    [4.6, 1.4],
    [0.0, 1.4],
  ].map(([r, y]) => V2(r, y));

  const footP = [
    [0.0, 0.5],
    [4.4, 0.5],
    [4.6, 0.0],
    [5.2, 0.0],
    [5.2, 0.4],
  ].map(([r, y]) => V2(r, y));

  const SEG = 96;
  const outerGeo = latheSmooth(outerP, SEG);

  const innerGeo = new THREE.LatheGeometry(innerP, SEG);

  const footGeo = new THREE.LatheGeometry(footP, SEG);

  const tex = getQinghuaTexture();
  const matOuter = new THREE.MeshPhysicalMaterial({
    map: tex,
    color: 0xe8f0ee, // 实拍瓷地偏冷的青白
    roughness: 0.22,
    metalness: 0.02,
    clearcoat: 0.92,
    clearcoatRoughness: 0.05,
  });

  const matInner = new THREE.MeshPhysicalMaterial({
    color: 0xf4f0e6,
    roughness: 0.28,
    clearcoat: 0.6,
    clearcoatRoughness: 0.12,
    side: THREE.BackSide,
  });

  const matFoot = new THREE.MeshStandardMaterial({
    color: 0xe8decf,
    roughness: 0.88,
  });

  const meshOuter = new THREE.Mesh(outerGeo, matOuter);
  const meshInner = new THREE.Mesh(innerGeo, matInner);
  const meshFoot = new THREE.Mesh(footGeo, matFoot);
  meshFoot.position.y = 0.005;

  const g = new THREE.Group();
  g.add(meshOuter, meshInner, meshFoot);
  shadowAll(g);

  const waterGeo = new THREE.CircleGeometry(1, 48);
  const waterMat = new THREE.MeshPhysicalMaterial({
    color: 0x344840,
    roughness: 0.05,
    transparent: true,
    opacity: 0.85,
  });
  const water = new THREE.Mesh(waterGeo, waterMat);
  water.rotation.x = -Math.PI / 2;
  g.add(water);

  const setWater = f => {
    const y = bottomY + 0.1 + f * (waterMax - bottomY - 0.1);
    water.position.y = y;
    const r = innerR(y) - 0.05;
    water.scale.set(Math.max(0.1, r), Math.max(0.1, r), 1);
    water.visible = f > 0.01;
    return y;
  };

  return {
    group: g,
    height: H,
    visualH: Math.round(H),
    openR: +(mouthR - 0.3).toFixed(2),
    innerR,
    bottomY,
    insertLen: +(H - bottomY).toFixed(1),
    kenzan: null,
    size: Math.round(H + 2 * maxR),
    name: '青花将军罐',
    mass: 1750,
    baseR,
    waterMax,
    setWater,
    mouthR,
    maxR,
    porcelain: true,
  };
}

/* =========================================================================
   2. 磨砂玻璃锥形瓶 (frosted_cone)
   倒圆锥，高 24cm，底外径 3.6cm，口外径 6.3cm，厚底 1.2cm，冷蓝灰 #dfe8f0，带亮光抛光口沿
   ========================================================================= */
/* 磨砂玻璃（无 transmission 方案，手机友好）：
   - 外壳：自定义 fresnel —— 正视处乳白半透（α≈0.6），掠射边缘更亮更实（α→0.95），叠细噪声颗粒；
   - 内部 2 层同轴“雾层”（极淡，不写深度）：越靠后的茎被越多层罩住 → 低对比、柔化，近似磨砂散射；
   - 水：无顶面，只是一段淡青体色 + 玻璃上一条柔和的水位带（上下渐隐），不出白色水面。 */
function frostedShellMat({ base = 0x8597ab, a0 = 0.55, a1 = 0.93, rimGain = 0.45, grain = 0.05 } = {}) {
  const m = new THREE.MeshStandardMaterial({
    color: base, roughness: 0.85, metalness: 0, transparent: true, depthWrite: false, side: THREE.FrontSide,
  });
  m.onBeforeCompile = sh => {
    sh.uniforms.uA0 = { value: a0 };
    sh.uniforms.uA1 = { value: a1 };
    sh.uniforms.uRim = { value: rimGain };
    sh.uniforms.uGrain = { value: grain };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vObjP;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvObjP = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
uniform float uA0; uniform float uA1; uniform float uRim; uniform float uGrain;
varying vec3 vObjP;
float fh(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,37.719))) * 43758.5453); }`)
      .replace('#include <opaque_fragment>', `
float fr = pow(1.0 - clamp(abs(dot(normalize(normal), normalize(vViewPosition))), 0.0, 1.0), 2.2);
float gr = (fh(floor(vObjP * 24.0)) - 0.5) * uGrain;
outgoingLight = outgoingLight * (1.0 + gr) + vec3(0.92, 0.95, 0.98) * fr * uRim;
diffuseColor.a = mix(uA0, uA1, fr);
#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `frost-${a0}-${a1}-${rimGain}`;
  return m;
}

export function buildFrostedCone() {
  const H = 24.0;
  const bottomY = 1.5; // 实拍底厚明显：约 1.5cm 实心乳白底
  const mouthR = 5.95;
  const maxR = 6.3;
  const baseR = 4.5;
  const waterMax = 21.5;

  // 实拍 cffb803d：口宽 ≈ 底宽 ×1.4，壁身是几乎直的锥，近底处略收圆
  const outerP = [
    [0.0, 0.0], [4.2, 0.0], [4.45, 0.15], [4.55, 0.5],
    [4.65, 1.5], [5.0, 6.0], [5.35, 11.0], [5.7, 16.0], [6.05, 21.0], [6.3, 24.0],
  ];
  const innerPts = [
    [bottomY, 4.05], [6.0, 4.55], [11.0, 4.9], [16.0, 5.25], [21.0, 5.6], [23.7, 5.85], [24.0, 5.95],
  ];
  const innerR = interp(innerPts);
  const SEG = 64;
  const v2 = a => a.map(([r, y]) => V2(r, y));
  // 加厚口沿：外缘 6.3 → 内缘 5.85，顶部做圆角
  const lip = [[6.32, 24.08], [6.2, 24.22], [6.0, 24.22], [5.88, 24.08]];
  const shellPts = v2([...outerP, ...lip, ...innerPts.slice().reverse().map(([y, r]) => [r, y]), [0.0, bottomY]]);
  const glassGeo = new THREE.LatheGeometry(shellPts, SEG);

  const g = new THREE.Group();
  const meshBody = new THREE.Mesh(glassGeo, frostedShellMat());
  meshBody.material.userData.frosted = true;
  meshBody.renderOrder = 4;
  meshBody.receiveShadow = true;
  g.add(meshBody);

  // 实心乳白厚底（略更实，底缘透亮）
  const baseGeo = new THREE.CylinderGeometry(4.02, 4.55, bottomY - 0.02, SEG, 1, false);
  baseGeo.translate(0, bottomY / 2, 0);
  const baseMesh = new THREE.Mesh(baseGeo, frostedShellMat({ base: 0x8395a8, a0: 0.75, a1: 0.95, rimGain: 0.5 }));
  baseMesh.renderOrder = 2;
  g.add(baseMesh);

  // 内部雾层：两层同轴锥面，极淡，后侧茎叶多穿过几层 → 更朦胧
  for (const [k, op] of [[0.93, 0.2], [0.7, 0.16], [0.45, 0.12]]) {
    const pts = innerPts.map(([y, r]) => V2(r * k, y));
    const geo = new THREE.LatheGeometry(pts, 40);
    const m = new THREE.MeshBasicMaterial({ color: 0x8a9db0, transparent: true, opacity: op, depthWrite: false, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(geo, m);
    mesh.renderOrder = 3;
    g.add(mesh);
  }

  // 水体：无顶面的淡青体色
  const waterMat = new THREE.MeshBasicMaterial({ color: 0xb9d3da, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide });
  const waterMesh = new THREE.Mesh(new THREE.BufferGeometry(), waterMat);
  waterMesh.renderOrder = 3;
  // 水位带：贴在玻璃内壁的一圈上下渐隐带
  const bandMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uCol: { value: new THREE.Color(0xc7dde2) } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'uniform vec3 uCol; varying vec2 vUv; void main(){ float t = 1.0 - abs(vUv.y * 2.0 - 1.0); gl_FragColor = vec4(uCol, 0.34 * t * t); }',
  });
  const band = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 48, 1, true), bandMat);
  band.renderOrder = 5;
  g.add(waterMesh, band);

  const setWater = f => {
    const y = bottomY + 0.1 + f * (waterMax - bottomY - 0.1);
    waterMesh.geometry.dispose();
    waterMesh.geometry = new THREE.BufferGeometry();
    const h = y - bottomY;
    if (h > 0.05 && f > 0.01) {
      const rTop = innerR(y) - 0.04;
      waterMesh.geometry = new THREE.CylinderGeometry(rTop, innerR(bottomY) - 0.04, h, 36, 1, true);
      waterMesh.position.y = bottomY + h / 2;
      waterMesh.visible = true;
      band.position.y = y;
      band.scale.set(rTop + 0.02, 0.9, rTop + 0.02);
      band.visible = true;
    } else {
      waterMesh.visible = false;
      band.visible = false;
    }
    return y;
  };

  return {
    group: g,
    height: H,
    visualH: Math.round(H),
    openR: +(mouthR - 0.3).toFixed(2),
    innerR,
    bottomY,
    insertLen: +(H - bottomY).toFixed(1),
    kenzan: null,
    size: Math.round(H + 2 * maxR),
    name: '磨砂玻璃锥形瓶',
    mass: 760,
    baseR,
    waterMax,
    setWater,
    mouthR,
    maxR,
    glass: true,
  };
}

/* =========================================================================
   3. 绿地青花大圆罐 (green_qinghua_guan)
   矮胖大圆罐，高 20cm，最大半径 12.5cm，腹部更圆鼓，材质 color 保持 0xffffff 全靠 map
   ========================================================================= */
export function buildGreenQinghuaGuan() {
  const H = 20.0;
  const bottomY = 1.2;
  const mouthR = 7.0;
  const maxR = 12.5;
  const baseR = 7.5;
  const waterMax = 17.5;

  const innerPts = [
    [1.2, 6.9],
    [2.4, 7.5],
    [4.2, 9.1],
    [6.5, 11.0],
    [8.5, 11.9],
    [10.0, 12.0],
    [11.5, 11.9],
    [13.5, 11.0],
    [15.5, 9.6],
    [17.2, 7.6],
    [18.5, 7.0],
    [20.0, 7.0],
  ];
  const innerR = interp(innerPts);

  // 更加圆鼓饱满的腹部外轮廓
  const outerP = [
    [7.5, 0.0],
    [7.5, 1.2],
    [8.4, 2.4],
    [9.8, 4.2],
    [11.5, 6.5],
    [12.4, 8.5],
    [12.5, 10.0], // 丰满饱鼓腰线
    [12.4, 11.5],
    [11.6, 13.5],
    [10.2, 15.5],
    [8.2, 17.2],
    [7.4, 18.2],
    [7.7, 19.4], // 凸唇
    [7.4, 20.0],
    [7.0, 20.0],
  ].map(([r, y]) => V2(r, y));

  const innerP = [
    [7.0, 20.0],
    [7.0, 18.5],
    [7.6, 17.2],
    [9.6, 15.5],
    [11.0, 13.5],
    [11.9, 11.5],
    [12.0, 10.0],
    [11.9, 8.5],
    [11.0, 6.5],
    [9.1, 4.2],
    [7.5, 2.4],
    [6.9, 1.2],
    [0.0, 1.2],
  ].map(([r, y]) => V2(r, y));

  const footP = [
    [0.0, 0.4],
    [6.8, 0.4],
    [7.0, 0.0],
    [7.5, 0.0],
    [7.5, 0.4],
  ].map(([r, y]) => V2(r, y));

  const SEG = 96;
  const outerGeo = latheSmooth(outerP, SEG);

  const innerGeo = new THREE.LatheGeometry(innerP, SEG);

  const footGeo = new THREE.LatheGeometry(footP, SEG);

  const tex = getGreenQinghuaTexture();
  // 关键：color 严格设为纯白 0xffffff，防止相乘洗白饱和翠绿底色
  const matOuter = new THREE.MeshPhysicalMaterial({
    map: tex,
    color: 0xffffff,
    roughness: 0.22,
    clearcoat: 0.9,
    clearcoatRoughness: 0.06,
  });

  const matInner = new THREE.MeshPhysicalMaterial({
    color: 0xf5f3ea,
    roughness: 0.3,
    clearcoat: 0.5,
    side: THREE.BackSide,
  });

  const matFoot = new THREE.MeshStandardMaterial({
    color: 0xe5dac9,
    roughness: 0.86,
  });

  const meshOuter = new THREE.Mesh(outerGeo, matOuter);
  const meshInner = new THREE.Mesh(innerGeo, matInner);
  const meshFoot = new THREE.Mesh(footGeo, matFoot);
  meshFoot.position.y = 0.005;

  const g = new THREE.Group();
  g.add(meshOuter, meshInner, meshFoot);
  shadowAll(g);

  const waterGeo = new THREE.CircleGeometry(1, 48);
  const waterMat = new THREE.MeshPhysicalMaterial({
    color: 0x34463a,
    roughness: 0.05,
    transparent: true,
    opacity: 0.85,
  });
  const water = new THREE.Mesh(waterGeo, waterMat);
  water.rotation.x = -Math.PI / 2;
  g.add(water);

  const setWater = f => {
    const y = bottomY + 0.1 + f * (waterMax - bottomY - 0.1);
    water.position.y = y;
    const r = innerR(y) - 0.05;
    water.scale.set(Math.max(0.1, r), Math.max(0.1, r), 1);
    water.visible = f > 0.01;
    return y;
  };

  return {
    group: g,
    height: H,
    visualH: Math.round(H),
    openR: +(mouthR - 0.3).toFixed(2),
    innerR,
    bottomY,
    insertLen: +(H - bottomY).toFixed(1),
    kenzan: null,
    size: Math.round(H + 2 * maxR),
    name: '绿地青花大圆罐',
    mass: 1520,
    baseR,
    waterMax,
    setWater,
    mouthR,
    maxR,
    porcelain: true,
  };
}

/* ---------------- 物理字段纯函数（供测试与插花求解） ---------------- */
export const XZS_VESSEL_IDS = ['qinghua_guan', 'frosted_cone', 'green_qinghua_guan'];

export function xzsVesselFields(id) {
  if (id === 'qinghua_guan') {
    const innerR = interp([
      [1.4, 4.6], [2.5, 4.7], [5.0, 5.3], [8.5, 6.3], [12.0, 7.4],
      [15.0, 8.4], [18.0, 9.0], [20.5, 8.8], [23.0, 7.8], [25.0, 6.2],
      [26.5, 4.85], [28.5, 4.8], [29.2, 4.9], [30.0, 5.0],
    ]);
    return {
      height: 30.0,
      visualH: 30,
      openR: 4.7,
      innerR,
      bottomY: 1.4,
      insertLen: 28.6,
      kenzan: null,
      size: 49,
      name: '青花将军罐',
      mass: 1750,
      baseR: 5.2,
      waterMax: 27.5,
      mouthR: 5.0,
      maxR: 9.5,
      porcelain: true,
    };
  }
  if (id === 'frosted_cone') {
    const innerR = interp([
      [1.2, 3.25], [5.0, 3.82], [10.0, 4.53], [15.0, 5.24], [20.0, 5.95], [24.0, 5.95],
    ]);
    return {
      height: 24.0,
      visualH: 24,
      openR: 5.65,
      innerR,
      bottomY: 1.2,
      insertLen: 22.8,
      kenzan: null,
      size: 37,
      name: '磨砂玻璃锥形瓶',
      mass: 760,
      baseR: 3.6,
      waterMax: 21.5,
      mouthR: 5.95,
      maxR: 6.3,
      glass: true,
    };
  }
  if (id === 'green_qinghua_guan') {
    const innerR = interp([
      [1.2, 6.9], [2.4, 7.5], [4.2, 9.1], [6.5, 11.0], [8.5, 11.9],
      [10.0, 12.0], [11.5, 11.9], [13.5, 11.0], [15.5, 9.6], [17.2, 7.6],
      [18.5, 7.0], [20.0, 7.0],
    ]);
    return {
      height: 20.0,
      visualH: 20,
      openR: 6.7,
      innerR,
      bottomY: 1.2,
      insertLen: 18.8,
      kenzan: null,
      size: 45,
      name: '绿地青花大圆罐',
      mass: 1520,
      baseR: 7.5,
      waterMax: 17.5,
      mouthR: 7.0,
      maxR: 12.5,
      porcelain: true,
    };
  }
  return null;
}

/* ---------------- 向 VESSELS 注册 ---------------- */
Object.assign(VESSELS, {
  qinghua_guan: {
    name: '青花将军罐',
    sub: '约 30 cm',
    build: buildQinghuaGuan,
    price: '待确认',
    dims: '待确认',
  },
  frosted_cone: {
    name: '磨砂玻璃锥形瓶',
    sub: '约 24 cm',
    build: buildFrostedCone,
    price: '待确认',
    dims: '待确认',
  },
  green_qinghua_guan: {
    name: '绿地青花大圆罐',
    sub: '约 20 cm',
    build: buildGreenQinghuaGuan,
    price: '待确认',
    dims: '待确认',
  },
});
