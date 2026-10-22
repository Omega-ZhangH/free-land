// 叶兰（一叶兰 Aspidistra）：一根长叶柄托一片宽披针形革质大叶。
// 主脉是凹槽，两侧有细平行脉；叶身沿一条圆滑的弧弯过去。1 unit = 1 cm。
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
    const th = Math.max(0.015, thickAt ? thickAt(u, v) : thickness);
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

function lanceProfile(v) {
  const base = clamp(v / 0.045, 0, 1);
  const t = clamp((v - 0.015) / 0.985, 0, 1);
  const widest = 0.38;
  let w;
  if (t < widest) w = Math.sin((Math.PI / 2) * (t / widest));
  else w = Math.cos((Math.PI / 2) * ((t - widest) / (1 - widest))) ** 0.78;
  if (v > 0.9) w *= Math.pow((1 - v) / 0.1, 0.5);
  return Math.max(0.025, (0.18 + 0.82 * base) * (0.08 + 0.92 * w));
}

/** 整片叶子弯成一条连续的弧，曲率两端归零，中间没有尖角。 */
function bladeArch(len, amp) {
  const n = 80;
  const ys = new Float32Array(n + 1);
  const zs = new Float32Array(n + 1);
  const as = new Float32Array(n + 1);
  const smooth = (t) => t * t * (3 - 2 * t);
  for (let i = 1; i <= n; i++) {
    const v0 = (i - 1) / n;
    const v1 = i / n;
    const ang = amp * (smooth(v0) + smooth(v1)) * 0.5;
    const ds = len / n;
    ys[i] = ys[i - 1] + Math.cos(ang) * ds;
    zs[i] = zs[i - 1] + Math.sin(ang) * ds;
    as[i] = amp * smooth(v1);
  }
  const at = (arr, v) => {
    const x = Math.min(n - 1e-6, Math.max(0, v * n));
    const i = Math.floor(x);
    const f = x - i;
    return arr[i] * (1 - f) + arr[i + 1] * f;
  };
  return { y: (v) => at(ys, v), z: (v) => at(zs, v), a: (v) => at(as, v) };
}

/** 宽披针形革质叶。主脉是一条凹槽，两侧是细平行脉；叶身沿弧平滑弯过去。 */
function lanceBlade(len, wid, foldAng, veinPairs, nu, nv) {
  const arch = bladeArch(len, foldAng);
  return thickSurface((u, v, o) => {
    const s = u * 2 - 1;
    const prof = lanceProfile(v);
    const half = wid * 0.5 * prof;
    const x = s * half;
    const along = Math.sin(Math.PI * Math.min(1, v * 1.04));
    const mid = Math.exp(-(s * s) / 0.0045);
    let lift = -mid * 0.28 * along;
    lift += Math.exp(-((Math.abs(s) - 0.055) ** 2) / 0.0009) * 0.06 * along;
    for (let i = 1; i <= veinPairs; i++) {
      const s0 = 0.08 + (i / (veinPairs + 0.45)) * 0.84;
      const fade = along * (1 - 0.18 * (i / veinPairs));
      for (const side of [1, -1]) {
        const d = (s - side * s0) / 0.055;
        lift += Math.exp(-(d * d)) * 0.16 * fade;
      }
    }
    lift -= (1 - mid) * Math.abs(s) * half * 0.012;
    const ang = arch.a(v);
    const ny = -Math.sin(ang);
    const nz = Math.cos(ang);
    o.set(x, arch.y(v) + ny * lift, arch.z(v) + nz * lift);
  }, nu, nv, {
    thickness: 0.055,
    thickAt: (u, v) => {
      const s = Math.abs(u * 2 - 1);
      const mid = Math.exp(-(s * s) / 0.01);
      return 0.035 + mid * 0.16 * Math.sin(Math.PI * Math.min(1, v * 1.05));
    },
    color: (u, v, back) => {
      const s = Math.abs(u * 2 - 1);
      const along = Math.sin(Math.PI * Math.min(1, v * 1.04));
      const mid = Math.exp(-(s * s) / 0.02);
      let stripe = 0;
      for (let i = 1; i <= veinPairs; i++) {
        const s0 = 0.08 + (i / (veinPairs + 0.45)) * 0.84;
        stripe += Math.exp(-(((s - s0) / 0.05) ** 2));
      }
      // 目录色仍是 #2f5228。顶点色提到偏黄的中绿，平行脉再亮一档。
      const k = back ? 0.9 : 1;
      const stripeK = 1 + stripe * 0.72 * along;
      return [(2.48 - mid * 0.08) * stripeK * k, (1.68 - mid * 0.03) * stripeK * k, (2.12 - mid * 0.02) * stripeK * k];
    },
  });
}

