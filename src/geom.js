// 几何工具：带厚度的参数曲面、变径管、按材质合并
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const _p = new THREE.Vector3();

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// 统一属性：position / normal / uv / color，全部带 index
function normalize(g) {
  const n = g.attributes.position.count;
  if (!g.attributes.normal) g.computeVertexNormals();
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n * 2), 2));
  if (!g.attributes.color) g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(n * 3).fill(1), 3));
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k);
  if (!g.index) g.setIndex([...Array(n).keys()]);
  g.morphAttributes = {};
  return g;
}

/**
 * 参数曲面 fn(u,v,out) u,v∈[0,1]；thickness>0 时生成正反两面 + 侧边（真实厚度，正面材质即可）
 * color(u,v,back) -> [r,g,b]
 */
export function paramSurface(fn, nu, nv, { thickness = 0.03, color = null } = {}) {
  const cols = nu + 1, rows = nv + 1, N = cols * rows;
  const pos = new Float32Array(N * 3), uv = new Float32Array(N * 2), col = new Float32Array(N * 3);
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const k = j * cols + i, u = i / nu, v = j / nv;
    fn(u, v, _p);
    pos.set([_p.x, _p.y, _p.z], k * 3); uv.set([u, v], k * 2);
    col.set(color ? color(u, v, false) : [1, 1, 1], k * 3);
  }
  const idx = [];
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = j * cols + i, b = a + 1, c = a + cols, d = c + 1;
    idx.push(a, b, d, a, d, c);
  }
  const front = new THREE.BufferGeometry();
  front.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  front.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  front.setAttribute('color', new THREE.BufferAttribute(col, 3));
  front.setIndex(idx);
  front.computeVertexNormals();
  if (!thickness) return front;
  const nrm = front.attributes.normal.array;
  const bpos = new Float32Array(N * 3), bnrm = new Float32Array(N * 3), bcol = new Float32Array(N * 3);
  for (let k = 0; k < N; k++) {
    for (let c = 0; c < 3; c++) { bpos[k * 3 + c] = pos[k * 3 + c] - nrm[k * 3 + c] * thickness; bnrm[k * 3 + c] = -nrm[k * 3 + c]; }
    const u = uv[k * 2], v = uv[k * 2 + 1];
    bcol.set(color ? color(u, v, true) : [1, 1, 1], k * 3);
  }
  const back = new THREE.BufferGeometry();
  back.setAttribute('position', new THREE.BufferAttribute(bpos, 3));
  back.setAttribute('normal', new THREE.BufferAttribute(bnrm, 3));
  back.setAttribute('uv', new THREE.BufferAttribute(uv.slice(), 2));
  back.setAttribute('color', new THREE.BufferAttribute(bcol, 3));
  const bidx = [];
  for (let t = 0; t < idx.length; t += 3) bidx.push(idx[t], idx[t + 2], idx[t + 1]);
  back.setIndex(bidx);
  // 侧边条
  const ring = [];
  for (let i = 0; i < nu; i++) ring.push(i);
  for (let j = 0; j < nv; j++) ring.push(j * cols + nu);
  for (let i = nu; i > 0; i--) ring.push(nv * cols + i);
  for (let j = nv; j > 0; j--) ring.push(j * cols);
  const M = ring.length, spos = new Float32Array(M * 2 * 3), scol = new Float32Array(M * 2 * 3), suv = new Float32Array(M * 2 * 2);
  ring.forEach((k, m) => {
    spos.set(pos.subarray(k * 3, k * 3 + 3), m * 6); spos.set(bpos.subarray(k * 3, k * 3 + 3), m * 6 + 3);
    scol.set(col.subarray(k * 3, k * 3 + 3), m * 6); scol.set(col.subarray(k * 3, k * 3 + 3), m * 6 + 3);
    suv.set(uv.subarray(k * 2, k * 2 + 2), m * 4); suv.set(uv.subarray(k * 2, k * 2 + 2), m * 4 + 2);
  });
  const sidx = [];
  for (let m = 0; m < M; m++) {
    const a = m * 2, b = a + 1, c = ((m + 1) % M) * 2, d = c + 1;
    sidx.push(a, c, b, b, c, d);
  }
  const side = new THREE.BufferGeometry();
  side.setAttribute('position', new THREE.BufferAttribute(spos, 3));
  side.setAttribute('uv', new THREE.BufferAttribute(suv, 2));
  side.setAttribute('color', new THREE.BufferAttribute(scol, 3));
  side.setIndex(sidx);
  side.computeVertexNormals();
  return mergeGeometries([front, back, side]);
}

