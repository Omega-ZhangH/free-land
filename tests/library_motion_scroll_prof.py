# 390 宽滚动卡顿测量 + 长任务归因。IKB_BASE=http://127.0.0.1:<port>/ python3 tests/library_motion_scroll_prof.py
# 场景：进「线条」分类（含实物扫描卡），立刻把卡片条来回滚（扫描卡在滚动中进出视口），停在扫描卡处等 8 s 让它们空闲加载，再来回滚一遍（已加载状态）。
import os, json, sys
from playwright.sync_api import sync_playwright
BASE = os.environ.get("IKB_BASE", "http://127.0.0.1:4318/").rstrip("/") + "/"
ARGS = ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]
RUNS = int(os.environ.get("RUNS", "2"))
JS_SETUP = """() => { window.__lt = []; new PerformanceObserver(l => { for (const e of l.getEntries()) window.__lt.push({start: e.startTime, dur: e.duration}); }).observe({type: 'longtask', buffered: false});
  window.__loaf = []; new PerformanceObserver(l => { for (const e of l.getEntries()) if (e.blockingDuration > 0 || e.duration > 100) window.__loaf.push({start: e.startTime, dur: e.duration, block: e.blockingDuration, render: e.renderStart ? e.startTime + e.duration - e.renderStart : 0,
    scripts: e.scripts.map(s => ({fn: s.sourceFunctionName, src: (s.sourceURL || '').split('/').pop(), inv: s.invoker, dur: Math.round(s.duration)})).filter(s => s.dur > 10)}); }).observe({type: 'long-animation-frame', buffered: false}); }"""
JS_SCROLL = """async (dirs) => {
  // 手机布局里 #cards 是横向滚动条带；桌面是纵向
  const el = document.querySelector('#cards'), horiz = el.scrollWidth > el.clientWidth + 4;
  const prop = horiz ? 'scrollLeft' : 'scrollTop';
  const max = horiz ? el.scrollWidth - el.clientWidth : el.scrollHeight - el.clientHeight, T = 3000, frames = []; const t0 = performance.now(); let prev = t0;
  for (const dir of dirs) {
    const s = performance.now();
    await new Promise(res => { const step = now => { frames.push(now - prev); prev = now; const k = Math.min(1, (now - s) / T);
      el[prop] = dir > 0 ? max * k : max * (1 - k); if (k < 1) requestAnimationFrame(step); else res(); }; requestAnimationFrame(step); });
  }
  return { frames, t0, t1: performance.now(), max, horiz };
}"""
def stats(fr):
    fr = sorted(fr[1:]); n = len(fr)
    return {"frames": n, "median_ms": round(fr[n // 2], 1), "p95_ms": round(fr[int(n * .95)], 1), "max_ms": round(fr[-1], 1), "over50ms": sum(f > 50 for f in fr)}
out = {}
with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=ARGS, headless=True)
    for q in ["?libprof=1", "?libmotion=0"]:
        for run in range(RUNS):
            ctx = b.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
            pg = ctx.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
            pg.goto(BASE + q, wait_until="load")
            pg.wait_for_selector('#cat-tabs button[data-cat="line"]', timeout=60000); pg.wait_for_timeout(4000)
            pg.click('#cat-tabs button[data-cat="line"]'); pg.wait_for_timeout(300)
            pg.evaluate(JS_SETUP)
            r = pg.evaluate(JS_SCROLL, [1, -1, 1])  # 停在最右：扫描卡留在视口里，停下后应补载
            lt_first = [x for x in pg.evaluate("window.__lt") if x["start"] >= r["t0"] - 50]; loaf_first = pg.evaluate("window.__loaf")
            # 停下后扫描卡应在空闲时补上；再滚一遍测「已加载」状态
            pg.wait_for_timeout(8000)
            canv = pg.evaluate("[...document.querySelectorAll('#cards .card[data-type]')].filter(c=>c.querySelector('.lib-motion-canvas')).map(c=>c.dataset.type)")
            n0 = len(pg.evaluate("window.__libMotionProf || []"))
            pg.evaluate(JS_SETUP); r2 = pg.evaluate(JS_SCROLL, [-1, 1, -1, 1])
            lt2 = pg.evaluate("window.__lt")
            warm = stats(r2["frames"]); warm.update(longtasks=len(lt2), longtask_max_ms=round(max([x["dur"] for x in lt2], default=0)), over200=sum(x["dur"] > 200 for x in lt2))
            lt = lt_first
            prof = pg.evaluate("window.__libMotionProf || []")
            att = []
            for t in lt:
                hit = {}
                for e in prof:
                    if e["kind"] == "scan-inflight": continue
                    ov = min(t["start"] + t["dur"], e["start"] + e["dur"]) - max(t["start"], e["start"])
                    if ov > 0: hit[e["kind"]] = round(hit.get(e["kind"], 0) + ov, 1)
                infl = [e.get("type") for e in prof if e["kind"] == "scan-inflight" and e["start"] <= t["start"] <= e["start"] + e["dur"]]
                att.append({"dur": round(t["dur"]), "ours": hit, "unattributed": round(t["dur"] - sum(hit.values())), "during_scan_load": infl})
            kinds = {}
            for e in prof:
                if e["kind"] == "scan-inflight": continue
                k = kinds.setdefault(e["kind"], {"n": 0, "total": 0, "max": 0}); k["n"] += 1; k["total"] = round(k["total"] + e["dur"], 1); k["max"] = round(max(k["max"], e["dur"]), 1)
            st = stats(r["frames"]); st.update(longtasks=len(lt), longtask_max_ms=round(max([x["dur"] for x in lt], default=0)), over200=sum(x["dur"] > 200 for x in lt))
            out[f"{q}#{run}"] = {"scroll": st, "scroll_after_load": warm, "canvases_after_stop": canv, "longtask_attr": att, "phase_totals": kinds, "scan_loads": [{"type": e.get("type"), "dur": round(e["dur"])} for e in prof if e["kind"] == "scan-inflight"], "errors": errs, "max": r["max"], "horiz": r["horiz"], "loaf": [x for x in loaf_first if x["start"] >= r["t0"] - 50 and x["dur"] > 50]}
            ctx.close()
    b.close()
print(json.dumps(out, ensure_ascii=False, indent=1))
