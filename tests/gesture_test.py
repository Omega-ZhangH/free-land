# 直接手势端到端测试 + 截图（需先 npm run build && npm run preview -- --port 4179，或 IKB_BASE=...）
# 截图写到 shots/（IKB_SHOTS 可改）
from playwright.sync_api import sync_playwright
from flower_cards import click_flower_card
import os, json
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
BASE=os.environ.get("IKB_BASE","http://localhost:4179/")
SHOTS=os.environ.get("IKB_SHOTS", str(ROOT/"shots")); os.makedirs(SHOTS, exist_ok=True)
ARGS=["--no-sandbox","--use-angle=swiftshader","--enable-unsafe-swiftshader","--ignore-gpu-blocklist"]
res={}
def ok(n,c,info=""):
    res[n]=("PASS" if c else "FAIL")+(" "+str(info) if info else ""); print(n,res[n],flush=True)

def find_on_stem(E, sid, fracs):
    """沿茎找一个真正拾取到该花枝的屏幕点"""
    for f in fracs:
        p=E(f"__ikebana.screenOf({sid},{f})")
        for dx in (0,-2,2,-4,4):
            if E(f"__ikebana.pickAt({p['x']+dx},{p['y']})")==sid: return {'x':p['x']+dx,'y':p['y']}
    return None

def setup(pg, tap=False):
    pg.goto(BASE+"?quality=low", wait_until="domcontentloaded", timeout=90000); pg.wait_for_function("window.__ikebana", timeout=90000); pg.wait_for_timeout(800)
    E=pg.evaluate
    E("localStorage.removeItem('fl.gestureHint.v1')")
    click_flower_card(pg,"rose",tap=tap); sid=E("__ikebana.selectedId")
    E(f"__ikebana.update({sid},{{x:0,z:0,tilt:25,rot:30,length:34,bend:0}})")
    E("(()=>{const g=document.querySelector('#t-gizmo'); if(g.checked){g.click();}})()")  # 关掉手柄，只测花枝本体手势
    E("__ikebana.select(null)"); pg.wait_for_timeout(300)
    pg.wait_for_function("!(__ikebana.cameraInfo().tween)", timeout=10000); pg.wait_for_timeout(300)
    return E, sid

