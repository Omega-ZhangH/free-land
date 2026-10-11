// 器皿与场景：全部程序化生成（单位：厘米）
// 每个器皿返回：{ group, height(入口高度), openR(入口可插半径), innerR(y), bottomY, insertLen, kenzan, size, name }
import * as THREE from 'three';
import { bambooTextures, ceramicTextures, rattanTextures, woodTextures, linenTextures } from './textures.js';

const V2 = (x, y) => new THREE.Vector2(x, y);
function interp(pts) { // [[y, r], ...] 按 y 升序
  return y => {
    if (y <= pts[0][0]) return pts[0][1];
    for (let i = 1; i < pts.length; i++) if (y <= pts[i][0]) {
      const [y0, r0] = pts[i - 1], [y1, r1] = pts[i];
      return r0 + (r1 - r0) * (y - y0) / (y1 - y0);
    }
    return pts[pts.length - 1][1];
  };
}
/** 水的质量（g）：按内壁轮廓 innerR(y) 积分 π r² dy */
export function waterMass(v, y1) {
  if (!v.innerR || y1 <= v.bottomY) return 0;
  let m = 0; const n = 40, h = (y1 - v.bottomY) / n;
  for (let i = 0; i < n; i++) { const r = v.innerR(v.bottomY + (i + 0.5) * h); m += Math.PI * r * r * h; }
  return m;
}
/** 器皿独占的纹理（clone 出来的）打标记，切换器皿时 disposeVessel 只释放这些，共享纹理不动 */
const own = t => { t.userData.owned = true; t.needsUpdate = true; return t; };
/** 释放器皿：几何、材质（每次 build 都新建，不共享）以及 own() 标记过的纹理 */
export function disposeVessel(v) {
  if (!v?.group) return;
  const mats = new Set();
  v.group.traverse(o => {
    if (o.geometry) o.geometry.dispose();
    if (o.isInstancedMesh) o.dispose();
    if (o.material) [].concat(o.material).forEach(m => mats.add(m));
  });
  for (const m of mats) {
    for (const k of Object.keys(m)) { const t = m[k]; if (t && t.isTexture && t.userData?.owned) t.dispose(); }
    m.dispose();
  }
  v.group.removeFromParent();
}
function shadowAll(g) { g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); return g; }

function bambooTube(H, R, nodes, name) {
  const wall = 0.42;
  const g = new THREE.Group();
  const t = bambooTextures();
  const map = own(t.map.clone()); map.repeat.set(2, 1);
  const nrm = own(t.normal.clone()); nrm.repeat.set(2, 1);
  const skin = new THREE.MeshPhysicalMaterial({ map, normalMap: nrm, normalScale: new THREE.Vector2(0.4, 0.4), roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.4 });
  const inner = new THREE.MeshStandardMaterial({ color: 0xd8c597, roughness: 0.9, side: THREE.BackSide });
  // 外壁：节处略鼓
  const prof = [];
  const steps = 80;
  for (let i = 0; i <= steps; i++) {
    const y = (i / steps) * H;
    let r = R * (1.02 - 0.02 * y / H);
    for (const ny of nodes) r += 0.22 * Math.exp(-Math.pow((y - ny) / 0.35, 2));
    prof.push(V2(r, y));
  }
  const outer = new THREE.Mesh(new THREE.LatheGeometry(prof, 56), skin);
  const innerM = new THREE.Mesh(new THREE.CylinderGeometry(R - wall, R - wall, H - 1.2, 56, 1, true), inner);
  innerM.position.y = H / 2 + 0.6;
  const rim = new THREE.Mesh(new THREE.RingGeometry(R - wall, R * 1.0, 56, 1), new THREE.MeshStandardMaterial({ color: 0xe8d8b0, roughness: 0.75, side: THREE.DoubleSide }));
  rim.rotation.x = -Math.PI / 2; rim.position.y = H;
  const bottom = new THREE.Mesh(new THREE.CircleGeometry(R - wall, 40), new THREE.MeshStandardMaterial({ color: 0x5f4b2c, roughness: 1 }));
  bottom.rotation.x = -Math.PI / 2; bottom.position.y = 1.2;
  // 节上一圈深色细线
  for (const ny of nodes) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(R * 1.035, 0.07, 8, 64), new THREE.MeshStandardMaterial({ color: 0x6e5a32, roughness: 0.6 }));
    ring.rotation.x = Math.PI / 2; ring.position.y = ny + 0.25;
    g.add(ring);
  }
  // 水面
  const water = new THREE.Mesh(new THREE.CircleGeometry(R - wall - 0.02, 40), new THREE.MeshPhysicalMaterial({ color: 0x3a4a3a, roughness: 0.05, metalness: 0, transparent: true, opacity: 0.85 }));
  water.rotation.x = -Math.PI / 2; water.position.y = H * 0.7;
  water.receiveShadow = true;
  g.add(outer, innerM, rim, bottom, water);
  const ir = R - wall;
  const waterMax = H * 0.9;
  const setWater = f => { const y = 1.2 + f * (waterMax - 1.2); water.position.y = y; water.visible = f > 0.01; return y; };
  return { group: shadowAll(g), height: H, openR: ir - 0.45, innerR: () => ir, bottomY: 1.2, insertLen: Math.min(H * 0.7, 22), kenzan: null, size: H + 2 * R, name,
    mass: Math.round(H * 11), baseR: R * 1.02, waterMax, setWater };
}
export const buildBamboo = () => bambooTube(25, 4.6, [1.0, 15.5], '竹筒');
export const buildTallBamboo = () => bambooTube(40, 4.1, [1.0, 13.5, 29], '高竹筒');

