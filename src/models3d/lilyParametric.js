// 参数化百合。几何沿用已确认的独立样板：六片花被、花丝花药、三裂柱头、
// 细茎、互生披针叶。开放度只改顶点缓冲，不新建网格。
// 单位厘米。参考长度 48 cm 时与样板同比例；更长只加下面的茎，花头绝对尺寸交给 headScale。
import * as THREE from 'three';
import { applyOrganMaps, addBacklight, addPaleMix } from './petal-material.js';
import {
  LILY_FLOWERS,
  LILY_OPEN_DEFAULT,
  LILY_REF_LEN,
  LILY_STEM_SPAN,
  clampLilyOpen,
  flowerOpen,
  resolveLilyPalette,
} from '../app/lily-open.js';

const STEM_PTS = [
  [0, 0.1, 0],
  [-0.15, 1.8, 0.04],
  [0.05, 3.7, -0.05],
  [-0.12, 5.5, 0.04],
  [0.12, 6.8, -0.05],
];

const shared = {};
function sharedMats() {
  if (shared.stem) return shared;
  shared.stem = new THREE.MeshStandardMaterial({ color: 0x4b6832, roughness: 0.52 });
  shared.leaf = new THREE.MeshStandardMaterial({ color: 0x3e632b, roughness: 0.46, side: THREE.DoubleSide });
  applyOrganMaps(shared.leaf, 'leaf', 0.45);
  shared.filament = new THREE.MeshStandardMaterial({ color: 0xf0ecd2, roughness: 0.5 });
  shared.pollen = new THREE.MeshStandardMaterial({ color: 0x9e4d20, roughness: 0.92 });
  shared.pistil = new THREE.MeshStandardMaterial({ color: 0xa0b16b, roughness: 0.5 });
  return shared;
}

function petalMaterial() {
  const m = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.39,
    metalness: 0,
    side: THREE.DoubleSide,
    clearcoat: 0.12,
    clearcoatRoughness: 0.65,
    sheen: 0.35,
    sheenRoughness: 0.55,
    sheenColor: new THREE.Color(0xfff7e8),
  });
  applyOrganMaps(m, 'petal', 0.22);
  addBacklight(m, 0.35);
  addPaleMix(m);
  return m;
}

function mark(mesh, role, extra) {
  mesh.castShadow = extra?.castShadow !== false;
  mesh.receiveShadow = true;
  mesh.userData.lilyRole = role;
  if (extra?.dynamic) mesh.userData.lilyDynamic = true;
  if (extra?.flower != null) mesh.userData.flowerIndex = extra.flower;
  mesh.frustumCulled = true;
  return mesh;
}

function dyn(attr) {
  attr.setUsage(THREE.DynamicDrawUsage);
  return attr;
}

function layoutOf(length) {
  const L = Number.isFinite(+length) && +length > 0 ? +length : LILY_REF_LEN;
  const fit = Math.min(1, L / LILY_REF_LEN);
  const cm = (LILY_REF_LEN / LILY_STEM_SPAN) * fit;
  const extra = Math.max(0, L - LILY_REF_LEN * fit);
  const place = (x, y, z) => new THREE.Vector3(x * cm, (y - 0.1) * cm + extra, z * cm);
  return { L, fit, cm, extra, place };
}

function tube(points, radius, tubular, radial, material) {
  const curve = new THREE.CatmullRomCurve3(points);
  const geo = new THREE.TubeGeometry(curve, tubular, radius, radial, false);
  return new THREE.Mesh(geo, material);
}

