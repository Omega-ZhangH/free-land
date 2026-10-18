// 真 3D 黄百合「白百合（西伯利亚）」（建模参照 OT 百合 'Siberia'）：一枝多头（3 朵开放花 + 2 个花苞），花朝侧面，
// 花被片有厚度、宽而外翻，花喉略深、向外渐浅，无斑点；雄蕊花药深褐、醒目；散生深绿披针形叶。
// 自成一体（不依赖 PR #7 的 models3d/common.js / lily3d.js），只用 geom.js 的公共工具。
// 单位厘米，入口在原点、+Y 朝上；换色只改开放花的花被片材质（accent）。
import * as THREE from 'three';
import { Builder, paramSurface, taperTube, matAlong, matYawPitch, V3, smooth, rng } from '../geom.js';

const mats = new Map();
const cached = (k, f) => mats.get(k) || (mats.set(k, f()), mats.get(k));
const std = (hex, rough) => cached('m' + hex + rough, () => new THREE.MeshStandardMaterial({ color: hex, roughness: rough, vertexColors: true }));
function tepalMat(color) {
  const c = new THREE.Color(color);
  return new THREE.MeshPhysicalMaterial({
    color: c, vertexColors: true, roughness: 0.45, sheen: 0.35, sheenRoughness: 0.5,
    sheenColor: c.clone().lerp(new THREE.Color(0xffffff), 0.4), emissive: c.clone(), emissiveIntensity: 0.045,
  });
}
const sub = (B, M) => ({ add: (g, mat, m) => B.add(g, mat, m ? M.clone().multiply(m) : M) });

/** 花被片：中线按 alpha(v) 积分；宽度方向切向展开（花苞时绕轴卷合），内凹 + 中脉沟 + 内轮波状边。厚 0.05 cm。 */
function tepal({ phi, len, hw, alpha, recurve, wrap, cup, inner, throat, ruffle = 0 }) {
  const S = 40, rho = new Float32Array(S + 1), ys = new Float32Array(S + 1), al = new Float32Array(S + 1);
  rho[0] = 0.55; ys[0] = 0.2;
  const A = v => alpha(v) + recurve * smooth(0.5, 1, v) * (0.6 + 0.4 * v);
  al[0] = A(0);
  for (let i = 1; i <= S; i++) {
    const a = A((i - 0.5) / S), ds = len / S;
    rho[i] = rho[i - 1] + Math.sin(a) * ds; ys[i] = ys[i - 1] + Math.cos(a) * ds; al[i] = A(i / S);
  }
  const at = (arr, v) => { const f = v * S, i = Math.min(S - 1, Math.floor(f)), t = f - i; return arr[i] * (1 - t) + arr[i + 1] * t; };
  const cp = Math.cos(phi), sp = Math.sin(phi);
  return paramSurface((u, v, o) => {
    const s = 2 * u - 1, e = Math.abs(s);
    const w = hw * Math.pow(Math.sin(Math.PI * Math.min(1, 0.18 + 0.82 * Math.pow(v, 0.55))), 0.75) * (1 - 0.06 * v);
    const r = at(rho, v), y = at(ys, v), a = at(al, v);
    const nr = -Math.cos(a), ny = Math.sin(a);
    let off = cup * w * e * e;
    off -= (inner ? 0.14 : 0.08) * Math.exp(-(s * s) / 0.02) * Math.sin(Math.PI * v);
    if (inner) off += 0.1 * Math.pow(e, 4) * Math.sin(v * 20) * smooth(0.35, 0.85, v);
    if (ruffle && e > 0.6) off += ruffle * Math.sin((v * 6.2 + phi * 0.37) * Math.PI) * smooth(0.6, 0.9, e);
    const rr = r + nr * off, yy = y + ny * off;
    if (wrap) {
      const th = phi + s * w / Math.max(rr + 0.25, 0.3) * 0.95;
      o.set(rr * Math.cos(th), yy, rr * Math.sin(th));
    } else {
      const lat = s * w;
      o.set(rr * cp - sp * lat, yy, rr * sp + cp * lat);
    }
  }, 8, 14, { thickness: 0.05, color: (u, v, back) => {
    // 花喉略浅、带一点乳绿；中段最深金；尖端略淡
    const throatG = 1 - smooth(0.02, 0.4, v);
    const tipG = smooth(0.7, 1, v);
    const mid = 1.0;
    const lift = 1 + 0.1 * throatG - 0.06 * tipG;
    const c = [
      (mid - throat[0] * throatG * 0.35) * lift,
      (mid - throat[1] * throatG * 0.15) * lift,
      (mid - throat[2] * throatG) * lift,
    ];
    return back ? c.map(x => x * 0.9) : c;
  } });
}

