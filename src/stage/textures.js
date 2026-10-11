// 微缩展台的贴图全部在运行时程序化生成，不下载第三方图片。
//
// 来源说明（写进 API.md）：
// - 算法是本模块原创的值噪声 + 年轮 / 纤维 / 层理函数，不是从照片取样。
// - 视觉参照的是实物，而不是某一张可下载贴图：
//   原木端面年轮、径切面纤维、竹秆纵向纤维、滇中青石的解理、垫状苔藓。
// - 因此没有 CC0 图库编号。若以后换成 ambientCG / Poly Haven 的 CC0 贴图，
//   替换 createTextureSet 的返回值即可，材质接口不用改。

import * as THREE from 'three';

const PERM = new Uint8Array(512);
(() => {
  const p = new Uint8Array(256);
  for (let i = 0; i < 256; i++) p[i] = i;
  let s = 20260321;
  for (let i = 255; i > 0; i--) {
    s = (s * 16807) % 2147483647;
    const j = s % (i + 1);
    const t = p[i]; p[i] = p[j]; p[j] = t;
  }
  for (let i = 0; i < 256; i++) { PERM[i] = p[i]; PERM[i + 256] = p[i]; }
})();

function fade(t) { return t * t * (3 - 2 * t); }
function noise(x, y) {
  const xi = Math.floor(x) & 255;
  const yi = Math.floor(y) & 255;
  const xf = x - Math.floor(x);
  const yf = y - Math.floor(y);
  const u = fade(xf);
  const v = fade(yf);
  const aa = PERM[PERM[xi] + yi];
  const ba = PERM[PERM[xi + 1] + yi];
  const ab = PERM[PERM[xi] + yi + 1];
  const bb = PERM[PERM[xi + 1] + yi + 1];
  const x1 = aa + (ba - aa) * u;
  const x2 = ab + (bb - ab) * u;
  return (x1 + (x2 - x1) * v) / 255;
}
function fbm(x, y, oct = 5) {
  let a = 0, amp = 0.5, f = 1, n = 0;
  for (let i = 0; i < oct; i++) {
    a += amp * noise(x * f, y * f);
    n += amp;
    amp *= 0.5;
    f *= 2.02;
  }
  return a / n;
}
const clamp01 = (v) => v < 0 ? 0 : v > 1 ? 1 : v;
const lerp = (a, b, t) => a + (b - a) * t;
function smooth(a, b, x) {
  const t = clamp01((x - a) / (b - a || 1));
  return t * t * (3 - 2 * t);
}

function paintToTextures(paint, size, anisotropy, { repeat = false, normalStrength = 1.4 } = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const img = ctx.createImageData(size, size);
  const height = new Float32Array(size * size);
  paint(img.data, height, size);
  ctx.putImageData(img, 0, 0);

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = anisotropy;
  map.wrapS = map.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  map.generateMipmaps = true;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;

  const nData = new Uint8Array(size * size * 4);
  const step = 1;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const xm = (x - step + size) % size;
      const xp = (x + step) % size;
      const ym = (y - step + size) % size;
      const yp = (y + step) % size;
      const hl = height[y * size + xm];
      const hr = height[y * size + xp];
      const hd = height[ym * size + x];
      const hu = height[yp * size + x];
      const dx = (hl - hr) * normalStrength;
      const dy = (hd - hu) * normalStrength;
      const dz = 1;
      const len = Math.hypot(dx, dy, dz) || 1;
      const i = (y * size + x) * 4;
      nData[i] = (dx / len * 0.5 + 0.5) * 255;
      nData[i + 1] = (dy / len * 0.5 + 0.5) * 255;
      nData[i + 2] = (dz / len * 0.5 + 0.5) * 255;
      nData[i + 3] = 255;
    }
  }
  const normal = new THREE.DataTexture(nData, size, size, THREE.RGBAFormat);
  normal.colorSpace = THREE.LinearSRGBColorSpace;
  normal.anisotropy = anisotropy;
  normal.wrapS = normal.wrapT = map.wrapS;
  normal.generateMipmaps = true;
  normal.minFilter = THREE.LinearMipmapLinearFilter;
  normal.magFilter = THREE.LinearFilter;
  normal.needsUpdate = true;
  return { map, normal };
}