function buildAspidistra(length, random, color, detail) {
  const L = Math.max(18, +length || 48);
  const ps = detail?.petalScale ?? 1;
  const ls = detail?.leafScale ?? 1;
  const nu = seg(52, ps, 16);
  const nv = seg(84, ps, 22);
  const veinPairs = Math.max(5, Math.round(6 * ls));
  const petioleLen = clamp(L * 0.3, 8, 22);
  const bladeLen = clamp(L * 0.8, 18, 56);
  const width = clamp(bladeLen * 0.25, 6.4, 11.2);
  const foldAng = (random() < 0.5 ? 1 : -1) * (0.42 + random() * 0.28);
  const group = new THREE.Group();
  const leafMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(color),
    vertexColors: true,
    roughness: 0.34,
    metalness: 0,
    sheen: 0.2,
    sheenRoughness: 0.42,
    sheenColor: new THREE.Color(0xd5e4c4),
    specularIntensity: 0.9,
    specularColor: new THREE.Color(0xe4f2d8),
    clearcoat: 0.58,
    clearcoatRoughness: 0.16,
    emissive: new THREE.Color(color),
    emissiveIntensity: 0.05,
  });
  leafMat.name = 'aspidistra-leaf';
  const stemMat = new THREE.MeshStandardMaterial({
    color: 0x3c5a30,
    roughness: 0.52,
    vertexColors: true,
  });
  stemMat.name = 'aspidistra-petiole';
  const lean = (random() - 0.5) * 1.4;
  const pet = new THREE.CatmullRomCurve3([
    V3(0, -0.4, 0),
    V3(0, 0.7, 0),
    V3(lean * 0.25, petioleLen * 0.55, -petioleLen * 0.04),
    V3(lean * 0.55, petioleLen * 0.92, -petioleLen * 0.08),
  ], false, 'centripetal');
  const geo = taperTube(pet, (t) => 0.32 - 0.08 * t, seg(22, ps, 10), 8, {
    color: (t) => [0.75 + 0.15 * t, 0.86, 0.7],
  });
  geo.computeBoundingSphere();
  const petiole = new THREE.Mesh(geo, stemMat);
  petiole.castShadow = true;
  petiole.receiveShadow = true;
  petiole.userData.foliageRole = 'petiole';
  petiole.name = 'petiole';
  group.add(petiole);
  const tip = pet.getPointAt(1);
  const tangent = pet.getTangentAt(1);
  const blade = lanceBlade(bladeLen, width, foldAng, veinPairs, nu, nv);
  const zHint = V3((random() - 0.5) * 0.25, 0.28, 1);
  const M = frameMatrix(tip.clone().addScaledVector(tangent, -0.35), tangent, zHint);
  blade.applyMatrix4(M);
  blade.computeVertexNormals();
  blade.computeBoundingSphere();
  const mesh = new THREE.Mesh(blade, leafMat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.userData.foliageRole = 'leaf';
  mesh.userData.kind = 'lance';
  mesh.userData.width = width;
  mesh.userData.fold = Math.abs(foldAng);
  mesh.name = 'leaf';
  group.add(mesh);
  blade.computeBoundingBox();
  const head = blade.boundingBox.getCenter(new THREE.Vector3());
  return {
    group,
    head,
    headR: width * 0.55,
    stemR: 0.32,
    stemMat,
    accent: [leafMat],
    stats: {
      kind: 'lance',
      blades: 1,
      veins: veinPairs * 2 + 1,
      fold: Math.abs(foldAng),
      width,
      petiole: petioleLen,
      frontVerts: blade.userData.frontVerts,
      verts: blade.attributes.position.count,
      thickness: blade.userData.thickness,
    },
  };
}

export const ASPIDISTRA = {
  aspidistra: {
    name: '叶兰',
    tag: '精细建模',
    en: 'Aspidistra leaf · true 3D',
    cat: 'foliage',
    defLen: 48,
    colors: ['#2f5228', '#4c6e36', '#6b8a45'],
    colorNames: ['深绿', '叶绿', '黄绿'],
    note: '一叶兰切叶：长叶柄，单片宽披针形革质叶，主脉凹槽和细平行脉，叶身沿圆滑的弧弯曲。1 unit = 1 cm。',
  },
};

export function buildAspidistraPlant(type, length, seed, color, detail) {
  const built = buildAspidistra(length || ASPIDISTRA.aspidistra.defLen, rng((seed || 1) >>> 0), color || ASPIDISTRA.aspidistra.colors[0], detail);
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
