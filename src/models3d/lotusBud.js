// 真 3D 荷花花苞（Nelumbo nucifera，青色闭合花苞切花）。1 unit = 1 cm，入口点为原点，+Y 向上。
// 形态依据（Wikimedia Commons 实拍，参考图只留本地，不进仓库）：
// - 闭合花苞倒卵形（上胖下瘦）、上端收成尖，长约 8 cm，最宽处在约 0.58 高度，直径约 4.6 cm；下半部明显收瘦接花托。
// - 宽卵形、先端尖的花瓣覆瓦状包裹（这里 3 层 × 5 片，层间错开 36°）：外层短、内层长，层层递高，接缝和瓣尖清楚可见，最内层在顶上汇成一个尖。
// - 每片花瓣有从瓣基向瓣尖汇聚的明显平行纵脉（颜色深浅条纹 + 微棱）；花市青荷苞是青绿色；v5 起整体改为青绿，仅苞尖带一点浅粉。
// - 花苞底部 2 片小萼片贴在外面，花托平滑收细接茎。
// - 花梗细长（直径约 0.6 cm），略弯，花苞微微点头；表面散生小刺状突起。切花不带叶。
import * as THREE from 'three';
import { Builder, paramSurface, taperTube, matAlong, V3, rng, smooth } from '../geom.js';
import { applyOrganMaps, addBacklight } from './petal-material.js';

const TAU = Math.PI * 2;

const stemMat = new THREE.MeshStandardMaterial({ color: 0x6f9b62, roughness: 0.5, vertexColors: true });
const prickleMat = new THREE.MeshStandardMaterial({ color: 0x4f7650, roughness: 0.7, vertexColors: true });
const sepalMat = new THREE.MeshStandardMaterial({ color: 0x5f9560, roughness: 0.6, vertexColors: true });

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
        // 沿花苞高度的色带：基部嫩绿 → 中段所选颜色（提饱和）→ 苞尖淡粉（顶点色 = 目标色 / 材质色）
        const t = o.tint(v * o.top);
        return back ? [t[0] * 0.72, t[1] * 0.72, t[2] * 0.72] : [t[0] * k, t[1] * k, t[2] * k];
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

  // 配色：基部嫩绿、苞尖压一点淡粉，中段用所选颜色并提高饱和度（不发灰）
  const baseC = new THREE.Color(color);
  const midC = baseC.clone().offsetHSL(0, 0.18, -0.02);
  const greenC = new THREE.Color(0x6fa86a);
  const pinkC = new THREE.Color(0xe9b6bd);
  const tint = (sh) => {
    const c = greenC.clone().lerp(midC, smooth(0.02, 0.5, sh)).lerp(pinkC, 0.42 * smooth(0.85, 0.995, sh));
    return [c.r / Math.max(0.04, baseC.r), c.g / Math.max(0.04, baseC.g), c.b / Math.max(0.04, baseC.b)];
  };
  const petalMat = new THREE.MeshPhysicalMaterial({
    color,
    vertexColors: true,
    roughness: 0.5,
    sheen: 0.15,
    sheenRoughness: 0.5,
    sheenColor: new THREE.Color(color),
    emissive: new THREE.Color(color),
    emissiveIntensity: 0.03,
  });
  petalMat.userData.role = 'petal';
  petalMat.userData.owned = true;
  applyOrganMaps(petalMat, 'petal', 0.25);
  addBacklight(petalMat, 0.35);
  // 不用 addPaleMix：顶点色要能 > 1（淡粉、嫩绿都是相对材质色的比值），提白混合会把颜色洗灰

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
        tint,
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
  {
    const cc = new Float32Array(core.attributes.position.count * 3);
    const pos = core.attributes.position;
    for (let i = 0; i < pos.count; i++) cc.set(tint(pos.getY(i) / BUD_H).map((x) => x * 0.85), i * 3);
    core.setAttribute('color', new THREE.BufferAttribute(cc, 3));
  }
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
    colors: ['#78b06e', '#6fa86a', '#8fbe8a'],
    colorNames: ['青绿色', '荷叶青', '浅青绿'],
    note: '真 3D 荷花花苞（Nelumbo nucifera）切花：青绿色闭合花苞（花市荷花苞那种青绿，仅苞尖带一点浅粉）长约 8 cm，上胖下瘦、上端收尖；三层覆瓦状、层层递高的尖卵形花瓣，纵脉清楚；底部两片小萼片；细长花梗略弯，散生小刺。品种、花期、价格 待确认。',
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
