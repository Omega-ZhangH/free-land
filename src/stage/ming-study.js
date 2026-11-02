// 明式书房「清雅留白」里的器物：圈椅、山水立轴、格子窗、立柱与墙脚石。
// 只依赖 three；贴图都是程序画的（没有 document 时退回纯色）。
import * as THREE from 'three';

const canPaint = () => typeof document !== 'undefined' && !!document.createElement;

/* ---------- 小工具 ---------- */
function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}
function hash2(x, y, seed = 0) {
  let h = (x * 374761393 + y * 668265263 + seed * 982451653) | 0;
  h = (h ^ (h >>> 13)) * 1274126177;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function vnoise(x, y, seed = 0) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const fx = x - xi, fy = y - yi;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const a = hash2(xi, yi, seed), b = hash2(xi + 1, yi, seed);
  const c = hash2(xi, yi + 1, seed), d = hash2(xi + 1, yi + 1, seed);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}
function fbm(x, y, oct = 4, seed = 0) {
  let v = 0, amp = 0.5, f = 1, n = 0;
  for (let i = 0; i < oct; i++) { v += vnoise(x * f, y * f, seed + i * 17) * amp; n += amp; amp *= 0.5; f *= 2.03; }
  return v / n;
}

export function quiet(geo, mat, name) {
  const m = new THREE.Mesh(geo, mat);
  m.name = name;
  m.castShadow = false;
  m.receiveShadow = false;
  return m;
}