function petalGeometry(nu, nv) {
  const cols = nv + 1;
  const rows = nu + 1;
  const layer = cols * rows;
  const n = layer * 2;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', dyn(new THREE.BufferAttribute(new Float32Array(n * 3), 3)));
  geo.setAttribute('color', dyn(new THREE.BufferAttribute(new Float32Array(n * 3), 3)));
  const uv = new Float32Array(n * 2);
  let w = 0;
  for (let side = 0; side < 2; side++) {
    for (let i = 0; i <= nu; i++) {
      for (let j = 0; j <= nv; j++) {
        uv[w * 2] = j / nv;
        uv[w * 2 + 1] = i / nu;
        w++;
      }
    }
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  const ix = [];
  for (let side = 0; side < 2; side++) {
    for (let i = 0; i < nu; i++) {
      for (let j = 0; j < nv; j++) {
        const a = side * layer + i * cols + j;
        if (!side) ix.push(a, a + 1, a + cols, a + 1, a + cols + 1, a + cols);
        else ix.push(a, a + cols, a + 1, a + 1, a + cols, a + cols + 1);
      }
    }
  }
  for (let i = 0; i < nu; i++) {
    for (const j of [0, nv]) {
      const a = i * cols + j;
      const b = a + cols;
      ix.push(a, b, a + layer, b, b + layer, a + layer);
    }
  }
  geo.setIndex(ix);
  return geo;
}

function writePetal(petal, openAmount, shade, bud) {
  const { k, nu, nv, local, centers } = petal;
  const col = petal.mesh.geometry.attributes.color.array;
  const angle = k * Math.PI / 3 + (k % 2 ? 0.025 : 0);
  const outer = k % 2 === 0;
  const len = outer ? 1.8 : 1.92;
  const open = Math.min(1, Math.max(0, openAmount * 1.28));
  const curl = Math.min(1, Math.max(0, (openAmount - 0.58) / 0.42));
  const cosA = Math.cos(angle);
  const sinA = Math.sin(angle);
  let r = 0;
  let z = 0;
  for (let i = 0; i <= nu; i++) {
    if (i) {
      const s = (i - 0.5) / nu;
      const theta = open * (0.28 + 1.18 * s) + curl * 0.95 * s * s;
      r += Math.sin(theta) * len / nu;
      z += Math.cos(theta) * len / nu;
    }
    centers[i * 2] = r;
    centers[i * 2 + 1] = z;
  }
  const petalC = shade.petal;
  const throatC = shade.throat;
  let n = 0;
  for (let side = 0; side < 2; side++) {
    for (let i = 0; i <= nu; i++) {
      const t = i / nu;
      const budR = 0.025 + 0.21 * Math.sin(Math.PI * t) ** 0.85;
      const cr = budR + (centers[i * 2] + 0.035 - budR) * open;
      const cz = len * t + (centers[i * 2 + 1] - len * t) * open;
      const wide = (outer ? 0.31 : 0.38) * Math.sin(Math.PI * t) ** 0.78;
      const width = budR * 0.59 + (wide - budR * 0.59) * open;
      for (let j = 0; j <= nv; j++) {
        const u = j / (nv / 2) - 1;
        const absU = u < 0 ? -u : u;
        const ripple = Math.sin(t * 24 + k * 0.8) * 0.014 * absU ** 3 * Math.sin(Math.PI * t) * open;
        const cup = 0.065 * u * u * Math.sin(Math.PI * t) * open;
        const ridge = 0.01 * (1 - u * u) * Math.sin(Math.PI * t);
        const radial = cr - cup + ridge + (side ? -0.009 : 0.009) * Math.sin(Math.PI * t);
        const transverse = u * width;
        const zz = cz + ripple + 0.025 * Math.sin(u * 9 + t * 17) * u * u * open * Math.sin(Math.PI * t);
        const i3 = n * 3;
        local[i3] = cosA * radial - sinA * transverse;
        local[i3 + 1] = sinA * radial + cosA * transverse;
        local[i3 + 2] = zz;
        const throatW = Math.exp(-t * 7) * 0.75;
        const budW = (1 - open) * (0.45 + 0.16 * Math.cos(u * 3));
        let rr = petalC[0] + (throatC[0] - petalC[0]) * throatW;
        let gg = petalC[1] + (throatC[1] - petalC[1]) * throatW;
        let bb = petalC[2] + (throatC[2] - petalC[2]) * throatW;
        rr += (bud[0] - rr) * budW;
        gg += (bud[1] - gg) * budW;
        bb += (bud[2] - bb) * budW;
        const veins = (0.5 + 0.5 * Math.cos(u * 25 + 0.3 * Math.sin(t * 12))) * 0.023 * Math.sin(Math.PI * t);
        const shadeK = 1 - veins - (side ? 0.035 : 0);
        col[i3] = rr * shadeK;
        col[i3 + 1] = gg * shadeK;
        col[i3 + 2] = bb * shadeK;
        n++;
      }
    }
  }
}

function bake(local, matrix, sx, sy, sz, out) {
  const e = matrix.elements;
  for (let i = 0; i < local.length; i += 3) {
    const x = local[i] * sx;
    const y = local[i + 1] * sy;
    const z = local[i + 2] * sz;
    out[i] = e[0] * x + e[4] * y + e[8] * z + e[12];
    out[i + 1] = e[1] * x + e[5] * y + e[9] * z + e[13];
    out[i + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
  }
}

function commitMesh(mesh) {
  const g = mesh.geometry;
  g.attributes.position.needsUpdate = true;
  if (g.attributes.color) g.attributes.color.needsUpdate = true;
  g.computeVertexNormals();
  const n = g.attributes.normal;
  if (n) n.setUsage(THREE.DynamicDrawUsage);
  g.computeBoundingSphere();
  g.boundingBox = null;
}

function flowerMatrix(spec, place, cm, headScale) {
  const tip = place(spec.tip[0], spec.tip[1], spec.tip[2]);
  const dir = new THREE.Vector3(spec.dir[0], spec.dir[1], spec.dir[2]).normalize();
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
  q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), spec.twist));
  const sc = spec.size * cm * headScale;
  return new THREE.Matrix4().compose(tip, q, new THREE.Vector3(sc, sc, sc));
}