function paintFaceGrain(data, height, size) {
  for (let y = 0; y < size; y++) {
    const v = y / (size - 1);
    for (let x = 0; x < size; x++) {
      const u = x / (size - 1);
      const warp = fbm(u * 1.5 + 0.7, v * 1.05 + 1.8, 4);
      const along = u * 1.8 + warp * 0.22;
      const fiber = fbm(along, v * 6.5 + 0.4, 5);
      const ribbon = fbm(along * 0.35 + 2.0, v * 1.7, 3);
      const fine = fbm(u * 4.5 + 3.0, v * 11.0, 2);
      const shade = clamp01(0.48 + fiber * 0.26 + ribbon * 0.14 + (fine - 0.5) * 0.05);
      const rr = lerp(0.50, 0.70, shade);
      const gg = lerp(0.42, 0.62, shade);
      const bb = lerp(0.32, 0.50, shade);
      const i = (y * size + x) * 4;
      data[i] = rr * 255; data[i + 1] = gg * 255; data[i + 2] = bb * 255; data[i + 3] = 255;
      height[y * size + x] = (fiber - 0.45) * 0.4 + (fine - 0.5) * 0.08;
    }
  }
}

function paintEdgeGrain(data, height, size) {
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const warp = fbm(u * 2.0 + 1.0, v * 1.2, 3);
      const line = Math.abs(Math.sin((v * 14.0 + warp * 1.1) * Math.PI));
      const band = smooth(0.2, 0.8, line);
      const fleck = fbm(u * 8.0, v * 4.0, 3);
      const shade = clamp01(0.32 + band * 0.42 + fleck * 0.1);
      const rr = lerp(0.44, 0.66, shade);
      const gg = lerp(0.36, 0.56, shade);
      const bb = lerp(0.26, 0.44, shade);
      const i = (y * size + x) * 4;
      data[i] = rr * 255; data[i + 1] = gg * 255; data[i + 2] = bb * 255; data[i + 3] = 255;
      height[y * size + x] = (1 - band) * 0.7 + fleck * 0.25;
    }
  }
}

/** 原木端面的物理尺寸（厘米）。贴图按这个比例画，贴上切面后年轮才是圆的。 */
export const WOOD_END_CM = { width: 15.5, height: 6.2 };

function paintEndGrain(data, height, size) {
  const faceW = WOOD_END_CM.width;
  const faceH = WOOD_END_CM.height;
  // 髓心在板面上方偏一侧，切面上看到的是一排弯弓形年轮，而不是被压扁的同心圆。
  const pithX = faceW * 0.38;
  const pithY = faceH * 2.15;
  for (let y = 0; y < size; y++) {
    const py = (y / (size - 1)) * faceH;
    for (let x = 0; x < size; x++) {
      const px = (x / (size - 1)) * faceW;
      const warp = fbm(px * 0.22 + 1.4, py * 0.55 + 0.6, 3);
      const dx = px - pithX + (warp - 0.5) * 0.55;
      const dy = py - pithY;
      const ang = Math.atan2(dy, dx);
      const radial = Math.hypot(dx, dy);
      // 间距和弧线都带一点不规则：年轮不是一组等距的圆弧。
      const spacing = 1.48 * (0.72 + 0.5 * fbm(ang * 0.85 + 2.1, radial * 0.18, 3));
      const r = radial
        + Math.sin(ang * 2.0 + warp * 5.0) * 0.28
        + Math.sin(ang * 5.3 + px * 0.35) * 0.11
        + (fbm(ang * 1.4 + 0.7, radial * 0.32, 2) - 0.5) * 0.7;
      const rings = r / spacing;
      const f = rings - Math.floor(rings);
      const gap = fbm(ang * 2.4 + 3.2, rings * 0.4, 2);
      const late = smooth(0.52, 0.76, f) * (1 - smooth(0.8, 0.97, f)) * smooth(0.12, 0.38, gap);
      const poreN = fbm(px * 1.1, py * 2.4, 2);
      const pore = poreN > 0.86 ? (poreN - 0.86) * 1.4 : 0;
      const ray = Math.pow(Math.max(0, Math.cos(ang * 7.0 + warp)), 14.0);
      const shade = clamp01(0.78 - late * 0.42 - pore * 0.12 - ray * 0.08);
      const rr = lerp(0.42, 0.68, shade);
      const gg = lerp(0.34, 0.56, shade);
      const bb = lerp(0.24, 0.44, shade);
      const i = (y * size + x) * 4;
      data[i] = rr * 255; data[i + 1] = gg * 255; data[i + 2] = bb * 255; data[i + 3] = 255;
      height[y * size + x] = late * 0.95 + pore * 0.4 + ray * 0.15;
    }
  }
}

