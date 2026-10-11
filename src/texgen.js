// 纹理生成（纯计算，可在 Web Worker 中运行）：返回 RGBA 像素数组
// 可平铺 value noise
function hash(x, y, s) {
  let h = (x * 374761393 + y * 668265263 + s * 982451653) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
// v3.0-C′：噪声缓存设容量上限（按插入顺序淘汰最旧的），避免长时间运行 / 多种参数时 JS 堆无限增长。
// makeFbm 返回的闭包直接持有 lattice 数组，淘汰缓存项不影响已生成的函数。
export const LATTICE_CACHE_MAX = 96, FBM_CACHE_MAX = 48;
const capSet = (map, k, v, max) => { map.set(k, v); while (map.size > max) map.delete(map.keys().next().value); return v; };
const lattices = new Map();
function lattice(px, py, s) {
  const k = px + ',' + py + ',' + s;
  let L = lattices.get(k);
  if (!L) { L = new Float32Array(px * py); for (let y = 0; y < py; y++) for (let x = 0; x < px; x++) L[y * px + x] = hash(x, y, s); capSet(lattices, k, L, LATTICE_CACHE_MAX); }
  return L;
}
/** 缓存大小（测试用） */
export const noiseCacheSize = () => ({ lattices: lattices.size, fbm: fbmCache.size });
/** 显式清空噪声缓存（纹理全部生成后可调用） */
export function clearNoiseCache() { lattices.clear(); fbmCache.clear(); recent.length = 0; }
function vnoise(x, y, px, py, s) {
  px = Math.max(1, Math.round(px)); py = Math.max(1, Math.round(py));
  const L = lattice(px, py, s);
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const x0 = ((xi % px) + px) % px, y0 = ((yi % py) + py) % py, x1 = (x0 + 1) % px, y1 = (y0 + 1) % py;
  const a = L[y0 * px + x0], b = L[y0 * px + x1], c = L[y1 * px + x0], d = L[y1 * px + x1];
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
// 预取各倍频 lattice 的 fbm（避免逐像素查表/拼接字符串）
const fbmCache = new Map();
function makeFbm(px, py, oct, s) {
  const k = px + ',' + py + ',' + oct + ',' + s;
  if (fbmCache.has(k)) return fbmCache.get(k);
  const Ls = [], P = [];
  for (let i = 0; i < oct; i++) { const qx = Math.max(1, Math.round(px * (1 << i))), qy = Math.max(1, Math.round(py * (1 << i))); Ls.push(lattice(qx, qy, s + i)); P.push([qx, qy]); }
  const f = (x, y) => {
    let sum = 0, amp = 0.5, fr = 1;
    for (let i = 0; i < oct; i++) {
      const L = Ls[i], qx = P[i][0], qy = P[i][1];
      const X = x * fr, Y = y * fr, xi = Math.floor(X), yi = Math.floor(Y), xf = X - xi, yf = Y - yi;
      const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
      const x0 = ((xi % qx) + qx) % qx, y0 = ((yi % qy) + qy) % qy, x1 = x0 + 1 === qx ? 0 : x0 + 1, y1 = y0 + 1 === qy ? 0 : y0 + 1;
      const a = L[y0 * qx + x0], b = L[y0 * qx + x1], c = L[y1 * qx + x0], d = L[y1 * qx + x1];
      sum += amp * (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v);
      amp *= 0.5; fr *= 2;
    }
    return sum;
  };
  capSet(fbmCache, k, f, FBM_CACHE_MAX);
  return f;
}
const recent = [];
function fbm(x, y, px, py, oct = 4, s = 1) {
  for (let i = 0; i < recent.length; i++) { const e = recent[i]; if (e[0] === px && e[1] === py && e[2] === oct && e[3] === s) return e[4](x, y); }
  const f = makeFbm(px, py, oct, s);
  recent.push([px, py, oct, s, f]); if (recent.length > 12) recent.shift();
  return f(x, y);
}

const S = 1024;
function colorFromFn(size, fn) {
  const d = new Uint8ClampedArray(size * size * 4), out = [0, 0, 0];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    fn(x, y, out);
    const i = (y * size + x) * 4;
    d[i] = out[0]; d[i + 1] = out[1]; d[i + 2] = out[2]; d[i + 3] = 255;
  }
  return d;
}
function normalFromHeight(h, size, strength) {
  const d = new Uint8ClampedArray(size * size * 4);
  const m = size - 1;
  for (let y = 0; y < size; y++) {
    const yu = (y === 0 ? m : y - 1) * size, yd = (y === m ? 0 : y + 1) * size, yr = y * size;
    for (let x = 0; x < size; x++) {
      const xl = x === 0 ? m : x - 1, xr = x === m ? 0 : x + 1;
      const dx = (h[yr + xr] - h[yr + xl]) * strength, dy = (h[yd + x] - h[yu + x]) * strength;
      const il = 127.5 / Math.sqrt(dx * dx + dy * dy + 1), i = (yr + x) * 4;
      d[i] = 127.5 - dx * il; d[i + 1] = 127.5 + dy * il; d[i + 2] = 127.5 + il; d[i + 3] = 255;
    }
  }
  return d;
}
export const TEX_SIZE = S;
export const GENS = {
  wood: () => {
  const h = new Float32Array(S * S);
  const c = colorFromFn(S, (x, y, o) => {
    const u = x / S, v = y / S;
    const warp = fbm(u * 4, v * 1, 4, 1, 4, 3) * 6;
    const ring = Math.sin((u * 38 + warp) * Math.PI) * 0.5 + 0.5;
    const fine = fbm(u * 160, v * 6, 160, 6, 3, 7);
    const k = Math.pow(ring, 4) * 0.35 + fine * 0.65;
    h[y * S + x] = k;
    o[0] = 150 - k * 52 + fine * 10; o[1] = 112 - k * 42 + fine * 6; o[2] = 78 - k * 34;
  });
    return { color: c, normal: normalFromHeight(h, S, 2.2) };
  },
  linen: () => {
  const h = new Float32Array(S * S);
  const N = 128; // 每张贴图 128 根纱
  const c = colorFromFn(S, (x, y, o) => {
    const u = x / S * N, v = y / S * N;
    const slub = fbm(x / S * 24, y / S * 3, 24, 3, 3, 11) * 0.6 + fbm(x / S * 3, y / S * 48, 3, 48, 3, 13) * 0.6;
    const wx = Math.abs(Math.sin(u * Math.PI)), wy = Math.abs(Math.sin(v * Math.PI));
    const over = (Math.floor(u) + Math.floor(v)) % 2 ? wx : wy;
    const k = over * 0.7 + slub * 0.3;
    h[y * S + x] = k;
    const n = fbm(x / S * 8, y / S * 8, 8, 8, 3, 17) * 18;
    o[0] = 196 + k * 30 + n; o[1] = 184 + k * 28 + n; o[2] = 162 + k * 24 + n;
  });
    return { color: c, normal: normalFromHeight(h, S, 1.6) };
  },
  bamboo: () => {
  const h = new Float32Array(S * S);
  const c = colorFromFn(S, (x, y, o) => {
    const u = x / S, v = y / S;
    const fib = fbm(u * 220, v * 3, 220, 3, 3, 21);
    const blot = fbm(u * 5, v * 3, 5, 3, 4, 23);
    h[y * S + x] = fib;
    o[0] = 168 + fib * 40 - blot * 34; o[1] = 142 + fib * 34 - blot * 24; o[2] = 84 + fib * 20 - blot * 10;
  });
    return { color: c, normal: normalFromHeight(h, S, 1.2) };
  },
  rattan: () => {
  const h = new Float32Array(S * S);
  const N = 16;
  const c = colorFromFn(S, (x, y, o) => {
    const u = x / S * N, v = y / S * N;
    const fu = u - Math.floor(u), fv = v - Math.floor(v);
    const odd = (Math.floor(u) + Math.floor(v)) % 2;
    const strand = odd ? Math.sin(fv * Math.PI) : Math.sin(fu * Math.PI);
    const along = odd ? Math.sin(fu * Math.PI) : Math.sin(fv * Math.PI);
    const k = Math.pow(strand, 0.6) * (0.55 + 0.45 * along);
    const fib = fbm(x / S * (odd ? 200 : 8), y / S * (odd ? 8 : 200), odd ? 200 : 8, odd ? 8 : 200, 2, 29);
    h[y * S + x] = k + fib * 0.1;
    const sh = 0.45 + 0.55 * k;
    o[0] = (150 + fib * 40) * sh + 20; o[1] = (112 + fib * 30) * sh + 14; o[2] = (64 + fib * 16) * sh + 8;
  });
    return { color: c, normal: normalFromHeight(h, S, 3) };
  },
  ceramic: () => {
  const h = new Float32Array(S * S);
  const c = colorFromFn(S, (x, y, o) => {
    const u = x / S, v = y / S;
    const n = fbm(u * 10, v * 10, 10, 10, 5, 31);
    const sp = hash(x, y, 33) > 0.997 ? 1 : 0;
    const drip = fbm(u * 30, v * 2, 30, 2, 3, 35);
    h[y * S + x] = n * 0.4 + drip * 0.2;
    o[0] = 214 - n * 30 - sp * 90 - drip * 18; o[1] = 206 - n * 30 - sp * 90 - drip * 22; o[2] = 190 - n * 30 - sp * 80 - drip * 26;
  });
    return { color: c, normal: normalFromHeight(h, S, 0.8) };
  },
  leaf: () => {
  const h = new Float32Array(S * S);
  const c = colorFromFn(S, (x, y, o) => {
    const u = x / S, v = 1 - y / S;
    const du = u - 0.5;
    const mid = Math.exp(-Math.pow(du / 0.008, 2));
    // 侧脉：沿 v 斜向，两侧对称
    const ph = (v * 14 - Math.abs(du) * 9) % 1;
    const side = Math.exp(-Math.pow((ph < 0 ? ph + 1 : ph) - 0.5, 2) / 0.0016) * (1 - Math.abs(du) * 1.6);
    const tiny = fbm(u * 60, v * 60, 60, 60, 3, 41);
    const k = Math.min(1, mid + side * 0.55);
    h[y * S + x] = k * 0.8 + tiny * 0.08;
    const b = 210 + k * 45 - tiny * 22 + Math.abs(du) * 20;
    o[0] = b; o[1] = b; o[2] = b - 6;
  });
    return { color: c, normal: normalFromHeight(h, S, 3.5) };
  },
  petal: () => {
  const h = new Float32Array(S * S);
  const c = colorFromFn(S, (x, y, o) => {
    const u = x / S, v = 1 - y / S;
    const streak = fbm(u * 90, v * 3, 90, 3, 3, 51);
    const mott = fbm(u * 6, v * 6, 6, 6, 3, 53);
    h[y * S + x] = streak * 0.6 + mott * 0.2;
    const b = 232 + streak * 23 - mott * 14;
    o[0] = b; o[1] = b; o[2] = b;
  });
    return { color: c, normal: normalFromHeight(h, S, 1.0) };
  },
  fuzz: () => {
  const h = new Float32Array(S * S);
  const c = colorFromFn(S, (x, y, o) => {
    const n = fbm(x / S * 64, y / S * 64, 64, 64, 4, 61);
    h[y * S + x] = n;
    const b = 220 + n * 35; o[0] = b; o[1] = b; o[2] = b - 4;
  });
    return { color: c, normal: normalFromHeight(h, S, 2.5) };
  },
  bark: () => {
  const h = new Float32Array(S * S);
  const c = colorFromFn(S, (x, y, o) => {
    const u = x / S, v = y / S;
    const n = fbm(u * 12, v * 60, 12, 60, 4, 71);
    const crack = Math.pow(Math.abs(Math.sin((u * 24 + fbm(u * 4, v * 8, 4, 8, 3, 73) * 3) * Math.PI)), 6);
    const k = n * 0.7 - crack * 0.3;
    h[y * S + x] = k;
    const b = 0.75 + k * 0.5; o[0] = 210 * b; o[1] = 200 * b; o[2] = 188 * b;
  });
    return { color: c, normal: normalFromHeight(h, S, 2.5) };
  },
};
