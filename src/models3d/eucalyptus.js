// 圆叶尤加利（花市切枝）：对生圆叶、十字交互，灰绿色带粉霜。
// 柳叶尤加利不在这个文件里。1 unit = 1 cm。不贴叶片照片，叶脉是网格起伏。
import * as THREE from 'three';
import { ShaderChunk } from 'three';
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

/** 正圆叶片，基部只留浅凹。两面都是灰蓝绿，背面只略深一点。局部 +Y 朝叶尖，+Z 为正面。 */
function roundLeaf(diam, nu, nv, tone) {
  const R = diam * 0.5;
  const vein = (s, v) => {
    let h = Math.exp(-(s * s) / 0.012) * Math.sin(Math.PI * Math.min(1, v * 1.04)) * 0.05 * (diam / 3.4);
    for (let i = 0; i < 3; i++) {
      const v0 = 0.32 + i * 0.16;
      for (const side of [1, -1]) {
        if (s * side < -0.02) continue;
        const t = clamp(s * side, 0, 1);
        const vs = v0 + t * 0.12;
        const ss = side * (0.06 + t * 0.78);
        const d = Math.hypot((s - ss) / 0.09, (v - vs) / 0.028);
        h += Math.exp(-d * d) * 0.018 * (diam / 3.4) * (1 - t * 0.45);
      }
    }
    return h;
  };
  return thickSurface((u, v, o) => {
    const s = u * 2 - 1;
    const yy = (v - 0.5) * 2;
    const circ = Math.sqrt(Math.max(0, 1 - yy * yy));
    const notch = v < 0.1 ? (1 - v / 0.1) * 0.1 * (1 - s * s * 0.35) : 0;
    const x = s * R * Math.max(0.03, circ);
    const y = ((v - notch * 0.35) * 0.98 + 0.01) * diam;
    // 轻微杯状：边缘向背面卷，侧面看是一条弧而不是一条直线
    const cup = (s * s * 0.72 + yy * yy * 0.28) * diam * 0.07;
    o.set(x, y, -cup + vein(s, v));
  }, nu, nv, {
    thickness: 0.04,
    thickAt: (u, v) => {
      const s = Math.abs(u * 2 - 1);
      return 0.028 + 0.04 * Math.exp(-(s * s) / 0.02) * Math.sin(Math.PI * v);
    },
    color: (u, v, back) => {
      const s = Math.abs(u * 2 - 1);
      const mid = Math.exp(-(s * s) / 0.05);
      const k = tone * (back ? 0.9 : 1);
      // 银灰绿，粉霜只在中部。蓝不超过绿，避免发青的塑料色。
      const bloom = (1 - s) * 0.04;
      return [(0.48 + bloom * 0.3 - mid * 0.025) * k, (0.52 + bloom * 0.16 - mid * 0.012) * k, (0.49 + bloom * 0.1 - mid * 0.01) * k];
    },
  });
}

function archStem(L, r, bend) {
  const ph = r() * Math.PI * 2;
  const pts = [V3(0, -0.4, 0), V3(0, 0.55, 0)];
  for (let i = 1; i <= 7; i++) {
    const t = i / 7;
    const off = bend * L * t * t;
    const wob = Math.sin(t * Math.PI * 2.1) * L * 0.008 * t;
    // 主要往纵深弯，左右只轻轻偏，正面看不会整枝倒向一侧
    pts.push(V3(Math.cos(ph) * off * 0.28 + wob, 0.55 + t * (L - 0.55), Math.sin(ph) * off));
  }
  return new THREE.CatmullRomCurve3(pts, false, 'centripetal');
}

/** 与茎垂直的左右 / 前后轴。side 朝世界 +X，bin 朝世界 +Z，相邻对再转 90°。 */
function pairAxes(tangent) {
  const side = V3(1, 0, 0).addScaledVector(tangent, -tangent.x);
  if (side.lengthSq() < 1e-6) side.set(0, 0, 1).addScaledVector(tangent, -tangent.z);
  side.normalize();
  const bin = new THREE.Vector3().crossVectors(tangent, side);
  if (bin.z < 0) { bin.negate(); side.negate(); }
  bin.normalize();
  return { side, bin };
}

