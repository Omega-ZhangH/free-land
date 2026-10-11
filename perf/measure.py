# v3.4 性能基线（无头 Chromium + SwiftShader 软件渲染）。
# 用法：python3 perf/measure.py <dist 目录> <标签> [端口]  → 结果写到 perf/results-<标签>.json
# 说明：盒子没有真 GPU，帧率 / GPU 时间不可靠（待确认，需真机）；draw calls、JS 体积、首屏时间（CPU 节流）可比。
import json, os, subprocess, sys, time, gzip, glob, statistics as st
from playwright.sync_api import sync_playwright

DIST, LABEL = sys.argv[1], sys.argv[2]
PORT = int(sys.argv[3]) if len(sys.argv) > 3 else 4190
HERE = os.path.dirname(os.path.abspath(__file__))
BASE = f"http://localhost:{PORT}/"
ARGS = ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]
RUNS = int(os.environ.get("PERF_RUNS", "3"))

# 统计每次 draw 调用（同时覆盖阴影 pass 与后处理 pass；与 app 代码无关，前后版本一致）
INIT = r"""
(() => {
  window.__draws = 0;
  for (const C of [window.WebGLRenderingContext, window.WebGL2RenderingContext]) {
    if (!C) continue;
    for (const k of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced', 'drawRangeElements']) {
      const f = C.prototype[k]; if (!f) continue;
      C.prototype[k] = function (...a) { window.__draws++; return f.apply(this, a); };
    }
  }
  window.__perf = { lcp: 0, long: [], ready: 0, first3d: 0 };
  try { new PerformanceObserver(l => { for (const e of l.getEntries()) window.__perf.lcp = e.startTime; }).observe({ type: 'largest-contentful-paint', buffered: true }); } catch {}
  try { new PerformanceObserver(l => { for (const e of l.getEntries()) window.__perf.long.push([e.startTime, e.duration]); }).observe({ type: 'longtask', buffered: true }); } catch {}
  const poll = () => {
    const h = window.__ikebana;
    if (h && !window.__perf.ready) window.__perf.ready = performance.now();
    if (h && !window.__perf.first3d) { try { if (h.loopStats().rendered > 0) window.__perf.first3d = performance.now(); } catch {} }
    if (!window.__perf.first3d) setTimeout(poll, 10);
  };
  poll();
})();
"""

def dist_sizes():
    out = []
    for f in sorted(glob.glob(os.path.join(DIST, "assets", "*.js")) + glob.glob(os.path.join(DIST, "assets", "*.css"))):
        b = open(f, "rb").read()
        out.append({"file": os.path.basename(f), "raw": len(b), "gzip": len(gzip.compress(b, 9))})
    return out

def new_ctx(b, p, mobile):
    if mobile:
        d = dict(p.devices["iPhone 13"]); d.pop("default_browser_type", None)
        return b.new_context(**d)
    return b.new_context(viewport={"width": 1440, "height": 900})

def throttle(pg, ctx, mobile):
    cdp = ctx.new_cdp_session(pg)
    if mobile:
        cdp.send("Emulation.setCPUThrottlingRate", {"rate": 4})
        # Lighthouse「Slow 4G」：150 ms RTT、1.6 Mbps 下行、750 kbps 上行
        cdp.send("Network.enable")
        cdp.send("Network.emulateNetworkConditions", {"offline": False, "latency": 150, "downloadThroughput": 1.6e6 / 8, "uploadThroughput": 750e3 / 8})
    return cdp

def load_run(b, p, mobile, query):
    ctx = new_ctx(b, p, mobile); ctx.add_init_script(INIT)
    pg = ctx.new_page(); throttle(pg, ctx, mobile)
    errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
    t0 = time.time()
    pg.goto(BASE + query, wait_until="load", timeout=180000)
    pg.wait_for_function("window.__perf && window.__perf.first3d > 0", timeout=180000)
    pg.wait_for_timeout(300)
    r = pg.evaluate("""() => {
      const fcp = performance.getEntriesByName('first-contentful-paint')[0]?.startTime || 0;
      const nav = performance.getEntriesByType('navigation')[0];
      const js = performance.getEntriesByType('resource').filter(e => /\\.js(\\?|$)/.test(e.name)).map(e => ({ name: e.name.split('/').pop(), transfer: e.transferSize, encoded: e.encodedBodySize, decoded: e.decodedBodySize, start: Math.round(e.startTime), end: Math.round(e.responseEnd) }));
      const P = window.__perf; const tbt = P.long.filter(([s]) => s >= fcp && s <= P.first3d).reduce((a, [, d]) => a + Math.max(0, d - 50), 0);
      return { fcp, lcp: P.lcp, ready: P.ready, first3d: P.first3d, dcl: nav.domContentLoadedEventEnd, load: nav.loadEventEnd, tbt, longTasks: P.long.length, js, quality: window.__ikebana.quality, scene: window.__ikebana.scene, perfInfo: document.querySelector('#perf-info')?.textContent };
    }""")
    r["errors"] = errs
    ctx.close()
    return r

def summarize(runs):
    keys = ["fcp", "lcp", "ready", "first3d", "dcl", "load", "tbt"]
    s = {k: round(st.median([r[k] for r in runs])) for k in keys}
    s["jsTransfer"] = sum(j["transfer"] for j in runs[0]["js"]); s["jsDecoded"] = sum(j["decoded"] for j in runs[0]["js"])
    s["jsFiles"] = runs[0]["js"]; s["quality"] = runs[0]["quality"]; s["scene"] = runs[0]["scene"]; s["perfInfo"] = runs[0]["perfInfo"]
    s["errors"] = sum(len(r["errors"]) for r in runs); s["runs"] = len(runs)
    return s

