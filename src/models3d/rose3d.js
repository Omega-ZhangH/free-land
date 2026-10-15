// 真 3D 玫瑰样品：螺旋（黄金角）排列、按层由内到外逐渐张开的厚花瓣；花瓣绕花轴卷合，外层瓣缘外卷。
// 3 种开放度（bud / half / full）× 3 种朝向（front / side / nod）。颜色只改材质 color（accent），同一个模型。
import * as THREE from 'three';
import { Builder, taperTube, matAlong, matYawPitch, V3, smooth } from '../geom.js';
import { thick, petalMaterial, greenMat, plain, headDir, stemCurve, stemTube, leafGeo } from './common.js';

const GOLD = 2.39996;
const sub = (B, M) => ({ add: (g, mat, m) => B.add(g, mat, m ? M.clone().multiply(m) : M) });

/** 每种开放度的花瓣层次参数（k：0 = 最内层，1 = 最外层） */
const ROSE_STATES = {
  bud: { N: 12, p: k => ({ len: 2.3 + 1.3 * k, hw: 1.25 + 0.55 * k, r0: 0.12 + 0.22 * k, a0: 0.04 + 0.08 * k, a1: 0.14 + 0.18 * k, lean: 0.5 * (1 - k) + 0.2, reflex: 0.06 * k, roll: 0.18 * k }), sepal: 0.32, core: 0.5 },
  half: { N: 20, p: k => ({ len: 2.0 + 2.3 * k, hw: 1.15 + 1.05 * k, r0: 0.1 + 0.5 * k, a0: 0.04 + 0.28 * k ** 1.3, a1: 0.12 + 1.0 * k ** 1.4, lean: 0.38 * (1 - k), reflex: 0.5 * k * k, roll: 0.65 * k ** 1.5 }), sepal: 1.55, core: 0.45 },
  full: { N: 28, p: k => ({ len: 1.8 + 2.7 * k, hw: 1.05 + 1.45 * k, r0: 0.1 + 0.7 * k, a0: 0.08 + 0.62 * k ** 1.2, a1: 0.22 + 1.42 * k ** 1.2, lean: 0.28 * (1 - k) ** 2, reflex: 0.62 * k * k, roll: 1.0 * k ** 1.3 }), sepal: 2.3, core: 0.4 },
};

/** 一片玫瑰花瓣（花头坐标，花轴 +Y）。中线按开张角 α(v) 积分；宽度方向绕花轴卷成弧，外层瓣缘外卷。 */
function rosePetal({ phi, len, hw, r0, a0, a1, lean, reflex, roll, y0 }) {
  const S = 32, rho = new Float32Array(S + 1), ys = new Float32Array(S + 1);
  rho[0] = r0; ys[0] = y0;
  const alpha = v => a0 + (a1 - a0) * Math.pow(v, 1.5) - lean * v * v + reflex * smooth(0.55, 1, v);
  for (let i = 1; i <= S; i++) {
    const a = alpha((i - 0.5) / S), ds = len / S;
    rho[i] = rho[i - 1] + Math.sin(a) * ds; ys[i] = ys[i - 1] + Math.cos(a) * ds;
  }
  const at = (arr, v) => { const f = v * S, i = Math.min(S - 1, Math.floor(f)), t = f - i; return arr[i] * (1 - t) + arr[i + 1] * t; };
  return thick((u, v, o) => {
    const s = 2 * u - 1, e = Math.abs(s);
    const vv = v * (1 - 0.16 * s * s);                    // 瓣端圆
    const w = hw * (0.28 + 0.72 * Math.sin(Math.PI * (0.08 + 0.62 * Math.pow(vv, 0.8))));
    let r = Math.max(0.05, at(rho, vv)), y = at(ys, vv);
    const th = phi + Math.max(-1.7, Math.min(1.7, s * w / Math.max(r + 0.2, 0.3)));
    const rl = roll * Math.pow(e, 2.5) * smooth(0.35, 1, vv);
    r += rl * len * 0.2; y -= rl * len * 0.08;
    o.set(r * Math.cos(th), y, r * Math.sin(th));
  }, 10, 12, 0.045, (u, v, back) => {
    const t = 0.72 + 0.28 * smooth(0, 0.6, v);
    return back ? [t * 0.95, t * 0.93, t * 0.92] : [t, t * 0.97, t * 0.95];
  });
}

