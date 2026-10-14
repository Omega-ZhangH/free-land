// 照片贴图第五批（2026-10-14）：花材数据里已有、app 里还没有模型的花 / 枝材。
// 方法同 photoPlants.js：iNaturalist CC0 照片裁出前景，贴在低面数叶面 card() 上；茎为按照片取色的纯色。
// key 与 public/flower-data.json 的条目 id 相同，数据（含来源）沿用原条目。贴图来源见 public/pilot/licenses.json。
import * as THREE from 'three';
import { Builder, taperTube, naturalCurve, V3 } from '../geom.js';
import { registerPhotoPlants, photoKit } from './photoPlants.js';

const { card, put, photoMat, stemMat, finish } = photoKit;
export const BATCH2_IDS = [
  'dendrobium', 'lotusflower', 'curlywillow',
  'lily_white', 'lily_pink', 'lily_yellow',
  'calla_white', 'calla_pink', 'calla_purple', 'calla_winered',
];
const SRC = '季节与价格见花材数据同名条目。贴图来源与许可证见 public/pilot/licenses.json。';
const def = (name, en, cat, defLen, color, note) => ({
  name, tag: '照片贴图', en: en + ' · photo', cat, defLen, photo: true, colors: [color], colorNames: ['照片原色'], note: `${note}${SRC}`,
});
export const BATCH2_PLANTS = {
  dendrobium: def('石斛兰', 'Dendrobium', 'main', 50, '#a10f75', '照片贴图（石斛兰，照片为 Phalaenanthe 组紫红色切花型；花市「洋兰」是否指这一类：待确认）。'),
  lotusflower: def('荷花', 'Nelumbo nucifera flower', 'main', 50, '#c36a91', '照片贴图（荷花 Nelumbo nucifera，粉色重瓣）。'),
  curlywillow: def('曲柳', 'Salix · curly', 'line', 60, '#9ebd53', '照片贴图（带叶卷曲柳枝；照片在 iNaturalist 记为 Salix babylonica，是否为龙柳 Salix matsudana ‘Tortuosa’：待确认）。'),
  lily_white: def('白百合', 'Lilium longiflorum · white', 'main', 55, '#d3dde0', '照片贴图（白色百合；照片为麝香百合 Lilium longiflorum，不是数据里的品种「西伯利亚」，只作颜色与花形参照）。'),
  lily_pink: def('粉百合', 'Lilium · pink', 'main', 55, '#e6adcf', '照片贴图（粉色百合；照片只鉴定到 Lilium 属，不能确认是「索尔邦」）。'),
  lily_yellow: def('黄百合', 'Lilium · yellow', 'main', 55, '#fcdd0a', '照片贴图（黄色百合；照片只鉴定到 Lilium 属，不能确认是「黄天霸」）。'),
  calla_white: def('白色马蹄莲', 'Zantedeschia · white', 'main', 50, '#c7dbed', '照片贴图（白色马蹄莲；照片只鉴定到 Zantedeschia 属）。'),
  calla_pink: def('粉色马蹄莲', 'Zantedeschia · pink', 'main', 50, '#d9a0e8', '照片贴图（粉色马蹄莲；照片只鉴定到 Zantedeschia 属）。'),
  calla_purple: def('紫色马蹄莲', 'Zantedeschia · purple', 'main', 50, '#ec78bb', '照片贴图（紫色马蹄莲；照片里的颜色偏品红紫，只鉴定到 Zantedeschia 属）。'),
  calla_winered: def('酒红色马蹄莲', 'Zantedeschia rehmannii · wine red', 'main', 50, '#b84567', '照片贴图（酒红色马蹄莲；照片鉴定为 Zantedeschia rehmannii）。'),
};

/** 直立花茎 + 顶端一到两张花头照片（交叉放置，从侧面看也有体积）。anchor：贴图里花头着生点自下而上的比例。 */
function bloom(L, r, { type, file, aspect, stem, size, anchor = 0.05, pitch = 0.2, cross = true, stemR = 0.3, defLen, bend = 0.04 }) {
  const s = L / defLen;
  const B = new Builder();
  const sm = stemMat(stem);
  const curve = naturalCurve(L, r, { bend, wobble: 0.01 });
  B.add(taperTube(curve, t => (stemR - stemR * 0.3 * t) * Math.max(0.8, s), 16, 6), sm);
  const h = size * s, w = h * aspect;
  const p = curve.getPointAt(0.99);
  const m = photoMat(file);
  const geo = card(w, h, h * 0.06).clone().translate(0, -h * anchor, 0);
  const yaw = r() * 0.4;
  put(B, geo, m, p, yaw, pitch + r() * 0.06, (r() - 0.5) * 0.1);
  if (cross) put(B, geo, m, p, yaw + Math.PI / 2, pitch + 0.05, (r() - 0.5) * 0.1);
  geo.dispose();
  const head = p.clone().add(V3(0, h * (0.5 - anchor), 0));
  return finish(B, { head, headR: Math.max(w, h) * 0.45, stemR, stemMat: sm, type });
}