function captureLocal(mesh) {
  mesh.updateMatrix();
  mesh.geometry.applyMatrix4(mesh.matrix);
  mesh.position.set(0, 0, 0);
  mesh.quaternion.identity();
  mesh.scale.set(1, 1, 1);
  mesh.updateMatrix();
  return mesh.geometry.attributes.position.array.slice();
}

function addLeaf(group, base, ang, length, width, along, across, unit, material, castShadow) {
  const cols = across + 1;
  const pos = [];
  const uv = [];
  const ix = [];
  for (let i = 0; i <= along; i++) {
    const s = i / along;
    const w = width * Math.sin(Math.PI * s) ** 0.75;
    const y = (0.32 * Math.sin(Math.PI * s) - 0.3 * s * s + 0.28 * s) * unit;
    for (let j = 0; j <= across; j++) {
      const u = j / (across / 2) - 1;
      const x = length * s;
      const z = u * w;
      pos.push(
        base.x + Math.cos(ang) * x - Math.sin(ang) * z,
        base.y + y,
        base.z + Math.sin(ang) * x + Math.cos(ang) * z,
      );
      uv.push(j / across, s);
      if (i < along && j < across) {
        const n = i * cols + j;
        ix.push(n, n + cols, n + 1, n + 1, n + cols, n + cols + 1);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(ix);
  geo.computeVertexNormals();
  const mesh = mark(new THREE.Mesh(geo, material), 'leaf', { castShadow });
  group.add(mesh);
  return mesh;
}

function linearTriple(hex) {
  const c = new THREE.Color(hex);
  return [c.r, c.g, c.b];
}

const BUD = linearTriple(0xb1c77e);

function shadeOf(color) {
  const pal = resolveLilyPalette(color);
  return { key: `${pal.kind}:${pal.petal}:${pal.throat}`, petal: linearTriple(pal.petal), throat: linearTriple(pal.throat), kind: pal.kind };
}

/**
 * 开放度或花色变了才写缓冲。返回 { pose, paint }：pose 为真时顶点动过，调用方要刷新弯曲的静止姿势。
 * 网格对象和缓冲数组保持原引用。
 */
export function refreshParametricLily(group, { opening, color } = {}) {
  const st = group?.userData?.lilyState;
  if (!st) return { pose: false, paint: false };
  const nextOpen = opening == null ? st.opening : clampLilyOpen(opening);
  const nextShade = color == null ? null : shadeOf(color);
  const pose = st.opening !== nextOpen;
  const paint = nextShade ? nextShade.key !== st.colorKey : false;
  if (!pose && !paint) return { pose: false, paint: false };
  if (pose) st.opening = nextOpen;
  if (paint) {
    st.colorKey = nextShade.key;
    st.shade = nextShade;
  }
  const shade = st.shade;
  const opens = [];
  let topY = -Infinity;
  let top = null;
  let maxR = 0;
  const headPoints = [];
  for (const flower of st.flowers) {
    const amount = flowerOpen(st.opening, flower.delay);
    opens.push(amount);
    const organS = THREE.MathUtils.smoothstep(amount, 0.05, 0.48);
    const zScale = Math.max(0.02, organS);
    let flowerRad = 0;
    for (const petal of flower.petals) {
      if (pose || paint) writePetal(petal, amount, shade, BUD);
      const attr = petal.mesh.geometry.attributes.position.array;
      if (pose) bake(petal.local, flower.matrix, 1, 1, 1, attr);
      if (pose || paint) commitMesh(petal.mesh);
      if (pose) {
        const o = flower.origin;
        for (let i = 0; i < attr.length; i += 3) {
          const y = attr[i + 1];
          if (y > topY) { topY = y; top = [attr[i], y, attr[i + 2]]; }
          const dx = attr[i] - o.x;
          const dy = y - o.y;
          const dz = attr[i + 2] - o.z;
          const along = dx * flower.axis.x + dy * flower.axis.y + dz * flower.axis.z;
          const rad2 = dx * dx + dy * dy + dz * dz - along * along;
          if (rad2 > flowerRad) flowerRad = rad2;
        }
      }
    }
    if (pose) {
      const rad = Math.sqrt(Math.max(0, flowerRad));
      if (rad > maxR) maxR = rad;
      headPoints.push({ p: flower.origin.clone(), r: Math.max(1.2, rad) });
    }
    for (const organ of flower.organs) {
      organ.mesh.visible = organS > 0.01;
      if (!pose) continue;
      bake(organ.local, flower.matrix, organS, organS, zScale, organ.mesh.geometry.attributes.position.array);
      commitMesh(organ.mesh);
    }
  }
  st.opens = opens;
  if (pose && top) {
    group.userData.head.set(top[0], top[1], top[2]);
    group.userData.headR = Math.max(2, maxR);
    group.userData.headPoints = headPoints;
    group.userData.stats = { flowers: st.flowers.length, petals: st.flowers.length * 6, opening: st.opening, opens: opens.slice() };
  } else if (group.userData.stats) {
    group.userData.stats.opening = st.opening;
    group.userData.stats.opens = opens.slice();
  }
  return { pose, paint };
}

/** 把动态网格的当前位置写回弯曲用的静止顶点。静态茎叶不动。 */
export function syncLilyDeformRest(group, def) {
  if (!group || !def?.meshes) return false;
  let ymax = 0;
  for (const rec of def.meshes) {
    const p0 = rec.p0;
    for (let i = 1; i < p0.length; i += 3) if (p0[i] > ymax) ymax = p0[i];
  }
  const by = new Map(def.meshes.map((rec) => [rec.m, rec]));
  group.traverse((m) => {
    if (!m.isMesh || !m.userData.lilyDynamic) return;
    const rec = by.get(m);
    if (!rec) return;
    const p = m.geometry.attributes.position.array;
    if (rec.p0.length !== p.length) return;
    rec.p0.set(p);
    const n = m.geometry.attributes.normal?.array;
    if (n && rec.n0 && rec.n0.length === n.length) rec.n0.set(n);
    for (let i = 1; i < p.length; i += 3) if (p[i] > ymax) ymax = p[i];
  });
  def.ymax = ymax;
  return true;
}

export function buildParametricLily(length, color, headScale = 1, detail = {}, opening = LILY_OPEN_DEFAULT) {
  const hs = Number.isFinite(+headScale) ? Math.min(2, Math.max(0.5, +headScale)) : 1;
  const ps = Math.max(0.5, detail?.petalScale ?? 1);
  const ls = Math.max(0.45, detail?.leafScale ?? 1);
  const castSmall = detail?.castShadowSmall !== false;
  const nu = Math.max(14, Math.round(28 * ps));
  const nv = Math.max(4, Math.round(8 * ps));
  const leafN = Math.max(6, Math.round(17 * ls));
  const leafAlong = Math.max(8, Math.round(24 * ls));
  const leafAcross = Math.max(4, Math.round(8 * ps));
  const { L, cm, extra, place } = layoutOf(length);
  const mats = sharedMats();
  const group = new THREE.Group();
  const petalMat = petalMaterial();

  const stemPoints = [];
  if (extra > 0.5) {
    const steps = Math.min(6, Math.max(2, Math.round(extra / 16)));
    for (let i = 0; i < steps; i++) stemPoints.push(new THREE.Vector3(0, (extra * i) / steps, 0));
  }
  for (const p of STEM_PTS) stemPoints.push(place(p[0], p[1], p[2]));
  const stem = mark(
    tube(stemPoints, 0.048 * cm, Math.max(12, Math.round(32 * ps)), 7, mats.stem),
    'stem',
  );
  group.add(stem);

  const stemCurve = new THREE.CatmullRomCurve3(STEM_PTS.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
  for (let i = 0; i < leafN; i++) {
    const k = leafN === 17 ? i : Math.round((i * 16) / Math.max(1, leafN - 1));
    const t = 0.12 + k * 0.042;
    const sampleBase = stemCurve.getPoint(t);
    const base = place(sampleBase.x, sampleBase.y, sampleBase.z);
    const ang = k * 2.399;
    const len = (1 + 0.45 * Math.sin(k * 1.7)) * cm;
    const width = (0.1 + 0.055 * Math.sin(k * 0.8) ** 2) * cm;
    addLeaf(group, base, ang, len, width, leafAlong, leafAcross, cm, mats.leaf, castSmall);
    const vein = [];
    for (let s = 0; s <= 12; s++) {
      const u = s / 12;
      const localY = 0.32 * Math.sin(Math.PI * u) - 0.3 * u * u + 0.28 * u + 0.008;
      const localX = (1 + 0.45 * Math.sin(k * 1.7)) * u;
      vein.push(place(
        sampleBase.x + Math.cos(ang) * localX,
        sampleBase.y + localY,
        sampleBase.z + Math.sin(ang) * localX,
      ));
    }
    group.add(mark(tube(vein, 0.008 * cm, 8, 4, mats.stem), 'vein', { castShadow: castSmall }));
  }

  const flowers = [];
  LILY_FLOWERS.forEach((spec, fi) => {
    const base = place(spec.base[0], spec.base[1], spec.base[2]);
    const tip = place(spec.tip[0], spec.tip[1], spec.tip[2]);
    const mid = base.clone().lerp(tip, 0.48);
    mid.y += 0.18 * cm;
    group.add(mark(tube([base, mid, tip], 0.027 * cm, 10, 5, mats.stem), 'pedicel'));
    const matrix = flowerMatrix(spec, place, cm, hs);
    const origin = new THREE.Vector3(spec.tip[0], spec.tip[1], spec.tip[2]);
    const axis = new THREE.Vector3(spec.dir[0], spec.dir[1], spec.dir[2]).normalize();
    const petals = [];
    for (let k = 0; k < 6; k++) {
      const geo = petalGeometry(nu, nv);
      const mesh = mark(new THREE.Mesh(geo, petalMat), 'petal', { dynamic: true, flower: fi });
      group.add(mesh);
      petals.push({
        mesh,
        k,
        nu,
        nv,
        local: new Float32Array(geo.attributes.position.count * 3),
        centers: new Float32Array((nu + 1) * 2),
      });
    }
    const organs = [];
    const addOrgan = (mesh) => {
      const local = captureLocal(mesh);
      mesh.geometry.computeVertexNormals();
      mark(mesh, 'organ', { dynamic: true, flower: fi, castShadow: castSmall });
      group.add(mesh);
      organs.push({ mesh, local });
    };
    for (let k = 0; k < 6; k++) {
      const angle = (k * Math.PI) / 3 + 0.2;
      const dx = Math.cos(angle);
      const dy = Math.sin(angle);
      const filament = tube([
        new THREE.Vector3(dx * 0.05, dy * 0.05, 0.1),
        new THREE.Vector3(dx * 0.19, dy * 0.19, 0.7),
        new THREE.Vector3(dx * 0.34, dy * 0.34, 1.15 + (k % 2) * 0.12),
      ], 0.016, 6, 4, mats.filament);
      addOrgan(filament);
      const anther = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.21, 2, 6), mats.pollen);
      anther.position.set(dx * 0.34, dy * 0.34, 1.17 + (k % 2) * 0.12);
      anther.rotation.set(0.7, 0, -angle);
      addOrgan(anther);
    }
    addOrgan(tube([
      new THREE.Vector3(0, 0, 0.08),
      new THREE.Vector3(0.03, 0.02, 0.85),
      new THREE.Vector3(0.03, 0.04, 1.43),
    ], 0.023, 6, 4, mats.pistil));
    for (let k = 0; k < 3; k++) {
      const st = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), mats.pistil);
      st.position.set(0.03 + Math.cos(k * 2.094) * 0.035, 0.04 + Math.sin(k * 2.094) * 0.035, 1.43);
      addOrgan(st);
    }
    flowers.push({
      delay: spec.delay,
      size: spec.size,
      matrix,
      origin: place(origin.x, origin.y, origin.z),
      axis,
      petals,
      organs,
    });
  });

  group.userData = {
    type: 'lily',
    lilyParametric: true,
    head: new THREE.Vector3(0, L, 0),
    headR: 6 * hs,
    headPoints: [],
    stemR: 0.048 * cm,
    stemMat: mats.stem,
    accent: [petalMat],
    detailTier: detail?.tier || 'high',
    modelDetail: detail,
    lilyState: {
      opening: null,
      colorKey: null,
      shade: null,
      flowers,
      opens: [],
      cm,
      headScale: hs,
      length: L,
    },
  };
  refreshParametricLily(group, { opening: opening ?? LILY_OPEN_DEFAULT, color: color || '#f2c84a' });
  return group;
}
