# v2.1 高度控件端到端测试（需先 npm run build && npm run preview -- --port 4179）
from playwright.sync_api import sync_playwright
from flower_cards import click_flower_card
import json, re
from pathlib import Path
import os as _os, tempfile as _tf
ROOT=Path(__file__).resolve().parents[1]
OUT=_os.environ.get("IKB_OUT", _os.path.join(_tf.gettempdir(),"ikb"))+"/"; _os.makedirs(OUT, exist_ok=True)
BASE=_os.environ.get("IKB_BASE","http://localhost:4179/")
ARGS=["--no-sandbox","--use-angle=swiftshader","--enable-unsafe-swiftshader","--ignore-gpu-blocklist"]
res={}
def ok(name, cond, info=""):
    res[name]=("PASS" if cond else "FAIL")+(" "+str(info) if info else "")
    print(name, res[name], flush=True)
def num(t): m=re.search(r"(-?\d+(?:\.\d+)?)", t or ""); return float(m.group(1)) if m else None

def attach(pg):
    errs=[]
    pg.on("console", lambda m: errs.append(f"{m.type}: {m.text}") if m.type in ("error","warning") else None)
    pg.on("pageerror", lambda e: errs.append("PAGEERR "+str(e)))
    return errs

# 防挂死：每个页面的点击 / 定位 / 等待默认 30 s 超时，导航 90 s；整个脚本另有总时限，超时抛异常，
# with sync_playwright() 退出时会关掉浏览器，不留进程。
STEP_TIMEOUT_MS=30000; NAV_TIMEOUT_MS=90000
import signal as _signal
def _watchdog(sec):
    def _boom(*_): raise TimeoutError(f"test exceeded {sec}s total")
    _signal.signal(_signal.SIGALRM, _boom); _signal.alarm(sec)
def _with_timeouts(browser):
    """浏览器上新建的 context / page 统一设默认超时。"""
    nc, np_ = browser.new_context, browser.new_page
    def new_context(*a, **kw):
        c = nc(*a, **kw); c.set_default_timeout(STEP_TIMEOUT_MS); c.set_default_navigation_timeout(NAV_TIMEOUT_MS); return c
    def new_page(*a, **kw):
        pg = np_(*a, **kw); pg.set_default_timeout(STEP_TIMEOUT_MS); pg.set_default_navigation_timeout(NAV_TIMEOUT_MS); return pg
    browser.new_context, browser.new_page = new_context, new_page
    return browser

