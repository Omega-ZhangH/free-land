// 场景偏好（纯函数，Node 可测）。
// 木展台 id = wood_plinth，中式几架 id = chinese_ming_table（与模板 stage 字段同一套 id）。
// 模板的 stage 选中对应场景；没有该字段时，瓶花用默认场景 chinese_ming_table，其余不切换。
export const WOOD_PLINTH = 'wood_plinth';
export const CHINESE_MING_TABLE = 'chinese_ming_table';
export const XINZHONGSHI = 'xinzhongshi';
export const SCENES = {
  studio: '工作室木桌',
  [WOOD_PLINTH]: '木展台',
  [CHINESE_MING_TABLE]: '中式几架',
  [XINZHONGSHI]: '新中式',
};
export const DEFAULT_SCENE = CHINESE_MING_TABLE;
/** Legacy scene id (e.g. from saved preferences or old templates). */
export const LEGACY_SCENE = 'miniature';
export const normalizeScene = name => name === LEGACY_SCENE ? DEFAULT_SCENE : name;
/** 瓶花模板没有 stage 字段时打开的场景（中式几架） */
export const VASE_TEMPLATE_SCENE = CHINESE_MING_TABLE;
/** 摄影棚场景（木展台 / 中式几架），不用微缩底座。 */
export const isPhotoScene = name => name === WOOD_PLINTH || name === CHINESE_MING_TABLE || name === XINZHONGSHI;
const BASIN_VESSELS = new Set(['suiban', 'basket']);
/** 瓶花：显式 form，或建议器皿是瓶。盛花、水盘、藤篮不是。 */
export function isPinghuaTemplate(tpl) {
  if (!tpl || typeof tpl !== 'object') return false;
  if (tpl.form === '瓶花') return true;
  if (tpl.form === '盛花') return false;
  const vessel = tpl.vessel;
  return typeof vessel === 'string' && vessel.length > 0 && !BASIN_VESSELS.has(vessel);
}
/**
 * 选中模板时应切换到的场景。
 * 模板 stage 是已知场景 id（wood_plinth / chinese_ming_table，或微缩 / 工作室）时用它。
 * 没有 stage 字段时：瓶花用默认场景 chinese_ming_table，其余返回 null（保持当前场景）。
 */
export function sceneForTemplate(tpl) {
  if (!tpl || typeof tpl !== 'object') return null;
  if (typeof tpl.stage === 'string' && Object.hasOwn(SCENES, normalizeScene(tpl.stage))) return normalizeScene(tpl.stage);
  return isPinghuaTemplate(tpl) ? VASE_TEMPLATE_SCENE : null;
}
/**
 * 展台按器皿占地放大。半宽 / 半深是比例 1 时的台面；器皿放得下就保持实物尺寸（k = 1）。
 * 与 stage-host.fit 用的是同一公式。
 */
export function stageFitScale(vesselRadius, halfW, halfD) {
  const foot = Math.min(halfW, halfD);
  if (!(foot > 0)) return 1;
  return Math.max(1, ((+vesselRadius || 0) + 1.6) / foot);
}
/**
 * 摄影棚取景：从台脚到花束最高点，花器落在台面上。返回 frameSpherePose 用的 center / radius。
 */
export function photoFrameBounds({ standH = 0, bouquetTop = 0, bouquetRadius = 0, halfTop = 0 } = {}) {
  // 台脚到花顶约占画面高度的 70%。两套摄影棚用同一条规则。横向装不下时再放大。
  const feet = -Math.max(0, +standH || 0);
  const crown = Math.max(+bouquetTop || 0, 12);
  const halfH = (crown - feet) / 2;
  const halfX = Math.max(+bouquetRadius || 0, +halfTop || 0, 8);
  // 包围球比看得见的花和台子略高，近处台脚还会再往下投一点。1.40 让两套场景的台子加作品都落到画面高度的七成左右。
  return { center: [0, (feet + crown) / 2, 0], radius: Math.max(halfH * 1.4, halfX * 0.92) };
}
/**
 * 中式书房取景。花从偏下的花身算到花顶，要超过画面高度的三分之一；
 * 花顶上方留大约一个花头的空墙。几面留在画面下沿，不把 98 cm 的几腿全部装进来。
 * 木展台仍用 photoFrameBounds。
 */
