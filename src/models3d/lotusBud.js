// 真 3D 荷花花苞（Nelumbo nucifera，青色闭合花苞切花）。1 unit = 1 cm，入口点为原点，+Y 向上。
// 形态依据（Wikimedia Commons 实拍，参考图只留本地，不进仓库）：
// - 闭合花苞倒卵形（上胖下瘦）、上端收成尖，长约 8 cm，最宽处在约 0.58 高度，直径约 4.6 cm；下半部明显收瘦接花托。
// - 宽卵形、先端尖的花瓣覆瓦状包裹（这里 3 层 × 5 片，层间错开 36°）：外层短、内层长，层层递高，接缝和瓣尖清楚可见，最内层在顶上汇成一个尖。
// - 每片花瓣有从瓣基向瓣尖汇聚的明显平行纵脉（颜色深浅条纹 + 微棱）；花市青荷苞是嫩黄绿色，瓣尖略偏绿。
// - 花苞底部 2 片小萼片贴在外面，花托平滑收细接茎。
// - 花梗细长（直径约 0.6 cm），略弯，花苞微微点头；表面散生小刺状突起。切花不带叶。
import * as THREE from 'three';
import { Builder, paramSurface, taperTube, matAlong, V3, rng, smooth } from '../geom.js';
import { applyOrganMaps, addBacklight, addPaleMix } from './petal-material.js';

const TAU = Math.PI * 2;

const stemMat = new THREE.MeshStandardMaterial({ color: 0x8aa65a, roughness: 0.5, vertexColors: true });
const prickleMat = new THREE.MeshStandardMaterial({ color: 0x5d6e36, roughness: 0.7, vertexColors: true });
const sepalMat = new THREE.MeshStandardMaterial({ color: 0x6f8f45, roughness: 0.6, vertexColors: true });

const BUD_H = 8.0; // 花苞长
const BUD_R = 2.2; // 最大半径
const P_EXP = Math.log(0.5) / Math.log(0.58); // 让最宽处落在约 0.58 高度（上胖下瘦）

/** 卵形包络：s ∈ [0,1]（花苞基部 → 尖），返回半径 */
function envelope(s) {
  const body = Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(Math.min(1, s), P_EXP))), 1.05);
  // 下半部收瘦：在 s < 0.5 再乘一个收腰系数
  const slim = 1 - 0.16 * (1 - smooth(0.05, 0.55, s));
  return 0.32 * Math.pow(1 - s, 4) + BUD_R * body * slim;
}

/**
 * 一片花瓣：贴在卵形包络上的弧形曲面，在花头局部柱坐标里生成。
 * o: { phi 中心方位, half 最大半张角, layer 0 外 → 3 内, top 瓣尖高度比例, flare 瓣尖外翻, veins 纵脉数, nu, nv }
 */
function petalGeo(o) {
  const lift = (3 - o.layer) * 0.03; // 外层略外
  return paramSurface(
    (u, v, out) => {
      const s = 2 * u - 1;
      // 轮廓：宽卵形，基部略窄，中部最宽，先端收成尖
      const w = Math.max(o.layer === 3 ? 0.78 : 0, Math.pow(Math.sin(Math.PI * Math.min(1, 0.22 + 0.86 * v)), 0.55) * (1 - Math.pow(v, 6) * 0.15));
      const phi = o.phi + s * o.half * w;
      const sh = v * o.top; // 沿花苞的高度比例
      // 纵脉：沿瓣面轻微起伏；瓣缘略内卷（仍在内层之外）
      const vein = 0.04 * Math.pow(0.5 + 0.5 * Math.cos(s * o.veins * Math.PI), 3) * smooth(0.04, 0.25, v) * (1 - 0.7 * v);
      const e0 = envelope(sh);
      const k = e0 / BUD_R; // 越近尖端起伏越小，免得顶上裂成星形
      const r = e0 * (1 + lift) + lift * 0.6 * (1 - sh) + k * (0.07 * (1 - s * s) * smooth(0.05, 0.4, v) - 0.03 * s * s + vein) + o.flare * smooth(0.65, 1, v);
      out.set(r * Math.cos(phi), sh * BUD_H, r * Math.sin(phi));
    },
    o.nu,
    o.nv,
    {
      thickness: 0.035,
      color: (u, v, back) => {
        const s = 2 * u - 1;
        // 纵脉：细而清楚的深色条纹，脉间略亮，从瓣基一直到近瓣尖
        const c = 0.5 + 0.5 * Math.cos(s * o.veins * Math.PI);
        const vein = 0.42 * Math.pow(c, 6) * smooth(0.03, 0.2, v) * (1 - 0.55 * v);
        const inter = 0.04 * Math.pow(1 - c, 2);
        const edge = 0.1 * Math.pow(Math.abs(s), 8);
        const k = 0.86 + 0.12 * smooth(0.1, 0.9, v) - vein + inter - edge;
        // 瓣基偏奶黄、瓣尖略偏绿（红分量低一点）
        return back ? [0.6, 0.66, 0.42] : [k * (1.02 - 0.08 * v), k, k * (0.82 + 0.12 * v)];
      },
    },
  );
}