function placePair(batch, curve, t, diam, yaw, radius, pitch, r, nu, nv, pairIndex) {
  const tt = clamp(t, 0.02, 0.985);
  const point = curve.getPointAt(tt);
  const tangent = curve.getTangentAt(tt);
  const { side, bin } = pairAxes(tangent);
  const jitter = (r() - 0.5) * 0.1;
  for (let k = 0; k < 2; k++) {
    const ang = yaw + jitter + k * Math.PI;
    const radial = side.clone().multiplyScalar(Math.cos(ang)).addScaledVector(bin, Math.sin(ang));
    const pitchK = pitch + (r() - 0.5) * 0.1;
    const dir = tangent.clone().multiplyScalar(Math.cos(pitchK)).addScaledVector(radial, Math.sin(pitchK)).normalize();
    const around = new THREE.Vector3().crossVectors(tangent, radial).normalize();
    const upMix = 0.28 + r() * 0.28;
    const zHint = around.multiplyScalar(1 - upMix).addScaledVector(V3(0, 1, 0), upMix);
    zHint.addScaledVector(radial, (k === 0 ? 1 : -1) * 0.12);
    const pos = point.clone().addScaledVector(radial, Math.max(0.04, radius * 0.2));
    const geo = roundLeaf(diam, nu, nv, 0.96 + r() * 0.06);
    batch.add(geo, frameMatrix(pos, dir, zHint), pairIndex);
  }
}

function buildEucalyptus(length, random, color, detail) {
  const L = Math.max(16, +length || 42);
  const ps = detail?.petalScale ?? 1;
  const ls = detail?.leafScale ?? 1;
  const nu = seg(14, ps, 6);
  const nv = seg(14, ps, 6);
  const leafShadow = detail?.castShadowSmall !== false;
  const group = new THREE.Group();
  const leafMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(color),
    vertexColors: true,
    roughness: 0.84,
    metalness: 0,
    sheen: 0.12,
    sheenRoughness: 0.88,
    sheenColor: new THREE.Color(0x8c9d96),
    emissive: new THREE.Color(color),
    emissiveIntensity: 0.012,
  });
  // 受光大约 0.8，背光留 0.22，明暗拉开，背光面不会黑成另一片叶子。
  leafMat.customProgramCacheKey = () => 'eucalyptus-glaucous-wrap-v4';
  const wrappedLights = ShaderChunk.lights_physical_pars_fragment.replace(
    'float dotNL = saturate( dot( geometryNormal, directLight.direction ) );',
    'float dotNL = saturate( dot( geometryNormal, directLight.direction ) ) * 0.58 + 0.22;',
  );
  leafMat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <lights_physical_pars_fragment>', wrappedLights);
  };
  leafMat.name = 'eucalyptus-leaf';
  const stemMat = new THREE.MeshStandardMaterial({
    color: 0x6f5e4e,
    roughness: 0.88,
    vertexColors: true,
  });
  stemMat.name = 'eucalyptus-stem';
  const curve = archStem(L, random, 0.055);
  const startT = 0.2, endT = 0.97;
  // 约 4.2 cm 一对，茎在叶子之间露出来
  const pairs = Math.max(4, Math.round((L * (endT - startT) / 4.15) * ls));
  const rad = (t) => {
    const base = 0.155 - 0.07 * t;
    if (t < startT || t > endT) return base;
    const f = ((t - startT) / (endT - startT)) * pairs;
    const phase = (f % 1) - 0.5;
    return base * (1 + 0.18 * Math.exp(-(phase * phase) / 0.004));
  };
  const batch = createBatch(group, leafMat, leafShadow);
  let pairIndex = 0;
  for (let i = 0; i < pairs; i++) {
    const t = startT + ((i + 0.5) / pairs) * (endT - startT);
    const k = i / Math.max(1, pairs - 1);
    const diam = (4.2 - 1.15 * k) * (0.96 + random() * 0.08);
    // 第 0 对沿左右，下一对转 90° 到前后
    placePair(batch, curve, t, diam, i * Math.PI / 2, rad(t), 1.34, random, nu, nv, pairIndex++);
  }
  const branchN = ls >= 0.95 ? 4 : ls >= 0.7 ? 2 : 0;
  const branchTs = branchN === 4 ? [0.26, 0.42, 0.56, 0.7] : branchN === 2 ? [0.34, 0.56] : [];
  // 右前、左前、左后、右后，贴着水平向外张
  const branchYaw = [0.5, Math.PI - 0.5, Math.PI + 0.72, Math.PI * 2 - 0.72];
  const branchLift = [0.16, 0.05, 0.12, -0.02];
  branchTs.forEach((bt, bi) => {
    const origin = curve.getPointAt(bt);
    const yaw = branchYaw[bi] + (random() - 0.5) * 0.1;
    const dir = V3(Math.cos(yaw), branchLift[bi], Math.sin(yaw)).normalize();
    const len = L * ((bi < 2 ? 0.58 : 0.44) + (random() - 0.5) * 0.02);
    const end = origin.clone().addScaledVector(dir, len);
    end.y -= len * 0.2;
    const mid = origin.clone().addScaledVector(dir, len * 0.5);
    mid.y += len * 0.02;
    const side = new THREE.CatmullRomCurve3([
      origin.clone(),
      origin.clone().lerp(mid, 0.5),
      mid,
      mid.clone().lerp(end, 0.55),
      end,
    ], false, 'centripetal');
    const bRad = (t) => 0.07 - 0.03 * t;
    addTube(group, side, bRad, seg(22, ps, 8), 6, stemMat);
    const bPairs = 2;
    const by = bi * 0.4;
    for (let i = 0; i < bPairs; i++) {
      // 侧枝近端留空，叶子长在外半段
      const t = 0.42 + ((i + 0.4) / bPairs) * 0.5;
      const diam = (3.7 - 0.7 * i) * (0.96 + random() * 0.06);
      placePair(batch, side, t, diam, by + i * Math.PI / 2, bRad(t) + 0.02, 1.28, random, nu, nv, pairIndex++);
    }
  });
  addTube(group, curve, rad, seg(Math.round(L * 1.15), 1, 18), 8, stemMat, (t) => {
    const wood = 0.78 + 0.16 * (1 - t);
    const g = t * t * 0.35;
    return [wood * (1.02 - g) + 0.45 * g, wood * (0.84 - g * 0.2) + 0.55 * g, wood * 0.7 * (1 - g) + 0.4 * g];
  });
  const flushed = batch.flush();
  const head = curve.getPointAt(0.74);
  return {
    group,
    head,
    headR: 16,
    stemR: 0.16,
    stemMat,
    accent: [leafMat],
    stats: {
      kind: 'round',
      leaves: flushed.leaves,
      pairs,
      branches: branchN,
      decussate: true,
      frontVerts: flushed.frontVerts,
      verts: flushed.verts,
      thickness: flushed.thickness,
      maxWidth: 4.2,
    },
  };
}