/** 石斛兰：弯垂花茎，上段两张花串照片。 */
function buildDendrobium(L, r) {
  const s = L / 50;
  const B = new Builder();
  const sm = stemMat(0x5c7a3a);
  const curve = naturalCurve(L, r, { bend: 0.12, wobble: 0.015 });
  B.add(taperTube(curve, t => (0.24 - 0.08 * t) * Math.max(0.8, s), 18, 5), sm);
  const m = photoMat('dendrobium-spray.png');
  const w = 15 * s, h = w * 183 / 512;
  [[0.7, 0], [0.88, 1.3]].forEach(([t, yaw]) => {
    put(B, card(w, h, h * 0.1), m, curve.getPointAt(t), yaw + r() * 0.3, 0.25 + r() * 0.1, (r() - 0.5) * 0.3);
  });
  return finish(B, { head: curve.getPointAt(0.82), headR: 7 * s, stemR: 0.24, stemMat: sm, type: 'dendrobium' });
}

/** 曲柳：S 形扭曲的枝条，沿枝放三张带叶小枝照片。 */
function buildCurlyWillow(L, r) {
  const s = L / 60;
  const B = new Builder();
  const sm = stemMat(0x7a6a3c);
  const pts = [];
  const ph = r() * 6;
  for (let i = 0; i <= 12; i++) {
    const t = i / 12;
    const a = 2.6 * Math.PI * t + ph;
    pts.push(V3(Math.sin(a) * 3.2 * s * t, L * t, Math.cos(a * 0.7) * 2.2 * s * t));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  B.add(taperTube(curve, t => (0.3 - 0.18 * t) * Math.max(0.8, s), 48, 5), sm);
  const m = photoMat('curlywillow-sprig.png');
  [0.5, 0.72, 0.93].forEach((t, i) => {
    const h = (24 - i * 3) * s, w = h * 427 / 512;
    put(B, card(w, h, h * 0.05), m, curve.getPointAt(t), i * 2.2 + r() * 0.4, 0.35 + r() * 0.15, (r() - 0.5) * 0.3);
  });
  return finish(B, { head: curve.getPointAt(0.9), headR: 6 * s, stemR: 0.3, stemMat: sm, type: 'curlywillow' });
}

const LILY = { stem: 0x5f7d3a, size: 15, anchor: 0.25, pitch: 0.25, stemR: 0.32, defLen: 55 };
const CALLA = { stem: 0x5e8a3e, size: 10, anchor: 0.1, pitch: 0.18, cross: false, stemR: 0.42, defLen: 50, bend: 0.03 };
const BATCH2_BUILD = {
  dendrobium: buildDendrobium,
  curlywillow: buildCurlyWillow,
  lotusflower: (L, r) => bloom(L, r, { type: 'lotusflower', file: 'lotus-flower.png', aspect: 512 / 365, stem: 0x6f8457, size: 13, anchor: 0.08, pitch: 0.1, stemR: 0.4, defLen: 50 }),
  lily_white: (L, r) => bloom(L, r, { ...LILY, type: 'lily_white', file: 'lily-white.png', aspect: 506 / 512 }),
  lily_pink: (L, r) => bloom(L, r, { ...LILY, type: 'lily_pink', file: 'lily-pink.png', aspect: 356 / 512, size: 18 }),
  lily_yellow: (L, r) => bloom(L, r, { ...LILY, type: 'lily_yellow', file: 'lily-yellow.png', aspect: 512 / 255, size: 9, anchor: 0.15 }),
  calla_white: (L, r) => bloom(L, r, { ...CALLA, type: 'calla_white', file: 'calla-white.png', aspect: 512 / 457 }),
  calla_pink: (L, r) => bloom(L, r, { ...CALLA, type: 'calla_pink', file: 'calla-pink.png', aspect: 512 / 502 }),
  calla_purple: (L, r) => bloom(L, r, { ...CALLA, type: 'calla_purple', file: 'calla-purple.png', aspect: 342 / 512, size: 11 }),
  calla_winered: (L, r) => bloom(L, r, { ...CALLA, type: 'calla_winered', file: 'calla-winered.png', aspect: 331 / 512, size: 11 }),
};
registerPhotoPlants(BATCH2_PLANTS, BATCH2_BUILD, [
  'dendrobium-spray.png', 'lotus-flower.png', 'curlywillow-sprig.png', 'lily-white.png', 'lily-pink.png', 'lily-yellow.png',
  'calla-white.png', 'calla-pink.png', 'calla-purple.png', 'calla-winered.png',
]);
