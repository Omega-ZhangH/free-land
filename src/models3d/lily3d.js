// 真 3D 百合样品：6 枚花被片（外轮 3 枚较窄 = 萼片、内轮 3 枚较宽带中脉沟和波状边），
// 盛开时花被片外翻反卷；6 枚雄蕊（花丝 + 丁字着生的花药）与 1 枚雌蕊（子房、花柱、3 裂柱头）。
// 3 种开放度 × 3 种朝向；颜色只改材质 color（accent）。
import * as THREE from 'three';
import { Builder, taperTube, matAlong, matYawPitch, V3, smooth } from '../geom.js';
import { thick, petalMaterial, greenMat, plain, headDir, stemCurve, stemTube, leafGeo } from './common.js';

const sub = (B, M) => ({ add: (g, mat, m) => B.add(g, mat, m ? M.clone().multiply(m) : M) });

const LILY_STATES = {
  // alpha(v)：中线与花轴的夹角；recurve：末端外翻量；wrap：花苞时花被片绕轴卷合
  bud: { len: 6.6, alpha: v => 0.1 + 0.12 * Math.sin(Math.PI * v) - 0.28 * v * v, recurve: 0, wrap: 1, cup: 0.1, stamens: false },
  half: { len: 8.0, alpha: v => 0.16 + 0.75 * Math.pow(v, 1.5), recurve: 0.35, wrap: 0, cup: 0.28, stamens: true, fil: v => 0.12 + 0.45 * v },
  full: { len: 8.4, alpha: v => 0.22 + 1.05 * Math.pow(v, 1.15), recurve: 1.35, wrap: 0, cup: 0.22, stamens: true, fil: v => 0.2 + 0.75 * v },
};

function tepal({ phi, len, hw, st, inner }) {
  const S = 40, rho = new Float32Array(S + 1), ys = new Float32Array(S + 1), al = new Float32Array(S + 1);
  rho[0] = 0.18; ys[0] = 0.35;
  const A = v => st.alpha(v) + st.recurve * smooth(0.45, 1, v) * (0.6 + 0.4 * v);
  al[0] = A(0);
  for (let i = 1; i <= S; i++) {
    const a = A((i - 0.5) / S), ds = len / S;
    rho[i] = rho[i - 1] + Math.sin(a) * ds; ys[i] = ys[i - 1] + Math.cos(a) * ds; al[i] = A(i / S);
  }
  const at = (arr, v) => { const f = v * S, i = Math.min(S - 1, Math.floor(f)), t = f - i; return arr[i] * (1 - t) + arr[i + 1] * t; };
  const cp = Math.cos(phi), sp = Math.sin(phi);
  return thick((u, v, o) => {
    const s = 2 * u - 1, e = Math.abs(s);
    const w = hw * Math.pow(Math.sin(Math.PI * Math.min(1, 0.12 + 0.88 * Math.pow(v, 0.75))), 0.85) * (1 - 0.15 * v);
    const r = at(rho, v), y = at(ys, v), a = at(al, v);
    // 径向平面内朝花轴一侧的法向（花被片内面）
    const nr = -Math.cos(a), ny = Math.sin(a);
    let off = st.cup * w * e * e;                                         // 内凹
    off -= (inner ? 0.12 : 0.07) * Math.exp(-(s * s) / 0.02) * Math.sin(Math.PI * v); // 中脉沟
    if (inner) off += 0.12 * Math.pow(e, 4) * Math.sin(v * 22) * smooth(0.3, 0.8, v); // 波状边
    let x, z, rr = r + nr * off, yy = y + ny * off;
    if (st.wrap) {
      const th = phi + s * w / Math.max(rr + 0.25, 0.3) * 0.95;
      x = rr * Math.cos(th); z = rr * Math.sin(th);
    } else {
      const lat = s * w;
      x = rr * cp - sp * lat; z = rr * sp + cp * lat;
    }
    o.set(x, yy, z);
  }, 8, 14, 0.05, (u, v, back) => {
    const g = 1 - smooth(0, 0.35, v);                                    // 花喉偏黄绿
    const c = [1 - 0.18 * g, 1 - 0.04 * g, 1 - 0.35 * g];
    return back ? c.map(x => x * 0.93) : c;
  });
}

