// 兰叶：一束从短叶鞘抽出的细长线形叶，各自弯成不同的弧。
// 断面呈浅 V，中脉加厚。不是宽叶，也不是圆叶枝。1 unit = 1 cm。
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { taperTube, V3, rng } from '../geom.js';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const seg = (n, scale, min) => Math.max(min, Math.round(n * (Number.isFinite(+scale) ? +scale : 1)));

function thickSurface(fn, nu, nv, { thickness = 0.04, thickAt = null, color = null } = {}) {
  const cols = nu + 1, rows = nv + 1, N = cols * rows;
  const pos = new Float32Array(N * 3), uv = new Float32Array(N * 2), col = new Float32Array(N * 3);
  const tmp = new THREE.Vector3();
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const k = j * cols + i, u = i / nu, v = j / nv;
    fn(u, v, tmp);
    pos[k * 3] = tmp.x; pos[k * 3 + 1] = tmp.y; pos[k * 3 + 2] = tmp.z;
    uv[k * 2] = u; uv[k * 2 + 1] = v;
    const c = color ? color(u, v, false) : [1, 1, 1];
    col[k * 3] = c[0]; col[k * 3 + 1] = c[1]; col[k * 3 + 2] = c[2];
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
  const nrm = front.attributes.normal.array;
  const bpos = new Float32Array(N * 3), bnrm = new Float32Array(N * 3), bcol = new Float32Array(N * 3);
  let minTh = Infinity;
  for (let k = 0; k < N; k++) {
    const u = uv[k * 2], v = uv[k * 2 + 1];
    const th = Math.max(0.012, thickAt ? thickAt(u, v) : thickness);
    if (th < minTh) minTh = th;
    bpos[k * 3] = pos[k * 3] - nrm[k * 3] * th;
    bpos[k * 3 + 1] = pos[k * 3 + 1] - nrm[k * 3 + 1] * th;
    bpos[k * 3 + 2] = pos[k * 3 + 2] - nrm[k * 3 + 2] * th;
    bnrm[k * 3] = -nrm[k * 3]; bnrm[k * 3 + 1] = -nrm[k * 3 + 1]; bnrm[k * 3 + 2] = -nrm[k * 3 + 2];
    const c = color ? color(u, v, true) : [1, 1, 1];
    bcol[k * 3] = c[0]; bcol[k * 3 + 1] = c[1]; bcol[k * 3 + 2] = c[2];
  }
  const back = new THREE.BufferGeometry();
  back.setAttribute('position', new THREE.BufferAttribute(bpos, 3));
  back.setAttribute('normal', new THREE.BufferAttribute(bnrm, 3));
  back.setAttribute('uv', new THREE.BufferAttribute(uv.slice(), 2));
  back.setAttribute('color', new THREE.BufferAttribute(bcol, 3));
  const bidx = new Array(idx.length);
  for (let t = 0; t < idx.length; t += 3) { bidx[t] = idx[t]; bidx[t + 1] = idx[t + 2]; bidx[t + 2] = idx[t + 1]; }
  back.setIndex(bidx);
  const ring = [];
  for (let i = 0; i < nu; i++) ring.push(i);
  for (let j = 0; j < nv; j++) ring.push(j * cols + nu);
  for (let i = nu; i > 0; i--) ring.push(nv * cols + i);
  for (let j = nv; j > 0; j--) ring.push(j * cols);
  const M = ring.length;
  const spos = new Float32Array(M * 6), scol = new Float32Array(M * 6), suv = new Float32Array(M * 4);
  ring.forEach((k, m) => {
    spos.set(pos.subarray(k * 3, k * 3 + 3), m * 6);
    spos.set(bpos.subarray(k * 3, k * 3 + 3), m * 6 + 3);
    scol.set(col.subarray(k * 3, k * 3 + 3), m * 6);
    scol.set(bcol.subarray(k * 3, k * 3 + 3), m * 6 + 3);
    suv.set(uv.subarray(k * 2, k * 2 + 2), m * 4);
    suv.set(uv.subarray(k * 2, k * 2 + 2), m * 4 + 2);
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
  const merged = mergeGeometries([front, back, side]);
  front.dispose(); back.dispose(); side.dispose();
  merged.userData.frontVerts = N;
  merged.userData.thickness = minTh;
  return merged;
}

function frameMatrix(pos, yDir, zHint) {
  const y = yDir.clone().normalize();
  const z = zHint.clone();
  z.addScaledVector(y, -z.dot(y));
  if (z.lengthSq() < 1e-8) {
    const alt = Math.abs(y.y) < 0.9 ? V3(0, 1, 0) : V3(1, 0, 0);
    z.copy(alt).addScaledVector(y, -alt.dot(y));
  }
  z.normalize();
  if (z.dot(zHint) < 0) z.negate();
  const x = new THREE.Vector3().crossVectors(y, z).normalize();
  z.crossVectors(x, y).normalize();
  const M = new THREE.Matrix4().makeBasis(x, y, z);
  M.setPosition(pos);
  return M;
}

function archTables(arc, len) {
  const steps = 48;
  const y = new Float32Array(steps + 1);
  const z = new Float32Array(steps + 1);
  const a = new Float32Array(steps + 1);
  for (let i = 1; i <= steps; i++) {
    const ang = arc * ((i - 0.5) / steps) ** 1.18;
    const ds = len / steps;
    y[i] = y[i - 1] + Math.cos(ang) * ds;
    z[i] = z[i - 1] + Math.sin(ang) * ds;
    a[i] = arc * (i / steps) ** 1.18;
  }
  const at = (arr, v) => {
    const x = v * steps;
    const i = Math.min(steps - 1, Math.floor(x));
    const f = x - i;
    return arr[i] * (1 - f) + arr[i + 1] * f;
  };
  return {
    y: (v) => at(y, v),
    z: (v) => at(z, v),
    a: (v) => at(a, v),
  };
}

/** 线形叶：沿弧长积分弯下去，断面是浅 V，中脉一条脊。 */
function strapLeaf(len, wid, arc, twist, nu, nv, tone) {
  const arch = archTables(arc, len);
  return thickSurface((u, v, o) => {
    const s = u * 2 - 1;
    const base = Math.min(1, v / 0.04);
    const tip = v > 0.8 ? ((1 - v) / 0.2) ** 0.65 : 1;
    const body = 0.86 + 0.14 * Math.sin(Math.PI * Math.min(1, v * 1.05));
    const half = wid * 0.5 * base * tip * body;
    const ang = arch.a(v);
    const x0 = s * half;
    const channel = Math.abs(s) * half * 0.72;
    const mid = Math.exp(-(s * s) / 0.045) * Math.sin(Math.PI * Math.min(1, v * 1.02));
    const lateral = Math.exp(-((Math.abs(s) - 0.48) ** 2) / 0.02) * Math.sin(Math.PI * v);
    const lift0 = channel + mid * 0.055 + lateral * 0.02;
    const roll = twist * v;
    const xr = x0 * Math.cos(roll) - lift0 * Math.sin(roll);
    const lift = x0 * Math.sin(roll) + lift0 * Math.cos(roll);
    const sway = Math.sin(v * Math.PI) * len * 0.012 * twist;
    const ny = -Math.sin(ang);
    const nz = Math.cos(ang);
    o.set(xr + sway, arch.y(v) + ny * lift, arch.z(v) + nz * lift);
  }, nu, nv, {
    thickness: 0.03,
    thickAt: (u) => {
      const s = Math.abs(u * 2 - 1);
      return 0.02 + 0.055 * Math.exp(-(s * s) / 0.05);
    },
    color: (u, v, back) => {
      const s = Math.abs(u * 2 - 1);
      const mid = Math.exp(-(s * s) / 0.06);
      const k = tone;
      if (back) return [0.72 * k, 0.8 * k, 0.62 * k];
      return [(0.9 - mid * 0.08) * k, (0.97 - mid * 0.04) * k, (0.78 + mid * 0.04) * k];
    },
  });
}

function buildOrchidLeaf(length, random, color, detail) {
  const L = Math.max(16, +length || 44);
  const ps = detail?.petalScale ?? 1;
  const ls = detail?.leafScale ?? 1;
  const nu = seg(8, ps, 4);
  const nv = seg(52, ps, 16);
  const n = Math.max(4, Math.round(7 * ls));
  const leafShadow = detail?.castShadowSmall !== false;
  const group = new THREE.Group();
  const leafMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(color),
    vertexColors: true,
    roughness: 0.46,
    metalness: 0,
    sheen: 0.22,
    sheenRoughness: 0.55,
    sheenColor: new THREE.Color(0xd5e2c4),
    specularIntensity: 0.22,
    emissive: new THREE.Color(color),
    emissiveIntensity: 0.025,
  });
  leafMat.name = 'orchidleaf-leaf';
  const stemMat = new THREE.MeshStandardMaterial({
    color: 0x4a6638,
    roughness: 0.58,
    vertexColors: true,
  });
  stemMat.name = 'orchidleaf-sheath';
  const sheath = new THREE.CatmullRomCurve3([
    V3(0, -0.35, 0),
    V3(0, 0.45, 0),
    V3(0.05, 1.7, 0.02),
    V3(0.08, 2.55, 0),
  ], false, 'centripetal');
  const sheathGeo = taperTube(sheath, (t) => 0.42 + 0.12 * Math.sin(Math.PI * t), 10, 9, {
    color: (t) => [0.78 + 0.12 * t, 0.9, 0.72],
  });
  sheathGeo.computeBoundingSphere();
  const sheathMesh = new THREE.Mesh(sheathGeo, stemMat);
  sheathMesh.castShadow = true;
  sheathMesh.receiveShadow = true;
  sheathMesh.userData.foliageRole = 'stem';
  sheathMesh.name = 'sheath';
  group.add(sheathMesh);
  const parts = [];
  let frontVerts = 0, verts = 0, thickness = Infinity, maxWidth = 0;
  for (let i = 0; i < n; i++) {
    const u = n === 1 ? 0.5 : i / (n - 1);
    const fromCenter = Math.abs(u - 0.5) * 2;
    const behind = i >= Math.ceil(n * 0.72);
    const len = L * (1.05 - 0.36 * fromCenter) * (0.94 + random() * 0.08);
    const arc = (behind ? 0.95 : 0.32) + fromCenter * 0.8 + random() * 0.12;
    const wid = clamp(0.72 + random() * 0.38, 0.66, 1.22);
    maxWidth = Math.max(maxWidth, wid);
    const twist = (random() - 0.5) * (0.35 + fromCenter * 0.45);
    const yaw = (u - 0.5) * (behind ? 1.2 : 2.35) + (behind ? Math.PI : 0) + (random() - 0.5) * 0.08;
    const geo = strapLeaf(len, wid, arc, twist, nu, nv, 0.94 + random() * 0.1);
    const outward = V3(Math.sin(yaw), -0.05, Math.cos(yaw));
    const yDir = V3(Math.sin(yaw) * 0.08, 1, Math.cos(yaw) * 0.08).normalize();
    const pos = V3(Math.sin(yaw) * 0.12, 0.55 + random() * 0.45, Math.cos(yaw) * 0.12);
    geo.applyMatrix4(frameMatrix(pos, yDir, outward));
    geo.computeVertexNormals();
    frontVerts += geo.userData.frontVerts || 0;
    verts += geo.attributes.position.count;
    thickness = Math.min(thickness, geo.userData.thickness || 0.02);
    parts.push(geo);
  }
  const merged = parts.length === 1 ? parts[0] : mergeGeometries(parts);
  if (parts.length > 1) parts.forEach((g) => g.dispose());
  merged.computeBoundingSphere();
  const mesh = new THREE.Mesh(merged, leafMat);
  mesh.castShadow = leafShadow;
  mesh.receiveShadow = true;
  mesh.userData.foliageRole = 'leaf';
  mesh.userData.kind = 'strap';
  mesh.userData.width = maxWidth;
  mesh.name = 'leaf';
  group.add(mesh);
  merged.computeBoundingBox();
  const box = merged.boundingBox;
  const head = box.getCenter(new THREE.Vector3());
  head.y = box.min.y * 0.25 + box.max.y * 0.75;
  return {
    group,
    head,
    headR: 4.2,
    stemR: 0.48,
    stemMat,
    accent: [leafMat],
    stats: {
      kind: 'strap',
      blades: n,
      maxWidth,
      frontVerts,
      verts,
      thickness: Number.isFinite(thickness) ? thickness : 0,
    },
  };
}

export const ORCHIDLEAF = {
  orchidleaf: {
    name: '兰叶',
    tag: '精细建模',
    en: 'Orchid leaf · true 3D',
    cat: 'foliage',
    defLen: 44,
    colors: ['#3f5f2e', '#5b7a3a', '#7d9050'],
    colorNames: ['暗绿', '草绿', '浅黄绿'],
    note: '兰叶切叶：细长线形，一束从短叶鞘弯成不同的弧，断面有浅槽和中脉。1 unit = 1 cm。',
  },
};

export function buildOrchidLeafPlant(type, length, seed, color, detail) {
  const built = buildOrchidLeaf(length || ORCHIDLEAF.orchidleaf.defLen, rng((seed || 1) >>> 0), color || ORCHIDLEAF.orchidleaf.colors[0], detail);
  const g = built.group;
  g.userData = {
    head: built.head,
    headR: built.headR,
    stemR: built.stemR,
    stemMat: built.stemMat,
    accent: built.accent,
    type,
    stats: built.stats,
    detailTier: detail?.tier || 'high',
  };
  return g;
}