export function buildRose3D(L, r, color, { state = 'half', orient = 'front' } = {}) {
  const st = ROSE_STATES[state];
  const B = new Builder();
  const pm = petalMaterial(color);
  const sm = greenMat(0x55703c, 0.55);
  const lm = greenMat(0x3f5c31, 0.45);
  const dir = headDir(orient);
  const curve = stemCurve(L - 3, dir, r, orient === 'nod' ? 7 : 4);
  B.add(stemTube(curve, 0.32, 0.24), sm);
  // 刺
  for (let i = 0; i < 7; i++) {
    const t = 0.1 + 0.08 * i + r() * 0.03, p = curve.getPointAt(t), a = r() * 6.28;
    const d = V3(Math.cos(a), -0.35, Math.sin(a)).normalize();
    B.add(new THREE.ConeGeometry(0.12, 0.45, 5), plain(0x7a5a3a, 0.6), matAlong(p.clone().addScaledVector(d, 0.25), d));
  }
  // 复叶：叶柄 + 5 小叶（有锯齿、有厚度）
  const leaflet = leafGeo({ len: 3.2, wid: 2.0, serr: 0.12, teeth: 9, fold: 0.18, droop: 0.08, nu: 4, nv: 10 });
  for (let i = 0; i < 3; i++) {
    const t = 0.32 + i * 0.15 + r() * 0.03, p = curve.getPointAt(t);
    const S = sub(B, matYawPitch(p, i * 2.3 + r() * 0.6, 0.85 + r() * 0.25));
    const pet = new THREE.CatmullRomCurve3([V3(0, 0, 0), V3(0, 2, -0.3), V3(0, 4.2, -1)]);
    S.add(taperTube(pet, t2 => 0.08 - 0.03 * t2, 10, 5), sm);
    S.add(leaflet, lm, matYawPitch(pet.getPointAt(1), 0, 0.3));
    for (const [tt, side] of [[0.45, 1], [0.45, -1], [0.85, 1], [0.85, -1]]) {
      const q = pet.getPointAt(tt);
      S.add(leaflet, lm, new THREE.Matrix4().makeTranslation(q.x, q.y, q.z).multiply(new THREE.Matrix4().makeRotationZ(-side * 1.15)).multiply(new THREE.Matrix4().makeRotationX(-0.25)).multiply(new THREE.Matrix4().makeScale(0.8, 0.8, 0.8)));
    }
  }
  // 花头
  const top = curve.getPointAt(1), tg = curve.getTangentAt(1);
  const H = sub(B, matAlong(top, tg, r() * 6.28));
  const hip = new THREE.LatheGeometry([[0.01, -0.5], [0.3, -0.35], [0.6, 0], [0.72, 0.35], [0.55, 0.62], [0.01, 0.66]].map(([x, y]) => new THREE.Vector2(x, y)), 14);
  H.add(hip, sm);
  const sepal = leafGeo({ len: state === 'bud' ? 3.0 : 2.5, wid: 0.75, shape: 'lance', fold: 0.12, droop: state === 'bud' ? -0.05 : 0.3, nu: 4, nv: 10, thickness: 0.035 });
  for (let i = 0; i < 5; i++) H.add(sepal, lm, matYawPitch(V3(0, 0.45, 0), i * 1.2566 + 0.3, st.sepal + (r() - 0.5) * 0.2));
  // 花心芯：挡住最内层花瓣中间的空隙
  H.add(new THREE.SphereGeometry(1, 12, 9), pm, new THREE.Matrix4().makeTranslation(0, 0.95, 0).multiply(new THREE.Matrix4().makeScale(st.core, 0.8, st.core)));
  const phase = r() * 6.28;
  for (let i = 0; i < st.N; i++) {
    const k = i / (st.N - 1);
    const q = st.p(k);
    H.add(rosePetal({ ...q, phi: phase + i * GOLD, y0: 0.62 - 0.22 * k }), pm);
  }
  const head = top.clone().addScaledVector(tg, state === 'bud' ? 2 : 2.4);
  return { B, head, headR: state === 'full' ? 4.6 : state === 'half' ? 3.6 : 2.2, stemR: 0.32, stemMat: sm, accent: [pm] };
}