function canvasTex(canvas, { repeat = false, srgb = true } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  if (repeat) tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

/* ---------- 圈椅 ---------- */

/** 浅金棕藤编（软屉）。细篾斜纹，中间略亮。 */
function paintRattan() {
  if (!canPaint()) return null;
  const size = 256;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const img = g.createImageData(size, size);
  const d = img.data;
  const pitch = 8;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const a = Math.floor((x + y) / pitch), b = Math.floor((x - y + size) / pitch);
      const ua = ((x + y) % pitch) / pitch, ub = ((x - y + size) % pitch) / pitch;
      const overA = ((a + Math.floor(b / 2)) & 1) === 0;
      const inA = Math.abs(ua - 0.5) < 0.42, inB = Math.abs(ub - 0.5) < 0.42;
      let s = 0.35;
      if (inA && inB) s = overA ? 0.86 - Math.abs(ub - 0.5) * 0.5 : 0.74 - Math.abs(ua - 0.5) * 0.5;
      else if (inA) s = 0.7; else if (inB) s = 0.62;
      s += (vnoise(x * 0.08, y * 0.08, 5) - 0.5) * 0.16;
      const i = (y * size + x) * 4;
      d[i] = 84 + s * 86; d[i + 1] = 66 + s * 72; d[i + 2] = 44 + s * 52; d[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  return canvasTex(c, { repeat: true });
}

function tubeAlong(points, r, mat, name, seg = 48, radial = 10) {
  const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal');
  return quiet(new THREE.TubeGeometry(curve, seg, r, radial, false), mat, name);
}
function rod(a, b, r, mat, name, radial = 10) {
  const len = a.distanceTo(b);
  const m = quiet(new THREE.CylinderGeometry(r, r, len, radial), mat, name);
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
  return m;
}
const V = (x, y, z) => new THREE.Vector3(x, y, z);

/**
 * 明式圈椅，面朝 +Z。座高 50，座面 58×46，椅圈最高 98。
 * 后腿一木连做，穿过座面直上接椅圈；前腿上截是鹅脖，接扶手前端；扶手出头外撇。
 * 靠背板是一块 S 形独板，上部一个浅浮雕团花；软屉藤面；步步高管脚枨；壸门券口牙子。
 */
export function buildQuanYi(wood) {
  const chair = new THREE.Group();
  chair.name = 'ming-chair';
  const W = 58, D = 46, seatY = 50, frameT = 4.2;
  const hx = W / 2, hz = D / 2;
  const legR = 1.6;

  // 座框（大边抹头）+ 藤屉
  const rattanMap = paintRattan();
  const cane = new THREE.MeshStandardMaterial({ color: rattanMap ? 0xffffff : 0xb08850, roughness: 0.86, metalness: 0 });
  if (rattanMap) { cane.map = rattanMap; rattanMap.repeat.set(3, 2.4); cane.userData.ownedTextures = [rattanMap]; }
  const seatPanel = quiet(new THREE.BoxGeometry(W - 8, 0.8, D - 8), cane, 'ming-chair-seat');
  seatPanel.position.set(0, seatY - 0.9, 0);
  chair.add(seatPanel);
  const rails = [
    [W, frameT, 4.6, 0, seatY - frameT / 2, hz - 2.3],
    [W, frameT, 4.6, 0, seatY - frameT / 2, -hz + 2.3],
    [4.6, frameT, D - 9.2, -hx + 2.3, seatY - frameT / 2, 0],
    [4.6, frameT, D - 9.2, hx - 2.3, seatY - frameT / 2, 0],
  ];
  for (const [w, h, d, x, y, z] of rails) {
    const m = quiet(new THREE.BoxGeometry(w, h, d), wood, 'ming-chair-seat-frame');
    m.position.set(x, y, z);
    chair.add(m);
  }

  // 椅圈：一条连续曲线。平面上前段两条近直的扶手，后段是扁圆的马蹄弯；
  // 高度在前半段保持扶手高 68，过了座面中线才顺势升到搭脑 98。扶手出头略向外撇。
  const armY = 68, crestY = 98;
  const ra = hx + 1.6, rb = hz + 3.2, front = hz + 5;
  const ring = [];
  const heightAt = (z) => {
    const k = Math.min(1, Math.max(0, (2 - z) / (rb + 2)));
    const e = k * k * (3 - 2 * k);
    return armY + (crestY - armY) * Math.pow(e, 1.15);
  };
  const push = (x, z, flare = 0) => ring.push(V(x, heightAt(z) - flare * 0.6, z));
  // 左扶手：前 → 后
  for (let z = front; z > 0; z -= 3) {
    const f = Math.max(0, (z - (front - 6)) / 6);
    push(-ra - f * f * 2.6, z, f * f);
  }
  // 后弯：超椭圆，左 → 后中 → 右
  const n = 2.7, M = 40;
  for (let i = 0; i <= M; i++) {
    const th = Math.PI + (Math.PI * i) / M;
    const c = Math.cos(th), sn = Math.sin(th);
    const x = Math.sign(c) * Math.pow(Math.abs(c), 2 / n) * ra;
    const z = Math.sign(sn) * Math.pow(Math.abs(sn), 2 / n) * rb;
    push(x, z);
  }
  for (let z = 3; z <= front + 0.01; z += 3) {
    const f = Math.max(0, (z - (front - 6)) / 6);
    push(ra + f * f * 2.6, z, f * f);
  }
  const ringCurve = new THREE.CatmullRomCurve3(ring, false, 'catmullrom', 0.5);
  chair.add(quiet(new THREE.TubeGeometry(ringCurve, 160, 1.7, 12, false), wood, 'ming-chair-back'));
  const ringAt = (pred) => {
    let best = null, bd = Infinity;
    for (let i = 0; i <= 600; i++) { const p = ringCurve.getPoint(i / 600); const d = pred(p); if (d < bd) { bd = d; best = p; } }
    return best;
  };

  for (const sx of [-1, 1]) {
    // 后腿一木连做：脚 → 座面 → 椅圈
    const rx = sx * (hx - 2.6), rz = -hz + 2.6;
    const top = ringAt(p => Math.abs(p.x - sx * (ra - 0.6)) + (p.z > -4 ? 100 : 0));
    chair.add(rod(V(rx, 0, rz), V(rx, seatY, rz), legR, wood, 'ming-chair-leg'));
    chair.add(rod(V(rx, seatY, rz), V(top.x, top.y, top.z), legR * 0.95, wood, 'ming-chair-leg'));
    // 前腿到座面
    chair.add(rod(V(rx, 0, hz - 2.6), V(rx, seatY, hz - 2.6), legR, wood, 'ming-chair-leg'));
    // 鹅脖：座面前角略后，向外向前弯上去接扶手
    const armF = ringAt(p => Math.abs(p.z - (hz - 3)) + (p.x * sx < 0 ? 100 : 0));
    chair.add(tubeAlong([V(rx, seatY - 0.5, hz - 3.4), V(rx + sx * 0.4, seatY + 7, hz - 1.8), V(armF.x - sx * 0.3, armF.y - 4, armF.z + 0.4), armF], 1.25, wood, 'ming-chair-post', 20, 8));
    // 联帮棍：细、下粗上细，略外弯
    const armM = ringAt(p => Math.abs(p.z - (-3)) + (p.x * sx < 0 ? 100 : 0));
    chair.add(tubeAlong([V(sx * (hx - 2.3), seatY, -3), V(sx * (hx - 0.2), (seatY + armM.y) / 2, -3), armM], 0.8, wood, 'ming-chair-post', 14, 8));
  }

  // 步步高管脚枨：前最低，两侧次之，后最高；前面再有一根踏脚枨
  const fx = hx - 2.6, fz = hz - 2.6;
  const footrest = quiet(new THREE.BoxGeometry(W - 5, 2.2, 3.6), wood, 'ming-chair-rail');
  footrest.position.set(0, 8, fz + 0.6);
  chair.add(footrest);
  chair.add(rod(V(-fx, 13.5, -fz), V(-fx, 13.5, fz), 1.05, wood, 'ming-chair-rail', 8));
  chair.add(rod(V(fx, 13.5, -fz), V(fx, 13.5, fz), 1.05, wood, 'ming-chair-rail', 8));
  chair.add(rod(V(-fx, 18, -fz), V(fx, 18, -fz), 1.05, wood, 'ming-chair-rail', 8));
  // 踏脚下牙条
  const apronLow = quiet(new THREE.BoxGeometry(W - 8, 2.2, 1.2), wood, 'ming-chair-apron');
  apronLow.position.set(0, 5.8, fz + 0.6);
  chair.add(apronLow);

  // 座下壸门券口牙子（前、两侧）
  const apronShape = (span, h) => {
    const s = new THREE.Shape();
    const half = span / 2;
    s.moveTo(-half, 0);
    s.lineTo(half, 0);
    s.lineTo(half, -h);
    s.quadraticCurveTo(half - 3, -h * 0.9, half - 6, -h * 0.55);
    s.quadraticCurveTo(0, -h * 0.15, -half + 6, -h * 0.55);
    s.quadraticCurveTo(-half + 3, -h * 0.9, -half, -h);
    s.closePath();
    return new THREE.ExtrudeGeometry(s, { depth: 1.1, bevelEnabled: false, curveSegments: 8 });
  };
  const frontApron = quiet(apronShape(W - 6, 9), wood, 'ming-chair-apron');
  frontApron.position.set(0, seatY - frameT, hz - 2.4);
  chair.add(frontApron);
  for (const sx of [-1, 1]) {
    const side = quiet(apronShape(D - 6, 7), wood, 'ming-chair-apron');
    side.rotation.y = Math.PI / 2;
    side.position.set(sx * (hx - 2.0), seatY - frameT, 0);
    chair.add(side);
  }

  // S 形靠背板：一块独板，下宽上略窄，侧面看是向后的大 S。
  const crestMid = ringAt(p => Math.abs(p.x) + (p.z > 0 ? 100 : 0));
  const prof = new THREE.CatmullRomCurve3([
    V(0, seatY, -hz + 3.4),
    V(0, seatY + 10, -hz + 1.2),
    V(0, seatY + 24, -hz - 1.2),
    V(0, seatY + 38, -hz + 0.8),
    V(0, crestMid.y - 1.5, crestMid.z + 0.6),
  ]);
  const segs = 28, cols = 6;
  const pos = [], idx = [], uv = [];
  const thick = 0.7;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const p = prof.getPoint(t);
    const tan = prof.getTangent(t);
    const nrm = new THREE.Vector3(0, -tan.z, tan.y).normalize(); // 前向法线（大致 +Z）
    const half = 7.6 - 1.4 * t + 0.5 * Math.sin(Math.PI * t);
    for (const side of [1, -1]) {
      for (let j = 0; j <= cols; j++) {
        const u = j / cols;
        const x = -half + u * half * 2;
        const bow = -0.9 * Math.pow(Math.abs(x) / half, 2);
        pos.push(x, p.y + nrm.y * (side * thick + bow), p.z + nrm.z * (side * thick + bow));
        uv.push(u, t);
      }
    }
  }
  const row = (cols + 1) * 2;
  for (let i = 0; i < segs; i++) {
    for (let j = 0; j < cols; j++) {
      for (const off of [0, cols + 1]) {
        const a = i * row + off + j, b = a + 1, c = a + row, d = c + 1;
        if (off === 0) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c);
      }
    }
    // 两侧封边
    for (const j of [0, cols]) {
      const a = i * row + j, b = i * row + cols + 1 + j, c = a + row, d = b + row;
      if (j === 0) idx.push(a, b, c, b, d, c); else idx.push(a, c, b, b, c, d);
    }
  }
  const sg = new THREE.BufferGeometry();
  sg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  sg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  sg.setIndex(idx);
  sg.computeVertexNormals();
  const splatMat = wood.clone();
  splatMat.side = THREE.DoubleSide;
  if (splatMat.map) { splatMat.map = wood.map; splatMat.normalMap = wood.normalMap; }
  const splat = quiet(sg, splatMat, 'ming-chair-splat');
  chair.add(splat);
  // 团花：一圈浅浮雕
  const medal = quiet(new THREE.TorusGeometry(2.6, 0.38, 6, 22), wood, 'ming-chair-splat');
  const mp = prof.getPoint(0.8), mt = prof.getTangent(0.8);
  medal.position.set(0, mp.y, mp.z + 0.95);
  medal.lookAt(medal.position.clone().add(new THREE.Vector3(0, -mt.z, mt.y)));
  chair.add(medal);
  const medalIn = quiet(new THREE.CircleGeometry(1.6, 12), wood, 'ming-chair-splat');
  medalIn.position.copy(medal.position).add(new THREE.Vector3(0, -mt.z, mt.y).multiplyScalar(0.25));
  medalIn.quaternion.copy(medal.quaternion);
  chair.add(medalIn);
  // 靠背板两侧的小牙子（亮脚）
  return chair;
}