function leafGeo(len, wid) {
  return paramSurface((u, v, o) => {
    const s = 2 * u - 1;
    const W = Math.pow(Math.sin(Math.PI * Math.pow(v, 0.5)), 0.9);
    o.set(s * wid * 0.5 * W, v * len * (1 - 0.05 * v), 0.22 * wid * 0.5 * Math.abs(s) - 0.2 * len * v * v);
  }, 4, 10, { thickness: 0.04, color: (u, v, back) => back ? [0.8, 0.86, 0.74] : [0.88 + 0.12 * v, 0.95, 0.88] });
}

/** 一朵开放的花：花头坐标花轴 +Y。 */
function doubleFlower(H, pm, gm, seed = 0) {
  const whorls = [
    { len: 10.5, hw: 3.6, alpha: v => 0.7 + 0.9 * v, recurve: 1.35, rot: 0, cup: 0.08 },
    { len: 8.5, hw: 3.2, alpha: v => 0.35 + 0.35 * v, recurve: 0.35, rot: Math.PI / 6, cup: 0.05 },
    { len: 6, hw: 2.6, alpha: v => 0.35 + 0.25 * v, recurve: 0.05, rot: Math.PI / 3, cup: 0.16 },
  ];
  whorls.forEach((w, q) => { for (let i = 0; i < 6; i++) H.add(tepal({ phi: w.rot + i * Math.PI / 3 + seed * 0.03 * (q + 1), len: w.len, hw: w.hw, alpha: w.alpha, recurve: w.recurve, wrap: 0, cup: w.cup, inner: q === 2, throat: [0.02, 0.04, 0.12], ruffle: 0.35 }), pm); });
  H.add(new THREE.CylinderGeometry(0.3, 0.24, 0.8, 10), gm, new THREE.Matrix4().makeTranslation(0, 0.12, 0));
  H.add(new THREE.SphereGeometry(0.34, 10, 6), gm, new THREE.Matrix4().makeTranslation(0, 0.5, 0));
}