export function buildCeramic() {
  const H = 22;
  const outerP = [[0, 0], [3.6, 0], [4.0, 0.4], [5.6, 3], [6.5, 7.5], [6.2, 12], [4.4, 16.5], [3.0, 19.2], [3.1, 21.2], [3.6, 22]];
  const innerP = [[3.15, 22], [2.6, 21.0], [2.5, 19.2], [3.8, 16.5], [5.6, 12], [5.9, 7.5], [5.0, 3], [0, 1.2]];
  const pts = [...outerP, ...innerP].map(([r, y]) => V2(r, y));
  const spline = new THREE.SplineCurve(pts);
  const geo = new THREE.LatheGeometry(spline.getPoints(120), 96);
  geo.computeVertexNormals();
  const t = ceramicTextures();
  const mat = new THREE.MeshPhysicalMaterial({ map: t.map, normalMap: t.normal, normalScale: new THREE.Vector2(0.3, 0.3), color: 0xf0e8dc, roughness: 0.35, clearcoat: 0.8, clearcoatRoughness: 0.15, side: THREE.DoubleSide });
  const body = new THREE.Mesh(geo, mat);
  const foot = new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [3.62, 0], [4.02, 0.4], [4.7, 1.3]].map(([r, y]) => V2(r, y)), 96), new THREE.MeshStandardMaterial({ color: 0xa88866, roughness: 0.95 }));
  foot.position.y = 0.01;
  const g = new THREE.Group(); g.add(body, foot);
  const innerR = interp([[1.2, 0.5], [3, 5.0], [7.5, 5.9], [12, 5.6], [16.5, 3.8], [19.2, 2.5], [21, 2.6], [22, 3.15]]);
  const water = new THREE.Mesh(new THREE.CircleGeometry(1, 48), new THREE.MeshPhysicalMaterial({ color: 0x34403a, roughness: 0.05, transparent: true, opacity: 0.85 }));
  water.rotation.x = -Math.PI / 2; g.add(water);
  const waterMax = 19;
  const setWater = f => { const y = 1.4 + f * (waterMax - 1.4); water.position.y = y; const r = innerR(y) - 0.05; water.scale.set(r, r, 1); water.visible = f > 0.01; return y; };
  return { group: shadowAll(g), height: H, openR: 2.15, innerR, bottomY: 1.4, insertLen: 15, kenzan: null, size: H + 13, name: '陶瓶',
    mass: 950, baseR: 4.0, waterMax, setWater };
}

