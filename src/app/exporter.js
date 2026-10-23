// 高清导出：分块 + 超采样渲染、截图、4×6 明信片
import * as THREE from 'three';
import { VESSELS } from '../vessels.js';
import { PLANTS } from '../plants.js';
import { $, D2R, isMobile, toast, download, stamp, withButtonLoading } from './util.js';
import { app, objects } from './store.js';
import { renderer, scene, camera, canvas, exportHidden, invalidate } from './renderer.js';
import { stemBox } from './solver.js';
import { openModal, closeModal } from './modal.js';

function withExportScene(fn) {
  const vis = exportHidden.map(o => o.visible);
  for (const o of exportHidden) o.visible = false;
  try { return fn(); } finally { exportHidden.forEach((o, i) => { o.visible = vis[i]; }); }
}
function fitCamera(aspect) {
  const box = new THREE.Box3().setFromObject(app.vessel.group);
  for (const o of objects.values()) box.union(stemBox(o));
  box.min.y = Math.max(box.min.y, 0);
  const c = box.getCenter(new THREE.Vector3()), sz = box.getSize(new THREE.Vector3());
  const cam = new THREE.PerspectiveCamera(30, aspect, 1, 2000);
  const fh = Math.tan(15 * D2R);
  const dist = Math.max(sz.y * 0.54 / fh, (Math.max(sz.x, sz.z) * 0.54) / (fh * aspect)) + sz.z * 0.3;
  cam.position.set(c.x, c.y + sz.y * 0.08, c.z + dist);
  cam.lookAt(c.x, c.y, c.z);
  return cam;
}
function renderHiRes(fullW, fullH, cam) {
  const out = document.createElement('canvas'); out.width = fullW; out.height = fullH;
  const ctx = out.getContext('2d');
  const prevPR = renderer.getPixelRatio(), prevSize = renderer.getSize(new THREE.Vector2());
  const T = 1024;
  renderer.setPixelRatio(1);
  try {
    withExportScene(() => {
      for (let y = 0; y < fullH; y += T) for (let x = 0; x < fullW; x += T) {
        const w = Math.min(T, fullW - x), h = Math.min(T, fullH - y);
        renderer.setSize(w, h, false);
        cam.setViewOffset(fullW, fullH, x, y, w, h);
        cam.updateProjectionMatrix();
        renderer.render(scene, cam);
        ctx.drawImage(canvas, 0, 0, w, h, x, y, w, h);
      }
    });
  } finally {
    cam.clearViewOffset();
    renderer.setPixelRatio(prevPR);
    renderer.setSize(prevSize.x, prevSize.y, false);
    invalidate(2); // 按需渲染：导出改写了画布内容，下一帧重画主视图
  }
  return out;
}
function downsample(src, w, h) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  g.drawImage(src, 0, 0, w, h);
  return c;
}
/** 渲染图像：w×h 输出，ss 倍超采样；frame=true 时自动取景，否则用当前相机 */
export function renderImage(w, h, { ss = 2, type = 'image/png', quality: qv, frame = false, canvasOut = false } = {}) {
  const cam = frame ? fitCamera(w / h) : (() => { const c = camera.clone(); c.aspect = w / h; c.updateProjectionMatrix(); return c; })();
  const big = renderHiRes(Math.round(w * ss), Math.round(h * ss), cam);
  const c = ss === 1 ? big : downsample(big, w, h);
  return canvasOut ? c : c.toDataURL(type, qv);
}
export function screenshot() {
  const W = canvas.clientWidth, H = canvas.clientHeight;
  const outScale = Math.min(2, 4096 / Math.max(W, H));
  const ss = Math.min(2, 8192 / (Math.max(W, H) * outScale));
  const url = renderImage(Math.round(W * outScale), Math.round(H * outScale), { ss });
  download(url, `自由兰插花-${stamp()}.png`);
  return { w: Math.round(W * outScale), h: Math.round(H * outScale), ss, len: url.length };
}
$('#btn-shot').onclick = (e) => withButtonLoading(e.currentTarget || $('#btn-shot'), async () => {
  const r = screenshot();
  toast(`已导出 ${r.w}×${r.h}（${r.ss.toFixed(1)}× 超采样）`);
});

/* ---------------- 明信片 4×6（1200×1800） ---------------- */
export function postcard(text) {
  const W = 1200, H = 1800, M = 70, PW = W - M * 2, PH = 1340;
  const photo = renderImage(PW, PH, { ss: isMobile && app.quality !== 'high' ? 1.5 : 2, frame: true, canvasOut: true });
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = '#f6f1e7'; g.fillRect(0, 0, W, H);
  // 纸纹
  for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(120,100,70,${Math.random() * 0.05})`; g.fillRect(Math.random() * W, Math.random() * H, 1 + Math.random() * 2, 1); }
  g.save(); g.shadowColor = 'rgba(60,40,20,.18)'; g.shadowBlur = 24; g.shadowOffsetY = 6;
  g.fillStyle = '#fff'; g.fillRect(M - 8, M - 8, PW + 16, PH + 16); g.restore();
  g.drawImage(photo, M, M, PW, PH);
  const serif = '"Songti SC","STSong","Noto Serif SC","Noto Serif CJK SC","Source Han Serif SC",serif';
  g.fillStyle = '#3b352c'; g.textAlign = 'center'; g.textBaseline = 'middle';
  let fs = 64;
  const t = (text || '').trim() || '花开有时，岁月静好';
  do { g.font = `500 ${fs}px ${serif}`; fs -= 2; } while (g.measureText(t).width > W - 200 && fs > 30);
  g.fillText(t, W / 2, M + PH + 150);
  g.font = `400 26px ${serif}`; g.fillStyle = '#8a8173';
  const d = new Date();
  const names = [...new Set(app.state.stems.map(s => PLANTS[s.type].name))].slice(0, 5).join(' · ');
  g.fillText(`${d.getFullYear()}.${d.getMonth() + 1}.${d.getDate()}  ·  ${VESSELS[app.state.vessel].name}${names ? '  ·  ' + names : ''}`, W / 2, M + PH + 235);
  // 印章
  g.fillStyle = '#a33a2a'; g.fillRect(W - M - 156, H - M - 96, 156, 96);
  g.fillStyle = '#f6efe2'; g.font = `700 40px ${serif}`; g.fillText('自由兰', W - M - 78, H - M - 58);
  g.font = `600 16px ${serif}`; g.fillText('FREE LAND', W - M - 78, H - M - 22);
  g.strokeStyle = '#d8cfbf'; g.lineWidth = 2; g.strokeRect(24, 24, W - 48, H - 48);
  return c.toDataURL('image/png');
}
let pcUrl = null;
function openPostcard(trigger) {
  const trig = trigger instanceof Element ? trigger : (trigger?.currentTarget instanceof Element ? trigger.currentTarget : $('#btn-postcard'));
  openModal($('#pc-modal'), trig);
  refreshPostcard();
}
function refreshPostcard() { pcUrl = postcard($('#pc-text').value); $('#pc-img').src = pcUrl; }
$('#btn-postcard').onclick = (e) => withButtonLoading(e.currentTarget || $('#btn-postcard'), async () => {
  openPostcard(e.currentTarget || $('#btn-postcard'));
});
$('#pc-close').onclick = () => closeModal($('#pc-modal'));
$('#pc-render').onclick = (e) => withButtonLoading(e.currentTarget || $('#pc-render'), async () => {
  refreshPostcard();
});
$('#pc-download').onclick = () => { if (!pcUrl) refreshPostcard(); download(pcUrl, `自由兰明信片-${stamp()}.png`); };