function openFlower(H, pm, { fm, am, gm, double = false, seed = 0 }) {
  if (double) { doubleFlower(H, pm, gm, seed); return; }
  // 参照 OT Siberia：浅碗状大开（星状），非窄喇叭；内轮更宽，尖端后卷
  const len = 11.0;
  for (let i = 0; i < 6; i++) {
    const inner = i % 2 === 1;
    H.add(tepal({
      phi: i * Math.PI / 3, len: len * (inner ? 1 : 0.95), hw: inner ? 3.8 : 3.15,
      // 早外展、中段近水平、尖端 recurve → 浅碗 OT，不是细长喇叭
      alpha: v => 0.78 + 0.72 * Math.pow(v, 0.6), recurve: inner ? 1.1 : 1.3, wrap: 0, cup: 0.08, inner,
      throat: [0.02, 0.04, 0.14], ruffle: 0.12,
    }), pm);
  }
  H.add(new THREE.CylinderGeometry(0.38, 0.3, 1.1, 10), gm, new THREE.Matrix4().makeTranslation(0, 0.15, 0));
  const anther = new THREE.CapsuleGeometry(0.22, 1.45, 3, 6);
  for (let i = 0; i < 6; i++) {
    const phi = i * Math.PI / 3 + Math.PI / 6;
    const pts = [];
    let rr = 0.35, yy = 0.35;
    for (let j = 0; j <= 6; j++) {
      const a = 0.55 + 0.7 * (j / 6); // 花丝随扁平花形外展
      pts.push(V3(rr * Math.cos(phi), yy, rr * Math.sin(phi)));
      rr += Math.sin(a) * len * 0.72 / 6; yy += Math.cos(a) * len * 0.55 / 6;
    }
    const fc = new THREE.CatmullRomCurve3(pts);
    H.add(taperTube(fc, t => 0.075 - 0.03 * t, 10, 5), fm);
    H.add(anther, am, matAlong(fc.getPointAt(1), V3(-Math.sin(phi), 0, Math.cos(phi))));
  }
  const pc = new THREE.CatmullRomCurve3([V3(0, 0.4, 0), V3(0.15, len * 0.28, 0.08), V3(0.55, len * 0.42, 0.2)]);
  H.add(taperTube(pc, t => 0.1 - 0.02 * t, 12, 6), fm);
  const tip = pc.getPointAt(1);
  for (let k = 0; k < 3; k++) {
    const a = k * 2.094;
    H.add(new THREE.SphereGeometry(0.2, 8, 6), gm, new THREE.Matrix4().makeTranslation(tip.x + Math.cos(a) * 0.16, tip.y + 0.05, tip.z + Math.sin(a) * 0.16));
  }
}

/** 花苞：6 枚花被片绕轴合成棒状，青黄色（不随换色）。 */
function bud(H, bm, len) {
  for (let i = 0; i < 6; i++) {
    H.add(tepal({
      phi: i * Math.PI / 3, len, hw: i % 2 ? 1.05 : 0.9, alpha: v => 0.1 + 0.14 * Math.sin(Math.PI * v) - 0.3 * v * v,
      recurve: 0, wrap: 1, cup: 0.08, inner: false, throat: [0.05, 0, 0.1], ruffle: 0.04,
    }), bm);
  }
}

/** 花梗：从茎上 p 出发，先斜向上，再转到 dir；返回曲线。 */
function pedicel(p, out, dir, len) {
  const a = p.clone().addScaledVector(V3(0, 1, 0), len * 0.35).addScaledVector(out, len * 0.25);
  const b = a.clone().addScaledVector(V3(0, 1, 0).lerp(dir, 0.5).normalize(), len * 0.35);
  const c = b.clone().addScaledVector(dir, len * 0.3);
  return new THREE.CatmullRomCurve3([p, a, b, c]);
}

