// v3.2 场景偏好（纯函数，Node 可测）：微缩展台是默认首屏
export const SCENES = { miniature: '微缩展台', studio: '工作室木桌' };
export const DEFAULT_SCENE = 'miniature';
export const PLINTH_KEYS = ['wood', 'bamboo', 'slate', 'moss'];
export const SCENE_PREF_KEY = 'zhujian.scene.v1';
/** 展台光线（展台自己的三套预设）；默认与展台 hero 图一致：午后 */
export const STAGE_TIMES = ['morning', 'afternoon', 'night'];
export const DEFAULT_STAGE_TIME = 'afternoon';
/** 坏数据回退默认（微缩展台 + 原木 + 午后） */
export function parseScenePrefs(raw) {
  const v = { scene: DEFAULT_SCENE, plinth: 'wood', time: DEFAULT_STAGE_TIME };
  try { const d = raw ? JSON.parse(raw) : null; if (d && typeof d === 'object' && !Array.isArray(d)) { if (Object.hasOwn(SCENES, d.scene)) v.scene = d.scene; if (PLINTH_KEYS.includes(d.plinth)) v.plinth = d.plinth; if (STAGE_TIMES.includes(d.time)) v.time = d.time; } } catch { /* 默认 */ }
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
