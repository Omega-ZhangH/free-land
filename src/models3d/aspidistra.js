// 叶兰（一叶兰 Aspidistra）：一根长叶柄托一片宽披针形革质大叶。
// 主脉下凹、背面加厚成脊，侧脉有起伏；叶身可沿一道横折弯过去。1 unit = 1 cm。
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

function creaseAngle(v, foldAt, band, ang) {
  const u = clamp((v - (foldAt - band)) / (2 * band), 0, 1);
  const s = u * u * (3 - 2 * u);
  return ang * s;
}

/** 宽披针形革质叶。foldAt / foldAng 让叶身在中段折出一道弯。 */
function lanceBlade(len, wid, foldAt, foldAng, veinPairs, nu, nv) {
  const yC = foldAt * len;
  return thickSurface((u, v, o) => {
    const s = u * 2 - 1;
    const prof = lanceProfile(v);
    const half = wid * 0.5 * prof;
    const x = s * half;
    let y = v * len;
    const mid = Math.exp(-(s * s) / 0.02);
    let z = -mid * 0.16 * Math.sin(Math.PI * Math.min(1, v * 1.05));
    z += mid * 0.09 * Math.sin(Math.PI * v);
    for (let i = 1; i <= veinPairs; i++) {
      const s0 = (i / (veinPairs + 0.35)) * 0.94;
      const fade = Math.sin(Math.PI * Math.min(1, v * 1.08)) * (1 - 0.25 * s0);
      for (const side of [1, -1]) {
        const d = s - side * s0;
        z += Math.exp(-(d * d) / 0.0075) * 0.04 * fade;
      }
    }
    z += Math.sin(v * Math.PI * 2.6) * Math.pow(Math.abs(s), 2.2) * wid * 0.008;
    z -= v * v * len * 0.045;
    z += Math.exp(-(((y - yC) / 0.7) ** 2)) * 0.09 * (1 - 0.4 * s * s);
    const ang = creaseAngle(v, foldAt, 0.028, foldAng);
    if (ang > 1e-4) {
      const dy = y - yC;
      const c = Math.cos(ang), sn = Math.sin(ang);
      const y2 = yC + dy * c - z * sn;
      const z2 = z * c + dy * sn;
      y = y2;
      z = z2;
    }
    o.set(x, y, z);
  }, nu, nv, {
    thickness: 0.06,
    thickAt: (u, v) => {
      const s = Math.abs(u * 2 - 1);
      const mid = Math.exp(-(s * s) / 0.016);
      return 0.04 + mid * 0.14 * Math.sin(Math.PI * Math.min(1, v * 1.05)) - Math.pow(s, 2) * 0.012;
    },
    color: (u, v, back) => {
      const s = Math.abs(u * 2 - 1);
      const mid = Math.exp(-(s * s) / 0.02);
      const edge = Math.pow(s, 8) * 0.1;
      const tip = clamp((v - 0.72) / 0.28, 0, 1) * 0.06;
      if (back) return [0.7 + mid * 0.1, 0.78 + mid * 0.08, 0.6];
      return [0.9 - mid * 0.1 + edge, 0.96 - tip, 0.84 + edge * 0.4];
    },
  });
}

function buildAspidistra(length, random, color, detail) {
  const L = Math.max(18, +length || 48);
  const ps = detail?.petalScale ?? 1;
  const ls = detail?.leafScale ?? 1;
  const nu = seg(30, ps, 10);
  const nv = seg(72, ps, 18);
  const veinPairs = Math.max(4, Math.round(8 * ls));
  const petioleLen = clamp(L * 0.3, 8, 22);
  const bladeLen = clamp(L * 0.8, 18, 56);
  const width = clamp(bladeLen * 0.25, 6.4, 11.2);
  const foldAt = 0.36 + random() * 0.2;
  const foldAng = (random() < 0.5 ? 1 : -1) * (0.28 + random() * 0.32);
  const group = new THREE.Group();
  const leafMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(color),
    vertexColors: true,
    roughness: 0.3,
    metalness: 0,
    sheen: 0.28,
    sheenRoughness: 0.38,
    sheenColor: new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.35),
    specularIntensity: 0.55,
    specularColor: new THREE.Color(0xc5d2bc),
    clearcoat: 0.18,
    clearcoatRoughness: 0.32,
    emissive: new THREE.Color(color),
    emissiveIntensity: 0.03,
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
  const blade = lanceBlade(bladeLen, width, foldAt, foldAng, veinPairs, nu, nv);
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
    note: '一叶兰切叶：长叶柄，单片宽披针形革质叶，主脉明显，叶面有一道弯折。1 unit = 1 cm。',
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