export function buildLily3D(L, r, color, { state = 'half', orient = 'front' } = {}) {
  const st = LILY_STATES[state];
  const B = new Builder();
  const pm = petalMaterial(color);
  const sm = greenMat(0x5f7d3a, 0.55);
  const lm = greenMat(0x4a6e30, 0.45);
  const dir = headDir(orient);
  const curve = stemCurve(L - 4, dir, r, orient === 'nod' ? 8 : 5);
  B.add(stemTube(curve, 0.36, 0.26, 48, 8), sm);
  // 散生披针形叶，越往上越小
  const leaf = leafGeo({ len: 9, wid: 1.6, shape: 'lance', fold: 0.25, droop: 0.25, nu: 4, nv: 10, thickness: 0.035 });
  const nl = 9;
  for (let i = 0; i < nl; i++) {
    const t = 0.12 + (i / nl) * 0.62, p = curve.getPointAt(t);
    const s = 1 - 0.45 * (i / nl);
    B.add(leaf, lm, matYawPitch(p, i * 2.4 + r() * 0.4, 0.55 + r() * 0.25, 0, s));
  }
  const top = curve.getPointAt(1), tg = curve.getTangentAt(1);
  const H = sub(B, matAlong(top, tg, r() * 6.28));
  // 花托 / 子房
  H.add(new THREE.CylinderGeometry(0.3, 0.26, 0.9, 10), sm, new THREE.Matrix4().makeTranslation(0, 0.2, 0));
  const len = st.len;
  for (let i = 0; i < 6; i++) {
    const inner = i % 2 === 1;
    H.add(tepal({ phi: i * Math.PI / 3, len: len * (inner ? 1 : 0.97), hw: inner ? 1.55 : 1.1, st, inner }), pm);
  }
  if (st.stamens) {
    const fm = greenMat(0xcfe0a8, 0.5), am = plain(0x9a4a1e, 0.85);
    const anther = new THREE.CapsuleGeometry(0.13, 0.95, 3, 6);
    for (let i = 0; i < 6; i++) {
      const phi = i * Math.PI / 3 + Math.PI / 6;
      const pts = [];
      let rr = 0.15, yy = 0.5;
      for (let j = 0; j <= 6; j++) {
        const v = j / 6, a = st.fil(v);
        pts.push(V3(rr * Math.cos(phi), yy, rr * Math.sin(phi)));
        rr += Math.sin(a) * len * 0.78 / 6; yy += Math.cos(a) * len * 0.78 / 6;
      }
      const fc = new THREE.CatmullRomCurve3(pts);
      H.add(taperTube(fc, t => 0.07 - 0.03 * t, 10, 5), fm);
      const end = fc.getPointAt(1);
      const across = V3(-Math.sin(phi), 0, Math.cos(phi));                // 丁字着生：花药横在花丝顶端
      H.add(anther, am, matAlong(end, across, 0));
    }
    // 雌蕊：花柱略长于雄蕊，柱头 3 裂
    const pc = new THREE.CatmullRomCurve3([V3(0, 0.6, 0), V3(0.1, len * 0.45, 0.05), V3(0.35, len * 0.85, 0.15)]);
    H.add(taperTube(pc, t => 0.09 - 0.02 * t, 12, 6), fm);
    const tip = pc.getPointAt(1);
    for (let k = 0; k < 3; k++) {
      const a = k * 2.094;
      H.add(new THREE.SphereGeometry(0.17, 8, 6), greenMat(0x8fa060, 0.6), new THREE.Matrix4().makeTranslation(tip.x + Math.cos(a) * 0.14, tip.y + 0.05, tip.z + Math.sin(a) * 0.14));
    }
  }
  const head = top.clone().addScaledVector(tg, state === 'bud' ? 3.5 : 4);
  return { B, head, headR: state === 'full' ? 7 : state === 'half' ? 5 : 1.8, stemR: 0.36, stemMat: sm, accent: [pm] };
}
