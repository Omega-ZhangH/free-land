// 兔尾草（Lagurus ovatus）：几枝细茎，顶端各一枚毛绒卵形穗。1 unit = 1 cm。
import * as THREE from 'three';
import { Builder, matAlong, V3, rng } from '../geom.js';
import { seg, polyTube, toneMat, finishPlant } from './k6-kit.js';

const COLORS = ['#f2ead8', '#e8c9a8', '#d9b8c9', '#f5f2ec'];

function eggGeo(rx, ry, rz, segR, segY) {
  const pts = [];
  for (let i = 0; i <= segY; i++) {
    const v = i / segY;
    const s = Math.sin(Math.PI * v);
    const r = rx * Math.pow(Math.max(0.001, s), 0.7);
    pts.push(new THREE.Vector2(Math.max(0.02, r), (v - 0.46) * ry * 2));
  }
  const g = new THREE.LatheGeometry(pts, segR);
  g.scale(1, 1, rz / rx);
  return g;
}

function hairGeo(len, ps) {
  const radial = seg(4, ps, 3);
  const g = new THREE.CylinderGeometry(0.012, 0.035, len, radial, 1, true);
  g.translate(0, len * 0.5, 0);
  const n = g.attributes.position.count;
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const y = g.attributes.position.getY(i) / len;
    const k = 0.78 + 0.22 * (1 - y);
    col[i * 3] = k; col[i * 3 + 1] = k; col[i * 3 + 2] = k;
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}

export function buildBunnyTail(length, random, color, detail) {
  const ps = detail?.petalScale ?? 1;
  const ls = detail?.leafScale ?? 1;
  const L = Math.max(12, length || 28);
  const B = new Builder();
  const stemMat = toneMat(0xc6b48a, { roughness: 0.8, sheen: 0.05, emissiveIntensity: 0.015 });
  const accent = toneMat(color, { roughness: 0.96, sheen: 0.85, sheenRoughness: 0.55, emissiveIntensity: 0.045 });
  const n = Math.max(3, Math.round((ls < 0.7 ? 3 : 5) * (ls < 0.9 ? 0.8 : 1)));
  const heads = Math.max(3, n);
  const egg = eggGeo(0.72, 1.15, 0.68, seg(14, ps, 8), seg(12, ps, 6));
  const hair = hairGeo(0.42, ps);
  const hairCount = Math.max(28, Math.round(72 * ls));
  const acc = V3();
  for (let i = 0; i < heads; i++) {
    const a = (i / heads) * Math.PI * 2 + random() * 0.2;
    const Li = L * (1 - i * 0.07) - 1.3;
    const spread = i === 0 ? 0.3 : 1.6 + random() * 1.8;
    const end = V3(Math.cos(a) * spread, Li, Math.sin(a) * spread * 0.85);
    const mid = V3(end.x * 0.35, Li * 0.55, end.z * 0.35);
    const curvePts = [V3(0, -0.3, 0), V3(0, 0.4, 0), mid, end];
    B.add(polyTube(curvePts, (t) => 0.07 - 0.025 * t, 4, { color: () => [0.95, 0.93, 0.86] }), stemMat);
    const d = end.clone().sub(mid).normalize();
    const center = end.clone().addScaledVector(d, 1.15);
    const M = matAlong(center, d, random() * 3, V3(1, 1, 1));
    B.add(egg, accent, M);
    const rx = 0.72, ry = 1.15, rz = 0.68;
    for (let k = 0; k < hairCount; k++) {
      const u = random() * 2 - 1;
      const ang = random() * Math.PI * 2;
      const rr = Math.sqrt(Math.max(0, 1 - u * u));
      const lx = rr * Math.cos(ang);
      const ly = u;
      const lz = rr * Math.sin(ang);
      const local = V3(lx * rx, ly * ry, lz * rz);
      const outward = V3(lx / rx, ly / ry, lz / rz).normalize();
      const worldPos = local.clone().applyMatrix4(M);
      const worldDir = outward.clone().transformDirection(M);
      const sc = 0.65 + random() * 0.7;
      B.add(hair, accent, matAlong(worldPos, worldDir, random() * 6, V3(sc, 0.75 + random() * 0.7, sc)));
    }
    acc.add(center);
  }
  return {
    B, head: acc.multiplyScalar(1 / heads), headR: 2.4, stemR: 0.12, stemMat,
    accent: [accent], smallMats: [],
    stats: { heads, hairs: heads * hairCount },
  };
}

export const BUNNYTAIL = {
  bunnytail: {
    name: '兔尾草', tag: '精细建模', en: 'Bunny tail', cat: 'dried', defLen: 28,
    colors: COLORS, colorNames: ['米白', '浅驼', '粉', '白'],
    note: '短细茎，顶端一枚毛绒卵形穗，常三五枝一束。穗长约 2.3 cm，茎长约 28 cm。',
  },
};

export function buildBunnyTailPlant(type, length, seed, color, detail) {
  const built = buildBunnyTail(length || BUNNYTAIL.bunnytail.defLen, rng((seed || 1) >>> 0), color || COLORS[0], detail);
  return finishPlant(built, type, detail);
}