/** 萼片：小，宽卵形，贴在花苞基部外侧 */
function sepalGeo(phi) {
  return paramSurface(
    (u, v, out) => {
      const s = 2 * u - 1;
      const w = Math.sin(Math.PI * Math.min(1, 0.2 + 0.85 * v));
      const ph = phi + s * 0.6 * w;
      const sh = v * 0.2;
      const r = envelope(sh) * 1.04 + 0.06 + 0.06 * v * v;
      out.set(r * Math.cos(ph), sh * BUD_H - 0.15, r * Math.sin(ph));
    },
    6,
    5,
    { thickness: 0.03, color: (u, v) => [0.85 + 0.15 * v, 0.9 + 0.1 * v, 0.8] },
  );
}

function perp(T) {
  const a = Math.abs(T.y) < 0.9 ? V3(0, 1, 0) : V3(1, 0, 0);
  const e1 = new THREE.Vector3().crossVectors(T, a).normalize();
  const e2 = new THREE.Vector3().crossVectors(T, e1).normalize();
  return [e1, e2];
}

function buildLotusBud(length, random, color, detail) {
  const ps = detail?.petalScale ?? 1;
  const tier = detail?.tier || 'high';
  const B = new Builder();
  // 茎长：花托约 0.8 + 花苞 8，花苞尖约在 length + 3 处
  const stemLen = Math.max(18, length - 5.5);
  const yaw = random() * TAU;
  const bow = 0.06 + random() * 0.04; // 轻微弯曲
  const dx = Math.cos(yaw);
  const dz = Math.sin(yaw);
  const pts = [];
  for (let i = 0; i <= 6; i++) {
    const t = i / 6;
    const off = bow * stemLen * (t * t) * 0.6 + 0.35 * Math.sin(t * 5 + yaw);
    pts.push(V3(dx * off, -0.4 + t * (stemLen + 0.4), dz * off));
  }
  const stem = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
  const stemR = 0.3;
  B.add(
    taperTube(stem, (t) => stemR * (1 - 0.12 * t), Math.max(30, Math.round(64 * ps)), tier === 'low' ? 9 : 12, {
      color: (t) => [0.92 + 0.08 * t, 0.95 + 0.05 * t, 0.9],
    }),
    stemMat,
  );

  // 小刺：小圆锥，沿茎随机散生，尖略朝下
  const nPrickle = tier === 'high' ? 90 : tier === 'medium' ? 70 : 45;
  const cone = new THREE.ConeGeometry(0.06, 0.16, 5, 1);
  cone.translate(0, 0.08, 0);
  for (let i = 0; i < nPrickle; i++) {
    const t = 0.05 + 0.92 * ((i + random() * 0.8) / nPrickle);
    const p = stem.getPointAt(t);
    const T = stem.getTangentAt(t);
    const [e1, e2] = perp(T);
    const a = random() * TAU;
    const n = e1.clone().multiplyScalar(Math.cos(a)).addScaledVector(e2, Math.sin(a));
    const r = stemR * (1 - 0.12 * t);
    const dir = n.clone().addScaledVector(T, -0.35).normalize();
    B.add(cone, prickleMat, matAlong(p.clone().addScaledVector(n, r * 0.92), dir, 0, 0.8 + random() * 0.5));
  }

  // 花头：沿茎顶切线（茎的弯曲让花苞微微点头）
  const top = stem.getPointAt(1);
  const H = matAlong(top, stem.getTangentAt(1), random() * TAU);
  // 花托：从茎平滑放大到花苞基部
  const prof = [];
  for (let i = 0; i <= 6; i++) {
    const t = i / 6;
    prof.push(new THREE.Vector2(stemR * 0.88 + (0.36 - stemR * 0.88) * smooth(0, 1, t) + 0.05 * Math.sin(Math.PI * t), -0.1 + t * 0.9));
  }
  const rec = new THREE.LatheGeometry(prof, tier === 'low' ? 10 : 14);
  rec.setAttribute('color', new THREE.BufferAttribute(new Float32Array(rec.attributes.position.count * 3).fill(0.95), 3));
  B.add(rec, stemMat, H);
  const HB = H.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0.75, 0));

  const petalMat = new THREE.MeshPhysicalMaterial({
    color,
    vertexColors: true,
    roughness: 0.5,
    sheen: 0.3,
    sheenRoughness: 0.5,
    sheenColor: new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.25),
    emissive: new THREE.Color(color),
    emissiveIntensity: 0.03,
  });
  petalMat.userData.role = 'petal';
  petalMat.userData.owned = true;
  applyOrganMaps(petalMat, 'petal', 0.25);
  addBacklight(petalMat, 0.35);
  addPaleMix(petalMat);

  const nu = tier === 'high' ? 16 : tier === 'medium' ? 12 : 9;
  const nv = tier === 'high' ? 16 : tier === 'medium' ? 12 : 9;
  const rot0 = random() * TAU;
  let petals = 0;
  // 内层先放（被外层压住）：3 层 × 5 片，层间错开 36°；外层短、内层长，层层递高，瓣尖都收成尖
  const layers = [
    { layer: 3, top: 1.0, half: 0.9, flare: 0 },
    { layer: 2, top: 0.8, half: 0.84, flare: 0.05 },
    { layer: 0, top: 0.52, half: 0.86, flare: 0.12 },
  ];
  for (const L of layers) {
    for (let k = 0; k < 5; k++) {
      const phi = rot0 + (k * TAU) / 5 + (L.layer % 2) * (Math.PI / 5) + (random() - 0.5) * 0.12;
      const g = petalGeo({
        phi,
        half: L.half + random() * 0.06,
        layer: L.layer,
        top: L.top * (0.97 + random() * 0.05),
        flare: L.flare,
        veins: 9,
        nu,
        nv,
      });
      B.add(g, petalMat, HB);
      petals++;
    }
  }
  // 顶尖内芯：挡住瓣尖之间的缝
  const coreProf = [];
  for (let i = 0; i <= 8; i++) {
    const sh = 0.45 + 0.55 * (i / 8);
    coreProf.push(new THREE.Vector2(envelope(sh) * 0.93, sh * BUD_H * 0.995));
  }
  const core = new THREE.LatheGeometry(coreProf, tier === 'low' ? 8 : 12);
  core.setAttribute('color', new THREE.BufferAttribute(new Float32Array(core.attributes.position.count * 3).fill(0.8), 3));
  B.add(core, petalMat, HB);
  // 两片萼片
  const sepals = 2;
  for (let k = 0; k < sepals; k++) B.add(sepalGeo(rot0 + 0.6 + k * Math.PI * 0.9), sepalMat, HB);

  return {
    B,
    head: V3(0, BUD_H * 0.4, 0).applyMatrix4(HB),
    headR: BUD_R + 0.4,
    stemR,
    accent: [petalMat],
    smallMats: [sepalMat, prickleMat],
    stats: { heads: 1, petals, sepals, prickles: nPrickle },
  };
}