with sync_playwright() as p:
    b=p.chromium.launch(executable_path="/usr/bin/google-chrome", args=ARGS, headless=True)
    # ---------------- desktop 1440 ----------------
    pg=b.new_page(viewport={"width":1440,"height":900}); errs=[]
    pg.on("pageerror", lambda e: errs.append(str(e)))
    E,sid=setup(pg)
    st=lambda: E(f"__ikebana.state.stems.find(s=>s.id==={sid})")
    mid=find_on_stem(E,sid,[0.6,0.55,0.65,0.5,0.7])
    ok("d_pick_mid", mid is not None, mid)
    pg.mouse.click(mid['x'],mid['y']); pg.wait_for_timeout(300)
    ok("d_tap_selects", E("__ikebana.selectedId")==sid)
    ok("d_hint_shown", E("!!document.querySelector('#gesture-hint')"))
    pg.screenshot(path=f"{SHOTS}/desktop-1440-selected-hint.png")
    # 花头拖动 → 倾斜
    s0=st(); d0=E("__ikebana.undoDepth()")
    head=find_on_stem(E,sid,[0.97,0.95,0.92,0.9,0.88])
    ok("d_pick_head", head is not None, head)
    pg.screenshot(path=f"{SHOTS}/desktop-1440-before-tilt.png")
    pg.mouse.move(head['x'],head['y']); pg.mouse.down()
    for i in range(1,16): pg.mouse.move(head['x']+i*8, head['y']+i*2)
    pg.mouse.up(); pg.wait_for_timeout(300)
    s1=st()
    ok("d_head_drag_tilt", (s1['tilt'],s1['rot'])!=(s0['tilt'],s0['rot']), (s0['tilt'],s0['rot'],'->',s1['tilt'],s1['rot']))
    ok("d_head_drag_one_undo", E("__ikebana.undoDepth()")==d0+1)
    ok("d_slider_sync_tilt", int(E("document.querySelector('#s-tilt').value"))==s1['tilt'])
    pg.screenshot(path=f"{SHOTS}/desktop-1440-after-tilt.png")
    # 中段竖拖 → 高度
    E(f"__ikebana.update({sid},{{tilt:15,rot:30}})"); E(f"__ikebana.select({sid})"); pg.wait_for_timeout(300)
    pg.wait_for_function("!(__ikebana.cameraInfo().tween)", timeout=10000)
    mid=find_on_stem(E,sid,[0.55,0.5,0.6,0.45,0.65]); h0=E(f"__ikebana.tipHeight({sid})")
    pg.mouse.move(mid['x'],mid['y']); pg.mouse.down()
    for i in range(1,11): pg.mouse.move(mid['x'], mid['y']-i*6)
    pg.mouse.up(); pg.wait_for_timeout(300); h1=E(f"__ikebana.tipHeight({sid})")
    ok("d_mid_vertical_drag_height", h1>h0+1, (h0,h1))
    # 滚轮 → 高度；Alt+滚轮 → 弯度
    pg.wait_for_function("!(__ikebana.cameraInfo().tween)", timeout=10000)
    mid=find_on_stem(E,sid,[0.55,0.5,0.6,0.45,0.65]); cam0=E("JSON.stringify(__ikebana.cameraInfo())")
    pg.mouse.move(mid['x'],mid['y']); h0=E(f"__ikebana.tipHeight({sid})"); d0=E("__ikebana.undoDepth()")
    for _ in range(3): pg.mouse.wheel(0,100); pg.wait_for_timeout(40)
    pg.wait_for_timeout(2200); h1=E(f"__ikebana.tipHeight({sid})")
    ok("d_wheel_height", h1<h0-1, (h0,h1))
    ok("d_wheel_one_undo", E("__ikebana.undoDepth()")==d0+1, (d0, E("__ikebana.undoDepth()")))
    b0=st().get('bend',0) or 0
    pg.keyboard.down("Alt")
    for _ in range(3): pg.mouse.wheel(0,-100); pg.wait_for_timeout(40)
    pg.keyboard.up("Alt"); pg.wait_for_timeout(1500)
    b1=st().get('bend',0)
    ok("d_alt_wheel_bend", b1==b0+6, (b0,b1))
    ok("d_slider_sync_bend", int(E("document.querySelector('#s-bend').value"))==b1)
    # Shift + 拖 → 朝向
    mid=find_on_stem(E,sid,[0.55,0.5,0.6,0.45,0.65]); r0=st()['rot']
    pg.keyboard.down("Shift"); pg.mouse.move(mid['x'],mid['y']); pg.mouse.down()
    for i in range(1,11): pg.mouse.move(mid['x']+i*6, mid['y'])
    pg.mouse.up(); pg.keyboard.up("Shift"); pg.wait_for_timeout(300)
    r1=st()['rot']; ok("d_shift_drag_rot", (r1-r0)%360==30, (r0,r1))
    # 底部拖 → 插点（水盘 + 剑山，开口大）
    E("__ikebana.setVessel('suiban')"); E(f"__ikebana.update({sid},{{x:0,z:0,tilt:20,rot:30}})"); E(f"__ikebana.select({sid})"); pg.wait_for_timeout(400)
    pg.wait_for_function("!(__ikebana.cameraInfo().tween)", timeout=10000); pg.wait_for_timeout(300)
    pos=lambda s:(s['ins']['x'],s['ins']['z']) if s.get('ins') else (s['x'],s['z'])
    base=find_on_stem(E,sid,[0.15,0.1,0.2,0.05,0.25]); s0=st(); d0=E("__ikebana.undoDepth()")
    if base:
        pg.screenshot(path=f"{SHOTS}/desktop-1440-before-move.png")
        pg.mouse.move(base['x'],base['y']); pg.mouse.down()
        for i in range(1,11): pg.mouse.move(base['x']+i*6, base['y'])
        pg.mouse.up(); pg.wait_for_timeout(300); s1=st()
        ok("d_base_drag_moves_insert", pos(s1)!=pos(s0) and s1['tilt']==s0['tilt'] and E("__ikebana.undoDepth()")==d0+1, (pos(s0),pos(s1)))
        pg.screenshot(path=f"{SHOTS}/desktop-1440-after-move.png")
    else: ok("d_base_drag_moves_insert", False, "no base pick")
    # 空白处拖：相机仍然转动、花枝不变
    s0=st(); c0=E("JSON.stringify(__ikebana.cameraInfo())")
    pg.mouse.move(520,700); pg.mouse.down()
    for i in range(1,11): pg.mouse.move(520+i*10,700)
    pg.mouse.up(); pg.wait_for_timeout(300)
    ok("d_empty_drag_orbits_camera", E("JSON.stringify(__ikebana.cameraInfo())")!=c0 and st()==s0)
    # 撤销恢复
    pg.click('#gesture-hint button'); ok("d_hint_dismiss", not E("!!document.querySelector('#gesture-hint')") and E("localStorage.getItem('fl.gestureHint.v1')")=='1')
    ok("d_no_page_errors", not errs, errs[:3])
    # ---------------- mobile 390 ----------------
    pg.close()
    ctx=b.new_context(viewport={"width":390,"height":844}, device_scale_factor=2, is_mobile=True, has_touch=True)
    pg=ctx.new_page(); errs=[]; pg.on("pageerror", lambda e: errs.append(str(e)))
    E,sid=setup(pg, tap=True)
    st=lambda: E(f"__ikebana.state.stems.find(s=>s.id==={sid})")
    cdp=ctx.new_cdp_session(pg)
    mid=find_on_stem(E,sid,[0.6,0.55,0.65,0.5,0.7])
    ok("m_pick_mid", mid is not None, mid)
    pg.touchscreen.tap(mid['x'],mid['y']); pg.wait_for_timeout(400)
    ok("m_tap_selects", E("__ikebana.selectedId")==sid)
    ok("m_hint_shown", E("!!document.querySelector('#gesture-hint')"))
    pg.wait_for_function("!(__ikebana.cameraInfo().tween)", timeout=10000); pg.wait_for_timeout(300)
    pg.screenshot(path=f"{SHOTS}/mobile-390-selected-hint.png")
    T=lambda typ,pts: cdp.send("Input.dispatchTouchEvent",{"type":typ,"touchPoints":[{"x":x,"y":y,"id":i} for i,(x,y) in enumerate(pts)]})
    # 双指捏合（第一指在花枝上）→ 弯度
    mid=find_on_stem(E,sid,[0.6,0.55,0.65,0.5,0.7]); s0=st(); d0=E("__ikebana.undoDepth()"); c0=E("JSON.stringify(__ikebana.cameraInfo())")
    x,y=mid['x'],mid['y']
    T("touchStart",[(x,y)]); T("touchStart",[(x,y),(x+40,y)])
    for i in range(1,11): T("touchMove",[(x,y),(x+40+i*6,y)])
    T("touchEnd",[]); pg.wait_for_timeout(300); s1=st()
    ok("m_pinch_bend", (s1.get('bend') or 0)>(s0.get('bend') or 0), (s0.get('bend'),s1.get('bend')))
    ok("m_pinch_one_undo", E("__ikebana.undoDepth()")==d0+1)
    ok("m_pinch_camera_untouched", E("JSON.stringify(__ikebana.cameraInfo())")==c0)
    pg.screenshot(path=f"{SHOTS}/mobile-390-after-pinch.png")
    # 双指旋转 → 朝向
    mid=find_on_stem(E,sid,[0.6,0.55,0.65,0.5,0.7]); x,y=mid['x'],mid['y']; r0=st()['rot']
    import math
    T("touchStart",[(x,y)]); T("touchStart",[(x,y),(x+60,y)])
    for i in range(1,11):
        a=math.radians(4.5*i); T("touchMove",[(x,y),(x+60*math.cos(a),y+60*math.sin(a))])
    T("touchEnd",[]); pg.wait_for_timeout(300); r1=st()['rot']
    ok("m_twist_rot", (r1-r0)%360==45, (r0,r1))
    # 单指拖花头 → 倾斜
    head=find_on_stem(E,sid,[0.97,0.95,0.92,0.9,0.88]); s0=st()
    pg.screenshot(path=f"{SHOTS}/mobile-390-before-tilt.png")
    if head:
        x,y=head['x'],head['y']; T("touchStart",[(x,y)])
        for i in range(1,13): T("touchMove",[(x-i*6,y+i*2)])
        T("touchEnd",[]); pg.wait_for_timeout(300); s1=st()
        ok("m_head_drag_tilt", (s1['tilt'],s1['rot'])!=(s0['tilt'],s0['rot']), (s0['tilt'],s0['rot'],'->',s1['tilt'],s1['rot']))
    else: ok("m_head_drag_tilt", False, "no head pick")
    pg.screenshot(path=f"{SHOTS}/mobile-390-after-tilt.png")
    ok("m_no_hscroll", E("document.documentElement.scrollWidth<=innerWidth+1"))
    ok("m_no_page_errors", not errs, errs[:3])
    b.close()
fails=[k for k,v in res.items() if v.startswith("FAIL")]
print(json.dumps({"pass":len(res)-len(fails),"total":len(res),"fails":fails}))
raise SystemExit(1 if fails else 0)
