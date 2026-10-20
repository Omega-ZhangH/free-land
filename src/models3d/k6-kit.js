// K6 线条 / 干花共用的网格工具。只服务本组 7 个模型，不改 petal-material / lily-common。
import * as THREE from 'three';
import { paramSurface, matAlong, V3 } from '../geom.js';

export const seg = (n, scale, min = 3) => Math.max(min, Math.round(n * (Number.isFinite(scale) ? scale : 1)));

export function randPerp(tangent, random) {
  const a = V3(random() - 0.5, random() - 0.5, random() - 0.5);
  return a.addScaledVector(tangent, -a.dot(tangent)).normalize();
}

/** 沿折线做变径管。标架平行传输，避免 Frenet 在弯处翻面。groove 是沿周向的浅槽。 */
export function polyTube(points, radiusAt, radial, { groove = 0, ridges = 0, noise = 0, color = null, vScale = 0.18 } = {}) {
  const n = points.length - 1;
  if (n < 1) throw new Error('polyTube needs at least 2 points');
  const tangents = [];
  for (let i = 0; i <= n; i++) {
    const a = points[Math.max(0, i - 1)];
    const b = points[Math.min(n, i + 1)];
    const t = b.clone().sub(a);
    tangents.push(t.lengthSq() < 1e-8 ? V3(0, 1, 0) : t.normalize());
  }
  const helper = Math.abs(tangents[0].y) < 0.92 ? V3(0, 1, 0) : V3(1, 0, 0);
  let normal = V3().crossVectors(tangents[0], helper).normalize();
  const normals = [normal.clone()];
  const binormals = [V3().crossVectors(tangents[0], normal).normalize()];
  for (let i = 1; i <= n; i++) {
    const prev = tangents[i - 1];
    const next = tangents[i];
    const axis = V3().crossVectors(prev, next);
    const len = axis.length();
    if (len > 1e-6) normal.applyAxisAngle(axis.multiplyScalar(1 / len), Math.asin(Math.min(1, len)));
    normal.addScaledVector(next, -normal.dot(next)).normalize();
    normals.push(normal.clone());
    binormals.push(V3().crossVectors(next, normal).normalize());
  }
  const pos = [], nrm = [], uv = [], col = [], idx = [];
  const radials = Math.max(3, radial);
  let lengthAcc = 0;
  const arc = [0];
  for (let i = 1; i <= n; i++) arc.push(lengthAcc += points[i].distanceTo(points[i - 1]));
  const total = Math.max(arc[n], 1e-4);
  const ring = radials + 1;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const P = points[i], N = normals[i], B = binormals[i];
    const base = Math.max(0.012, radiusAt(t, i));
    for (let j = 0; j <= radials; j++) {
      const a = (j / radials) * Math.PI * 2;
      let r = base;
      if (groove) r *= 1 + groove * Math.cos(ridges * a + t * 6);
      if (noise) r *= 1 + noise * (Math.sin(i * 2.7 + j * 1.3) * 0.6 + Math.sin(j * 4.1 + i * 0.7) * 0.4);
      const nx = Math.cos(a), ny = Math.sin(a);
      const vx = N.x * nx + B.x * ny;
      const vy = N.y * nx + B.y * ny;
      const vz = N.z * nx + B.z * ny;
      pos.push(P.x + vx * r, P.y + vy * r, P.z + vz * r);
      nrm.push(vx, vy, vz);
      uv.push(j / radials, (arc[i] / total) * total * vScale);
      const c = color ? color(t, a, r / base) : [1, 1, 1];
      col.push(c[0], c[1], c[2]);
    }
  }
  for (let i = 0; i < n; i++) for (let j = 0; j < radials; j++) {
    const a = i * ring + j, b = a + ring;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  for (const end of [0, 1]) {
    const i = end ? n : 0;
    const P = points[i];
    const T = tangents[i].clone().multiplyScalar(end ? 1 : -1);
    const ci = pos.length / 3;
    const c = color ? color(end, 0, 1) : [1, 1, 1];
    pos.push(P.x, P.y, P.z); nrm.push(T.x, T.y, T.z); uv.push(0.5, end); col.push(c[0], c[1], c[2]);
    const start = pos.length / 3;
    const ringAt = i * ring;
    for (let j = 0; j <= radials; j++) {
      const k = ringAt + j;
      pos.push(pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2]);
      nrm.push(T.x, T.y, T.z);
      uv.push(0.5, end);
      col.push(col[k * 3], col[k * 3 + 1], col[k * 3 + 2]);
    }
    for (let j = 0; j < radials; j++) end ? idx.push(ci, start + j, start + j + 1) : idx.push(ci, start + j + 1, start + j);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return g;
}

