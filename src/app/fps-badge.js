// v3.4：`?fps` 统计角标（只有带这个 URL 参数时才动态加载本模块；不带参数界面完全不变）。
// 显示：FPS（按需渲染：只数真正渲染了的帧；静止时显示「空闲」）、每帧 CPU 提交耗时、draw calls、三角形、像素比、后处理 pass。
// `?fps=live` 额外让渲染循环每帧都画（测持续帧率用）。
// 注意：GPU 是异步执行的，这里的 ms 是 CPU 侧 render() 调用耗时，不是 GPU 时间；真机 GPU 时间请用 Spector.js / Xcode / AGI（待确认）。
import { renderer, beforeRender, afterRender, frameHooks, stageEl } from './renderer.js';
import { app } from './store.js';
import { qs } from './util.js';
import { stageInfo } from './stage-host.js';

export const frameStats = { fps: 0, cpuMs: 0, calls: 0, triangles: 0, frames: 0, live: false };

export function installFpsBadge() {
  if (document.querySelector('#fps-badge')) return frameStats;
  // 一帧里展台后处理会调用多次 render()：关掉自动清零，每帧开始时手动清零，calls 才是整帧总数（含阴影 / 后处理 pass）
  renderer.info.autoReset = false;
  let t0 = 0;
  beforeRender.unshift(() => { renderer.info.reset(); t0 = performance.now(); });
  const times = [];
  let cpuAcc = 0, cpuN = 0;
  afterRender.push(() => {
    const now = performance.now();
    cpuAcc += now - t0; cpuN++;
    times.push(now);
    frameStats.calls = renderer.info.render.calls;
    frameStats.triangles = renderer.info.render.triangles;
    frameStats.frames++;
  });
  frameStats.live = qs.get('fps') === 'live';
  if (frameStats.live) frameHooks.push(() => true);

  const el = document.createElement('div');
  el.id = 'fps-badge'; el.className = 'fps-badge'; el.setAttribute('aria-hidden', 'true');
  stageEl.appendChild(el);
  const paint = () => {
    const now = performance.now();
    while (times.length && now - times[0] > 1000) times.shift();
    frameStats.fps = times.length;
    if (cpuN) { frameStats.cpuMs = cpuAcc / cpuN; cpuAcc = 0; cpuN = 0; }
    const st = stageInfo();
    const post = st ? (st.passes?.length ? st.passes.join('+') : st.post) : 'studio';
    const fpsTxt = frameStats.fps ? `${frameStats.fps} fps` : '空闲';
    el.innerHTML = `<b>${fpsTxt}</b> · ${frameStats.cpuMs.toFixed(1)} ms<br>${frameStats.calls} calls · ${(frameStats.triangles / 1000).toFixed(0)}k tris<br>`
      + `${app.quality} · DPR ${renderer.getPixelRatio().toFixed(2)} · 阴影 ${st ? st.shadowMap : renderer.shadowMap.enabled ? 'on' : 'off'}<br><small>${post}${frameStats.live ? ' · live' : ''}</small>`;
  };
  paint(); setInterval(paint, 500);
  return frameStats;
}
