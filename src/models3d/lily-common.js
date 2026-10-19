// 真 3D 百合公共建模：直立茎、总状花序、窄叶与完整花器官。
import * as THREE from 'three';
import { Builder, paramSurface, taperTube, matAlong, matYawPitch, V3, smooth, rng } from '../geom.js';
import { applyOrganMaps, addBacklight, addPaleMix, paleColor } from './petal-material.js';

const mats = new Map();
const cached = (k, f) => mats.get(k) || (mats.set(k, f()), mats.get(k));
const geoCache = new Map();
const cachedGeo = (k, f) => geoCache.get(k) || (geoCache.set(k, f()), geoCache.get(k));
export const lilyGeoCacheSize = () => geoCache.size;
export const OPEN_FLOWERS = 3;
const std = (hex, rough) =>
  cached(`std-${hex}-${rough}`, () => new THREE.MeshStandardMaterial({ color: hex, roughness: rough, vertexColors: true }));

function tepalMat(color, m) {
  const c = new THREE.Color(color);
  const x = new THREE.MeshPhysicalMaterial({
    color: c,
    vertexColors: true,
    roughness: m.roughness,
    sheen: m.sheen,
    sheenRoughness: m.sheenRoughness,
    sheenColor: c.clone().lerp(new THREE.Color(0xffffff), m.sheenLerp),
    emissive: c.clone(),
    emissiveIntensity: m.emissiveIntensity,
  });
  if (m.specularIntensity !== undefined) x.specularIntensity = m.specularIntensity;
  applyOrganMaps(x, 'petal', 0.3);
  addBacklight(x, 0.35);
  addPaleMix(x);
  return x;
}
const sub = (B, M) => ({ add: (g, mat, m) => B.add(g, mat, m ? M.clone().multiply(m) : M) });