export function sampleCurve(curve, n) {
  const pts = [];
  const steps = Math.max(2, n);
  for (let i = 0; i <= steps; i++) pts.push(curve.getPointAt(i / steps));
  return pts;
}

/** 细软的羽丝：略弯曲的窄条，有厚度。顶点色只做明暗，换色仍走材质色。 */
export function fluffRibbon(len, wid, nv, thick = 0.016) {
  return paramSurface((u, v, o) => {
    const s = (u - 0.5) * 2;
    const taper = Math.pow(1 - v, 0.55);
    const x = s * wid * 0.5 * (0.35 + 0.65 * taper);
    const y = v * len;
    const z = len * 0.22 * v * v;
    o.set(x, y, z);
  }, 1, Math.max(2, nv), {
    thickness: thick,
    color: (u, v, back) => {
      const edge = Math.abs(u - 0.5) * 2;
      const k = (back ? 0.9 : 1) * (0.96 - 0.1 * v) * (1 - 0.08 * edge);
      return [k, k, k];
    },
  });
}

export function instanced(geo, mat, matrices) {
  if (!matrices.length) return null;
  if (mat.vertexColors && !geo.attributes.color) {
    geo.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(geo.attributes.position.count * 3).fill(1), 3));
  }
  const mesh = new THREE.InstancedMesh(geo, mat, matrices.length);
  matrices.forEach((m, i) => mesh.setMatrixAt(i, m));
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.computeBoundingSphere();
  return mesh;
}

export function toneMat(color, { roughness = 0.72, sheen = 0, sheenRoughness = 0.65, emissiveIntensity = 0.02 } = {}) {
  const c = new THREE.Color(color);
  return new THREE.MeshPhysicalMaterial({
    color: c,
    vertexColors: true,
    roughness,
    metalness: 0,
    sheen,
    sheenRoughness,
    sheenColor: c.clone().lerp(new THREE.Color('#fff8ee'), 0.55),
    emissive: c.clone(),
    emissiveIntensity,
  });
}

/**
 * 羽状花序。fresh：枝贴近穗轴、丝短而密。scattered：枝向外再下垂，丝更长更疏。
 * 返回花序中部的一点，当作花头。
 */
export function buildPlume(B, origin, dir, random, material, ps, ls, opt) {
  const len = opt.len;
  const side = randPerp(dir, random);
  const pts = [origin.clone()];
  let p = origin.clone();
  let d = dir.clone().normalize();
  const steps = 7;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    d = d.clone()
      .lerp(V3(side.x, opt.scattered ? 0.25 : 0.92, side.z).normalize(), opt.lean * t)
      .add(V3(0, -opt.droop * 0.15 * t, 0))
      .normalize();
    p = p.clone().addScaledVector(d, len / steps);
    pts.push(p);
  }
  const nB = Math.max(opt.scattered ? 8 : 10, Math.round(opt.branches * ls));
  B.add(polyTube(pts, (t) => opt.rachR * (1 - 0.78 * t), seg(5, ps, 4), {
    color: () => [0.92, 0.9, 0.84],
  }), material);
  const hairs = [];
  const hairLen = opt.hairLen;
  const ribbon = fluffRibbon(hairLen, opt.hairWid, seg(opt.scattered ? 4 : 3, ps, 2), 0.015);
  const per = Math.max(3, Math.round(opt.hairs * ls));
  for (let i = 0; i < nB; i++) {
    const t = opt.scattered ? 0.04 + (i / Math.max(1, nB - 1)) * 0.94 : 0.08 + (i / nB) * 0.9;
    const profile = opt.scattered
      ? 0.45 + 0.55 * Math.sin(Math.PI * Math.min(1, t * 1.05))
      : Math.pow(Math.sin(Math.PI * Math.min(1, (t - 0.02) / 0.96)), 0.75);
    const f = Math.min(steps - 0.001, t * steps);
    const i0 = Math.floor(f);
    const bp = pts[i0].clone().lerp(pts[i0 + 1], f - i0);
    const bt = pts[i0 + 1].clone().sub(pts[i0]).normalize();
    const yaw = opt.phase + i * 2.399963;
    const out = V3(Math.cos(yaw), 0, Math.sin(yaw));
    out.addScaledVector(bt, -out.dot(bt));
    if (out.lengthSq() < 1e-6) out.copy(side);
    out.normalize();
    const elev = opt.spread * (0.72 + 0.28 * profile);
    let bdir = bt.clone().multiplyScalar(Math.cos(elev)).addScaledVector(out, Math.sin(elev));
    bdir.y -= opt.droop * (0.35 + 0.65 * profile);
    if (bdir.lengthSq() < 1e-6) bdir = out;
    bdir.normalize();
    const bl = Math.max(0.8, opt.branchLen * (0.35 + 0.65 * profile) * (0.82 + random() * 0.36));
    const bpts = [bp.clone()];
    let q = bp.clone();
    let bd = bdir.clone();
    for (let k = 1; k <= 4; k++) {
      const s = k / 4;
      bd = bd.clone().add(V3((random() - 0.5) * 0.15, -opt.droop * 0.55 * s, (random() - 0.5) * 0.15)).normalize();
      q = q.clone().addScaledVector(bd, bl / 4);
      bpts.push(q);
    }
    B.add(polyTube(bpts, (s) => (opt.scattered ? 0.035 : 0.042) * (1 - 0.72 * s), 3, {
      color: () => [0.9, 0.88, 0.82],
    }), material);
    const nH = Math.max(2, Math.round(per * (0.45 + 0.7 * profile)));
    for (let h = 0; h < nH; h++) {
      const ht = 0.12 + (h / nH) * 0.84;
      const f = ht * 4;
      const ia = Math.min(3, Math.floor(f));
      const hp = bpts[ia].clone().lerp(bpts[ia + 1], f - ia);
      const htng = bpts[ia + 1].clone().sub(bpts[ia]).normalize();
      const spin = h * 2.513 + yaw;
      const along = opt.along ?? (opt.scattered ? 0.15 : 0.55);
      const hd = V3(Math.cos(spin), opt.scattered ? -0.08 : 0.25, Math.sin(spin));
      hd.addScaledVector(htng, along).normalize();
      const sc = (opt.scattered ? 0.75 : 0.9) + random() * 0.28;
      const w = (opt.scattered ? 0.75 : 1) + random() * 0.25;
      hairs.push(matAlong(hp, hd, random() * 6.28, V3(w, sc, w)));
    }
  }
  const mesh = instanced(ribbon, material, hairs);
  if (mesh) B.addObject(mesh);
  const mid = pts[Math.min(steps, 4)].clone();
  return { head: mid, branches: nB, hairs: hairs.length };
}