/* ---------- 山水立轴 ---------- */

/**
 * 整幅立轴一张贴图：天头 / 惊燕 / 隔水 / 画心 / 地头，画心是浅绛水墨山水。
 * 竖幅三段：远山淡墨、中景主峰（披麻皴 + 苔点）、近景坡石与松，峰脚留白为云。
 */
export function paintHangingScroll(W = 640, H = 1700) {
  if (!canPaint()) return null;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d', { willReadFrequently: true });
  const R = rng(20261021);

  // 裱：浅灰米色绫，细纹
  g.fillStyle = '#c9bfa8';
  g.fillRect(0, 0, W, H);
  const img0 = g.getImageData(0, 0, W, H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4;
    const n = (fbm(x * 0.02, y * 0.02, 3, 3) - 0.5) * 18 + (vnoise(x * 0.9, y * 0.05, 9) - 0.5) * 6;
    img0.data[i] += n; img0.data[i + 1] += n; img0.data[i + 2] += n * 0.9;
  }
  g.putImageData(img0, 0, 0);
  // 画心区
  const px = Math.round(W * 0.115), pw = W - px * 2;
  const py = Math.round(H * 0.19), ph = Math.round(H * 0.6);
  // 惊燕带（两条竖带）
  g.fillStyle = 'rgba(150, 140, 118, 0.55)';
  g.fillRect(W * 0.3, 0, W * 0.035, py - 30);
  g.fillRect(W * 0.665, 0, W * 0.035, py - 30);
  // 隔水（画心上下窄一条深色绫）
  g.fillStyle = '#a89c80';
  g.fillRect(px - 8, py - 30, pw + 16, 30);
  g.fillRect(px - 8, py + ph, pw + 16, 26);
  g.fillStyle = 'rgba(60, 46, 30, 0.6)';
  g.fillRect(px - 2, py - 2, pw + 4, ph + 4);

  // 画心：旧绢色，带纬线与泛黄
  const pic = document.createElement('canvas');
  pic.width = pw; pic.height = ph;
  const p = pic.getContext('2d', { willReadFrequently: true });
  const base = p.createImageData(pw, ph);
  for (let y = 0; y < ph; y++) for (let x = 0; x < pw; x++) {
    const i = (y * pw + x) * 4;
    const n = fbm(x * 0.008, y * 0.008, 4, 1);
    const weave = (vnoise(x * 1.3, y * 0.03, 2) - 0.5) * 6 + (vnoise(x * 0.03, y * 1.3, 4) - 0.5) * 5;
    const age = 1 - Math.min(1, Math.hypot(x / pw - 0.5, y / ph - 0.45) * 1.1) * 0.12;
    base.data[i] = (214 + (n - 0.5) * 26 + weave) * age;
    base.data[i + 1] = (196 + (n - 0.5) * 24 + weave) * age;
    base.data[i + 2] = (158 + (n - 0.5) * 22 + weave * 0.8) * age;
    base.data[i + 3] = 255;
  }
  p.putImageData(base, 0, 0);

  const ink = (a) => `rgba(28, 24, 20, ${a})`;
  // 山形：用 fbm 生成的峰线，自上而下墨渐淡（底部留云）
  const mountain = (cx, topY, baseY, halfW, seed, alpha, ridgeRough = 0.35) => {
    const pts = [];
    const n = 60;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const x = cx - halfW + t * halfW * 2;
      // 几个圆浑的峰头叠起来，主峰居中略偏，再加细碎的起伏。
      const lump = (c, w, h) => h * Math.exp(-((t - c) * (t - c)) / (2 * w * w));
      const prof = Math.max(
        lump(0.5 + (fbm(seed, 1, 2, seed) - 0.5) * 0.2, 0.2, 1),
        lump(0.25, 0.12, 0.62 + fbm(seed, 2, 2, seed) * 0.2),
        lump(0.76, 0.11, 0.55 + fbm(seed, 3, 2, seed) * 0.25),
        lump(0.08, 0.1, 0.3), lump(0.94, 0.08, 0.28),
      );
      const rough = (fbm(t * 9, seed, 4, seed) - 0.5) * ridgeRough;
      const edge = Math.min(1, Math.min(t, 1 - t) * 8);
      pts.push([x, baseY - (baseY - topY) * Math.max(0, (prof + rough * prof) * edge)]);
    }
    // 渐变填充
    p.save();
    p.beginPath();
    p.moveTo(pts[0][0], baseY);
    for (const [x, y] of pts) p.lineTo(x, y);
    p.lineTo(pts[n][0], baseY);
    p.closePath();
    p.clip();
    const gr = p.createLinearGradient(0, topY, 0, baseY);
    gr.addColorStop(0, ink(alpha));
    gr.addColorStop(0.45, ink(alpha * 0.55));
    gr.addColorStop(1, ink(0));
    p.fillStyle = gr;
    p.fillRect(cx - halfW - 4, topY - 4, halfW * 2 + 8, baseY - topY + 8);
    // 披麻皴：顺山势的长短淡墨线
    p.lineCap = 'round';
    for (let k = 0; k < halfW * 2.2; k++) {
      const t = R();
      const i = Math.floor(t * n);
      const [x0, y0] = pts[i];
      const depth = R() * (baseY - y0) * 0.75;
      const len = 10 + R() * 26;
      const lean = (t - 0.5) * 1.4;
      const fade = 1 - depth / (baseY - y0 + 1);
      p.strokeStyle = ink(alpha * 0.55 * fade);
      p.lineWidth = 0.8 + R() * 1.4;
      p.beginPath();
      p.moveTo(x0 + (R() - 0.5) * 6, y0 + depth);
      p.quadraticCurveTo(x0 + lean * len * 0.5, y0 + depth + len * 0.5, x0 + lean * len, y0 + depth + len);
      p.stroke();
    }
    p.restore();
    // 峰线勾一遍，较实
    p.strokeStyle = ink(alpha * 0.7);
    p.lineWidth = 1.3;
    p.beginPath();
    for (let i = 0; i <= n; i++) {
      const [x, y] = pts[i];
      if (y > baseY - 2) { p.moveTo(x, y); continue; }
      if (i === 0) p.moveTo(x, y); else p.lineTo(x, y);
    }
    p.stroke();
    // 苔点
    p.fillStyle = ink(Math.min(0.9, alpha * 1.1));
    for (let k = 0; k < halfW * 0.35; k++) {
      const i = Math.floor(R() * n);
      const [x, y] = pts[i];
      if (y > baseY - 6) continue;
      p.beginPath();
      p.ellipse(x + (R() - 0.5) * 5, y + R() * 5, 1.2 + R() * 1.6, 0.9 + R(), 0, 0, Math.PI * 2);
      p.fill();
    }
    return pts;
  };

  // 远山
  mountain(pw * 0.7, ph * 0.07, ph * 0.3, pw * 0.3, 4.2, 0.22, 0.25);
  mountain(pw * 0.25, ph * 0.12, ph * 0.32, pw * 0.22, 7.7, 0.16, 0.2);
  // 中景主峰（偏左高耸）+ 侧峰
  mountain(pw * 0.42, ph * 0.1, ph * 0.56, pw * 0.3, 1.3, 0.62, 0.42);
  mountain(pw * 0.68, ph * 0.26, ph * 0.58, pw * 0.22, 2.9, 0.5, 0.4);
  mountain(pw * 0.18, ph * 0.32, ph * 0.6, pw * 0.18, 5.5, 0.42, 0.38);
  mountain(pw * 0.72, ph * 0.5, ph * 0.74, pw * 0.3, 8.8, 0.45, 0.35);
  mountain(pw * 0.3, ph * 0.62, ph * 0.86, pw * 0.34, 9.9, 0.4, 0.3);
  // 云气：抬亮一条（绢色）横带
  const mist = (y, h, a) => {
    const gr = p.createLinearGradient(0, y - h, 0, y + h);
    gr.addColorStop(0, 'rgba(222, 206, 170, 0)');
    gr.addColorStop(0.5, `rgba(222, 206, 170, ${a})`);
    gr.addColorStop(1, 'rgba(222, 206, 170, 0)');
    p.fillStyle = gr;
    p.fillRect(0, y - h, pw, h * 2);
  };
  mist(ph * 0.33, ph * 0.04, 0.75);
  mist(ph * 0.6, ph * 0.05, 0.85);
  mist(ph * 0.47, ph * 0.03, 0.5);
  // 中景小亭和小树
  p.fillStyle = ink(0.7);
  p.fillRect(pw * 0.6, ph * 0.565, 14, 2.4);
  p.fillRect(pw * 0.6 + 2, ph * 0.565, 1.6, 9);
  p.fillRect(pw * 0.6 + 11, ph * 0.565, 1.6, 9);
  p.beginPath();
  p.moveTo(pw * 0.6 - 4, ph * 0.566); p.lineTo(pw * 0.6 + 7, ph * 0.553); p.lineTo(pw * 0.6 + 18, ph * 0.566); p.fill();

  // 近景坡石
  const rock = (cx, cy, w, h, a) => {
    p.save();
    p.beginPath();
    const n = 14;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const x = cx - w / 2 + t * w;
      const y = cy - h * Math.pow(Math.sin(Math.PI * t), 0.7) * (0.75 + fbm(t * 4, cx, 3, 7) * 0.5);
      if (i === 0) p.moveTo(x, cy); p.lineTo(x, y);
    }
    p.lineTo(cx + w / 2, cy);
    p.closePath();
    p.clip();
    const gr = p.createLinearGradient(0, cy - h, 0, cy);
    gr.addColorStop(0, ink(a));
    gr.addColorStop(1, ink(a * 0.25));
    p.fillStyle = gr;
    p.fillRect(cx - w, cy - h * 1.4, w * 2, h * 1.5);
    for (let k = 0; k < w * 0.6; k++) {
      p.strokeStyle = ink(a * 0.6 * R());
      p.lineWidth = 0.8 + R() * 1.6;
      const x = cx - w / 2 + R() * w, y = cy - R() * h;
      p.beginPath(); p.moveTo(x, y); p.lineTo(x + (R() - 0.3) * 10, y + 6 + R() * 10); p.stroke();
    }
    p.restore();
  };
  rock(pw * 0.32, ph * 0.95, pw * 0.6, ph * 0.12, 0.55);
  rock(pw * 0.78, ph * 0.97, pw * 0.42, ph * 0.08, 0.45);
  // 坡脚淡墨水岸线
  p.strokeStyle = ink(0.25);
  p.lineWidth = 1;
  for (let k = 0; k < 6; k++) { const y = ph * (0.965 + k * 0.006); p.beginPath(); p.moveTo(pw * 0.05, y); p.lineTo(pw * (0.35 + R() * 0.5), y); p.stroke(); }

  // 松：弯干带鳞皴，枝向两侧平出略下垂，针叶是一簇簇小墨团叠成的不规则云片。
  const pine = (x, y, h, lean, s, a = 0.85) => {
    p.lineCap = 'round';
    const pt = (t) => [x + lean * Math.sin(t * 1.6) + Math.sin(t * 5 + x) * 1.5 * s, y - h * t];
    for (const [wdt, col] of [[5 * s, ink(a)], [2.2 * s, 'rgba(206, 188, 150, 0.55)']]) {
      p.strokeStyle = col; p.lineWidth = wdt;
      p.beginPath();
      for (let i = 0; i <= 20; i++) { const [px2, py2] = pt(i / 20); if (i === 0) p.moveTo(px2, py2); else p.lineTo(px2, py2); }
      p.stroke();
    }
    const tiers = 4 + Math.round(R() * 2);
    for (let k = 0; k < tiers; k++) {
      const t = 0.5 + (k / (tiers - 1)) * 0.5;
      const [bx, by] = pt(t);
      const dir = k % 2 ? 1 : -1;
      const len = (1.15 - t * 0.7) * h * 0.38 * (0.8 + R() * 0.4);
      const ex = bx + dir * len, ey = by + 2 * s;
      p.strokeStyle = ink(a); p.lineWidth = 1.6 * s;
      p.beginPath(); p.moveTo(bx, by); p.quadraticCurveTo(bx + dir * len * 0.5, by - 4 * s, ex, ey); p.stroke();
      // 云片：小团叠起来，下沿平，上沿起伏
      const pads = 4 + Math.round(R() * 3);
      for (let q = 0; q < pads; q++) {
        const u = q / (pads - 1);
        const cx2 = bx + dir * len * (0.15 + u * 0.95);
        const cy2 = by - 3 * s - Math.sin(u * Math.PI) * 4 * s;
        const r2 = (5 + R() * 4) * s * (1 - u * 0.3);
        p.fillStyle = ink(a * (0.55 + R() * 0.25));
        p.beginPath(); p.ellipse(cx2, cy2, r2 * 1.3, r2 * 0.6, 0, Math.PI, Math.PI * 2); p.fill();
        p.strokeStyle = ink(a * 0.95); p.lineWidth = 0.8;
        for (let m = 0; m < 7; m++) {
          const ang = Math.PI * (1.05 + (m / 6) * 0.9);
          p.beginPath(); p.moveTo(cx2, cy2); p.lineTo(cx2 + Math.cos(ang) * r2 * 1.5, cy2 + Math.sin(ang) * r2 * 0.9); p.stroke();
        }
      }
    }
  };
  for (const [fx2, fy2, fh, fl, fs, fa] of [
    [0.16, 0.94, 0.2, 8, 1.15, 0.92], [0.3, 0.955, 0.24, -6, 1.25, 0.95], [0.43, 0.945, 0.18, 9, 1.0, 0.9],
    [0.08, 0.905, 0.13, 4, 0.8, 0.6], [0.36, 0.9, 0.14, 5, 0.8, 0.55], [0.55, 0.93, 0.12, -3, 0.75, 0.6],
  ]) pine(pw * fx2, ph * fy2, ph * fh, pw * fl / 100, fs, fa);
  // 中景杂树：一排点叶小树，坐在主峰脚的坡上
  for (let k = 0; k < 9; k++) {
    const tx = pw * (0.46 + k * 0.05), ty = ph * (0.665 + (k % 3) * 0.006);
    p.strokeStyle = ink(0.6); p.lineWidth = 1.2;
    p.beginPath(); p.moveTo(tx, ty); p.lineTo(tx + 1, ty - 14); p.stroke();
    p.fillStyle = ink(0.45);
    for (let q = 0; q < 14; q++) { p.beginPath(); p.arc(tx + (R() - 0.5) * 12, ty - 14 - R() * 10, 1 + R() * 1.4, 0, Math.PI * 2); p.fill(); }
  }
  // 杂树点叶
  for (let k = 0; k < 4; k++) {
    const tx = pw * (0.62 + k * 0.08), ty = ph * (0.92 + (k % 2) * 0.02);
    p.strokeStyle = ink(0.7); p.lineWidth = 2;
    p.beginPath(); p.moveTo(tx, ty); p.lineTo(tx + 2, ty - 34); p.stroke();
    p.fillStyle = ink(0.5);
    for (let q = 0; q < 26; q++) { p.beginPath(); p.arc(tx + (R() - 0.5) * 26, ty - 34 - R() * 22, 1.4 + R() * 1.8, 0, Math.PI * 2); p.fill(); }
  }
  // 题款与印
  p.fillStyle = ink(0.55);
  for (let k = 0; k < 9; k++) p.fillRect(pw * 0.88, ph * (0.05 + k * 0.022), 6, 9 + (k % 3) * 2);
  for (let k = 0; k < 6; k++) p.fillRect(pw * 0.84, ph * (0.05 + k * 0.022), 6, 9 + (k % 2) * 3);
  p.fillStyle = 'rgba(150, 44, 30, 0.75)';
  p.fillRect(pw * 0.855, ph * 0.27, 16, 16);
  p.fillRect(pw * 0.06, ph * 0.9, 13, 13);
  // 整体再压一层旧色和霉点
  const top = p.getImageData(0, 0, pw, ph);
  for (let y = 0; y < ph; y++) for (let x = 0; x < pw; x++) {
    const i = (y * pw + x) * 4;
    const stain = fbm(x * 0.02 + 30, y * 0.02, 3, 11);
    const k = 1 - Math.max(0, stain - 0.62) * 0.25;
    top.data[i] *= k; top.data[i + 1] *= k * 0.99; top.data[i + 2] *= k * 0.96;
  }
  p.putImageData(top, 0, 0);
  g.drawImage(pic, px, py);
  // 两侧细边
  g.strokeStyle = 'rgba(70, 58, 40, 0.45)';
  g.lineWidth = 2;
  g.strokeRect(3, 3, W - 6, H - 6);
  return canvasTex(c);
}