function addTube(group, curve, radius, tubular, radial, mat, color) {
  const geo = taperTube(curve, radius, tubular, radial, color ? { color } : {});
  geo.computeBoundingSphere();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.userData.foliageRole = 'stem';
  mesh.name = 'stem';
  group.add(mesh);
}

function createBatch(group, mat, shadow) {
  const buckets = Array.from({ length: 6 }, () => []);
  let leaves = 0, frontVerts = 0, verts = 0, thickness = Infinity;
  return {
    add(geo, matrix, pairIndex) {
      if (matrix) geo.applyMatrix4(matrix);
      geo.computeVertexNormals();
      frontVerts += geo.userData.frontVerts || 0;
      verts += geo.attributes.position.count;
      thickness = Math.min(thickness, geo.userData.thickness || 0.04);
      buckets[((pairIndex % 6) + 6) % 6].push(geo);
      leaves += 1;
    },
    flush() {
      for (const geos of buckets) {
        if (!geos.length) continue;
        const merged = geos.length === 1 ? geos[0] : mergeGeometries(geos);
        if (geos.length > 1) geos.forEach((g) => g.dispose());
        merged.computeBoundingSphere();
        const mesh = new THREE.Mesh(merged, mat);
        mesh.castShadow = shadow;
        mesh.receiveShadow = true;
        mesh.userData.foliageRole = 'leaf';
        mesh.userData.kind = 'round';
        mesh.name = 'leaf';
        group.add(mesh);
      }
      return { leaves, frontVerts, verts, thickness: Number.isFinite(thickness) ? thickness : 0 };
    },
  };
}

export const EUCALYPTUS = {
  eucalyptus: {
    name: '尤加利',
    tag: '精细建模',
    en: 'Round-leaf eucalyptus · true 3D',
    cat: 'foliage',
    defLen: 42,
    colors: ['#8fa8a0', '#a7b8a2', '#6f8a7a', '#c0b7a2'],
    colorNames: ['灰绿', '粉绿', '深灰绿', '银灰'],
    note: '圆叶尤加利切枝：主茎细长，侧枝向外开张，圆币叶对生、间距疏朗，银灰绿带一点粉霜。柳叶尤加利不做。1 unit = 1 cm。',
  },
};

export function buildEucalyptusPlant(type, length, seed, color, detail) {
  const built = buildEucalyptus(length || EUCALYPTUS.eucalyptus.defLen, rng((seed || 1) >>> 0), color || EUCALYPTUS.eucalyptus.colors[0], detail);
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
