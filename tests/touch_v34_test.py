# v3.4 触控手感验收（Playwright + Chromium 触屏模拟，iPhone 13 视口，CDP 多点触控）
# 需先 npm run build 并起静态服务（如 npm run preview -- --port 4179，或 IKB_BASE=...）
# 用例：单指空白处转视角；双指捏合缩放；单指拖花枝不转视角；拖花枝时第二根手指落下不动相机、拖动继续；
#      先单指转视角、第二根手指落在花枝上 → 不会拖动花枝（变成双指缩放）；轻点花枝（5 px 抖动）只选中不挪动。
import os, sys, json, math
from playwright.sync_api import sync_playwright
BASE = os.environ.get("IKB_BASE", "http://localhost:4179/")
ARGS = ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]
res = {}
def ok(name, cond, info=""):
    res[name] = ("PASS" if cond else "FAIL") + (" " + json.dumps(info, ensure_ascii=False)[:260] if info != "" else "")
    print(name, res[name], flush=True)

with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=ARGS)
    d = dict(p.devices["iPhone 13"]); d.pop("default_browser_type", None)
    ctx = b.new_context(**d); pg = ctx.new_page(); errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(BASE + "?quality=low&seed=7"); pg.wait_for_function("window.__ikebana", timeout=120000); pg.wait_for_timeout(1200)
    cdp = ctx.new_cdp_session(pg)
    E = pg.evaluate
    def touch(kind, pts):
        cdp.send("Input.dispatchTouchEvent", {"type": kind, "touchPoints": [{"x": x, "y": y, "id": i, "radiusX": 4, "radiusY": 4, "force": 1} for i, (x, y) in pts]})
    def settle(ms=900): pg.wait_for_timeout(ms)
    def cam(): return E("(() => { const c = __ikebana.cameraInfo(); return { dist: c.dist, az: c.az, elev: c.elev }; })()")
    def stem(i): return E(f"(() => {{ const s = __ikebana.state.stems.find(s => s.id === {i}); return {{ x: s.x, z: s.z, ins: s.ins ? {{ x: s.ins.x, z: s.ins.z }} : null }}; }})()")
    def same_cam(a, b, tol=0.05): return abs(a["dist"] - b["dist"]) < tol and abs(a["az"] - b["az"]) < tol and abs(a["elev"] - b["elev"]) < tol

    # 一枝花，居中、斜一点，方便点中。
    # 手机插入第一枝会收起抽屉并补一次取景；点选花枝又会切到「调整」并拉开抽屉，镜头再 tween 一帧。
    # 先把抽屉和分页稳定住，再量视角，否则取景补间会被算进「单指旋转 / 拖花枝」。
    E("__ikebana.addStem('rose')"); settle(600)
    pg.click('#panel-nav button[data-tab="adjust"]')
    pg.wait_for_timeout(400)
    pg.wait_for_function("!__ikebana.cameraInfo().tween", timeout=8000)
    pg.wait_for_timeout(250)
    sid = E("__ikebana.state.stems[0].id")
    E(f"__ikebana.select(null)"); settle(300)
    rect = E("(() => { const r = document.querySelector('#stage canvas').getBoundingClientRect(); return { l: r.left, t: r.top, w: r.width, h: r.height }; })()")
    # 空白点：画布左上部（确认拾取不到花枝）
    empty = (rect["l"] + rect["w"] * 0.18, rect["t"] + rect["h"] * 0.30)
    ok("setup_empty_point_misses", E(f"__ikebana.pickAt({empty[0]}, {empty[1]})") is None)
    def stem_pt():
        for f in (0.5, 0.6, 0.4, 0.7, 0.3):
            q = E(f"__ikebana.screenOf({sid}, {f})")
            if E(f"__ikebana.pickAt({q['x']}, {q['y']})") == sid: return (q["x"], q["y"])
        return None
    sp = stem_pt(); ok("setup_stem_point_hits", sp is not None, sp)

    # A 单指空白处拖动 → 旋转视角，花枝不动
    c0, s0 = cam(), stem(sid)
    touch("touchStart", [(0, empty)])
    for k in range(1, 9): touch("touchMove", [(0, (empty[0] + k * 12, empty[1]))])
    touch("touchEnd", []); settle()
    c1 = cam()
    ok("A_one_finger_rotates", abs(c1["az"] - c0["az"]) > 3 and abs(c1["dist"] - c0["dist"]) < 1, {"az0": round(c0["az"], 1), "az1": round(c1["az"], 1)})
    ok("A_stem_unchanged", stem(sid) == s0)

    # B 双指捏合（张开）→ 拉近
    E("__ikebana.setView('front', true)"); settle(400)
    # 抽屉拉开后花头占画面中部；捏合落在已经确认点不中花枝的空白处，避免被当成拖枝
    c0 = cam(); cx, cy = empty
    a, b2 = (cx - 30, cy), (cx + 30, cy)
    touch("touchStart", [(0, a)]); touch("touchStart", [(0, a), (1, b2)])
    for k in range(1, 11): touch("touchMove", [(0, (a[0] - k * 8, a[1])), (1, (b2[0] + k * 8, b2[1]))])
    touch("touchEnd", []); settle()
    c1 = cam()
    ok("B_pinch_zooms_in", c1["dist"] < c0["dist"] * 0.92, {"d0": round(c0["dist"], 1), "d1": round(c1["dist"], 1)})

    # C 单指按在花枝上拖动 → 花枝移动，相机不动
    E("__ikebana.setView('front', true)"); E("__ikebana.select(null)"); settle(1200)
    sp = stem_pt(); c0, s0 = cam(), stem(sid)
    touch("touchStart", [(0, sp)])
    dragging = E("__ikebana.dragging")
    for k in range(1, 9): touch("touchMove", [(0, (sp[0] + k * 6, sp[1]))])
    touch("touchEnd", []); settle()
    c1, s1 = cam(), stem(sid)
    ok("C_drag_stem_kind_move", dragging == "move", dragging)
    ok("C_drag_stem_moves_stem", s1 != s0, {"before": s0, "after": s1})
    ok("C_drag_stem_camera_still", same_cam(c0, c1), {"c0": c0, "c1": c1})
    E("__ikebana.undo()"); settle(300)

    # D 拖花枝时第二根手指落下并移动 → 相机不动、拖动继续（先取消选中，免得按到弯度手柄）
    E("__ikebana.select(null)"); settle(300)
    sp = stem_pt(); c0, s0 = cam(), stem(sid)
    far = (rect["l"] + rect["w"] * 0.8, rect["t"] + rect["h"] * 0.3)
    touch("touchStart", [(0, sp)])
    touch("touchMove", [(0, (sp[0] + 10, sp[1]))])
    touch("touchStart", [(0, (sp[0] + 10, sp[1])), (1, far)])
    for k in range(1, 9): touch("touchMove", [(0, (sp[0] + 10 + k * 5, sp[1])), (1, (far[0] + k * 10, far[1] + k * 6))])
    still = E("__ikebana.dragging")
    touch("touchEnd", []); settle()
    c1, s1 = cam(), stem(sid)
    ok("D_second_finger_keeps_drag", still == "move", still)
    ok("D_second_finger_camera_still", same_cam(c0, c1), {"c0": c0, "c1": c1})
    ok("D_stem_followed_first_finger", s1 != s0)
    E("__ikebana.undo()"); settle(300)

    # E 先单指在空白处转视角，第二根手指落在花枝上 → 不拖花枝，变双指缩放
    E("__ikebana.setView('front', true)"); settle(400)
    sp = stem_pt(); c0, s0 = cam(), stem(sid)
    touch("touchStart", [(0, empty)])
    touch("touchMove", [(0, (empty[0] + 4, empty[1]))])
    touch("touchStart", [(0, (empty[0] + 4, empty[1])), (1, sp)])
    dr = E("__ikebana.dragging")
    for k in range(1, 9): touch("touchMove", [(0, (empty[0] + 4 - k * 6, empty[1] - k * 4)), (1, (sp[0] + k * 6, sp[1] + k * 4))])
    touch("touchEnd", []); settle()
    c1, s1 = cam(), stem(sid)
    ok("E_second_finger_on_stem_no_drag", dr is None and s1 == s0, {"dragging": dr, "s0": s0, "s1": s1})
    ok("E_becomes_pinch_zoom", c1["dist"] < c0["dist"] - 0.5, {"d0": round(c0["dist"], 1), "d1": round(c1["dist"], 1)})

    # F 轻点花枝（5 px 抖动）→ 选中、不挪动
    E("__ikebana.setView('front', true)"); settle(400)
    E("__ikebana.select(null)"); settle(200)
    sp = stem_pt(); s0, u0 = stem(sid), E("__ikebana.undoDepth()")
    touch("touchStart", [(0, sp)]); touch("touchMove", [(0, (sp[0] + 3, sp[1] + 4))]); touch("touchEnd", []); settle(500)
    ok("F_tap_with_jitter_selects", E("__ikebana.selectedId") == sid)
    ok("F_tap_with_jitter_no_move", stem(sid) == s0 and E("__ikebana.undoDepth()") == u0, {"s0": s0, "s1": stem(sid)})

    # G 页面不跟着手指滚动 / 缩放（canvas touch-action: none）
    ok("G_canvas_touch_action_none", E("getComputedStyle(document.querySelector('#stage canvas')).touchAction") == "none")
    # H 在画布上竖向快速滑动 / 双指捏合：页面（window 与 document.scrollingElement）不滚动、不缩放
    scroll = "(() => ({ y: window.scrollY, x: window.scrollX, se: document.scrollingElement.scrollTop, vv: window.visualViewport ? +visualViewport.scale.toFixed(3) : 1 }))()"
    E("__ikebana.setView('front', true)"); settle(400)
    p0 = E(scroll)
    touch("touchStart", [(0, empty)])
    for k in range(1, 12): touch("touchMove", [(0, (empty[0], empty[1] + k * 25))])
    touch("touchEnd", []); settle(400)
    touch("touchStart", [(0, empty)])
    for k in range(1, 12): touch("touchMove", [(0, (empty[0], empty[1] + 250 - k * 25))])
    touch("touchEnd", []); settle(400)
    a, b2 = (cx - 30, cy), (cx + 30, cy)
    touch("touchStart", [(0, a)]); touch("touchStart", [(0, a), (1, b2)])
    for k in range(1, 8): touch("touchMove", [(0, (a[0] - k * 8, a[1])), (1, (b2[0] + k * 8, b2[1]))])
    touch("touchEnd", []); settle(600)
    p1 = E(scroll)
    ok("H_canvas_swipe_no_page_scroll", p0 == p1, {"before": p0, "after": p1})
    ok("no_page_errors", not errs, errs[:3])
    b.close()

fails = [k for k, v in res.items() if v.startswith("FAIL")]
print(f"\n{len(res) - len(fails)}/{len(res)} PASS", "FAILS:", fails)
sys.exit(1 if fails else 0)
