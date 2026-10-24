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

/**
 * 青花将军罐：暖白地 + 青绿偏蓝满绘（2048x1024）
 * 颈部回纹/卷草带、肩部如意云头纹带、腹部 4 朵大缠枝牡丹满绘、近足莲瓣纹带
 */
function getQinghuaTexture() {
  if (TEX_CACHE.qinghua) return TEX_CACHE.qinghua;
  const canvas = createSafeCanvas(2048, 1024);
  if (!canvas) return null;
  const ctx = canvas.getContext ? canvas.getContext('2d') : null;
  if (!ctx) return null;

  const W = 2048, H = 1024;
  // 瓷胎底色：微暖温润白瓷
  ctx.fillStyle = '#f6f3eb';
  ctx.fillRect(0, 0, W, H);

  if (typeof ctx.beginPath === 'function') {
    // 微妙瓷釉垂釉与自然光影渐变
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, '#f2ece0');
    grad.addColorStop(0.12, '#f8f5ee');
    grad.addColorStop(0.5, '#fcfaf5');
    grad.addColorStop(0.85, '#f5efe4');
    grad.addColorStop(1, '#ebe3d3');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    // 调色板：青绿偏蓝色系
    const primary = '#2f8f7f';     // 主青绿色
    const secondary = '#4fa898';   // 浅青绿染水
    const darkLine = '#1f6f62';    // 勾线青绿
    const deepAccent = '#134e45';  // 聚青暗部
    const softWash = 'rgba(79, 168, 152, 0.28)';

    // --- 1. 颈部带（回纹带，y ≈ 75~115） ---
    ctx.strokeStyle = darkLine;
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(0, 72); ctx.lineTo(W, 72);
    ctx.moveTo(0, 118); ctx.lineTo(W, 118);
    ctx.stroke();

    ctx.fillStyle = softWash;
    ctx.fillRect(0, 72, W, 46);

    // 连续回纹
    const meanderCount = 48;
    const mw = W / meanderCount;
    ctx.strokeStyle = primary;
    ctx.lineWidth = 2.2;
    for (let i = 0; i < meanderCount; i++) {
      const mx = i * mw;
      ctx.beginPath();
      ctx.moveTo(mx + 4, 110);
      ctx.lineTo(mx + mw - 4, 110);
      ctx.lineTo(mx + mw - 4, 80);
      ctx.lineTo(mx + mw * 0.35, 80);
      ctx.lineTo(mx + mw * 0.35, 98);
      ctx.lineTo(mx + mw * 0.72, 98);
      ctx.stroke();
    }

    // --- 2. 肩部带（如意云头纹带，y ≈ 180~270） ---
    ctx.strokeStyle = darkLine;
    ctx.lineWidth = 3.0;
    ctx.beginPath();
    ctx.moveTo(0, 178); ctx.lineTo(W, 178);
    ctx.stroke();

    const ruyiCount = 16;
    const rw = W / ruyiCount;
    for (let i = 0; i < ruyiCount; i++) {
      const rx = i * rw;
      ctx.save();
      ctx.translate(rx, 178);

      // 云头外廓
      ctx.fillStyle = secondary;
      ctx.strokeStyle = darkLine;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(rw * 0.15, 45, rw * 0.32, 78, rw * 0.5, 78);
      ctx.bezierCurveTo(rw * 0.68, 78, rw * 0.85, 45, rw, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // 内层云纹留白与青线
      ctx.fillStyle = '#f6f3eb';
      ctx.beginPath();
      ctx.arc(rw * 0.36, 36, 12, 0, Math.PI * 2);
      ctx.arc(rw * 0.64, 36, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = primary;
      ctx.lineWidth = 1.8;
      ctx.stroke();

      // 云心水滴坠
      ctx.fillStyle = primary;
      ctx.beginPath();
      ctx.arc(rw * 0.5, 52, 6, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }

    // --- 3. 近足带（莲瓣纹带，y ≈ 880~980） ---
    ctx.strokeStyle = darkLine;
    ctx.lineWidth = 3.0;
    ctx.beginPath();
    ctx.moveTo(0, 878); ctx.lineTo(W, 878);
    ctx.moveTo(0, 982); ctx.lineTo(W, 982);
    ctx.stroke();

    const petalCount = 20;
    const pw = W / petalCount;
    for (let i = 0; i < petalCount; i++) {
      const px = i * pw;
      ctx.save();
      ctx.translate(px, 982);

      // 仰莲瓣外框
      ctx.fillStyle = softWash;
      ctx.strokeStyle = darkLine;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(pw * 0.1, 0);
      ctx.lineTo(pw * 0.1, -65);
      ctx.quadraticCurveTo(pw * 0.5, -100, pw * 0.9, -65);
      ctx.lineTo(pw * 0.9, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // 莲瓣内层装饰尖拱与聚青花心
      ctx.fillStyle = primary;
      ctx.beginPath();
      ctx.moveTo(pw * 0.25, -10);
      ctx.lineTo(pw * 0.25, -55);
      ctx.quadraticCurveTo(pw * 0.5, -82, pw * 0.75, -55);
      ctx.lineTo(pw * 0.75, -10);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = deepAccent;
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(pw * 0.5, -15);
      ctx.lineTo(pw * 0.5, -74);
      ctx.stroke();

      ctx.restore();
    }

    // --- 4. 腹部满绘 4 朵大缠枝牡丹与密集卷叶藤蔓（y ≈ 300~860） ---
    const cycles = 4;
    const cw = W / cycles;

    // 主藤蔓（连续高振幅 S 弯，连接四大花头）
    ctx.strokeStyle = darkLine;
    ctx.lineWidth = 7.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let x = 0; x <= W; x += 6) {
      const u = (x / cw) * Math.PI * 2;
      const y = 570 + Math.sin(u) * 160 + Math.cos(u * 2) * 35;
      if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // 次级藤蔓（互相缠绕闭合）
    ctx.strokeStyle = primary;
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    for (let x = 0; x <= W; x += 8) {
      const u = (x / cw) * Math.PI * 2 + 1.4;
      const y = 560 + Math.cos(u) * 140 - Math.sin(u * 2) * 25;
      if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // 绘制层层勾勒与晕染的大牡丹花（直径约占罐高 1/4 ≈ 240px）
    function drawLargePeony(cx, cy, scale, rot) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(rot);

      // 外层波浪深裂花瓣（浅青绿晕染底 + 深青绿勾勒）
      const outerR = 115 * scale;
      const nOuter = 11;
      for (let i = 0; i < nOuter; i++) {
        const a = (i / nOuter) * Math.PI * 2;
        ctx.save();
        ctx.rotate(a);

        ctx.fillStyle = softWash;
        ctx.strokeStyle = darkLine;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(outerR * 0.45, -18 * scale);
        ctx.bezierCurveTo(outerR * 0.75, -42 * scale, outerR * 1.05, -30 * scale, outerR, 0);
        ctx.bezierCurveTo(outerR * 1.05, 30 * scale, outerR * 0.75, 42 * scale, outerR * 0.45, 18 * scale);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // 瓣尖波浪分叉细勾
        ctx.strokeStyle = primary;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(outerR * 0.7, 0);
        ctx.lineTo(outerR * 0.98, 0);
        ctx.stroke();

        ctx.restore();
      }

      // 中层饱满翻卷花瓣（双色分染）
      const midR = 75 * scale;
      const nMid = 9;
      for (let i = 0; i < nMid; i++) {
        const a = (i / nMid) * Math.PI * 2 + 0.35;
        ctx.save();
        ctx.rotate(a);

        ctx.fillStyle = secondary;
        ctx.strokeStyle = deepAccent;
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.arc(midR * 0.6, 0, 32 * scale, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = primary;
        ctx.beginPath();
        ctx.arc(midR * 0.68, 0, 18 * scale, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
      }

      // 内层包心叠瓣
      const innerR = 40 * scale;
      const nInner = 7;
      for (let i = 0; i < nInner; i++) {
        const a = (i / nInner) * Math.PI * 2 + 0.7;
        ctx.save();
        ctx.rotate(a);
        ctx.fillStyle = primary;
        ctx.strokeStyle = deepAccent;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(innerR * 0.5, 0, 16 * scale, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      // 花心聚青与点蕊
      ctx.fillStyle = deepAccent;
      ctx.beginPath();
      ctx.arc(0, 0, 18 * scale, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#f6f3eb';
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * 11 * scale, Math.sin(a) * 11 * scale, 2.2 * scale, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 牡丹三叉掌状卷叶
    function drawPeonyLeaf(lx, ly, rot, scale) {
      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate(rot);
      ctx.scale(scale, scale);

      ctx.fillStyle = primary;
      ctx.strokeStyle = darkLine;
      ctx.lineWidth = 2.2;

      ctx.beginPath();
      ctx.moveTo(0, 0);
      // 主裂片与左右两副裂片
      ctx.bezierCurveTo(25, -20, 55, -35, 80, -22);
      ctx.lineTo(72, -5);
      ctx.lineTo(95, 0);
      ctx.lineTo(72, 8);
      ctx.bezierCurveTo(55, 35, 25, 25, 0, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // 叶脉细勾
      ctx.strokeStyle = deepAccent;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(4, 0); ctx.lineTo(88, 0);
      ctx.moveTo(28, 0); ctx.lineTo(48, -16);
      ctx.moveTo(28, 0); ctx.lineTo(48, 16);
      ctx.moveTo(52, 0); ctx.lineTo(70, -10);
      ctx.moveTo(52, 0); ctx.lineTo(70, 10);
      ctx.stroke();

      ctx.restore();
    }

    // 细碎卷草嫩叶填空
    function drawSmallSprout(sx, sy, rot, scale) {
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(rot);
      ctx.scale(scale, scale);

      ctx.fillStyle = secondary;
      ctx.strokeStyle = darkLine;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(15, -10, 12, 0, Math.PI * 2);
      ctx.arc(28, 5, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(15, 2, 38, 8);
      ctx.stroke();

      ctx.restore();
    }

    // 铺设 4 朵大牡丹（高低错落）与繁密枝叶
    for (let c = 0; c < cycles; c++) {
      const bx = c * cw;
      // 上部大牡丹
      drawLargePeony(bx + cw * 0.28, 430, 1.05, 0.2);
      // 下部大牡丹
      drawLargePeony(bx + cw * 0.78, 670, 1.0, -0.4);

      // 主叶丛围裹
      drawPeonyLeaf(bx + cw * 0.12, 490, 0.6, 1.1);
      drawPeonyLeaf(bx + cw * 0.44, 360, -0.7, 1.0);
      drawPeonyLeaf(bx + cw * 0.62, 750, 0.8, 1.15);
      drawPeonyLeaf(bx + cw * 0.94, 590, -0.5, 1.0);

      // 缝隙补充次级叶与回卷小叶
      drawPeonyLeaf(bx + cw * 0.24, 600, 2.2, 0.9);
      drawPeonyLeaf(bx + cw * 0.82, 480, -1.8, 0.95);
      drawPeonyLeaf(bx + cw * 0.48, 680, 0.3, 0.85);
      drawPeonyLeaf(bx + cw * 0.05, 340, -0.3, 0.8);

      // 细卷草填补空白
      drawSmallSprout(bx + cw * 0.35, 310, 0.5, 1.0);
      drawSmallSprout(bx + cw * 0.68, 330, -0.8, 1.0);
      drawSmallSprout(bx + cw * 0.15, 780, 1.2, 0.9);
      drawSmallSprout(bx + cw * 0.88, 800, -1.4, 0.9);
    }

    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  TEX_CACHE.qinghua = tex;
  return tex;
}

/**
 * 绿地青花大圆罐：饱和苹果绿/翠绿底（#5ea832 ~ #7cbc3c，积釉 #4a8c28）
 * 满布白色梅花/小团花折枝 + 腹部一圈较大团花开光
 */
function getGreenQinghuaTexture() {
  if (TEX_CACHE.green_qinghua) return TEX_CACHE.green_qinghua;
  const canvas = createSafeCanvas(2048, 1024);
  if (!canvas) return null;
  const ctx = canvas.getContext ? canvas.getContext('2d') : null;
  if (!ctx) return null;

  const W = 2048, H = 1024;
  // 饱和翠绿/苹果绿釉色底
  ctx.fillStyle = '#65aa36';
  ctx.fillRect(0, 0, W, H);

  if (typeof ctx.beginPath === 'function') {
    // 积釉层次渐变（上下积釉浓深 #4a8c28，腹部饱满苹果绿 #7cbc3c）
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, '#4a8c28');
    grad.addColorStop(0.12, '#5ea832');
    grad.addColorStop(0.45, '#7cbc3c');
    grad.addColorStop(0.65, '#68b237');
    grad.addColorStop(0.9, '#4a8c28');
    grad.addColorStop(1, '#3e7820');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    const branchColor = '#2f5f8a'; // 深青兰细枝勾线
    const darkBlue = '#1c4566';    // 浓深青蓝
    const petalWhite = '#ffffff';

    // 上下口足弦纹带
    ctx.strokeStyle = darkBlue;
    ctx.lineWidth = 4.0;
    ctx.beginPath();
    ctx.moveTo(0, 50); ctx.lineTo(W, 50);
    ctx.moveTo(0, 65); ctx.lineTo(W, 65);
    ctx.moveTo(0, 960); ctx.lineTo(W, 960);
    ctx.moveTo(0, 975); ctx.lineTo(W, 975);
    ctx.stroke();

    // 1. 腹部 4 个圆形团花开光（大团花直径约 180px）
    const numMedallions = 4;
    const medW = W / numMedallions;
    for (let m = 0; m < numMedallions; m++) {
      const cx = m * medW + medW * 0.5;
      const cy = 512;
      const rad = 105;

      ctx.save();
      // 开光外框（双道青花如意纹弦圈）
      ctx.strokeStyle = darkBlue;
      ctx.lineWidth = 5.0;
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = branchColor;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(cx, cy, rad - 9, 0, Math.PI * 2);
      ctx.stroke();

      // 开光内微微泛浅绿白玉底
      ctx.fillStyle = 'rgba(235, 252, 235, 0.28)';
      ctx.beginPath();
      ctx.arc(cx, cy, rad - 10, 0, Math.PI * 2);
      ctx.fill();

      // 开光中心团花（大五瓣白梅团聚与放射花蕊）
      ctx.translate(cx, cy);
      for (let p = 0; p < 5; p++) {
        const pa = (p / 5) * Math.PI * 2 - Math.PI / 2;
        const px = Math.cos(pa) * 36;
        const py = Math.sin(pa) * 36;

        ctx.fillStyle = petalWhite;
        ctx.strokeStyle = darkBlue;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(px, py, 32, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      // 团花花心青蓝晕染与花蕊
      ctx.fillStyle = branchColor;
      ctx.beginPath();
      ctx.arc(0, 0, 18, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = darkBlue;
      ctx.lineWidth = 1.8;
      for (let s = 0; s < 12; s++) {
        const sa = (s / 12) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(sa) * 26, Math.sin(sa) * 26);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 2. 满布白色五瓣小梅花与青蓝折枝（约每 10cm² 一朵，全图密布）
    function drawSmallPlum(x, y, r, angle) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);

      // 五瓣白花瓣
      for (let i = 0; i < 5; i++) {
        const th = (i / 5) * Math.PI * 2 - Math.PI / 2;
        const px = Math.cos(th) * r * 0.72;
        const py = Math.sin(th) * r * 0.72;

        ctx.fillStyle = petalWhite;
        ctx.strokeStyle = branchColor;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(px, py, r * 0.65, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      // 青蓝色花心
      ctx.fillStyle = branchColor;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.38, 0, Math.PI * 2);
      ctx.fill();

      // 深青蓝点蕊
      ctx.fillStyle = darkBlue;
      for (let i = 0; i < 6; i++) {
        const th = (i / 6) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(Math.cos(th) * r * 0.28, Math.sin(th) * r * 0.28, 1.4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    function drawBranchTwig(x0, y0, x1, y1) {
      ctx.strokeStyle = branchColor;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      const mx = (x0 + x1) * 0.5 + (Math.sin(x0 * 0.1) * 12);
      const my = (y0 + y1) * 0.5 + (Math.cos(y0 * 0.1) * 12);
      ctx.moveTo(x0, y0);
      ctx.quadraticCurveTo(mx, my, x1, y1);
      ctx.stroke();
    }

    // 网格化密布铺设折枝梅（避免覆盖开光正中心）
    const cols = 16;
    const rows = 8;
    const stepX = W / cols;
    const stepY = (H - 200) / rows;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const jx = (Math.sin(c * 3.7 + r * 1.5) * 0.35 + 0.5) * stepX;
        const jy = (Math.cos(c * 1.9 + r * 4.2) * 0.35 + 0.5) * stepY;
        const fx = c * stepX + jx;
        const fy = 100 + r * stepY + jy;

        // 检查开光遮挡区域
        let inMedallion = false;
        for (let m = 0; m < numMedallions; m++) {
          const cx = m * medW + medW * 0.5;
          const dist = Math.hypot(fx - cx, fy - 512);
          if (dist < 125) {
            inMedallion = true;
            break;
          }
        }
        if (inMedallion) continue;

        // 花朵大小在 15~22px
        const flowerR = 15 + ((c + r) % 3) * 3;
        drawSmallPlum(fx, fy, flowerR, (c * 1.3 + r * 0.8));

        // 连带的折枝细枝条与含苞小花
        const tx = fx + (Math.sin(c + r) * 35);
        const ty = fy + (Math.cos(c - r) * 35);
        drawBranchTwig(fx, fy, tx, ty);

        // 枝头含苞白小苞
        ctx.fillStyle = petalWhite;
        ctx.strokeStyle = branchColor;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(tx, ty, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  TEX_CACHE.green_qinghua = tex;
  return tex;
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

  const SEG = 72;
  const outerGeo = new THREE.LatheGeometry(outerP, SEG);
  outerGeo.computeVertexNormals();

  const innerGeo = new THREE.LatheGeometry(innerP, SEG);
  innerGeo.computeVertexNormals();

  const footGeo = new THREE.LatheGeometry(footP, SEG);
  footGeo.computeVertexNormals();

  const tex = getQinghuaTexture();
  const matOuter = new THREE.MeshPhysicalMaterial({
    map: tex,
    color: 0xfbf9f5,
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
export function buildFrostedCone() {
  const H = 24.0;
  const bottomY = 1.2; // 厚底 1.2cm
  const mouthR = 5.95;
  const maxR = 6.3;
  const baseR = 3.6;
  const waterMax = 21.5;

  const innerPts = [
    [1.2, 3.25],
    [5.0, 3.82],
    [10.0, 4.53],
    [15.0, 5.24],
    [20.0, 5.95],
    [24.0, 5.95],
  ];
  const innerR = interp(innerPts);

  // 倒圆锥几何母线（厚底 1.2cm）
  const outerP = [
    [0.0, 0.0],
    [3.4, 0.0],
    [3.6, 0.3],
    [3.7, 1.2],
    [4.35, 6.0],
    [4.95, 11.0],
    [5.5, 16.0],
    [6.05, 21.0],
    [6.3, 23.6],
    [6.3, 24.0],
    [6.15, 24.0],
    [5.95, 23.6],
  ].map(([r, y]) => V2(r, y));

  const innerP = [
    [5.95, 23.6],
    [5.7, 21.0],
    [5.15, 16.0],
    [4.6, 11.0],
    [4.0, 6.0],
    [3.5, 2.0],
    [3.25, 1.2],
    [0.0, 1.2],
  ].map(([r, y]) => V2(r, y));

  const SEG = 72;
  const pts = [...outerP, ...innerP];
  const glassGeo = new THREE.LatheGeometry(pts, SEG);
  glassGeo.computeVertexNormals();

  // 冷蓝灰透亮磨砂玻璃（#dfe8f0，更高透射）
  const matGlass = new THREE.MeshPhysicalMaterial({
    color: 0xdfe8f0,
    transmission: 0.88,
    roughness: 0.46,
    thickness: 1.2,
    ior: 1.51,
    transparent: true,
    opacity: 0.95,
    depthWrite: true,
  });

  const meshBody = new THREE.Mesh(glassGeo, matGlass);
  meshBody.castShadow = false;
  meshBody.receiveShadow = true;
  meshBody.renderOrder = 3;

  const g = new THREE.Group();
  g.add(meshBody);

  // 口沿稍亮的高光抛光亮边（环圈）
  const rimGeo = new THREE.TorusGeometry(6.12, 0.16, 16, 64);
  rimGeo.rotateX(Math.PI / 2);
  rimGeo.translate(0, 24.0, 0);
  const rimMat = new THREE.MeshPhysicalMaterial({
    color: 0xf0f6fa,
    transmission: 0.95,
    roughness: 0.06,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    ior: 1.5,
    transparent: true,
    opacity: 0.98,
  });
  const rimMesh = new THREE.Mesh(rimGeo, rimMat);
  rimMesh.renderOrder = 4;
  g.add(rimMesh);

  // 半透明水体与水面线圈
  const waterMat = new THREE.MeshPhysicalMaterial({
    color: 0xcfe6dc,
    transparent: true,
    opacity: 0.22,
    roughness: 0.08,
    depthWrite: false,
  });
  const waterMesh = new THREE.Mesh(undefined, waterMat);
  waterMesh.renderOrder = 2;

  const lineGeo = new THREE.BufferGeometry().setFromPoints(
    Array.from({ length: 64 }, (_, i) => {
      const a = (i / 64) * Math.PI * 2;
      return new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
    }),
  );
  const lineMat = new THREE.LineBasicMaterial({
    color: 0x7fa9a0,
    transparent: true,
    opacity: 0.85,
  });
  const line = new THREE.LineLoop(lineGeo, lineMat);
  line.renderOrder = 4;

  g.add(waterMesh, line);

  const setWater = f => {
    const y = bottomY + 0.1 + f * (waterMax - bottomY - 0.1);
    if (waterMesh.geometry) {
      waterMesh.geometry.dispose();
      waterMesh.geometry = null;
    }
    const h = y - bottomY;
    if (h > 0.05 && f > 0.01) {
      const rTop = innerR(y) - 0.03;
      const rBot = innerR(bottomY) - 0.03;
      waterMesh.geometry = new THREE.CylinderGeometry(rTop, rBot, h, 36);
      waterMesh.position.y = bottomY + h / 2;
      waterMesh.visible = true;

      line.position.y = y;
      line.scale.set(rTop, 1, rTop);
      line.visible = true;
    } else {
      waterMesh.visible = false;
      line.visible = false;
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

  const SEG = 72;
  const outerGeo = new THREE.LatheGeometry(outerP, SEG);
  outerGeo.computeVertexNormals();

  const innerGeo = new THREE.LatheGeometry(innerP, SEG);
  innerGeo.computeVertexNormals();

  const footGeo = new THREE.LatheGeometry(footP, SEG);
  footGeo.computeVertexNormals();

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