/** 立轴：天杆（上细木杆+挂绳）、画面、地杆（下圆轴+轴头）。宽 w，高 h（不含轴头）。 */
export function buildHangingScroll(w = 72, h = 196) {
  const group = new THREE.Group();
  group.name = 'ming-hanging';
  const tex = paintHangingScroll();
  const mat = new THREE.MeshStandardMaterial({ color: tex ? 0xffffff : 0xcbbd9e, roughness: 0.9, metalness: 0 });
  if (tex) { mat.map = tex; mat.userData.ownedTextures = [tex]; }
  // 画面微微起伏（绢不是硬板）
  const geo = new THREE.PlaneGeometry(w, h, 6, 18);
  const pa = geo.attributes.position;
  for (let i = 0; i < pa.count; i++) {
    const y = pa.getY(i);
    pa.setZ(i, Math.sin((y / h) * Math.PI * 5) * 0.12 + 0.5);
  }
  geo.computeVertexNormals();
  const silk = quiet(geo, mat, 'ming-hanging-silk');
  group.add(silk);
  const dark = new THREE.MeshStandardMaterial({ color: 0x2a1a12, roughness: 0.5, metalness: 0 });
  const top = quiet(new THREE.BoxGeometry(w + 1, 1.6, 1.2), dark, 'ming-hanging-roller');
  top.position.set(0, h / 2 + 0.6, 0.9);
  group.add(top);
  const rg = new THREE.CylinderGeometry(1.7, 1.7, w + 2, 16);
  rg.rotateZ(Math.PI / 2);
  const bot = quiet(rg, dark, 'ming-hanging-roller');
  bot.position.set(0, -h / 2 - 1.2, 1.8);
  group.add(bot);
  for (const sx of [-1, 1]) {
    const knob = quiet(new THREE.CylinderGeometry(2.3, 2.1, 4.2, 14), dark, 'ming-hanging-roller');
    knob.rotation.z = Math.PI / 2;
    knob.position.set(sx * (w / 2 + 3), -h / 2 - 1.2, 1.8);
    group.add(knob);
  }
  // 挂绳与钉
  const cord = new THREE.MeshStandardMaterial({ color: 0x4a3a2a, roughness: 0.8, metalness: 0 });
  const curve = new THREE.CatmullRomCurve3([V(-w * 0.3, h / 2 + 1, 0.6), V(0, h / 2 + 16, 0.4), V(w * 0.3, h / 2 + 1, 0.6)]);
  group.add(quiet(new THREE.TubeGeometry(curve, 16, 0.22, 4, false), cord, 'ming-hanging-cord'));
  return group;
}

