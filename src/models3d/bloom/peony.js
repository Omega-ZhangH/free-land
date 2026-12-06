// v2 (2026-11-14, Coding): based on Gemini 4 (agy) peony; Coding fixes: soft rounded inner crown, matte leaves, no pale bud-tip, sturdier stem / fuller leaflets.
// 芍药 Paeonia lactiflora ('Sarah Bernhardt' / 'Madame Calot' crown-type full double cut stem)
import { bloomPalette } from './palette.js';
import {
  clamp, mix, smooth, bendLine, taperTube,
  revolve, builder, softLeaf, translucent, rnd, triCount, disposeAll
} from './common.js';
import { shellBatch, radialPoint } from './common2.js';

export const meta = {
  id: 'peony',
  name: '芍药',
  index: '04',
  subtitle: '芍药，重瓣皇冠型切枝，从圆球粉苞到层叠盛放。',
  colors: [
    { id: 'pink', label: '粉（莎拉·伯恩哈特）', hex: '#d96892' },
    { id: 'white', label: '白（内穆尔公爵夫人）', hex: '#efe4d8' },
    { id: 'red', label: '红（红色魅力）', hex: '#9c162e' }
  ],
  phases: [
    [0.2, '花苞'],
    [0.45, '松苞'],
    [0.75, '半开'],
    [2, '盛开']
  ],
  labels: ['花苞', '松苞', '半开', '盛开'],
  defaultOpening: 0.5
};

// High-saturation palettes calibrated for studio lights: lighter medium-pink outer guards,
// deeper rose inner crown, dark crimson crevices, and silvery-blush margin edging (Madame Calot / Sarah Bernhardt)
const PAL = {
  pink: {
    heart: 0x780e35, // Deep crimson-rose basal crevices & shadow pockets
    inner: 0xb02256, // Deep rose-pink inner crown body
    mid:   0xc83e70, // Medium-deep rose collar transition
    guard: 0xe0769c, // Lighter medium rose-pink outer guard bowl
    edge:  0xf5c2d6, // Silvery-blush margin highlight & ruffled rim edging
    bud:   0xb52b5d, // Plump rose globular bud exterior
    back:  0xd1648c, // Warm rose underside
    stamen:0xd89e2c  // Subtle golden staminode glint deep between petaloids
  },
  white: {
    heart: 0xa85e54, // Warm blush-apricot heart crevices
    inner: 0xcfa78e, // Blush-champagne inner crown
    mid:   0xdec2ad, // Soft rosy-ivory collar
    guard: 0xede3d7, // Creamy white outer guard petals
    edge:  0xf8f3ec, // Luminous porcelain-white margin edging
    bud:   0xc48b7e, // Rose-blush ivory bud
    back:  0xdfd3c3,
    stamen:0xdca538
  },
  red: {
    heart: 0x32020a, // Velvet black-garnet heart crevices
    inner: 0x660618, // Deep ruby-crimson inner crown
    mid:   0x820d23, // Rich carmine collar
    guard: 0x9e1831, // Medium-bright velvet crimson outer guards
    edge:  0xc43650, // Silvery-crimson margin edging
    bud:   0x5c0615,
    back:  0x7c0e22,
    stamen:0xcc9022
  }
};