export const LOTUS_BUD = {
  lotus_bud: {
    name: '荷花苞（青）',
    tag: '精细建模',
    en: 'Lotus bud · true 3D',
    cat: 'main',
    defLen: 55,
    colors: ['#d6e26c', '#e6efc4', '#bcd877'],
    colorNames: ['嫩黄绿', '绿白', '嫩绿'],
    note: '真 3D 荷花花苞（Nelumbo nucifera）切花：嫩黄绿色闭合花苞长约 8 cm，上胖下瘦、上端收尖；三层覆瓦状、层层递高的尖卵形花瓣，纵脉清楚；底部两片小萼片；细长花梗略弯，散生小刺。品种、花期、价格 待确认。',
  },
};

export function buildLotusBudPlant(type, length, seed, color, detail) {
  const def = LOTUS_BUD[type] || LOTUS_BUD.lotus_bud;
  const r = buildLotusBud(length || def.defLen, rng((seed || 1) >>> 0), color || def.colors[0], detail);
  const g = r.B.build();
  g.userData = {
    head: r.head,
    headR: r.headR,
    stemR: r.stemR,
    stemMat,
    accent: r.accent,
    type,
    stats: r.stats,
    detailTier: detail?.tier || 'high',
    flattened: true,
    heads: [],
  };
  if (detail?.castShadowSmall === false) {
    g.traverse((o) => {
      if (o.isMesh && r.smallMats.includes(o.material)) o.castShadow = false;
    });
  }
  return g;
}