// 局部 +Y 是花轴；花被片由花心向外展开，边缘平顺无褶皱。
function tepal({ phi, len, hw, segScale, inner = false, lemon = false, pattern = '', alpha0 = 0.52, alphaMid = 1.08, alphaTip = 1.42 }) {
  const nu = Math.max(4, Math.round(8 * segScale));
  const nv = Math.max(4, Math.round(16 * segScale));
  return paramSurface(
    (u, v, o) => {
      const s = 2 * u - 1;
      const e = Math.abs(s);
      const w = hw * Math.pow(Math.sin(Math.PI * Math.pow(v, 0.65)), 0.8);
      const a = v < 0.5 ? alpha0 + (alphaMid - alpha0) * smooth(0, 0.5, v) : alphaMid + (alphaTip - alphaMid) * smooth(0.5, 1, v);
      const rr = Math.sin(a) * len * v;
      const yy = Math.cos(a) * len * v;
      const cup = 0.025 * e * e;
      const cp = Math.cos(phi);
      const sp = Math.sin(phi);
      o.set((rr + cup) * cp - s * w * sp, yy, (rr + cup) * sp + s * w * cp);
    },
    nu,
    nv,
    {
      thickness: 0.05,
      color: (u, v, back) => {
        const throat = 1 - smooth(0.02, 0.42, v);
        const edge = Math.abs(2 * u - 1);
        let c = lemon ? [1 - 0.06 * v, 0.82 - 0.16 * throat, 0.18 - 0.04 * throat] : [0.98, 0.98, 0.97];
        if (pattern === 'pinkOT') c = [1 - 0.14 * (1 - edge), 0.58 + 0.22 * edge, 0.72 + 0.18 * edge];
        const pale = pattern === 'pinkOT' ? Math.max(0.5 * edge, 0.35 * throat) : 0;
        return paleColor(
          c.map(q => q * (back ? 0.92 : 1)),
          pale,
        );
      },
    },
  );
}
function leafGeo(len, wid) {
  return cachedGeo(`leaf-${len}-${wid}`, () =>
    paramSurface(
      (u, v, o) => {
        const s = 2 * u - 1;
        const w = Math.pow(Math.sin(Math.PI * Math.pow(v, 0.58)), 0.82);
        o.set(s * wid * 0.5 * w, len * v, 0.18 * wid * s - 0.22 * len * v * v);
      },
      4,
      10,
      { thickness: 0.04, color: (u, v, back) => (back ? [0.95, 1, 0.85] : [0.8, 0.95, 0.7]) },
    ),
  );
}
function singleFlower(H, pm, { fm, am, gm }, v, ps) {
  for (let i = 0; i < 6; i++)
    H.add(
      cachedGeo(`open-${v.lemon}-${v.pattern || ''}-${ps}-${i}`, () =>
        tepal({
          phi: (i * Math.PI) / 3,
          len: i % 2 ? 12.5 : 12,
          hw: i % 2 ? 3.1 : 2.6,
          inner: i % 2,
          lemon: v.lemon,
          pattern: v.pattern,
          segScale: ps,
        }),
      ),
      pm,
    );
  H.add(new THREE.CylinderGeometry(0.3, 0.24, 0.7, 8), gm, new THREE.Matrix4().makeTranslation(0, 0.18, 0));
  const fl = 3.4 * (v.filamentLen || 1);
  const an = new THREE.CapsuleGeometry(v.antherRadius || 0.2, v.antherLength || 1.3, 3, 6);
  for (let i = 0; i < 6; i++) {
    const ph = (i * Math.PI) / 3 + Math.PI / 6;
    const d = V3(Math.sin(ph) * 0.8, 0.45, Math.cos(ph) * 0.8).normalize();
    const c = new THREE.CatmullRomCurve3([V3(0, 0.3, 0), d.clone().multiplyScalar(fl * 0.58), d.clone().multiplyScalar(fl)]);
    H.add(
      taperTube(c, t => 0.07 - 0.025 * t, 6, 5),
      fm,
    );
    H.add(an, am, matAlong(c.getPointAt(1), d));
  }
  const pc = new THREE.CatmullRomCurve3([V3(0, 0.3, 0), V3(0.1, 2.2, 0), V3(0.25, 3.8, 0)]);
  H.add(
    taperTube(pc, t => 0.09 - 0.02 * t, 8, 5),
    fm,
  );
  const tip = pc.getPointAt(1);
  for (let k = 0; k < 3; k++)
    H.add(
      new THREE.SphereGeometry(0.18, 6, 4),
      gm,
      new THREE.Matrix4().makeTranslation(tip.x + Math.cos(k * 2.094) * 0.14, tip.y, tip.z + Math.sin(k * 2.094) * 0.14),
    );
}
function doubleFlower(H, pm, gm, v, ps) {
  const ws = [
    { len: 12, hw: 3.1, a: 1.4, r: 0 },
    { len: 10, hw: 2.8, a: 0.95, r: Math.PI / 6 },
    { len: 7.5, hw: 2.2, a: 0.52, r: Math.PI / 3 },
  ];
  ws.forEach((w, q) => {
    for (let i = 0; i < 6; i++)
      H.add(
        cachedGeo(`dbl-${q}-${ps}-${i}`, () =>
          tepal({
            phi: w.r + (i * Math.PI) / 3,
            len: w.len,
            hw: w.hw,
            segScale: q === 2 ? Math.max(0.5, ps * 0.7) : ps,
            alpha0: 0.35,
            alphaMid: w.a,
            alphaTip: w.a + 0.25,
          }),
        ),
        pm,
      );
  });
  H.add(new THREE.SphereGeometry(0.34, 8, 5), gm, new THREE.Matrix4().makeTranslation(0, 0.35, 0));
}
function budGeo(len) {
  return cachedGeo(`bud-${len}`, () =>
    paramSurface(
      (u, v, o) => {
        const th = 2 * Math.PI * u;
        const rr = 1.4 * Math.pow(Math.sin(Math.PI * Math.pow(v, 0.72)), 0.55) * (1 - 0.05 * Math.cos(6 * th));
        o.set(rr * Math.cos(th), len * v, rr * Math.sin(th));
      },
      12,
      16,
      {
        thickness: 0.03,
        color: (u, v, back) => {
          const q = 0.62 + 0.38 * v;
          return [q, 0.8 + 0.2 * v, 0.5 + 0.42 * v];
        },
      },
    ),
  );
}
function pedicel(p, out, axis, len) {
  const up = V3(0, 1, 0);
  return new THREE.CatmullRomCurve3([
    p,
    p
      .clone()
      .addScaledVector(up, len * 0.4)
      .addScaledVector(out, len * 0.25),
    p.clone().addScaledVector(axis, len),
  ]);
}