// Apply vertex colors along a TubeGeometry or LatheGeometry mesh
function colorTube(T, mesh, fn) {
  const g = mesh.geometry;
  const pos = g.attributes.position;
  const col = new Float32Array(pos.count * 3);
  const c = new T.Color();
  const segs = g.parameters ? (g.parameters.tubularSegments || g.parameters.segments || 16) : 16;
  const rad = g.parameters ? (g.parameters.radialSegments || ( g.parameters.points ? g.parameters.points.length - 1 : 6 )) : 6;
  const ring = rad + 1;
  for (let i = 0; i < pos.count; i++) {
    const u = (i % ring) / Math.max(1, rad);
    const t = Math.min(1, Math.floor(i / ring) / Math.max(1, segs));
    fn(t, u, c);
    col[i * 3] = c.r;
    col[i * 3 + 1] = c.g;
    col[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new T.BufferAttribute(col, 3));
  return mesh;
}

// Large, broad oblong-lanceolate / elliptic-lanceolate peony leaflet (8-12 cm long, 2.5-4 cm wide)
function addPeonyLeaflet(T, b, base, dir, side, len, wid, opts = {}) {
  const {
    S = 11, C = 6, arch = 0.32, fold = 0.16, twist = 0,
    asym = 0, wave = 0.05, seed = 0, lobeSide = 0,
    roll = (rnd(seed * 3.3 + 7) - 0.5) * 1.3 // v2: blades held at varied angles so the spray reads leafy from the side
  } = opts;
  const f = dir.clone().normalize();
  const sd = side.clone().sub(f.clone().multiplyScalar(side.dot(f))).normalize();
  const up = new T.Vector3().crossVectors(sd, f).normalize();
  const q = new T.Vector3();

  // Deep glossy hunter-green adaxial tones with sunken venation and bronze-red petiolule base
  const cDark = new T.Color(0x162e11);
  const cMid  = new T.Color(0x1f3d18);
  const cTip  = new T.Color(0x264820);
  const cVein = new T.Color(0x34532a);
  const cBase = new T.Color(0x4f2c22);
  const cRim  = new T.Color(0x3b231d);
  const tmp   = new T.Color();

  b.grid(
    S,
    C,
    (s, u, p) => {
      // Full oblong-elliptic-lanceolate blade: broad across s in [0.22, 0.76], cuneate base, short acuminate tip
      const sClaw = smooth(0, 0.10, s);
      const env = Math.pow(Math.sin(Math.PI * Math.pow(s, 0.66)), 0.68);
      const asy = 1 + asym * u * (1 - s * 0.45);
      // Occasional basal lateral lobe on terminal leaflets
      const subLobe = lobeSide && u * lobeSide > 0
        ? 0.24 * Math.exp(-Math.pow((s - 0.40) / 0.17, 2)) * smooth(0.1, 0.9, Math.abs(u))
        : 0;
      const hw = wid * (env * (0.14 + 0.86 * sClaw) * asy + subLobe);

      const tw = roll + twist * s + 0.09 * Math.sin(s * 3.8 + seed);
      const cu = Math.cos(tw);
      const su = Math.sin(tw);
      const w = u * hw;

      // V-channel along midrib with full, slightly convex half-blades so leaves read broad and lush in side view
      const vFold = fold * Math.abs(u) * hw - 0.08 * u * u * hw;
      const drop = arch * len * (0.32 * s * s + 0.68 * s * s * s);
      const sw = 0.04 * len * Math.sin(s * Math.PI) * asym;
      const wv = wave * hw * Math.sin(s * 9.5 + seed) * u * u * smooth(0.15, 0.88, s);

      q.copy(base)
        .addScaledVector(f, len * s)
        .addScaledVector(sd, w * cu + sw)
        .addScaledVector(up, w * su + vFold - drop + wv);
      p[0] = q.x;
      p[1] = q.y;
      p[2] = q.z;
    },
    (s, u) => {
      const au = Math.abs(u);
      tmp.copy(cDark).lerp(cMid, smooth(0.08, 0.62, s)).lerp(cTip, smooth(0.68, 1.0, s) * 0.45);
      const midrib = Math.exp(-u * u * 85) * (1 - 0.55 * s);
      const latVein = Math.pow(Math.max(0, Math.cos((s * 8.5 - au * 1.55 + seed * 0.15) * Math.PI * 2)), 12)
        * smooth(0.05, 0.85, au) * (1 - 0.35 * s) * 0.48;
      tmp.lerp(cVein, clamp(midrib + latVein, 0, 0.86));
      tmp.lerp(cBase, Math.exp(-s * 10) * (0.55 + 0.45 * midrib));
      tmp.lerp(cRim, smooth(0.84, 1.0, au) * smooth(0.12, 0.95, s) * 0.58);
      tmp.multiplyScalar(0.92 + 0.10 * smooth(0, 0.45, au));
      return [tmp.r, tmp.g, tmp.b];
    }
  );
}

export function create(T, opts = {}) {
  const v = (x, y, z) => new T.Vector3(x, y, z);
  const Y = v(0, 1, 0);
  const group = new T.Group();
  group.name = 'peony';

  // Materials: stems matte-waxy, leaves deep glossy green with soft grey-green back, petals silky translucent
  const stemMat = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.72,
    metalness: 0.02,
    side: T.DoubleSide
  });
  const leafMat = softLeaf(
    T,
    new T.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.78,
      metalness: 0.0,
      side: T.DoubleSide
    }),
    { back: 0x4f6a3e, backMix: 0.42, translucency: 0.2, flip: true }
  );
  const sepalMat = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.58,
    metalness: 0.02,
    side: T.DoubleSide
  });
  const petalMat = translucent(
    T,
    new T.MeshPhysicalMaterial({
      vertexColors: true,
      roughness: 0.66,
      metalness: 0.0,
      side: T.DoubleSide,
      sheen: 0.10,
      sheenRoughness: 0.72,
      sheenColor: new T.Color(0xf7c6d7)
    }),
    0.10
  );

  // ---- 1. Main Herbaceous Stem (~50 cm total height with flower crown, stout & ribbed with anthocyanin nodes) ----
  const frontAz = Math.PI * 0.25;
  group.userData.frontAz = frontAz;

  const stemPts = [
    v(0, 0, 0),
    v(-0.04, 1.05, -0.03),
    v(0.03, 2.15, 0.02),
    v(-0.02, 3.25, -0.01),
    v(0.05, 4.25, 0.05),
    v(0.15, 5.08, 0.15)
  ];
  const stem = new T.CatmullRomCurve3(stemPts);
  const nodes = [0.14, 0.25, 0.37, 0.49, 0.61, 0.73, 0.84, 0.93];

  const cStemBase = new T.Color(0x415226);
  const cStemGreen = new T.Color(0x344c1f);
  const cStemRed = new T.Color(0x5e2928);

  const stemMesh = taperTube(T, stem, 40, 0.076, 8, stemMat, t => {
    const nodeSwell = nodes.reduce((acc, n) => acc + 0.13 * Math.exp(-Math.pow((t - n) / 0.015, 2)), 0);
    const neckSwell = 0.15 * smooth(0.91, 1.0, t);
    return 1.14 - 0.34 * t + nodeSwell + neckSwell;
  });
  colorTube(T, stemMesh, (t, u, c) => {
    const nodeFlush = nodes.reduce((acc, n) => acc + Math.exp(-Math.pow((t - n) / 0.026, 2)), 0);
    c.copy(cStemGreen)
      .lerp(cStemBase, smooth(0.12, 0, t))
      .lerp(cStemRed, clamp(0.45 * nodeFlush + 0.40 * smooth(0.65, 1.0, t) + 0.15 * Math.sin(u * Math.PI * 2), 0, 0.80));
  });
  group.add(stemMesh);

  // ---- 2. Eight Lush Compound Leaves (Biternate Below -> Ternate/Foliose Right Under Flower Head) ----
  const leafBuilder = builder();

  function buildCompoundLeaf(idx, tNode, az, scale, mode) {
    const origin = stem.getPointAt(tNode);
    const outDir = v(Math.cos(az), 0, Math.sin(az));

    // Spreading petiole: rises from stem node then arches broadly outward so foliage forms a generous canopy
    const petLen = scale * (mode === 'upper5' ? 0.26 : mode === 'ternate6' ? 0.34 : 0.42);
    const lift1 = mode === 'upper5' ? 0.42 : 0.52;
    const lift2 = mode === 'upper5' ? 0.46 : 0.56;
    const p1 = origin.clone().addScaledVector(outDir, petLen * 0.48).add(v(0, petLen * lift1, 0));
    const p2 = origin.clone().addScaledVector(outDir, petLen * 0.98).add(v(0, petLen * lift2, 0));
    const petCurve = new T.CatmullRomCurve3([origin, p1, p2]);
    const petMesh = taperTube(T, petCurve, 7, 0.03 * Math.sqrt(scale * 0.6), 5, stemMat, s => 1.25 - 0.42 * s);
    colorTube(T, petMesh, (s, u, c) => {
      c.copy(cStemGreen).lerp(cStemRed, 0.55 * (1 - s) + 0.25 * Math.cos(u * Math.PI * 2));
    });
    group.add(petMesh);

    const fwd = v(Math.cos(az), 0.18, Math.sin(az)).normalize();

    if (mode === 'upper5') {
      // Uppermost foliose compound leaf at t=0.93 directly framing the flower head: 5 broad oblong-lanceolate leaflets
      const specs = [
        [0, 1.0, 0.10, 0, 1.0],
        [0.62, 0.88, 0.04, 0.12, 0.65],
        [-0.62, 0.86, 0.04, -0.12, 0.65],
        [1.18, 0.72, -0.02, 0.15, 0.25],
        [-1.18, 0.70, -0.02, -0.15, 0.25]
      ];
      for (let k = 0; k < specs.length; k++) {
        const [ang, lMul, lift, asy, pT] = specs[k];
        const attach = p1.clone().lerp(p2, pT);
        const lDir = fwd.clone().applyAxisAngle(Y, ang).add(v(0, lift, 0)).normalize();
        const bLen = scale * 0.76 * lMul;
        const bWid = bLen * 0.235;
        addPeonyLeaflet(T, leafBuilder, attach, lDir, lDir.clone().cross(Y), bLen, bWid, {
          arch: 0.26 + 0.04 * k,
          fold: 0.16,
          twist: (rnd(idx * 17 + k) - 0.5) * 0.35,
          asym: asy,
          seed: idx * 13 + k * 3.1
        });
      }
      return;
    }

    if (mode === 'ternate6' || mode === 'ternate7') {
      // Upper-middle compound leaves (6 or 7 large leaflets on 3 secondary rachillae)
      const branches = [
        [0, 0.24, 1.0],
        [0.88, 0.18, 0.88],
        [-0.88, 0.18, 0.86]
      ];
      for (let bIdx = 0; bIdx < branches.length; bIdx++) {
        const [bAng, rFactor, sz] = branches[bIdx];
        const bDir = fwd.clone().applyAxisAngle(Y, bAng).add(v(0, bIdx === 0 ? 0.04 : -0.04, 0)).normalize();
        const rLen = scale * rFactor;
        const rEnd = p2.clone().addScaledVector(bDir, rLen);
        const rCurve = new T.CatmullRomCurve3([p2, p2.clone().addScaledVector(bDir, rLen * 0.5).add(v(0, 0.02, 0)), rEnd]);
        const rMesh = taperTube(T, rCurve, 5, 0.015 * Math.sqrt(scale * 0.6), 4, stemMat, s => 1.0 - 0.3 * s);
        colorTube(T, rMesh, (s, u, c) => c.copy(cStemGreen).lerp(cStemRed, 0.45));
        group.add(rMesh);

        const subSpecs = bIdx === 0
          ? (mode === 'ternate7'
            ? [[0, 1.0, 1.0, 0], [0.62, 0.72, 0.84, 0.14], [-0.62, 0.72, 0.82, -0.14]]
            : [[0, 1.0, 1.0, 0], [0.58, 0.75, 0.84, 0.14]])
          : [[0, 1.0, 0.94, bIdx === 1 ? -0.08 : 0.08], [(bIdx === 1 ? 0.64 : -0.64), 0.65, 0.78, bIdx === 1 ? 0.16 : -0.16]];
        for (let m = 0; m < subSpecs.length; m++) {
          const [sAng, posT, sMul, asy] = subSpecs[m];
          const attach = p2.clone().lerp(rEnd, posT);
          const lDir = bDir.clone().applyAxisAngle(Y, sAng).add(v(0, 0.08 - 0.04 * m, 0)).normalize();
          const bLen = scale * 0.64 * sz * sMul;
          const bWid = bLen * 0.235;
          addPeonyLeaflet(T, leafBuilder, attach, lDir, lDir.clone().cross(Y), bLen, bWid, {
            arch: 0.30 + 0.05 * m,
            fold: 0.16,
            twist: (rnd(idx * 23 + bIdx * 5 + m) - 0.5) * 0.42,
            asym: asy,
            seed: idx * 19 + bIdx * 7 + m
          });
        }
      }
      return;
    }

    // Lower & middle leaves: true biternate (3 primary rachillae, each bearing 3 large oblong-lanceolate leaflets = 9 leaflets)
    const primary = [
      [0, 0.27, 1.0, 0.02],
      [0.92, 0.21, 0.90, -0.05],
      [-0.92, 0.21, 0.88, -0.05]
    ];
    for (let bIdx = 0; bIdx < primary.length; bIdx++) {
      const [bAng, rFactor, sz, pitch] = primary[bIdx];
      const bDir = fwd.clone().applyAxisAngle(Y, bAng).add(v(0, pitch, 0)).normalize();
      const rLen = scale * rFactor;
      const rMid = p2.clone().addScaledVector(bDir, rLen * 0.52).add(v(0, 0.02, 0));
      const rEnd = p2.clone().addScaledVector(bDir, rLen);
      const rMesh = taperTube(T, new T.CatmullRomCurve3([p2, rMid, rEnd]), 5, 0.016 * Math.sqrt(scale * 0.6), 4, stemMat, s => 1.05 - 0.35 * s);
      colorTube(T, rMesh, (s, u, c) => c.copy(cStemGreen).lerp(cStemRed, 0.42 + 0.2 * (1 - s)));
      group.add(rMesh);

      // Terminal leaflet (10-12cm) + 2 spreading lateral leaflets (8-10cm) per secondary rachis
      const triad = [
        [0, 1.0, 1.0, 0, 0],
        [0.72, 0.78, 0.85, 0.14, 1],
        [-0.70, 0.68, 0.82, -0.14, -1]
      ];
      for (let m = 0; m < triad.length; m++) {
        const [sAng, posT, sMul, asy, lSide] = triad[m];
        const attach = bIdx > 0 && m === 2 ? rMid : p2.clone().lerp(rEnd, posT);
        const lDir = bDir.clone()
          .applyAxisAngle(Y, sAng + 0.10 * (rnd(idx * 11 + bIdx * 3 + m) - 0.5))
          .add(v(0, 0.10 - 0.04 * Math.abs(lSide), 0))
          .normalize();
        const bLen = scale * 0.60 * sz * sMul;
        const bWid = bLen * (m === 0 ? 0.24 : 0.23);
        addPeonyLeaflet(T, leafBuilder, attach, lDir, lDir.clone().cross(Y), bLen, bWid, {
          arch: 0.32 + 0.08 * (rnd(idx * 7 + m) - 0.3),
          fold: 0.16,
          twist: (rnd(idx * 29 + bIdx * 7 + m) - 0.5) * 0.45,
          asym: asy,
          lobeSide: bIdx === 0 && m === 0 ? 1 : 0,
          seed: idx * 31 + bIdx * 9 + m * 2.3
        });
      }
    }
  }

  // 8 compound leaves from lower stem right up to the flower neck
  const leafConfigs = [
    [0.14, 0.38, 2.04, 'biternate'],
    [0.25, 2.65, 2.18, 'biternate'],
    [0.37, 4.85, 2.14, 'biternate'],
    [0.49, 1.25, 2.02, 'biternate'],
    [0.61, 3.58, 1.88, 'biternate'],
    [0.73, 5.72, 1.68, 'ternate7'],
    [0.84, 1.95, 1.48, 'ternate6'],
    [0.93, 4.15, 1.26, 'upper5']
  ];
  for (let i = 0; i < leafConfigs.length; i++) {
    const [tN, az, sc, mode] = leafConfigs[i];
    buildCompoundLeaf(i + 1, tN, az, sc * (mode === 'upper5' ? 1.0 : 1.12), mode); // v2: fuller foliage
  }

  // ---- 3. Lateral Pedicel, Bract Leaves & Globular Side Bud ('sideBud') ----
  const pedBase = stem.getPointAt(0.71);
  const pedMid = pedBase.clone().add(v(-0.28, 0.46, 0.18));
  const sideBudTip = pedBase.clone().add(v(-0.54, 0.96, 0.34));
  const pedCurve = new T.CatmullRomCurve3([pedBase, pedMid, sideBudTip]);
  const pedMesh = taperTube(T, pedCurve, 14, 0.029, 6, stemMat, s => 1.0 - 0.22 * s + 0.16 * smooth(0.85, 1.0, s));
  colorTube(T, pedMesh, (s, u, c) => c.copy(cStemGreen).lerp(cStemRed, 0.35 + 0.42 * s));
  group.add(pedMesh);

  // Ternate bract leaf at middle of lateral pedicel + simple bract leaf near sideBud
  const pedBractPos1 = pedCurve.getPointAt(0.44);
  const pedBractFwd = v(-0.74, 0.38, 0.46).normalize();
  const pedTriad = [[0, 0.88], [0.68, 0.68], [-0.68, 0.66]];
  for (let k = 0; k < 3; k++) {
    const [ang, len] = pedTriad[k];
    const dir = pedBractFwd.clone().applyAxisAngle(Y, ang).normalize();
    addPeonyLeaflet(T, leafBuilder, pedBractPos1, dir, dir.clone().cross(Y), len, len * 0.23, {
      arch: 0.28,
      fold: 0.15,
      twist: 0.15 * (k - 1),
      seed: 91.7 + k * 4.1
    });
  }
  const pedBractPos2 = pedCurve.getPointAt(0.80);
  const pedBractDir2 = v(-0.42, 0.55, 0.68).normalize();
  addPeonyLeaflet(T, leafBuilder, pedBractPos2, pedBractDir2, pedBractDir2.clone().cross(Y), 0.66, 0.15, {
    arch: 0.26,
    fold: 0.15,
    twist: -0.18,
    seed: 105.3
  });

  // Add all 67 merged leaflets in one draw call
  group.add(leafBuilder.mesh(T, leafMat));

  // Mount 'sideBud' group exactly at sideBudTip
  const sideBud = new T.Group();
  sideBud.name = 'sideBud';
  sideBud.position.copy(sideBudTip);
  sideBud.quaternion.setFromUnitVectors(Y, pedCurve.getTangentAt(1).normalize());
  group.userData.sideBudTip = sideBudTip.clone();
  group.add(sideBud);

  const sbRec = revolve(
    T,
    [[0, -0.05], [0.035, -0.04], [0.072, -0.01], [0.088, 0.02], [0.055, 0.04], [0, 0.04]],
    10,
    stemMat
  );
  colorTube(T, sbRec, (s, u, c) => c.copy(cStemGreen).lerp(cStemRed, 0.55));
  sideBud.add(sbRec);

  const sbSepals = shellBatch(T, 4, 6, 4, sepalMat, 0.88);
  const sbPetals = shellBatch(T, 10, 6, 4, petalMat, 0.92);
  sideBud.add(sbSepals.mesh);
  sideBud.add(sbPetals.mesh);

  // ---- 4. Main Flower Head ('head') Mounted at Stem Tip ----
  const stemTip = stem.getPointAt(1);
  group.userData.stemTip = stemTip.clone();

  const head = new T.Group();
  head.name = 'head';
  head.position.copy(stemTip);
  head.quaternion.setFromUnitVectors(Y, stem.getTangentAt(1).normalize());
  group.add(head);

  // Herbaceous receptacle at base of flower head (y from -0.13 to +0.05, well above > -0.4)
  const recMesh = revolve(
    T,
    [[0, -0.13], [0.062, -0.11], [0.125, -0.05], [0.155, 0.0], [0.115, 0.04], [0, 0.05]],
    14,
    stemMat
  );
  colorTube(T, recMesh, (s, u, c) => c.copy(cStemGreen).lerp(cStemRed, 0.52));
  head.add(recMesh);

  // 6 Sepals: clasp lower half of closed bud, fold back under guard saucer in bloom
  const N_SEP = 6;
  const sepalBatch = shellBatch(T, N_SEP, 6, 5, sepalMat, 0.86);
  head.add(sepalBatch.mesh);

  // 8 Very Broad Rounded Guard Petals (Sarah Bernhardt outer saucer/bowl, high-res 10x10 for smooth wavy rims)
  const N_GUARD = 8;
  const guardBatch = shellBatch(T, N_GUARD, 10, 10, petalMat, 0.93);
  head.add(guardBatch.mesh);

  // 96 Narrow, Crinkled, Notched Inner Crown Petals forming the high-domed fluffy hydrangea-like crown
  const N_INNER = 84; // v2: fewer but broader petaloids -> soft rounded ruffles instead of spiky tips
  const innerBatch = shellBatch(T, N_INNER, 7, 6, petalMat, 0.91);
  head.add(innerBatch.mesh);

  const GOLDEN = 2.399963229728653;

  const sepalDefs = [];
  for (let k = 0; k < N_SEP; k++) {
    const foliose = k < 2;
    sepalDefs.push({
      q: k / (N_SEP - 1),
      az: k * (Math.PI * 2 / N_SEP) + 0.16 * (rnd(k + 51) - 0.5),
      L: foliose ? 0.45 : 0.35 + 0.04 * rnd(k + 61),
      W: foliose ? 0.17 : 0.21 + 0.03 * rnd(k + 71),
      foliose,
      seed: rnd(k + 81) * 6.28
    });
  }

  // 8 Guard Petals: 3 inner-guard cup petals + 5 outer-guard saucer petals, very broad & rounded
  const guardDefs = [];
  for (let k = 0; k < N_GUARD; k++) {
    const uq = k / (N_GUARD - 1);
    const r1 = rnd(k * 7 + 101);
    const r2 = rnd(k * 13 + 103);
    const r3 = rnd(k * 19 + 107);
    // Evenly distributed around the circumference in 2 staggered rings (3 + 5) so the saucer is balanced
    const ringAz = k < 3
      ? (k / 3) * Math.PI * 2 + 0.28 + 0.18 * (r1 - 0.5)
      : ((k - 3) / 5) * Math.PI * 2 + 0.16 * (r1 - 0.5);
    guardDefs.push({
      uq,
      az: ringAz,
      r1,
      r2,
      r3,
      L: mix(0.70, 0.78, uq) * (0.95 + 0.10 * r1),
      W: mix(0.56, 0.65, uq) * (0.94 + 0.12 * r2),
      r0: mix(0.155, 0.215, uq),
      h0: mix(0.01, -0.045, uq),
      cup: mix(0.36, 0.26, uq),
      waveAmp: 0.055 + 0.035 * r3,
      waveFreq: 1.5 + 0.5 * Math.floor(r1 * 2),
      twist: 0.12 * (r2 - 0.5),
      seed: r3 * 6.283
    });
  }

  // Smooth 3D multi-cluster tuft field: creates 5-6 irregular sub-domes (hydrangea-like mounds) without crossing adjacent shells
  const tuftField = (az, uq) =>
    0.42 * Math.sin(az * 3 + 0.5 + uq * 1.4) +
    0.36 * Math.cos(az * 5 - 1.2 - uq * 1.8) +
    0.22 * Math.sin(az * 2 + 2.1);

  const innerDefs = [];
  for (let k = 0; k < N_INNER; k++) {
    const uq = k / (N_INNER - 1);
    const r1 = rnd(k * 11 + 201);
    const r2 = rnd(k * 17 + 203);
    const r3 = rnd(k * 23 + 209);
    const r4 = rnd(k * 29 + 211);
    const r5 = rnd(k * 37 + 223);

    // Azimuthal fascicle clustering + strong angular perturbation to break concentric rings
    const rawAz = k * GOLDEN + 0.52 * (r1 - 0.5) + 0.24 * Math.sin(k * 1.2566 + r2 * 3.14);
    const tf = tuftField(rawAz, uq);

    // Narrower, shorter, varied inner petaloids (ribbon-like staminodal petaloids mixed with ruffled crown blades)
    const widthMul = r2 < 0.32 ? 0.86 : r2 > 0.76 ? 1.16 : 1.0;
    const W = mix(0.112, 0.215, Math.pow(uq, 0.72)) * widthMul;

    // Strong per-petal length variation (0.72x to 1.26x) + tuft modulation -> uneven, bumpy crown surface with deep shadow pockets
    const lenMul = 0.72 + 0.54 * r1 + 0.12 * tf;
    const L = mix(0.36, 0.53, Math.pow(uq, 0.65)) * clamp(lenMul, 0.70, 1.28);

    // Steeply domed receptacle profile so the center crown towers high above the guard saucer
    const r0 = mix(0.018, 0.152, Math.pow(uq, 0.86)) * (1 + 0.07 * tf);
    const h0 = mix(0.285, 0.035, Math.pow(uq, 0.76)) + 0.042 * tf + 0.055 * (r3 - 0.5) * (1 - 0.35 * uq);

    innerDefs.push({
      uq,
      az: rawAz,
      tf,
      r1,
      r2,
      r3,
      r4,
      r5,
      L,
      W,
      r0,
      h0,
      lenMul,
      // Cup direction alternates on some inner petaloids so they look crumpled/tousled instead of concentric bowls
      cupSign: r5 < 0.28 ? -0.45 : 1.0,
      cup: mix(0.36, 0.24, uq),
      // Nyquist-safe ruffle frequency (1.2 to 2.0 cycles across nv=6) -> soft fleshy folds, never jagged paper creases
      pleatAmp: (0.09 + 0.07 * r3) * (1.2 - 0.3 * uq),
      pleatFreq: 1.25 + 0.75 * r4,
      // Irregular soft apical notches (缺刻): 2 or 3 rounded lobes at the tip
      notchDepth: 0.035 + 0.045 * r2,
      notchFreq: r1 > 0.45 ? 2.0 : 1.0,
      notchAsym: 0.55 * (r3 - 0.5),
      // Strong S-curve and axial twist in bloom so petal tips point in varied directions
      sBend: (0.16 + 0.16 * r3) * (r4 > 0.48 ? 1 : -1),
      twist: 0.48 * (r4 - 0.5) * (1.25 - 0.4 * uq),
      skew: 0.2 * (r5 - 0.5),
      staminodeHint: k < 58 && r4 > 0.80 ? 1 : 0,
      seed: r1 * 6.283 + k * 0.41
    });
  }

  let opening = clamp(opts.opening ?? meta.defaultOpening, 0, 1);
  let color = opts.color ?? 'pink';

  const cHeart = new T.Color();
  const cInner = new T.Color();
  const cMid   = new T.Color();
  const cGuard = new T.Color();
  const cEdge  = new T.Color();
  const cBud   = new T.Color();
  const cBack  = new T.Color();
  const cStam  = new T.Color();
  const cSepG  = new T.Color(0x36541f);
  const cSepL  = new T.Color(0x4e6c2f);
  const cSepR  = new T.Color(0x6e2630);
  const tmp    = new T.Color();
  const cBudSkin = new T.Color();
  const o3     = [0, 0, 0];

  function update() {
    const o = opening;
    const P = bloomPalette(T, PAL, color, 'guard', ['heart', 'inner', 'mid', 'guard', 'edge', 'bud', 'back']);
    cHeart.setHex(P.heart);
    cInner.setHex(P.inner);
    cMid.setHex(P.mid);
    cGuard.setHex(P.guard);
    cEdge.setHex(P.edge);
    cBud.setHex(P.bud);
    cBack.setHex(P.back);
    cStam.setHex(P.stamen);
    cBudSkin.copy(cGuard).lerp(cBud, 0.42);

    // ---- A. Side Bud (tight globular marshmallow bud with clasping sepals) ----
    const sbSwell = mix(0.96, 1.06, o);
    sbSepals.update((k, t, u, p, c) => {
      const az = k * 1.5708 + 0.35;
      const foliose = k === 0;
      const L = (foliose ? 0.32 : 0.26) * sbSwell;
      const W = (foliose ? 0.12 : 0.15) * sbSwell;
      const line = bendLine(6, L, x => mix(1.26, foliose ? 0.15 : -0.48, x), 0.06, -0.018);
      const su = 0.82 * Math.sin(u * 1.5708) + 0.18 * u;
      const s = clamp(t * (1 - 0.26 * su * su * t), 0, 1);
      line.at(s, o3);
      const hw = W * Math.sin(Math.min(1, t * 0.88 + 0.12) * 1.5708);
      const kCup = 0.22 * W * (1 - su * su);
      radialPoint(az, o3, -kCup, su * hw, p, 0.96);
      p[3] = 0.005 * (1 - 0.75 * t * t) * (1 - 0.75 * u * u);
      tmp.copy(cSepG).lerp(cSepL, 0.35 * (1 - t)).lerp(cSepR, smooth(0.55, 1.0, Math.abs(u)) * 0.75 + 0.25 * t);
      c[0] = tmp.r;
      c[1] = tmp.g;
      c[2] = tmp.b;
    });

    sbPetals.update((k, t, u, p, c) => {
      const qk = k / 9;
      const az = k * GOLDEN + 0.4;
      const r0 = mix(0.03, 0.075, qk) * sbSwell;
      const h0 = mix(0.025, -0.01, qk);
      const L = mix(0.28, 0.36, qk) * sbSwell;
      const W = mix(0.14, 0.22, qk) * sbSwell;
      const b0 = mix(0.95, 1.24, qk);
      const b1 = mix(-1.22, -1.32, qk);
      const line = bendLine(6, L, x => mix(b0, b1, x), r0, h0);
      const su = 0.85 * Math.sin(u * 1.5708) + 0.15 * u;
      const s = clamp(t * (1 - 0.32 * su * su * t), 0, 1);
      line.at(s, o3);
      const hw = W * mix(0.16, 1.0, Math.sin(Math.min(1, t) * 1.5708));
      const kCup = 0.16 * W * (1 - su * su) * Math.sin(s * Math.PI);
      radialPoint(az, o3, -kCup, su * hw, p, 0.97);
      p[3] = 0.004 * (1 - 0.78 * t * t) * (1 - 0.78 * u * u);
      tmp.copy(cHeart).lerp(cBud, 0.35 + 0.55 * qk).lerp(cGuard, smooth(0.55, 1.0, t) * 0.55).lerp(cEdge, smooth(0.82, 1.0, t) * 0.35);
      tmp.multiplyScalar(mix(0.70, 1.0, smooth(0, 0.5, t)));
      c[0] = tmp.r;
      c[1] = tmp.g;
      c[2] = tmp.b;
    });

    // ---- B. Main Head Sepals (clasp lower half of closed bud at o=0 -> fold back under guard bowl in bloom) ----
    const sepOpen = smooth(0.04, 0.48, o);
    sepalBatch.update((k, t, u, p, c) => {
      const d = sepalDefs[k];
      const eo = clamp(sepOpen * (1.05 - 0.12 * d.q), 0, 1);
      // At o=0: b0=1.32, b1=-0.62 hugs the lower hemisphere of the globular bud cleanly outside the guard petals
      const b0 = mix(1.32, 1.62 + 0.12 * d.q, eo);
      const b1 = mix(d.foliose ? -0.32 : -0.62, 2.02 + 0.16 * d.q, eo);
      const line = bendLine(7, d.L, x => mix(b0, b1, x), mix(0.112, 0.130, d.q), -0.040 - 0.014 * d.q);
      const su = 0.82 * Math.sin(u * 1.5708) + 0.18 * u;
      const s = clamp(t * (1 - (d.foliose ? 0.16 : 0.28) * su * su * t), 0, 1);
      line.at(s, o3);
      const hw = d.W * mix(0.22, 1.0, Math.sin(Math.min(1, t) * 1.5708)) * (d.foliose ? 1 - 0.35 * t * t : 1);
      const kCup = 0.20 * d.W * (1 - su * su) * (1 - 0.45 * eo);
      radialPoint(d.az, o3, -kCup, su * hw, p, mix(0.96, 0.65, eo));
      p[3] = 0.0055 * (1 - 0.72 * t * t) * (1 - 0.72 * u * u);
      tmp.copy(cSepG)
        .lerp(cSepL, (1 - t) * 0.42)
        .lerp(cSepR, smooth(0.50, 1.0, Math.abs(u)) * 0.78 + smooth(0.6, 1.0, t) * 0.32);
      c[0] = tmp.r;
      c[1] = tmp.g;
      c[2] = tmp.b;
    });

    // ---- C. 8 Broad Rounded Outer Guard Petals ----
    // o=0.0: tightly closed globular bud (b1 ~ -1.36, tips meet near apex with tiny pink seam).
    // o=0.5: open into a generous cup (D ~ 1.36) framing the compact central ball.
    // o=1.0: settle into a wide shallow saucer (D ~ 1.80) underneath the tall fluffy crown.
    guardBatch.update((k, t, u, p, c) => {
      const d = guardDefs[k];
      // Unfurl from tight bud (o=0) to cup (o=0.5)
      const cupOpen = smooth(mix(0.08, 0.02, d.uq), mix(0.50, 0.38, d.uq), o);
      // Settle from cup (o=0.5) to wide shallow bowl/saucer (o=1.0)
      const saucerSettle = smooth(0.48, 0.98, o);

      const r0 = mix(mix(0.092, 0.112, d.uq), d.r0, cupOpen);
      const h0 = mix(mix(-0.022, -0.038, d.uq), d.h0, cupOpen);
      const L  = mix(mix(0.46, 0.50, d.uq), d.L * mix(0.88, 1.04, saucerSettle), cupOpen);
      const W  = d.W * mix(0.62, 0.90, cupOpen) * mix(1.0, 1.12, saucerSettle);

      // Closed bud angles: curve all the way over the top sphere (b1 = -1.32..-1.40) so o=0 is a closed round ball!
      const b0Bud = mix(1.22, 1.32, d.uq);
      const b1Bud = mix(-1.50, -1.58, d.uq); // v2: tips meet over the apex (no pale/dark hole)

      // Cup angles at o=0.5: curved upward bowl holding the inner ball
      const b0Cup = mix(1.26, 1.46, d.uq) + 0.04 * (d.r1 - 0.5);
      const b1Cup = mix(0.44, 0.72, d.uq) + 0.05 * (d.r2 - 0.5);

      // Saucer angles at o=1.0: wide shallow saucer beneath the tall crown
      const b0Saucer = mix(1.44, 1.66, d.uq) + 0.05 * (d.r1 - 0.5);
      const b1Saucer = mix(1.06, 1.38, d.uq) + 0.06 * (d.r2 - 0.5);

      const b0 = mix(b0Bud, mix(b0Cup, b0Saucer, saucerSettle), cupOpen);
      const b1 = mix(b1Bud, mix(b1Cup, b1Saucer, saucerSettle), cupOpen);

      const line = bendLine(
        9,
        L,
        x => mix(b0, b1, x) - 0.14 * cupOpen * Math.sin(x * Math.PI),
        r0,
        h0
      );

      // C1-rounded semi-elliptical fan coordinate mapping: eliminates sharp corners at (t=1, u=±1)
      const su = 0.84 * Math.sin(u * 1.5708) + 0.16 * u;
      const su2 = su * su;
      const softMarginWave = 0.025 * cupOpen * Math.cos(u * d.waveFreq * Math.PI + d.seed) * t * t;
      const s = clamp(t * (1 - 0.36 * su2 * smooth(0.12, 1.0, t)) + softMarginWave * (1 - 0.5 * su2), 0, 1);
      line.at(s, o3);

      // Smooth rounded obovate half-width with zero sharp corner
      const hw = W * mix(0.14, 1.0, Math.sin(Math.min(1, t) * 1.5708));

      // Soft spoon cupping + gentle rounded margin undulation
      const cupDepth = mix(0.13, d.cup * (1 - 0.25 * saucerSettle), cupOpen) * W * (1 - su2) * Math.sin(Math.pow(s, 0.75) * Math.PI);
      const rimWave = d.waveAmp * W * cupOpen * Math.sin(u * d.waveFreq * Math.PI + d.seed) * smooth(0.35, 1.0, t) * (0.25 + 0.75 * su2);
      const nOff = -cupDepth + rimWave;

      const wrap = mix(0.98, mix(0.72, 0.48, saucerSettle), cupOpen);
      radialPoint(d.az + d.twist * cupOpen * s, o3, nOff, su * hw, p, wrap);
      if (p[1] < -0.22) p[1] = -0.22;
      // Feather thickness to 0.0008 at outer edge so rim never looks like a cut cardboard slab
      p[3] = (0.0008 + 0.0044 * (1 - 0.82 * t * t) * (1 - 0.82 * u * u));

      // Guard coloring: lighter medium pink body with deep rose base and silvery-blush margin edging
      const rimDist = smooth(0.72, 1.0, t) * (0.55 + 0.45 * su2) + smooth(0.82, 1.0, Math.abs(u)) * smooth(0.35, 1.0, t) * 0.45;
      const basalAO = mix(0.64, 1.0, smooth(0.0, 0.42, t)) * mix(0.86, 1.0, cupOpen);
      tmp.copy(cGuard)
        .lerp(cMid, (1 - d.uq) * 0.28 * (1 - t))
        .lerp(cHeart, Math.exp(-t * 6.0) * 0.52)
        .lerp(cBud, (1 - cupOpen) * 0.42)
        .lerp(cEdge, clamp(rimDist, 0, 1) * 0.70 * cupOpen);

      const silkVein = 0.035 * Math.sin(u * 22 + t * 3 + d.seed) * smooth(0.15, 0.85, t);
      tmp.multiplyScalar(basalAO * (1 - silkVein));
      c[0] = tmp.r;
      c[1] = tmp.g;
      c[2] = tmp.b;
    });

    // ---- D. 96 Narrow, Crinkled, Notched Inner Crown Petals ----
    // Phase 1 (o in 0..0.5): stays gathered as a compact round central ball (D ~ 0.82 = 0.60 * guard cup).
    // Phase 2 (o in 0.5..1.0): unfurls and puffs into a high-domed (H ~ 0.80 = 0.45 * flower D), chaotic hydrangea crown!
    const ballExpand = smooth(0.04, 0.50, o);
    const crownPuff  = smooth(0.50, 1.0, o);

    innerBatch.update((k, t, u, p, c) => {
      const d = innerDefs[k];
      // Delayed opening so at o=0.5 almost the entire inner crown is still in its compact ball state!
      const startO = mix(0.56, 0.43, Math.pow(d.uq, 0.85));
      const endO   = mix(0.99, 0.82, Math.pow(d.uq, 0.80));
      const eo     = smooth(startO, endO, o);

      // Base radius & height: nested sphere in bud/half-open -> tall domed receptacle in full bloom
      const r0Bud  = mix(0.015, 0.084, Math.pow(d.uq, 0.85));
      const h0Bud  = mix(0.055, -0.015, Math.pow(d.uq, 0.85));
      const r0Ball = mix(0.022, 0.158, Math.pow(d.uq, 0.84));
      const h0Ball = mix(0.145, 0.008, Math.pow(d.uq, 0.80));

      const r0 = mix(mix(r0Bud, r0Ball, ballExpand), d.r0, eo);
      const h0 = mix(mix(h0Bud, h0Ball, ballExpand), d.h0 + 0.035 * crownPuff * (1 - 0.5 * d.uq), eo);

      // Length & width: uniform in closed ball so layers nest cleanly -> strongly varied in bloom to break rings
      const LBud  = mix(0.24, 0.42, Math.pow(d.uq, 0.80));
      const LBall = mix(0.30, 0.51, Math.pow(d.uq, 0.78));
      const L     = mix(mix(LBud, LBall, ballExpand), d.L, eo);
      const W     = d.W * mix(0.58, 0.76, ballExpand) * mix(1.0, 1.25, eo);

      // Inclination angles:
      // At o=0: tight inner sphere (b1 = -1.25..-1.38)
      // At o=0.5: larger compact central ball of diameter ~0.82 (b0 = 0.55..1.24, b1 = -1.12..-0.54)
      // At o=1.0: tall puffy hemisphere crown (b0 = 0.08..1.04, b1 = 0.04..0.86) with tuft & S-bend perturbations
      const b0Bud  = mix(0.65, 1.18, Math.pow(d.uq, 0.80));
      const b1Bud  = mix(-1.25, -1.38, d.uq);
      const b0Ball = mix(0.56, 1.24, Math.pow(d.uq, 0.76));
      const b1Ball = mix(-1.12, -0.54, Math.pow(d.uq, 0.84));

      const tuftTilt = 0.14 * d.tf * eo;
      const b0Open = mix(0.08, 1.04, Math.pow(d.uq, 0.78)) + tuftTilt + 0.08 * (d.r2 - 0.5) * eo;
      const b1Open = mix(0.04, 0.84, Math.pow(d.uq, 0.78)) + tuftTilt + 0.14 * (d.r3 - 0.5) * eo;

      const b0 = mix(mix(b0Bud, b0Ball, ballExpand), b0Open, eo);
      const b1 = mix(mix(b1Bud, b1Ball, ballExpand), b1Open, eo);

      // Longitudinal S-crinkle / buckling along the inner petaloid in bloom
      const sCrinkle = d.sBend * eo;
      const line = bendLine(
        7,
        L,
        x => mix(b0, b1, x) + sCrinkle * Math.sin(x * Math.PI * 1.65),
        r0,
        h0
      );

      // C1-rounded fan coordinates + soft irregular apical notches (细碎缺刻但柔软)
      const su = 0.84 * Math.sin(u * 1.5708) + 0.16 * u;
      const su2 = su * su;
      const au = Math.abs(u);

      // Soft multi-lobed apical indentation (2 or 3 uneven rounded tongues at the tip, smooth across nv=6)
      const notchWave = 0.5 + 0.5 * Math.cos((u * d.notchFreq + d.notchAsym) * Math.PI);
      const notch = d.notchDepth * eo * notchWave * (1 - 0.45 * su2) * smooth(0.42, 1.0, t);
      const s = clamp(t * (1 - 0.46 * su2 * smooth(0.3, 1.0, t) - notch), 0, 1); // v2: semicircular rounded tip
      line.at(s, o3);

      // Narrow claw expanding to ruffled upper fan
      const hw = W * mix(0.12, 1.0, Math.pow(Math.sin(Math.min(1, t) * 1.5708), 0.82));

      // Cup curvature + Nyquist-safe soft longitudinal ruffles/pleats
      const cup = mix(0.15, d.cup * d.cupSign, eo) * W * (1 - su2) * Math.sin(s * Math.PI);
      const pleatWave = Math.sin(u * d.pleatFreq * Math.PI + s * 2.2 + d.seed);
      const pleat = d.pleatAmp * W * mix(0.15, 1.0, eo) * pleatWave * smooth(0.18, 1.0, t) * (0.3 + 0.7 * au);
      const nOff = -cup + pleat;

      // Wrap transitions from tight sphere wrap (0.96) in bud/ball to twisted 3D local blades (0.18..0.38) in bloom
      const wrap = mix(0.96, mix(0.16, 0.38, d.uq), eo);
      const azTwist = d.twist * eo * smooth(0.25, 1.0, s);
      const latSkew = d.skew * eo * W * s * s;
      radialPoint(d.az + azTwist, o3, nOff, su * hw + latSkew, p, wrap);
      if (p[1] < -0.20) p[1] = -0.20;
      p[3] = (0.0007 + 0.0033 * (1 - 0.80 * t * t) * (1 - 0.80 * u * u));

      // Deep layered crown coloring: dark crimson-rose crevices -> rich deep pink body -> silvery-blush margin edging
      const creviceAO = mix(0.42, 1.0, smooth(0.0, 0.58, t))
        * mix(0.72, 1.0, clamp((d.lenMul - 0.72) / 0.45, 0, 1) * eo + (1 - eo) * 0.65);
      const pleatShade = 1 + 0.10 * pleatWave * eo * smooth(0.25, 0.95, t);
      const marginRim = (smooth(0.75, 1.0, t) * (0.65 + 0.35 * notchWave) + smooth(0.80, 1.0, au) * smooth(0.40, 1.0, t) * 0.45)
        * eo;

      tmp.copy(cHeart)
        .lerp(cInner, smooth(0.08, 0.75, t) * 0.78 + d.uq * 0.22)
        .lerp(cMid, smooth(0.55, 1.0, d.uq) * 0.42 * smooth(0.2, 0.9, t))
        .lerp(cBudSkin, (1 - eo) * mix(0.75, 0.45, ballExpand))
        .lerp(cEdge, clamp(marginRim, 0, 1) * 0.36);

      if (d.staminodeHint) {
        const stamGlow = smooth(0.76, 1.0, au) * smooth(0.18, 0.62, t) * (1 - smooth(0.62, 0.92, t)) * eo * 0.55;
        tmp.lerp(cStam, stamGlow);
      }

      tmp.multiplyScalar(creviceAO * pleatShade);
      c[0] = tmp.r;
      c[1] = tmp.g;
      c[2] = tmp.b;
    });
  }

  update();

  return {
    group,
    setOpening(x) {
      opening = clamp(+x || 0, 0, 1);
      update();
    },
    setColor(id) {
      color = id;
      update();
    },
    getState() {
      return { opening, color };
    },
    stats() {
      return { triangles: triCount(group) };
    },
    dispose() {
      disposeAll(group);
    }
  };
}