_watchdog(420)
with sync_playwright() as p:
    b=_with_timeouts(p.chromium.launch(executable_path="/usr/bin/google-chrome", args=ARGS, headless=True))
    # ================= desktop =================
    pg=b.new_page(viewport={"width":1440,"height":900}); errs=attach(pg)
    pg.goto(BASE+"?quality=low"); pg.wait_for_function("window.__ikebana", timeout=90000); pg.wait_for_timeout(800)
    E=pg.evaluate
    V=lambda sel: pg.evaluate(f"document.querySelector('{sel}').textContent")
    vis=lambda sel: pg.evaluate(f"(()=>{{const e=document.querySelector('{sel}');return !!e && getComputedStyle(e).display!=='none' && e.offsetParent!==null}})()")
    tip=lambda i: E(f"__ikebana.tipHeight({i})")
    stem=lambda i: E(f"__ikebana.state.stems.find(s=>s.id==={i})")
    ok("d_hint_when_unselected", vis('#sel-hint') and '点画面里任意一枝花' in V('#sel-hint') and not vis('#height-card'), V('#sel-hint')[:20])
    ok("d_total_disabled_empty", E("document.querySelector('#t-plus').disabled") and V('#v-total')=='–')
    click_flower_card(pg, "rose"); sid=E("__ikebana.selectedId")
    ok("d_height_card_visible", vis('#height-card') and not vis('#sel-hint') and V('#height-card .hc-head b')=='高度')
    ok("d_height_value_cm", V('#v-height').endswith(' cm') and abs(num(V('#v-height'))-tip(sid))<=0.51, (V('#v-height'), tip(sid)))
    ok("d_old_length_label_gone", '枝长（露出入口）' not in E("document.querySelector('#adjust').innerText.split('\\n').slice(0,4).join('|')"))
    # +/- buttons
    E(f"__ikebana.update({sid},{{tilt:30,rot:90,x:0,z:0,length:30}})"); h0=num(V('#v-height')); d0=E("__ikebana.undoDepth()"); L0=stem(sid)['length']
    pg.click('#h-plus'); h1=num(V('#v-height'))
    pg.click('#h-plus'); h2=num(V('#v-height'))
    pg.click('#h-minus'); h3=num(V('#v-height'))
    ok("d_plus_minus_1cm", (h1,h2,h3)==(h0+1,h0+2,h0+1), (h0,h1,h2,h3))
    ok("d_plus_minus_undo_steps", E("__ikebana.undoDepth()")==d0+3)
    E("__ikebana.undo()"); E("__ikebana.undo()"); E("__ikebana.undo()")
    ok("d_undo_restores_height", stem(sid)['length']==L0 and num(V('#v-height'))==h0, (stem(sid)['length'], V('#v-height')))
    E("__ikebana.redo()"); ok("d_redo", num(V('#v-height'))==h0+1); E("__ikebana.undo()")
    # slider mouse drag (cm units)
    sl=E("(()=>{const e=document.querySelector('#s-height');return [+e.min,+e.max,+e.value]})()")
    ok("d_slider_in_cm", sl[0]<=round(tip(sid))<=sl[1] and sl[2]==round(tip(sid)), sl)
    bx=pg.locator('#s-height').bounding_box(); y=bx['y']+bx['height']/2
    fx=lambda v: bx['x']+8+(bx['width']-16)*(v-sl[0])/(sl[1]-sl[0])
    tgt=round(h0+12); d0=E("__ikebana.undoDepth()")
    pg.mouse.move(fx(h0),y); pg.mouse.down(); pg.mouse.move(fx(tgt),y,steps=10); pg.mouse.up(); pg.wait_for_timeout(200)
    ht=tip(sid)
    ok("d_slider_drag_changes_height", abs(ht-tgt)<=2.5 and ht>h0+8, (h0, tgt, round(ht,2)))
    ok("d_slider_one_undo", E("__ikebana.undoDepth()")==d0+1)
    E("__ikebana.undo()"); ok("d_slider_undo", abs(tip(sid)-h0)<0.6, tip(sid))
    pg.focus('#s-height'); hk=tip(sid)
    for _ in range(4): pg.keyboard.press('ArrowRight')
    pg.wait_for_timeout(100); ok("d_slider_keyboard", tip(sid)>hk+2, (hk, tip(sid)))
    pg.keyboard.press('Backspace'); ok("d_backspace_on_slider_keeps_stem", E("__ikebana.state.stems.length")==1)
    # vessels incl. kenzan / basket / wall-fit cases
    cases=[('bamboo',dict(x=3,z=0,tilt=85,rot=90)),('bamboo',dict(x=0,z=0,tilt=60,rot=90)),('ceramic',dict(x=2,z=0,tilt=80,rot=90)),
           ('ceramic',dict(x=-2,z=-2,tilt=60,rot=45)),('glass',dict(x=2,z=0,tilt=85,rot=90)),('suiban',dict(x=1.13,z=0.77,tilt=70,rot=30)),
           ('suiban',dict(x=0,z=0,tilt=10,rot=0)),('basket',dict(x=8,z=0,tilt=75,rot=90)),('basket',dict(x=0,z=0,tilt=20,rot=0)),('tallbamboo',dict(x=0,z=0,tilt=45,rot=0))]
    # v3.0-C′：80° 时高度增益取决于花头下垂（随 seed 变化，曾偶发 +0.8 cm < 1.0 阈值）——≥80° 只要不降低且出现“接近水平”提示即可
    # v3.0-A：花头自重下垂后，85° 近水平的玫瑰加长枝条几乎不再升高（甚至略降）；此时只要求不降低且提示“接近水平”
    # 近水平守卫（solver FLAT_GAIN_MIN）：+1 cm 枝长增益 < 0.1 cm 时不再加长——出现“接近水平”提示且几乎没升高时，枝长须保持 30 cm
    vres={}
    for v,pp in cases:
        E(f"__ikebana.setVessel('{v}')"); pp['length']=30
        E(f"__ikebana.update({sid},{json.dumps(pp)})"); E(f"__ikebana.select({sid})")
        info=E(f"__ikebana.stemInfo({sid})"); s0=stem(sid); a=tip(sid)
        for _ in range(3): pg.click('#h-plus')
        b3=tip(sid); s1=stem(sid); flat_hint=any(k in (V('#toast') or '') for k in ('接近水平','扶起到'))  # v3.5：近水平改为「保持角度只能到… · 扶起到 X cm」
        pg.click('#h-minus'); c1=tip(sid)
        wc=E(f"__ikebana.wallClearance({sid})")
        hv=num(V('#v-height'))
        kenz_ok = True
        if v=='suiban':
            zi=s1['z']/(0.5*0.866); xi=(s1['x']-(0.25 if round(zi)%2 else 0))/0.5
            kenz_ok = abs(zi-round(zi))<1e-3 and abs(xi-round(xi))<1e-3
        good = (b3>a+2.4 or (pp['tilt']>=80 and b3>a+1.0) or (pp['tilt']>=80 and b3>=a-0.05 and flat_hint)) and c1<b3-0.4 and (s1['x'],s1['z'],s1['tilt'])==(s0['x'],s0['z'],s0['tilt']) and (wc.get('kenzan') or wc['min']>=-0.01) and kenz_ok and abs(hv-c1)<=0.51 and (not flat_hint or b3>a+1.0 or s1['length']==pp['length'])
        vres[f"{v}:{pp['tilt']}"]=dict(ok=good, info={k:info.get(k) for k in ('adj','shifted','resting','snapped') if info.get(k)}, h=[round(a,1),round(b3,1),round(c1,1)], L=s1['length'], flat=flat_hint)
    ok("d_vessels_wallfit_kenzan_height", all(r['ok'] for r in vres.values()), vres)
    # wall-fit tilt clamp is not undone by height change, and height remains consistent
    E("__ikebana.setVessel('ceramic')"); E(f"__ikebana.update({sid},{{x:2,z:0,tilt:80,rot:90,length:30}})")
    t_cl=stem(sid)['tilt']; pg.click('#h-plus'); pg.click('#h-plus')
    ok("d_wallfit_tilt_clamp_stable", stem(sid)['tilt']==t_cl and E(f"__ikebana.stemInfo({sid})")['adj'] in (True,False), (t_cl, stem(sid)['tilt'], E(f"__ikebana.stemInfo({sid})")))
    # limits
    E(f"__ikebana.update({sid},{{length:110}})"); E(f"__ikebana.select({sid})")
    ok("d_limit_max_disables_plus", E("document.querySelector('#h-plus').disabled") and '最长' in V('#h-limit'))
    E(f"__ikebana.update({sid},{{length:4}})"); E(f"__ikebana.select({sid})")
    ok("d_limit_min_disables_minus", E("document.querySelector('#h-minus').disabled"))
    # 3D handle drag (mouse)
    E("__ikebana.setVessel('bamboo')"); E(f"__ikebana.update({sid},{{x:0,z:0,tilt:20,rot:0,length:30}})"); E(f"__ikebana.select({sid})"); pg.wait_for_timeout(300)
    # v3.2：展台 hero 机位在花束长高时会补间拉远（550 ms）——等镜头停稳再取手柄屏幕坐标
    pg.wait_for_function("!(__ikebana.cameraInfo().tween)", timeout=10000); pg.wait_for_timeout(200)
    hp=E(f"__ikebana.screenOf({sid},'height')"); tp=E(f"__ikebana.screenOf({sid},'tip')"); a=tip(sid); d0=E("__ikebana.undoDepth()")
    ok("d_handle_distinct_from_tipball", ((hp['x']-tp['x'])**2+(hp['y']-tp['y'])**2)**0.5>25, (hp,tp))
    pg.mouse.move(hp['x'],hp['y']); pg.mouse.down()
    for i in range(1,13): pg.mouse.move(hp['x'],hp['y']-i*6)
    pg.mouse.up(); up=tip(sid); st=stem(sid)
    ok("d_handle_drag_up", up>a+4 and st['tilt']==20 and st['rot']==0, (round(a,1), round(up,1)))
    ok("d_handle_one_undo", E("__ikebana.undoDepth()")==d0+1)
    # 往上拖长高后，松手会补拉远镜头（stage-host fit()，setTimeout 0 + 550 ms 补间）——等镜头停稳再取手柄坐标
    pg.wait_for_timeout(100); pg.wait_for_function("!(__ikebana.cameraInfo().tween)", timeout=10000); pg.wait_for_timeout(200)
    hp=E(f"__ikebana.screenOf({sid},'height')")
    pg.mouse.move(hp['x'],hp['y']); pg.mouse.down()
    for i in range(1,13): pg.mouse.move(hp['x'],hp['y']+i*6)
    pg.mouse.up(); dn=tip(sid)
    ok("d_handle_drag_down", dn<up-4, (round(up,1), round(dn,1)))
    E("__ikebana.undo()"); E("__ikebana.undo()"); ok("d_handle_undo", abs(tip(sid)-a)<0.01)
    # quick bar
    ok("d_quickbar_visible", vis('#quick-height'))
    q0=num(V('#q-val')); pg.click('#q-plus'); ok("d_quickbar_plus", num(V('#q-val'))==q0+1 and num(V('#v-height'))==q0+1)
    # ---- 整体高度
    E("__ikebana.loadDemo('bamboo')"); E("__ikebana.select(null)"); pg.wait_for_timeout(200)
    T=E("__ikebana.totalHeight()")
    ok("d_total_matches_hud", num(V('#v-total'))==round(T) and num(V('#h-tall'))==round(T), (V('#v-total'), V('#h-tall'), T))
    rb=E("(()=>{const v=__ikebana.vesselInfo();return v.kenzan||v.key==='basket'?v.size:v.height})()")
    ok("d_ratio_consistent", abs(num(V('#h-ratio'))-T/rb)<0.006, (V('#h-ratio'), T/rb))
    ids=E("__ikebana.state.stems.map(s=>s.id)"); tips0={i:tip(i) for i in ids}; d0=E("__ikebana.undoDepth()")
    pg.click('#t-plus'); tips1={i:tip(i) for i in ids}
    diffs=[round(tips1[i]-tips0[i],2) for i in ids]
    ok("d_raise_all_plus1", all(0.5<=d<=1.6 for d in diffs) and E("__ikebana.undoDepth()")==d0+1, diffs)
    pg.click('#t-minus'); pg.click('#t-minus'); tips2={i:tip(i) for i in ids}
    ok("d_lower_all_minus1", all(-2.7<=tips2[i]-tips1[i]<=-1.2 for i in ids), [round(tips2[i]-tips1[i],2) for i in ids])
    E("__ikebana.undo()"); E("__ikebana.undo()"); E("__ikebana.undo()")
    ok("d_raise_all_undo", all(abs(tip(i)-tips0[i])<0.01 for i in ids))
    L0s=E("__ikebana.state.stems.map(s=>s.length)"); d0=E("__ikebana.undoDepth()")
    bx=pg.locator('#s-scale').bounding_box(); y=bx['y']+bx['height']/2
    fx=lambda v: bx['x']+8+(bx['width']-16)*(v-50)/100
    pg.mouse.move(fx(100),y); pg.mouse.down(); pg.mouse.move(fx(120),y,steps=6); pg.mouse.up(); pg.wait_for_timeout(200)
    L1s=E("__ikebana.state.stems.map(s=>s.length)"); ratio=[L1s[i]/L0s[i] for i in range(len(L0s))]
    ok("d_scale_slider_proportional", all(1.12<=r<=1.28 for r in ratio) and E("__ikebana.undoDepth()")==d0+1 and E("+document.querySelector('#s-scale').value")==100, [round(r,3) for r in ratio])
    ok("d_scale_raises_total", E("__ikebana.totalHeight()")>T+5, (T, E("__ikebana.totalHeight()")))
    E("__ikebana.undo()"); ok("d_scale_undo", E("__ikebana.state.stems.map(s=>s.length)")==L0s)
    pg.click('#sc-minus'); L2s=E("__ikebana.state.stems.map(s=>s.length)")
    import math
    ok("d_scale_minus5", all(L2s[i]==max(4,math.floor(L0s[i]*0.95+0.5)) for i in range(len(L0s))), L2s)
    E("__ikebana.undo()")
    # kenzan: total ops keep snap
    E("__ikebana.setVessel('suiban')"); pg.click('#t-plus'); pg.click('#sc-plus')
    snaps=E("__ikebana.state.stems.map(s=>{const zi=s.z/(0.5*0.866), xi=(s.x-(Math.round(zi)%2?0.25:0))/0.5; return Math.abs(zi-Math.round(zi))<1e-3&&Math.abs(xi-Math.round(xi))<1e-3})")
    ok("d_kenzan_total_ops_keep_snap", all(snaps), snaps)
    # scoring follows height
    pg.click('#btn-clear'); pg.select_option('#tpl-select','triangle'); E("__ikebana.demoThree()"); sc0=E("__ikebana.lastScore.total")
    m=E("__ikebana.state.stems[0].id"); E(f"__ikebana.select({m})")
    for _ in range(8): pg.click('#h-minus')
    sc1=E("__ikebana.lastScore")
    ok("d_score_follows_height", sc1['total']<sc0 and abs(sc1['result'][0]['stem']['len']-stem(m)['length'])<1e-6, (sc0, sc1['total']))
    pg.select_option('#tpl-select','')
    # reveal on canvas pick
    pg.click('#btn-clear'); E("__ikebana.loadDemo('bamboo')"); E("__ikebana.select(null)"); E("document.querySelector('#panel').scrollTop=0"); E("__ikebana.setView('front',true)"); pg.wait_for_timeout(300)
    first=E("__ikebana.state.stems[0].id"); mp=E(f"__ikebana.screenOf({first})"); pg.mouse.click(mp['x'],mp['y']); pg.wait_for_timeout(900)
    r=E("(()=>{const p=document.querySelector('#panel').getBoundingClientRect(),c=document.querySelector('#height-card').getBoundingClientRect();return [E=__ikebana.selectedId,c.top>=p.top-1&&c.bottom<=p.bottom+1]})()")
    ok("d_canvas_pick_reveals_height", r[0] is not None and r[1], r)
    ok("d_no_console_errors", not errs, errs[:10])
    pg.close()
    # ================= mobile =================
    ctx=b.new_context(viewport={"width":390,"height":844}, device_scale_factor=2, is_mobile=True, has_touch=True)
    pg=ctx.new_page(); errs=attach(pg); E=pg.evaluate
    V=lambda sel: pg.evaluate(f"document.querySelector('{sel}').textContent")
    vis=lambda sel: pg.evaluate(f"(()=>{{const e=document.querySelector('{sel}');if(!e||getComputedStyle(e).display==='none'||e.offsetParent===null)return false;const r=e.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight}})()")
    pg.goto(BASE+"?quality=low"); pg.wait_for_function("window.__ikebana", timeout=90000); pg.wait_for_timeout(800)
    ok("m_tab_label", '整体' in V('#panel-nav button[data-tab="adjust"]'), V('#panel-nav button[data-tab="adjust"]'))
    pg.tap('#panel-nav button[data-tab="adjust"]'); pg.wait_for_timeout(300)
    ok("m_hint_unselected", vis('#sel-hint') and '点画面里任意一枝花' in V('#sel-hint'))
    pg.tap('#panel-nav button[data-tab="flowers"]'); click_flower_card(pg, "rose", tap=True); E("__ikebana.select(null)"); pg.wait_for_timeout(300); pg.tap('.card[data-type="camellia"]')
    sid=E("__ikebana.state.stems[0].id"); E("__ikebana.select(null)"); E(f"__ikebana.update({sid},{{x:0,z:0,tilt:15,rot:0,length:30}})"); pg.wait_for_timeout(300)
    pg.tap('#panel-nav button[data-tab="flowers"]'); pg.wait_for_timeout(300)
    # 改枝长 / 位置后镜头会补间重新取景（550 ms）——等镜头停稳、确认该屏幕点确实点中这枝，再取坐标点按
    pg.wait_for_function("!(__ikebana.cameraInfo().tween)", timeout=10000); pg.wait_for_timeout(200)
    pg.wait_for_function(f"(()=>{{const p=__ikebana.screenOf({sid});return __ikebana.pickAt(p.x,p.y)==={sid}}})()", timeout=10000)
    mp=E(f"__ikebana.screenOf({sid})")
    pg.touchscreen.tap(mp['x'],mp['y']); pg.wait_for_timeout(500)
    ok("m_tap_stem_opens_height", E("__ikebana.selectedId") is not None and vis('#stem-panel') and vis('#height-card') and vis('#s-height') and vis('#h-plus'), (E("__ikebana.selectedId"), E("document.querySelector('#panel').dataset.tab")))
    sid=E("__ikebana.selectedId"); tip=lambda i: E(f"__ikebana.tipHeight({i})")
    h0=num(V('#v-height')); pg.tap('#h-plus'); pg.tap('#h-plus')
    ok("m_plus_tap", num(V('#v-height'))==h0+2, (h0, V('#v-height')))
    E("__ikebana.undo()"); E("__ikebana.undo()")
    # touch-drag slider
    sl=E("(()=>{const e=document.querySelector('#s-height');return [+e.min,+e.max,+e.value]})()")
    bx=pg.locator('#s-height').bounding_box(); y=bx['y']+bx['height']/2
    fx=lambda v: bx['x']+8+(bx['width']-16)*(v-sl[0])/(sl[1]-sl[0])
    cdp=ctx.new_cdp_session(pg); a=tip(sid); d0=E("__ikebana.undoDepth()")
    cdp.send("Input.dispatchTouchEvent",{"type":"touchStart","touchPoints":[{"x":fx(sl[2]),"y":y}]})
    for i in range(1,11): cdp.send("Input.dispatchTouchEvent",{"type":"touchMove","touchPoints":[{"x":fx(sl[2])+(fx(sl[2]+15)-fx(sl[2]))*i/10,"y":y}]})
    cdp.send("Input.dispatchTouchEvent",{"type":"touchEnd","touchPoints":[]}); pg.wait_for_timeout(300)
    ok("m_slider_touch_drag", tip(sid)>a+8 and E("__ikebana.undoDepth()")==d0+1, (round(a,1), round(tip(sid),1)))
    E("__ikebana.undo()"); ok("m_slider_undo", abs(tip(sid)-a)<0.6)
    # touch-drag 3D handle
    pg.wait_for_timeout(300); hp=E(f"__ikebana.screenOf({sid},'height')"); a=tip(sid)
    cdp.send("Input.dispatchTouchEvent",{"type":"touchStart","touchPoints":[{"x":hp['x'],"y":hp['y']}]})
    for i in range(1,11): cdp.send("Input.dispatchTouchEvent",{"type":"touchMove","touchPoints":[{"x":hp['x'],"y":hp['y']-i*5}]})
    cdp.send("Input.dispatchTouchEvent",{"type":"touchEnd","touchPoints":[]}); pg.wait_for_timeout(300)
    ok("m_handle_touch_drag", tip(sid)>a+3, (round(a,1), round(tip(sid),1), hp))
    # total controls reachable on phone
    pg.tap('#sp-close'); pg.wait_for_timeout(300); pg.tap('#panel-nav button[data-tab="adjust"]'); pg.wait_for_timeout(300)
    pg.locator('#t-plus').scroll_into_view_if_needed(); T0=E("__ikebana.totalHeight()"); pg.tap('#t-plus')
    ok("m_total_plus", E("__ikebana.totalHeight()")>T0+0.5, (T0, E("__ikebana.totalHeight()")))
    ok("m_no_overflow", E("document.documentElement.scrollWidth<=innerWidth"))
    ok("m_no_console_errors", not errs, errs[:10])
    b.close()
json.dump(res, open(OUT+"height_results.json","w"), ensure_ascii=False, indent=1)
fails=[k for k,v in res.items() if v.startswith("FAIL")]
print("TOTAL", len(res), "FAIL", len(fails), fails)