// 浅水盘 + 剑山
export function buildSuiban() {
  const R = 16, H = 5;
  const g = new THREE.Group();
  const t = ceramicTextures();
  const map = own(t.map.clone()); map.repeat.set(3, 1);
  const prof = [[0, 0], [12.5, 0], [13, 0.3], [13.4, 0.8], [15.6, 4.6], [16, 5], [15.6, 5.2], [15.1, 5.0], [13.1, 1.3], [12.5, 1.0], [0, 1.0]];
  const mat = new THREE.MeshPhysicalMaterial({ map, color: 0x5b6670, roughness: 0.3, clearcoat: 0.9, clearcoatRoughness: 0.1, side: THREE.DoubleSide });
  const body = new THREE.Mesh(new THREE.LatheGeometry(new THREE.SplineCurve(prof.map(([r, y]) => V2(r, y))).getPoints(80), 112), mat);
  g.add(body);
  // 剑山：铅座 + 针（实例化）
  const KR = 4.2, baseY = 1.0, baseH = 0.9, pinH = 1.6;
  const lead = new THREE.Mesh(new THREE.CylinderGeometry(KR, KR + 0.1, baseH, 64), new THREE.MeshStandardMaterial({ color: 0x5d6064, roughness: 0.45, metalness: 0.8 }));
  lead.position.y = baseY + baseH / 2;
  g.add(lead);
  const pitch = 0.5, pins = [];
  for (let x = -KR; x <= KR; x += pitch) for (let z = -KR; z <= KR; z += pitch * 0.866) {
    const xo = x + (Math.round(z / (pitch * 0.866)) % 2 ? pitch / 2 : 0);
    if (Math.hypot(xo, z) < KR - 0.25) pins.push([xo, z]);
  }
  const pinGeo = new THREE.CylinderGeometry(0.035, 0.05, pinH, 5, 1); pinGeo.translate(0, pinH / 2, 0);
  const pm = new THREE.InstancedMesh(pinGeo, new THREE.MeshStandardMaterial({ color: 0xc9c3b8, roughness: 0.3, metalness: 0.9 }), pins.length);
  const m = new THREE.Matrix4();
  pins.forEach(([x, z], i) => pm.setMatrixAt(i, m.makeTranslation(x, baseY + baseH, z)));
  g.add(pm);
  // 水面
  const water = new THREE.Mesh(new THREE.CircleGeometry(1, 96), new THREE.MeshPhysicalMaterial({ color: 0x9fb3b0, roughness: 0.03, transparent: true, opacity: 0.35, metalness: 0.0, clearcoat: 1 }));
  water.rotation.x = -Math.PI / 2; water.position.y = 3.6;
  g.add(water);
  shadowAll(g);
  water.castShadow = false;
  const top = baseY + baseH + pinH * 0.7;
  const setWater = f => { const y = 1.05 + f * (4.75 - 1.05); const r = 13.1 + (y - 1.3) / 3.7 * 2 - 0.15; water.position.y = y; water.scale.set(r, r, 1); water.visible = f > 0.01; return y; };
  // 剑山会不会被花枝拽倒：支撑面是剑山底座（铅座约 380 g），盘里的水不参与
  return { group: g, height: top, openR: KR - 0.6, innerR: () => KR, bottomY: baseY + baseH, insertLen: 1.2, kenzan: { pitch, r: KR, mass: 380, y: baseY + baseH / 2 }, size: 2 * R + H, visualH: H, name: '浅水盘 + 剑山',
    mass: 1600, baseR: 12.5, waterMax: 4.75, setWater, pinned: true };
}

// 藤编篮（内衬花泥 + 苔藓）
export function buildBasket() {
  const g = new THREE.Group();
  const t = rattanTextures();
  const map = own(t.map.clone()); map.repeat.set(6, 1.4);
  const nrm = own(t.normal.clone()); nrm.repeat.set(6, 1.4);
  const mat = new THREE.MeshStandardMaterial({ map, normalMap: nrm, normalScale: new THREE.Vector2(1.2, 1.2), roughness: 0.85, side: THREE.DoubleSide });
  const prof = [[0, 0.3], [7.6, 0.3], [8.2, 0.8], [9.6, 5], [11, 10], [11.6, 13]].map(([r, y]) => V2(r, y));
  const body = new THREE.Mesh(new THREE.LatheGeometry(prof, 96), mat);
  const rimMat = new THREE.MeshStandardMaterial({ color: 0x9a7444, roughness: 0.75, map: t.map });
  // 绞边：两股螺旋藤
  for (let k = 0; k < 2; k++) {
    const pts = [];
    for (let i = 0; i <= 240; i++) { const a = i / 240 * Math.PI * 2, w = a * 36 + k * Math.PI; pts.push(new THREE.Vector3(Math.cos(a) * (11.6 + Math.cos(w) * 0.25), 13 + Math.sin(w) * 0.25, Math.sin(a) * (11.6 + Math.cos(w) * 0.25))); }
    g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 480, 0.32, 8, true), rimMat));
  }
  const foot = new THREE.Mesh(new THREE.TorusGeometry(7.8, 0.4, 8, 64), rimMat);
  foot.rotation.x = Math.PI / 2; foot.position.y = 0.4;
  // 苔藓面
  const moss = new THREE.Mesh(new THREE.CircleGeometry(10.9, 64), new THREE.MeshStandardMaterial({ color: 0x5c6b3a, roughness: 1, normalMap: t.normal }));
  moss.rotation.x = -Math.PI / 2; moss.position.y = 11.5;
  g.add(body, foot, moss);
  // 内衬花泥：花枝插进花泥后位置固定（与剑山一样不会滑动），水位 = 花泥含水量
  const setWater = f => 1 + f * 10;
  return { group: shadowAll(g), height: 11.5, openR: 9.2, innerR: y => 7.6 + (y / 13) * 3.8, bottomY: 1, insertLen: 7, kenzan: null, size: 13 + 23, visualH: 13, name: '藤编篮',
    mass: 650, baseR: 7.8, waterMax: 11, setWater, pinned: true, foam: true, foamWater: 480 };
}