function paintSlate(data, height, size) {
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const patch = fbm(u * 2.4 + 0.5, v * 2.8, 4);
      const scratch = fbm(u * 26.0, v * 2.2 + patch, 3);
      const pit = fbm(u * 11.0 + 3.0, v * 11.0, 3);
      const crack = smooth(0.78, 0.9, fbm(u * 1.2, v * 6.0, 2));
      const shade = clamp01(0.35 + patch * 0.4 + scratch * 0.12 - pit * 0.08 - crack * 0.35);
      const cool = 0.45 + patch * 0.2;
      const rr = lerp(0.28, 0.62, shade) * (1 - cool * 0.08);
      const gg = lerp(0.32, 0.66, shade);
      const bb = lerp(0.34, 0.68, shade) * (0.96 + cool * 0.08);
      const i = (y * size + x) * 4;
      data[i] = clamp01(rr) * 255; data[i + 1] = clamp01(gg) * 255; data[i + 2] = clamp01(bb) * 255; data[i + 3] = 255;
      height[y * size + x] = scratch * 0.35 + pit * 0.45 + crack * 0.8;
    }
  }
}

function paintMoss(data, height, size) {
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const clump = fbm(u * 9.0 + 1.0, v * 9.0, 5);
      const fine = fbm(u * 22.0, v * 22.0 + 2.0, 4);
      const brown = smooth(0.62, 0.82, fbm(u * 4.0 + 6.0, v * 4.0, 3));
      const shade = clamp01(0.25 + clump * 0.55 + fine * 0.2);
      const gA = [0.22, 0.32, 0.16];
      const gB = [0.48, 0.58, 0.28];
      const br = [0.42, 0.34, 0.18];
      const t = shade;
      let r = lerp(gA[0], gB[0], t);
      let g = lerp(gA[1], gB[1], t);
      let b = lerp(gA[2], gB[2], t);
      r = lerp(r, br[0], brown * 0.65);
      g = lerp(g, br[1], brown * 0.65);
      b = lerp(b, br[2], brown * 0.65);
      const i = (y * size + x) * 4;
      data[i] = clamp01(r) * 255; data[i + 1] = clamp01(g) * 255; data[i + 2] = clamp01(b) * 255; data[i + 3] = 255;
      height[y * size + x] = clump * 0.8 + fine * 0.35;
    }
  }
}

function paintBamboo(data, height, size) {
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const fiber = fbm(u * 36.0, v * 2.4 + 1.0, 4);
      const speckle = fbm(u * 80.0 + 5.0, v * 14.0, 2);
      const stain = fbm(u * 3.0, v * 1.2, 3);
      const dot = speckle > 0.74 ? (speckle - 0.74) * 1.8 : 0;
      const shade = clamp01(0.55 + fiber * 0.28 + stain * 0.12 - dot * 0.35);
      const green = 0.35 + stain * 0.25;
      const rr = lerp(0.55, 0.90, shade) * (1 - green * 0.08);
      const gg = lerp(0.48, 0.82, shade);
      const bb = lerp(0.28, 0.48, shade) * (0.9 + green * 0.15);
      const i = (y * size + x) * 4;
      data[i] = clamp01(rr) * 255; data[i + 1] = clamp01(gg) * 255; data[i + 2] = clamp01(bb) * 255; data[i + 3] = 255;
      height[y * size + x] = (1 - fiber) * 0.45 + dot * 0.7;
    }
  }
}

/** @returns {{wood:object, slate:object, moss:object, bamboo:object, dispose:()=>void}} */
export function createTextureSet(anisotropy, quality) {
  const size = quality === 'low' ? 384 : 640;
  const aniso = Math.max(1, anisotropy | 0);
  const wood = {
    face: paintToTextures(paintFaceGrain, size, aniso, { repeat: false, normalStrength: 0.7 }),
    edge: paintToTextures(paintEdgeGrain, size, aniso, { repeat: true, normalStrength: 1.8 }),
    end: paintToTextures(paintEndGrain, size, aniso, { repeat: false, normalStrength: 0.85 }),
  };
  const slate = paintToTextures(paintSlate, size, aniso, { repeat: true, normalStrength: 1.5 });
  const moss = paintToTextures(paintMoss, size, aniso, { repeat: true, normalStrength: 2.4 });
  const bamboo = paintToTextures(paintBamboo, size, aniso, { repeat: true, normalStrength: 1.3 });
  bamboo.map.repeat.set(3, 1);
  bamboo.normal.repeat.set(3, 1);

  const all = [wood.face, wood.edge, wood.end, slate, moss, bamboo];
  return {
    wood, slate, moss, bamboo,
    dispose() {
      for (const t of all) { t.map.dispose(); t.normal.dispose(); }
    },
  };
}