export const SIBERIA_LEN = 125;
export function buildSiberia(L, r, color, double = false) {
  const B = new Builder();
  const pm = tepalMat(color);
  const sm = std(0x4f6e2c, 0.55), lm = std(0x2f4f22, 0.42), gm = std(0x86a04a, 0.6);
  const fm = std(0x9fbd62, 0.5), am = std(0xd2401c, 0.7), bm = std(0xdfe8c4, 0.5);
  // 主茎：几乎直立
  const sway = (r() - 0.5) * 1.2;
  const pts = [];
  for (let i = 0; i <= 8; i++) { const t = i / 8; pts.push(V3(sway * t * t, -0.4 + t * (L + 0.4), (r() - 0.5) * 0.3 * t)); }
  const stem = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
  B.add(taperTube(stem, t => 0.6 - 0.25 * t, 64, 9, { color: t => { const k = 0.85 + 0.15 * t; return [k, k, k * 0.95]; } }), sm);
  // 散生叶：下部大、上部小，花序以下 ~80% 段
  const leaf = leafGeo(13, 2.6);
  const nl = 26;
  for (let i = 0; i < nl; i++) {
    const t = 0.18 + (i / nl) * 0.66, p = stem.getPointAt(t);
    const s = 1.05 - 0.4 * (i / nl);
    B.add(leaf, lm, matYawPitch(p, i * 2.4 + r() * 0.5, 0.5 + r() * 0.3, 0, s));
  }
  // 花序（总状）：3 朵开放花（朝侧面）+ 2 个花苞（顶端，直立）
  const top = stem.getPointAt(1);
  const heads = [];
  const open = [
    { t: 0.86, yaw: 0.4, plen: 11, up: 0.05 },
    { t: 0.9, yaw: 2.5, plen: 9.5, up: 0.12 },
    { t: 0.935, yaw: 4.4, plen: 8.5, up: 0.2 },
  ];
  for (const f of open) {
    const p = stem.getPointAt(f.t);
    const out = V3(Math.cos(f.yaw), 0, Math.sin(f.yaw));
    const dir = out.clone().multiplyScalar(Math.cos(f.up)).add(V3(0, Math.sin(f.up), 0)).normalize();
    const pc = pedicel(p, out, dir, f.plen);
    B.add(taperTube(pc, t => 0.22 - 0.06 * t, 14, 6), sm);
    B.add(leaf, lm, matYawPitch(p, f.yaw + 0.6, 0.6, 0, 0.55)); // 苞片状小叶
    const end = pc.getPointAt(1), tg = pc.getTangentAt(1);
    openFlower(sub(B, matAlong(end, tg, r() * 6.28)), pm, { fm, am, gm, double, seed: r() });
    heads.push(end.clone().addScaledVector(tg, 5));
  }
  const budSpecs = double ? [[1.4, 5, 9], [3.6, 3.5, 8]] : [[1.2, 5, 9], [2.5, 4, 8.5], [4, 3.5, 8]];
  for (const [yaw, plen, blen] of budSpecs) {
    const p = stem.getPointAt(0.97);
    const out = V3(Math.cos(yaw), 0, Math.sin(yaw));
    const dir = V3(0, 1, 0).addScaledVector(out, 0.25).normalize();
    const pc = new THREE.CatmullRomCurve3([p, p.clone().add(V3(0, plen * 0.5, 0)).addScaledVector(out, plen * 0.3), p.clone().addScaledVector(dir, plen)]);
    B.add(taperTube(pc, t => 0.2 - 0.05 * t, 10, 6), sm);
    const end = pc.getPointAt(1), tg = pc.getTangentAt(1);
    bud(sub(B, matAlong(end, tg, r() * 6.28)), bm, blen);
  }
  B.add(taperTube(new THREE.CatmullRomCurve3([top, top.clone().add(V3(0, 1.5, 0))]), t => 0.35 - 0.2 * t, 2, 6), sm);
  const head = heads.reduce((a, b) => a.clone().add(b), V3()).multiplyScalar(1 / heads.length);
  return { B, head, headR: 16, stemR: 0.6, stemMat: sm, accent: [pm] };
}

export const SIBERIA = {
  siberia: {
    name: '白百合（西伯利亚）', tag: '3D', en: "Oriental lily 'Siberia' · true 3D", cat: 'main', defLen: 110, colors: ['#fbfaf4'], colorNames: ['白'],
    multiHead: true,
    note: "黄百合「白百合（西伯利亚）」：一枝 3 朵开放花 + 2 个花苞。建模参照 OT 百合 'Siberia'（花朝侧面、无斑点、花药深褐）；花市「白百合（西伯利亚）」是否就是 Siberia：待确认。实物茎长约 120–130 cm，app 枝长上限 110 cm。",
  },
  siberia_double: { name: '重瓣白百合（西伯利亚重瓣型）', tag: '3D', en: 'double Oriental lily (roselily style) · true 3D', cat: 'main', defLen: 110, colors: ['#fbfaf4'], colorNames: ['白'], multiHead: true, note: '重瓣/roselily 风格参考，具体品种待确认；app 枝长上限 110 cm。' },
};
export function buildSiberiaPlant(type, length, seed, color) {
  const def = SIBERIA[type];
  const res = buildSiberia(length || def.defLen, rng((seed || 1) >>> 0), color || def.colors[0], type === 'siberia_double');
  const g = res.B.build();
  g.userData = { head: res.head, headR: res.headR, stemR: res.stemR, stemMat: res.stemMat, accent: res.accent, type };
  return g;
}