// 玻璃瓶（透射材质，可看到瓶内花茎与水）
let glassHQ = true;
export function setGlassQuality(hq) { const ch = hq !== glassHQ; glassHQ = hq; return ch; }
export function buildGlass() {
  const H = 26;
  const outer = [[0, 0], [3.9, 0], [4.2, 0.4], [4.6, 6], [5.3, 15], [5.0, 19], [3.4, 23], [3.2, 25.2], [3.6, 26]];
  const inner = [[3.25, 26], [2.85, 25.2], [3.0, 23], [4.6, 19], [4.9, 15], [4.2, 6], [3.6, 1.2], [0, 1.0]];
  const geo = new THREE.LatheGeometry(new THREE.SplineCurve([...outer, ...inner].map(([r, y]) => V2(r, y))).getPoints(160), 96);
  const mat = glassHQ
    ? new THREE.MeshPhysicalMaterial({ color: 0xf6fbf8, roughness: 0.03, transmission: 1, thickness: 0.5, ior: 1.5, attenuationColor: new THREE.Color(0xd8ecdf), attenuationDistance: 40, specularIntensity: 1, envMapIntensity: 1.2, side: THREE.DoubleSide })
    : new THREE.MeshPhysicalMaterial({ color: 0xe8f2ee, roughness: 0.05, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false });
  const body = new THREE.Mesh(geo, mat);
  body.castShadow = false; body.receiveShadow = true;
  // 水：内壁轮廓到 y=15
  const innerR = interp([[1.0, 3.5], [6, 4.2], [15, 4.9], [19, 4.6], [23, 3.0], [25.2, 2.85], [26, 3.25]]);
  const waterProfile = top => {
    const wp = [V2(0, 1.05)];
    for (let y = 1.05; y < top; y += 0.7) wp.push(V2(innerR(y) - 0.05, y));
    wp.push(V2(innerR(top) - 0.05, top), V2(0, top));
    return wp;
  };
  const waterMax = 22, SEG = 64;
  // v3.0-C′：水体几何只建一次（按最高水位的轮廓点数分配缓冲），改水位时原地改写顶点，不再 dispose + 新建 GPU 缓冲。
  // 轮廓点数少于最大值时，每条经线末尾用顶面中心点补齐（退化三角形，不可见），外形与逐次重建完全一致。
  const NP = waterProfile(waterMax).length;
  const waterGeometry = (() => {
    const g0 = new THREE.LatheGeometry(Array.from({ length: NP }, (_, i) => V2(1 + i * 0.01, i)), SEG);
    g0.attributes.position.setUsage(THREE.DynamicDrawUsage); g0.attributes.normal.setUsage(THREE.DynamicDrawUsage);
    return g0;
  })();
  const writeWater = top => {
    const tmp = new THREE.LatheGeometry(waterProfile(top), SEG), n = tmp.parameters.points.length;
    const sp = tmp.attributes.position.array, sn = tmp.attributes.normal.array, su = tmp.attributes.uv.array;
    const dp = waterGeometry.attributes.position.array, dn = waterGeometry.attributes.normal.array, du = waterGeometry.attributes.uv.array;
    for (let i = 0; i <= SEG; i++) for (let j = 0; j < NP; j++) {
      const s = i * n + Math.min(j, n - 1), d = i * NP + j;
      dp[d * 3] = sp[s * 3]; dp[d * 3 + 1] = sp[s * 3 + 1]; dp[d * 3 + 2] = sp[s * 3 + 2];
      dn[d * 3] = sn[s * 3]; dn[d * 3 + 1] = sn[s * 3 + 1]; dn[d * 3 + 2] = sn[s * 3 + 2];
      du[d * 2] = su[s * 2]; du[d * 2 + 1] = su[s * 2 + 1];
    }
    tmp.dispose();
    waterGeometry.attributes.position.needsUpdate = waterGeometry.attributes.normal.needsUpdate = waterGeometry.attributes.uv.needsUpdate = true;
    waterGeometry.computeBoundingSphere(); waterGeometry.boundingBox = null;
  };
  writeWater(15);
  const water = new THREE.Mesh(waterGeometry, new THREE.MeshPhysicalMaterial({ color: 0xcfe3da, transparent: true, opacity: glassHQ ? 0.16 : 0.12, roughness: 0.05, depthWrite: false }));
  // 水面线：玻璃瓶里能清楚看到水位
  const line = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(Array.from({ length: 64 }, (_, i) => new THREE.Vector3(Math.cos(i / 64 * 6.283), 0, Math.sin(i / 64 * 6.283)))), new THREE.LineBasicMaterial({ color: 0x7fa9a0, transparent: true, opacity: 0.8 }));
  water.renderOrder = 2; body.renderOrder = 3; line.renderOrder = 4;
  const g = new THREE.Group(); g.add(water, line, body);
  let wy = -1;
  const setWater = f => {
    const y = 1.05 + Math.max(0.02, f) * (waterMax - 1.05);
    if (Math.abs(y - wy) > 1e-3) { writeWater(y); wy = y; }
    const r = innerR(y) - 0.04; line.position.y = y; line.scale.set(r, 1, r);
    water.visible = line.visible = f > 0.01;
    return y;
  };
  return { group: g, height: H, openR: 2.4, innerR, bottomY: 1.1, insertLen: 23, kenzan: null, size: H + 10.6, glass: true, name: '玻璃瓶',
    mass: 480, baseR: 4.2, waterMax, setWater };
}