/** 变径管：radius(t)；沿曲线平行传输标架，带端盖 */
export function taperTube(curve, radius, tubular = 24, radial = 8, { vScale = 0.15, color = null } = {}) {
  const frames = curve.computeFrenetFrames(tubular, false);
  const pos = [], nrm = [], uv = [], col = [], idx = [];
  const len = curve.getLength();
  const P = new THREE.Vector3(), Nn = new THREE.Vector3();
  for (let i = 0; i <= tubular; i++) {
    const t = i / tubular;
    curve.getPointAt(t, P);
    const r = radius(t), N = frames.normals[i], B = frames.binormals[i];
    const c = color ? color(t) : [1, 1, 1];
    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * Math.PI * 2;
      Nn.set(0, 0, 0).addScaledVector(N, Math.cos(a)).addScaledVector(B, Math.sin(a));
      pos.push(P.x + Nn.x * r, P.y + Nn.y * r, P.z + Nn.z * r);
      nrm.push(Nn.x, Nn.y, Nn.z);
      uv.push(j / radial, t * len * vScale);
      col.push(...c);
    }
  }
  for (let i = 0; i < tubular; i++) for (let j = 0; j < radial; j++) {
    const a = i * (radial + 1) + j, b = a + radial + 1;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  // 端盖
  for (const end of [0, 1]) {
    curve.getPointAt(end, P);
    const T = curve.getTangentAt(end).multiplyScalar(end ? 1 : -1);
    const ci = pos.length / 3;
    pos.push(P.x, P.y, P.z); nrm.push(T.x, T.y, T.z); uv.push(0.5, 0.5); col.push(...(color ? color(end) : [1, 1, 1]));
    const ring = end ? tubular * (radial + 1) : 0;
    const start = pos.length / 3;
    for (let j = 0; j <= radial; j++) {
      const k = ring + j;
      pos.push(pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2]); nrm.push(T.x, T.y, T.z); uv.push(0.5, 0.5); col.push(col[k * 3], col[k * 3 + 1], col[k * 3 + 2]);
    }
    for (let j = 0; j < radial; j++) end ? idx.push(ci, start + j, start + j + 1) : idx.push(ci, start + j + 1, start + j);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return g;
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _e = new THREE.Euler();
const UP = new THREE.Vector3(0, 1, 0);
/** 姿态矩阵：pos + 让局部 +Y 指向 dir，再绕 dir 自转 roll，scale */
export function matAlong(pos, dir, roll = 0, scale = 1) {
  _q.setFromUnitVectors(UP, _p.copy(dir).normalize());
  const qr = new THREE.Quaternion().setFromAxisAngle(UP, roll);
  _q.multiply(qr);
  if (typeof scale === 'number') _s.setScalar(scale); else _s.copy(scale);
  return new THREE.Matrix4().compose(pos, _q, _s);
}
/** 叶片/花瓣姿态：绕枝 yaw，向外倒 pitch（rad，0=竖直），自转 roll；局部 +Y 为叶尖，+Z 为正面 */
export function matYawPitch(pos, yaw, pitch, roll = 0, scale = 1, base = null) {
  _e.set(-pitch, yaw, roll, 'YXZ');
  _q.setFromEuler(_e);
  if (base) _q.premultiply(base);
  _s.setScalar(scale);
  return new THREE.Matrix4().compose(pos, _q, _s);
}

/** 按材质收集几何并合并（每种材质一个 Mesh，降低 draw call） */
export class Builder {
  constructor() { this.parts = new Map(); this.extra = []; }
  add(geo, mat, matrix) {
    const g = normalize(geo.clone());
    if (matrix) g.applyMatrix4(matrix);
    if (!this.parts.has(mat)) this.parts.set(mat, []);
    this.parts.get(mat).push(g);
    return this;
  }
  addObject(o) { this.extra.push(o); return this; }
  build() {
    const grp = new THREE.Group();
    for (const [mat, geos] of this.parts) {
      const merged = geos.length === 1 ? geos[0] : mergeGeometries(geos);
      geos.forEach(g => g !== merged && g.dispose());
      merged.computeBoundingSphere();
      const m = new THREE.Mesh(merged, mat);
      m.castShadow = true; m.receiveShadow = true;
      grp.add(m);
    }
    for (const o of this.extra) grp.add(o);
    return grp;
  }
}

/** 自然弯曲的茎：从 y0 开始先竖直，之后按 bend 弯向 phase 方向，带轻微 S 形 */
export function naturalCurve(length, r, { bend = 0.06, phase = null, wobble = 0.02, y0 = -0.4, n = 9, droop = 0 } = {}) {
  const ph = phase ?? r() * Math.PI * 2, ph2 = r() * Math.PI * 2;
  const pts = [V3(0, y0, 0), V3(0, 0.6, 0)];
  for (let i = 1; i <= n; i++) {
    const t = i / n;
    const off = bend * length * t * t + Math.sin(t * Math.PI * 1.5 + ph2) * wobble * length * t;
    const y = 0.6 + t * (length - 0.6) - droop * length * t * t * t;
    pts.push(V3(Math.cos(ph) * off + Math.sin(ph2 * 3 + t * 4) * 0.12 * t, y, Math.sin(ph) * off));
  }
  return new THREE.CatmullRomCurve3(pts, false, 'centripetal');
}