export function studyFrameBounds({ bouquetTop = 0, bouquetRadius = 0, head = 0, standH = 0 } = {}) {
  const crown = Math.max(24, +bouquetTop || 0);
  const rad = Math.max(8, +bouquetRadius || 0);
  const bloom = Math.max(7, Math.min(10, +head > 0 ? +head : Math.max(8, Math.min(10, rad * 0.5))));
  // 花头大约在花束上半段。用这段高度锁「花超过画面三分之一」，而不是把整条茎都算进花。
  const flowerBottom = Math.max(12, crown * 0.55);
  const flowerH = Math.max(14, crown - flowerBottom);
  const top = crown + bloom;
  // frameSpherePose 的 margin 0.12 让包围球占画面高度的 88%。花高 / 球直径 × 0.88 要大于三分之一。
  const maxSpan = flowerH * (0.88 / 0.345);
  const feet = -Math.max(0, +standH || 0);
  const bottom = Math.min(feet, top - maxSpan);
  const halfH = (top - bottom) / 2;
  return {
    center: [0, (top + bottom) / 2, 0],
    radius: halfH,
    flowerBottom,
    bloom,
  };
}
export const PLINTH_KEYS = ['wood', 'bamboo', 'slate', 'moss'];
export const SCENE_PREF_KEY = 'zhujian.scene.v1';
/** 展台光线（展台自己的三套预设）；默认与展台 hero 图一致：午后 */
export const STAGE_TIMES = ['morning', 'afternoon', 'night'];
export const DEFAULT_STAGE_TIME = 'afternoon';
/** 坏数据回退默认（微缩展台 + 原木 + 午后） */
export function parseScenePrefs(raw) {
  const v = { scene: DEFAULT_SCENE, plinth: 'wood', time: DEFAULT_STAGE_TIME };
  try { const d = raw ? JSON.parse(raw) : null; if (d && typeof d === 'object' && !Array.isArray(d)) { const scene = normalizeScene(d.scene); if (Object.hasOwn(SCENES, scene)) v.scene = scene; if (PLINTH_KEYS.includes(d.plinth)) v.plinth = d.plinth; if (STAGE_TIMES.includes(d.time)) v.time = d.time; } } catch { /* 默认 */ }
  return v;
}
/**
 * 展台档位（INTEGRATION.md：'low' 以外都是 high；手机传 low，除非显式要高画质）：
 * 高 → high；低 → low；中 → 桌面 high（GTAO / 景深 / SMAA / 奶油调色），手机 low。
 */
export const stageTierFor = (q, mobile = false) => (q === 'high' ? 'high' : q === 'low' ? 'low' : mobile ? 'low' : 'high');
/**
 * v3.4 展台能力上限（纯函数，Node 可测）。
 * 桌面：与 v3.3 完全相同（高档 GTAO + 景深 + SMAA + 奶油调色，阴影 2048，像素比 ≤ 2）。
 * 手机 / 平板 GPU 且展台高档（用户手动选「高」）：关掉两个要重绘整个场景的 pass（GTAO 法线/深度预渲染、景深深度预渲染），
 * 保留 SMAA 与调色（只是全屏采样），阴影贴图封顶 1024，像素比 ≤ 1.5。
 */
export function stageCapsFor(tier, mobileGpu = false) {
  if (tier === 'low') return { post: false, gtao: false, dof: false, smaa: false, grade: false, shadowMap: 1024, dprCap: 1 };
  if (mobileGpu) return { post: true, gtao: false, dof: false, smaa: true, grade: true, shadowMap: 1024, dprCap: 1.5 };
  return { post: true, gtao: true, dof: true, smaa: true, grade: true, shadowMap: 2048, dprCap: 2 };
}
/**
 * 展台 hero 机位（照 src/demo/main.js frameDefault：略俯视的四分之三侧，长焦）。纯函数，Node 可测。
 * base = 台面离地高；crown = 台面以上要装下的高度；halfW = 要装下的半宽；aspect = 画布宽高比。
 * 返回 {pos:[x,y,z], target:[x,y,z], fov, dist}（世界坐标：台面 y = 0，地面 y = −base）。
 */
export function heroPose(view, { base, crown, halfW, aspect, topY = crown }) {
  const D2R = Math.PI / 180, portrait = aspect < 0.9;
  // demo 的 fill 是 0.94 / 0.86（花束刚好顶满）；app 画布上还有按钮、提示和统计条压在边上，留多一点边
  const fov = portrait ? 22 : 17.5, fill = portrait ? 0.8 : 0.86;
  const H = base + crown, t = Math.tan(fov * 0.5 * D2R);
  const dist = Math.max(H / fill / (2 * t), (2 * halfW * 1.08) / fill / (2 * t * Math.max(aspect, 0.2)));
  const mid = -base + H * 0.4;
  if (view === 'top') return { pos: [0, topY + dist, 0.01], target: [0, topY, 0], fov, dist };
  const elev = (portrait ? 24 : 23) * D2R, az = (view === 'side' ? 90 : 26) * D2R, horiz = Math.cos(elev) * dist;
  return { pos: [Math.sin(az) * horiz, mid + Math.sin(elev) * dist, Math.cos(az) * horiz], target: [0, mid, 0], fov, dist };
}

/**
 * v3.4 渲染像素比上限（纯函数，Node 可测）。桌面与 v3.3 相同：高 2 / 中 1.5 / 低 1。
 * 手机 / 平板 GPU：高、中都封顶 1.5（3× 屏的 iPhone 在 2 倍下要多画 78% 像素，片元着色是手机瓶颈），低 1。
 */
export function pixelRatioCapFor(q, mobileGpu = false) {
  const cap = q === 'high' ? 2 : q === 'medium' ? 1.5 : 1;
  return mobileGpu ? Math.min(cap, 1.5) : cap;
}