export const VESSELS = {
  bamboo: { name: '竹筒', sub: '25 cm', build: buildBamboo },
  tallbamboo: { name: '高竹筒', sub: '40 cm', build: buildTallBamboo },
  ceramic: { name: '陶瓶', sub: '22 cm', build: buildCeramic },
  suiban: { name: '水盘+剑山', sub: 'Ø32 cm', build: buildSuiban },
  basket: { name: '藤编篮', sub: '13 cm', build: buildBasket },
  glass: { name: '玻璃瓶', sub: '26 cm', build: buildGlass },
};

/* ---------------- 场景：木桌 + 亚麻背景 ---------------- */
export function buildRoom() {
  const g = new THREE.Group();
  const wt = woodTextures();
  const wmap = wt.map; wmap.repeat.set(1.2, 1);
  const wn = wt.normal; wn.repeat.set(1.2, 1);
  const wood = new THREE.MeshPhysicalMaterial({ map: wmap, normalMap: wn, normalScale: new THREE.Vector2(0.5, 0.5), roughness: 0.55, clearcoat: 0.25, clearcoatRoughness: 0.5 });
  const W = 240, D = 120, T = 4;
  const top = new THREE.Mesh(new THREE.BoxGeometry(W, T, D, 1, 1, 1), wood);
  top.position.set(0, -T / 2, -10);
  top.receiveShadow = true; top.castShadow = true;
  g.add(top);
  // 亚麻桌旗
  const lt = linenTextures();
  const runMap = lt.map.clone(); runMap.needsUpdate = true; runMap.repeat.set(1.6, 4);
  const runN = lt.normal.clone(); runN.needsUpdate = true; runN.repeat.set(1.6, 4);
  const runner = new THREE.Mesh(new THREE.PlaneGeometry(46, 140), new THREE.MeshStandardMaterial({ map: runMap, normalMap: runN, color: 0xd9ccb4, roughness: 0.95 }));
  runner.rotation.x = -Math.PI / 2; runner.rotation.z = 0.08; runner.position.set(6, 0.05, -10);
  runner.receiveShadow = true;
  g.add(runner);
  // 背景布：带自然褶皱的垂布
  const bMap = lt.map.clone(); bMap.needsUpdate = true; bMap.repeat.set(5, 4);
  const bN = lt.normal.clone(); bN.needsUpdate = true; bN.repeat.set(5, 4);
  const cloth = new THREE.PlaneGeometry(480, 300, 160, 40);
  const p = cloth.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i);
    const k = (y + 150) / 300; // 0 底 → 1 顶
    const fold = Math.sin(x * 0.045) * 4 + Math.sin(x * 0.11 + 1.3) * 1.6 + Math.sin(x * 0.023 + y * 0.004) * 6;
    p.setZ(i, fold * (0.35 + 0.65 * (1 - k)));
  }
  cloth.computeVertexNormals();
  const back = new THREE.Mesh(cloth, new THREE.MeshStandardMaterial({ map: bMap, normalMap: bN, normalScale: new THREE.Vector2(0.8, 0.8), color: 0xe9e0cf, roughness: 1 }));
  back.position.set(0, 110, -90);
  back.receiveShadow = true;
  g.add(back);
  return g;
}