/* ---------- 格子窗（深色木棂 + 透光窗纸） ---------- */

/** 竖向三扇隔扇：上部方格棂心透光，下部绦环板与裙板。面朝 +Z（局部），宽 w 高 h。 */
export function buildLatticeDoors(w, h, wood) {
  const group = new THREE.Group();
  group.name = 'ming-casement';
  const barMat = new THREE.MeshStandardMaterial({ color: 0x24150e, roughness: 0.62, metalness: 0 });
  const paperMat = new THREE.MeshStandardMaterial({
    color: 0xf6f0e4, roughness: 0.95, metalness: 0, emissive: 0xfff4e2, emissiveIntensity: 1.6,
  });
  const panelMat = wood || barMat;
  const leaves = 3;
  const lw = w / leaves;
  const add = (gw, gh, x, y, z, d, m, name = 'ming-casement-bar') => {
    const b = quiet(new THREE.BoxGeometry(gw, gh, d), m, name);
    b.position.set(x, y, z);
    group.add(b);
  };
  const lowerH = h * 0.3;
  for (let k = 0; k < leaves; k++) {
    const cx = -w / 2 + lw * (k + 0.5);
    const f = 4.2;
    add(f, h, cx - lw / 2 + f / 2, 0, 0, 5, barMat);
    add(f, h, cx + lw / 2 - f / 2, 0, 0, 5, barMat);
    add(lw, f, cx, h / 2 - f / 2, 0, 5, barMat);
    add(lw, f, cx, -h / 2 + f / 2, 0, 5, barMat);
    add(lw, f, cx, -h / 2 + lowerH, 0, 5, barMat);
    add(lw, f * 0.8, cx, -h / 2 + lowerH * 0.62, 0, 5, barMat);
    // 裙板 / 绦环板
    add(lw - f * 2, lowerH * 0.55, cx, -h / 2 + lowerH * 0.3, -0.6, 1.6, panelMat, 'ming-casement-panel');
    add(lw - f * 2, lowerH * 0.3, cx, -h / 2 + lowerH * 0.81, -0.6, 1.6, panelMat, 'ming-casement-panel');
    // 棂心：方格
    const gw = lw - f * 2, gh = h - lowerH - f * 1.5;
    const gy = -h / 2 + lowerH + gh / 2 + f * 0.4;
    const paper = quiet(new THREE.PlaneGeometry(gw, gh), paperMat, 'ming-casement-paper');
    paper.position.set(cx, gy, -1.2);
    group.add(paper);
    const cols = 4, rows = 11;
    for (let i = 1; i < cols; i++) add(1.4, gh, cx - gw / 2 + gw * i / cols, gy, 0, 2.2, barMat);
    for (let j = 1; j < rows; j++) add(gw, 1.4, cx, gy - gh / 2 + gh * j / rows, 0, 2.2, barMat);
  }
  return group;
}