export function buildLily(L, r, color, v, detail) {
  const ps = Math.max(0.5, detail?.petalScale ?? 1);
  const ls = detail?.leafScale ?? 1;
  const B = new Builder();
  const pm = tepalMat(color, v.tepal);
  const sm = std(0x5f8f38, 0.55);
  const gm = std(0x86a04a, 0.6);
  const lm = cached('leaf-tex', () =>
    applyOrganMaps(new THREE.MeshStandardMaterial({ color: 0x55913c, roughness: 0.42, vertexColors: true }), 'leaf', 0.6),
  );
  const bm = cached(`bud-${v.colors.bm}`, () =>
    applyOrganMaps(new THREE.MeshStandardMaterial({ color: v.colors.bm, roughness: 0.5, vertexColors: true }), 'petal', 0.3),
  );
  const fm = std(v.colors.fm, 0.5);
  const am = std(v.colors.am, v.colors.amRough);
  const sway = (r() - 0.5) * 0.35;
  const pts = [];
  for (let i = 0; i <= 8; i++) {
    const t = i / 8;
    pts.push(V3(sway * t * t, -0.4 + t * (L + 0.4), 0.08 * Math.sin(t * 3)));
  }
  const stem = new THREE.CatmullRomCurve3(pts);
  B.add(
    taperTube(stem, t => 0.58 - 0.23 * t, 32, 7),
    sm,
  );
  const [leafLen, leafWid, nl] = v.leaf;
  const leaf = leafGeo(leafLen, leafWid);
  const count = Math.min(Math.floor((L * 0.78) / 3.8), Math.round(nl * ls));
  for (let i = 0; i < count; i++) {
    const y = L * 0.08 + i * 3.8;
    const t = y / L;
    const p = stem.getPointAt(t);
    const scale = 0.72 + 0.28 * (1 - t);
    B.add(leaf, lm, matYawPitch(p, i * 2.399, 0.62 - 0.08 * t, 0, scale));
  }
  const heads = [];
  const open = [
    { t: 0.74, yaw: 0 },
    { t: 0.82, yaw: 2.399 },
    { t: 0.9, yaw: 4.6 },
  ];
  for (const f of open) {
    const p = stem.getPointAt(f.t);
    const out = V3(Math.cos(f.yaw), 0, Math.sin(f.yaw));
    const e = 0.62 + (f.t - 0.74) * 2;
    const axis = out
      .clone()
      .multiplyScalar(Math.cos(e))
      .add(V3(0, Math.sin(e), 0))
      .normalize();
    const pc = pedicel(p, out, axis, 4.2);
    B.add(
      taperTube(pc, t => 0.18 - 0.05 * t, 10, 5),
      sm,
    );
    B.add(leafGeo(4, 0.8), lm, matYawPitch(p, f.yaw + 0.4, 0.7, 0, 0.7));
    const end = pc.getPointAt(1);
    const H = sub(B, matAlong(end, axis));
    if (v.double) doubleFlower(H, pm, gm, v, ps);
    else singleFlower(H, pm, { fm, am, gm }, v, ps);
    heads.push(end.clone().addScaledVector(axis, 1));
  }
  const top = stem.getPointAt(1);
  for (const [yaw, plen, blen] of v.buds) {
    const out = V3(Math.cos(yaw), 0, Math.sin(yaw));
    const axis = V3(0, 1, 0).multiplyScalar(Math.cos(0.18)).addScaledVector(out, Math.sin(0.18)).normalize();
    const p = top.clone().addScaledVector(out, 0.2);
    const pc = new THREE.CatmullRomCurve3([p, p.clone().add(V3(0, plen * 0.6, 0)), p.clone().addScaledVector(axis, plen)]);
    B.add(
      taperTube(pc, t => 0.16 - 0.05 * t, 8, 5),
      sm,
    );
    B.add(budGeo(blen), bm, matAlong(pc.getPointAt(1), axis));
  }
  const highest = heads.reduce((a, b) => (b.y > a.y ? b : a));
  return {
    B,
    head: highest.clone(),
    headR: 7,
    headPoints: heads.map(p => ({ p, r: 7 })),
    stemR: 0.6,
    stemMat: sm,
    accent: [pm],
    stats: { open: 3, buds: v.buds.length },
    smallMats: [lm, bm],
  };
}
export function buildLilyPlant(defs, variantOf, type, length, seed, color, detail) {
  const def = defs[type];
  const res = buildLily(length || def.defLen, rng((seed || 1) >>> 0), color || def.colors[0], variantOf(type), detail);
  const g = res.B.build();
  g.userData = {
    head: res.head,
    headR: res.headR,
    headPoints: res.headPoints,
    stemR: res.stemR,
    stemMat: res.stemMat,
    accent: res.accent,
    type,
    stats: res.stats,
    detailTier: detail?.tier || 'high',
  };
  if (detail?.castShadowSmall === false)
    g.traverse(o => {
      if (o.isMesh && res.smallMats.includes(o.material)) o.castShadow = false;
    });
  return g;
}