SCENE_JS = r"""async ({ scene, vessel, demo, shadow }) => {
  const H = window.__ikebana;
  H.setScene(scene);
  if (vessel) H.setVessel(vessel);
  if (demo) H.loadDemo(demo); else { H.state.stems.length = 0; H.setGlaze(H.state.glaze); } // setGlaze 内部会 sync（真正清空场景里的花枝）
  const sh = document.querySelector('#t-shadow'); if (sh.checked !== shadow) sh.click();
  H.setView('front', true);                 // 固定机位（不要在相机补间中途数 draw calls，视锥裁剪会让结果不稳定）
  await new Promise(r => setTimeout(r, 900));
  H.setView('front', true); await new Promise(r => setTimeout(r, 300));
  const cv = document.querySelector('#stage canvas'); const gl = cv.getContext('webgl2') || cv.getContext('webgl');
  const px = new Uint8Array(4), sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); // readPixels 强制等 GPU（软件光栅）做完
  H.renderNow(); sync();               // 预热（编译着色器）
  window.__draws = 0; H.renderNow(); const draws = window.__draws; sync();
  window.__draws = 0; H.renderNow(); const draws2 = window.__draws; sync();
  if (draws2 !== draws) console.warn('draws unstable', draws, draws2);
  const ts = []; for (let i = 0; i < 4; i++) { const t = performance.now(); H.renderNow(); sync(); ts.push(performance.now() - t); }
  ts.sort((a, b) => a - b);
  const info = H.frameStats ? H.frameStats() : null;
  return { draws, draws2, cam: H.cameraInfo(), renderMs: +ts[1].toFixed(1), stems: H.state.stems.length, perfInfo: document.querySelector('#perf-info').textContent, stage: H.stageInfo(), post: H.postInfo ? H.postInfo() : null, info };
}"""

SCENES = [
    ("miniature-empty", dict(scene="miniature", vessel="bamboo", demo=None, shadow=True)),
    ("miniature-demo11", dict(scene="miniature", vessel="bamboo", demo="bamboo", shadow=True)),
    ("miniature-guanyin-demo11", dict(scene="miniature", vessel="guanyin", demo="bamboo", shadow=True)),
    ("miniature-guanyin-demo11-noshadow", dict(scene="miniature", vessel="guanyin", demo="bamboo", shadow=False)),
    ("miniature-glass-demo11", dict(scene="miniature", vessel="glass", demo="bamboo", shadow=True)),
    ("studio-empty", dict(scene="studio", vessel="bamboo", demo=None, shadow=True)),
    ("studio-demo11", dict(scene="studio", vessel="bamboo", demo="bamboo", shadow=True)),
    ("studio-guanyin-demo11", dict(scene="studio", vessel="guanyin", demo="bamboo", shadow=True)),
    ("studio-guanyin-demo11-noshadow", dict(scene="studio", vessel="guanyin", demo="bamboo", shadow=False)),
]

def scene_run(b, p, mobile, query):
    ctx = new_ctx(b, p, mobile); ctx.add_init_script(INIT)
    pg = ctx.new_page()
    pg.goto(BASE + query, timeout=180000)
    pg.wait_for_function("window.__ikebana && window.__ikebana.thumbsReady", timeout=240000)
    out = {}
    for name, cfg in SCENES:
        out[name] = pg.evaluate(SCENE_JS, cfg)
        print("  ", name, out[name]["draws"], "draws", out[name]["renderMs"], "ms", flush=True)
    ctx.close()
    return out

if __name__ == "__main__":
    srv = subprocess.Popen(["node", os.path.join(HERE, "serve-gzip.mjs"), DIST, str(PORT)], stdout=subprocess.PIPE)
    time.sleep(0.8)
    ONLY = os.environ.get("PERF_ONLY", "")
    outp = os.path.join(HERE, f"results-{LABEL}.json")
    res = json.load(open(outp)) if ONLY and os.path.exists(outp) else {"label": LABEL, "load": {}, "scenes": {}}
    res["dist"] = dist_sizes(); res["when"] = time.strftime("%Y-%m-%d %H:%M %z")
    try:
        with sync_playwright() as p:
            b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=ARGS)
            res["gpu"] = "SwiftShader（软件渲染，无真 GPU）"
            for name, mobile, q in ([] if ONLY == "scenes" else [("mobile-iphone13-4xCPU-slow4G", True, ""), ("mobile-iphone13-4xCPU-slow4G-high", True, "?quality=high"), ("desktop-1440-nothrottle-high", False, "?quality=high")]):
                runs = []
                for i in range(RUNS):
                    runs.append(load_run(b, p, mobile, q)); print(name, i, {k: round(runs[-1][k]) for k in ['fcp', 'lcp', 'ready', 'first3d', 'tbt']}, flush=True)
                res["load"][name] = summarize(runs)
            for name, mobile, q in ([] if ONLY == "load" else [("desktop-high", False, "?quality=high"), ("mobile-default", True, ""), ("mobile-high", True, "?quality=high")]):
                print(name, flush=True)
                res["scenes"][name] = scene_run(b, p, mobile, q)
            b.close()
    finally:
        srv.terminate()
    json.dump(res, open(outp, "w"), ensure_ascii=False, indent=1)
    print("saved", f"results-{LABEL}.json")