export function strapLeaf({ len, wid, nu, nv, twist = 0.2, curl = 0.16, fold = 0.22, thick = 0.022, tipDark = 0.15 }) {
  return paramSurface((u, v, o) => {
    const s = (u - 0.5) * 2;
    const width = Math.min(1, v * 7) * Math.pow(Math.max(0.001, 1 - v), 0.48);
    const x = s * wid * 0.5 * width;
    const y = v * len;
    const z = fold * Math.abs(x) - curl * len * v * v;
    const a = twist * v * v;
    o.set(x, y * Math.cos(a) - z * Math.sin(a), y * Math.sin(a) + z * Math.cos(a));
  }, nu, nv, {
    thickness: thick,
    color: (u, v, back) => {
      const edge = Math.abs(u - 0.5) * 2;
      const mid = Math.exp(-Math.pow((u - 0.5) * 14, 2));
      const k = (back ? 0.74 : 0.9) * (1 - tipDark * v) * (1 - 0.12 * edge) + (back ? 0 : 0.08 * mid);
      return [k, k, k * 0.92];
    },
  });
}

export function lanceLeaf({ len, wid, nu, nv, fold = 0.3, curl = 0.12, thick = 0.02 }) {
  return paramSurface((u, v, o) => {
    const s = (u - 0.5) * 2;
    const width = Math.pow(Math.sin(Math.PI * Math.pow(Math.min(0.999, v), 0.52)), 0.85);
    const x = s * wid * 0.5 * width;
    const y = v * len - curl * len * 0.08 * v * v;
    const z = fold * Math.abs(x) - curl * len * v * v;
    o.set(x, y, z);
  }, nu, nv, {
    thickness: thick,
    color: (u, v, back) => {
      const mid = Math.exp(-Math.pow((u - 0.5) * 11, 2));
      const k = (back ? 0.7 : 0.88) * (1 - 0.18 * Math.pow(v, 1.4)) + (back ? 0 : 0.1 * mid);
      return [k * 0.92, k, k * 0.72];
    },
  });
}

export function finishPlant(built, type, detail) {
  const g = built.B.build();
  g.userData = {
    head: built.head,
    headR: built.headR,
    stemR: built.stemR,
    stemMat: built.stemMat,
    accent: built.accent,
    type,
    stats: built.stats || {},
    detailTier: detail?.tier || 'high',
  };
  if (detail?.castShadowSmall === false && built.smallMats?.length) {
    const small = new Set(built.smallMats);
    g.traverse((o) => {
      if (o.isMesh && small.has(o.material)) o.castShadow = false;
    });
  }
  return g;
}
