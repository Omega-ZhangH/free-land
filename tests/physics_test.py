# v3.0-A 花材物理手感测试（需先 npm run build && npm run preview -- --port 4179）
from playwright.sync_api import sync_playwright
from flower_cards import click_flower_card
import json, re, math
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

with sync_playwright() as p:
    b=p.chromium.launch(executable_path="/usr/bin/google-chrome", args=ARGS)
    pg=b.new_page(viewport={"width":1440,"height":900}); errs=attach(pg)
    pg.goto(BASE+"?quality=low"); pg.wait_for_function("window.__ikebana", timeout=90000); pg.wait_for_timeout(800)
    E=pg.evaluate
    V=lambda sel: E(f"document.querySelector('{sel}').textContent")
    stem=lambda i: E(f"__ikebana.state.stems.find(s=>s.id==={i})")
    pose=lambda i: E(f"__ikebana.poseOf({i})")
    tip=lambda i: E(f"__ikebana.tipHeight({i})")
    clear=lambda: E("document.querySelector('#btn-clear').click()")
    add=lambda t, **o: E(f"__ikebana.addStem('{t}',{json.dumps(o)})")

    # ---- 1. 花头自重下垂
    dd={t:E(f"__ikebana.droopDeg('{t}',40)") for t in ['hydrangea','camellia','orchid','rose','branch']}
    ok("droop_order_by_weight", dd['hydrangea']>dd['rose'] and dd['camellia']>dd['rose'] and dd['orchid']>dd['rose'] and dd['rose']>dd['branch'], dd)
    ok("droop_grows_with_tilt", E("__ikebana.droopDeg('hydrangea',10)")<E("__ikebana.droopDeg('hydrangea',40)")<E("__ikebana.droopDeg('hydrangea',80)"))
    E("__ikebana.setVessel('suiban')"); clear()
    ids={t:add(t,length=30,tilt=40,rot=90,x=0,z=0) for t in ['hydrangea','rose','branch']}
    th={t:round(pose(i)['thD'],1) for t,i in ids.items()}
    ok("droop_applied_to_pose", th['hydrangea']>th['rose']>th['branch']>=0, th)
    hy=ids['hydrangea']; E(f"__ikebana.select({hy})")
    ok("droop_shown_in_panel", '下垂' in V('#v-droop') and num(V('#v-droop'))>5, V('#v-droop'))

    # ---- 2. 高度在弯曲 / 下垂下仍准确
    E("__ikebana.setVessel('bamboo')"); clear()
    r=add('rose',length=34,tilt=30,rot=90,x=0,z=0,bend=40); E(f"__ikebana.select({r})")
    t0=tip(r); ex=E(f"__ikebana.exactTop({r})")
    ok("bent_tip_matches_exact_top", abs(t0-ex)<0.6, (round(t0,2), round(ex,2)))
    ok("bent_height_label", abs(num(V('#v-height'))-t0)<=0.51, (V('#v-height'), t0))
    h0=num(V('#v-height')); pg.click('#h-plus'); h1=num(V('#v-height'))
    ok("bent_plus_1cm", h1==h0+1 and abs(tip(r)-E(f"__ikebana.exactTop({r})"))<0.6, (h0,h1))
    E("__ikebana.undo()")
    hres=E(f"__ikebana.setStemHeight({r},45)"); ok("bent_set_height_exact", abs(hres['tip']-45)<=0.6 and abs(E(f"__ikebana.exactTop({r})")-45)<0.8, hres)
    E("__ikebana.undo()")

    # ---- 3. 「弯度」滑块（鼠标拖动）
    E(f"__ikebana.update({r},{{bend:0}})"); E(f"__ikebana.select({r})"); pg.wait_for_timeout(200)
    off0=E(f"__ikebana.bendOffset({r})"); d0=E("__ikebana.undoDepth()")
    E("document.querySelector('#s-bend').scrollIntoView({block:'center'})"); pg.wait_for_timeout(300)
    bx=pg.locator('#s-bend').bounding_box(); y=bx['y']+bx['height']/2
    fx=lambda v: bx['x']+8+(bx['width']-16)*(v+45)/135
    pg.mouse.move(fx(0),y); pg.mouse.down(); pg.mouse.move(fx(50),y,steps=10); pg.mouse.up(); pg.wait_for_timeout(200)
    bnd=stem(r)['bend']; off1=E(f"__ikebana.bendOffset({r})")
    ok("bend_slider_drag", 38<=bnd<=62 and abs(off1-off0)>1.0 and V('#v-bend')==f"{bnd}°", (bnd, round(off0,2), round(off1,2), V('#v-bend')))
    ok("bend_slider_one_undo", E("__ikebana.undoDepth()")==d0+1)
    ok("bend_keeps_tip_consistent", abs(tip(r)-E(f"__ikebana.exactTop({r})"))<0.6)
    E("__ikebana.undo()"); ok("bend_slider_undo", stem(r).get('bend',0)==0 and abs(E(f"__ikebana.bendOffset({r})")-off0)<0.05)
    E("__ikebana.redo()"); ok("bend_slider_redo", stem(r)['bend']==bnd); E("__ikebana.undo()")

    # ---- 4. 茎中段 3D 控制点
    E(f"__ikebana.update({r},{{bend:0,tilt:30,rot:90,length:34}})"); E(f"__ikebana.select({r})"); E("__ikebana.setView('front',true)"); pg.wait_for_timeout(400)
    bp=E(f"__ikebana.screenOf({r},'bend')"); tp=E(f"__ikebana.screenOf({r},'tip')"); hp=E(f"__ikebana.screenOf({r},'height')")
    dist=lambda a,c: math.hypot(a['x']-c['x'],a['y']-c['y'])
    ok("mid_handle_distinct", dist(bp,tp)>25 and dist(bp,hp)>25, (bp,tp,hp))
    mid=E(f"__ikebana.midOf({r})"); d0=E("__ikebana.undoDepth()")
    # 正面看，倾向 +x：往右上拖 = 向倾倒方向弯
    pg.mouse.move(bp['x'],bp['y']); pg.mouse.down()
    for i in range(1,13): pg.mouse.move(bp['x']+i*5,bp['y']-i*1)
    pg.mouse.up(); pg.wait_for_timeout(200)
    s1=stem(r)
    ok("mid_handle_drag_bends", abs(s1.get('bend',0))>=8 and s1['tilt']==30 and s1['length']==34, {k:s1.get(k) for k in ('bend','tilt','rot','length')})
    ok("mid_handle_one_undo", E("__ikebana.undoDepth()")==d0+1)
    E("__ikebana.undo()"); ok("mid_handle_undo", stem(r).get('bend',0)==0)

    # ---- 5. 两点支撑 / 自然倾倒
    vs={}
    for v in ['bamboo','tallbamboo','ceramic','glass']:
        E(f"__ikebana.setVessel('{v}')"); clear(); vi=E("__ikebana.vesselInfo()")
        i=add('rose',length=30,tilt=10,rot=90,x=0,z=0); po=pose(i); wc=E(f"__ikebana.wallClearance({i})")
        st=E(f"__ikebana.settleTilt({i})")
        vs[v]=dict(resting=po['resting'], r=round(math.hypot(po['x'],po['z']),2), openR=round(vi['openR'],2), rest=po['rest']['kind'], bottom=round(wc['bottomY']-vi['bottomY'],2), wall=round(wc['min'],2), settle=st)
    ok("two_point_support_rim", all(abs(d['r']-d['openR'])<0.6 and d['rest']=='rim' for d in vs.values()), vs)
    ok("two_point_support_floor_or_wall", all((d['bottom']<=1.5 or d['wall']<=0.15) and d['wall']>=-0.01 for d in vs.values()), vs)
    ok("settle_tilts_wide_vessels", all(d['settle'] and 4<=d['settle']<=40 for d in vs.values()), {k:d['settle'] for k,d in vs.items()})
    E("__ikebana.setVessel('bamboo')"); clear(); i=add('rose',length=30,tilt=3,rot=90,x=0,z=0); E(f"__ikebana.select({i})"); d0=E("__ikebana.undoDepth()")
    pg.click('#btn-settle'); s=stem(i)
    ok("settle_button_one_undo", s['tilt']>=5 and E("__ikebana.undoDepth()")==d0+1 and '两点支撑' in V('#v-support'), (s['tilt'], V('#v-support')))
    E("__ikebana.undo()"); ok("settle_undo", stem(i)['tilt']==3)
    for v,pp in [('suiban',dict(x=1,z=0.866,tilt=20,rot=30)),('basket',dict(x=2,z=0,tilt=20,rot=90))]:
        E(f"__ikebana.setVessel('{v}')"); clear(); i=add('rose',length=30,**pp); po=pose(i)
        ok(f"pinned_{v}_fixed", abs(po['x']-pp['x'])<1e-6 and abs(po['z']-pp['z'])<1e-6 and po['tilt']==20 and E(f"__ikebana.settleTilt({i})") is None and po['rest']['kind'] in ('kenzan','foam'), po)
    E("__ikebana.setVessel('suiban')"); E(f"__ikebana.select({i})"); ok("pinned_settle_disabled", E("document.querySelector('#btn-settle').disabled"))

    # ---- 6. 从花材卡片加入：自然倾倒
    E("__ikebana.setVessel('bamboo')"); clear()
    for t in ['rose','hydrangea','camellia']: click_flower_card(pg, t)
    cards=E("__ikebana.state.stems.map(s=>[s.type,s.tilt,__ikebana.poseOf(s.id).rest.kind])")
    ok("card_add_natural_lean", all(c[1]>=4 for c in cards) and all(c[2] in ('rim','stem') for c in cards), cards)

    # ---- 7. 花枝互相支撑 / 挤开
    clear()
    a=add('branch',length=60,tilt=30,rot=90,x=0,z=0); c=add('rose',length=40,tilt=55,rot=90,x=-2,z=0)
    pc=pose(c); E(f"__ikebana.select({c})")
    ok("support_held_up", pc['lean'] and pc['lean']['up'] and pc['lean']['id']==a and pc['tilt']<55-3 and stem(c)['tilt']==55, pc)
    ok("support_text", '托住' in V('#v-support'), V('#v-support'))
    clear()
    c=add('rose',length=40,tilt=55,rot=90,x=-2,z=0); a=add('branch',length=60,tilt=30,rot=90,x=0,z=0)
    ok("support_order_matters", abs(pose(c)['tilt']-55)<0.5, (pose(c)['tilt'], pose(a)['tilt']))
    clear()
    a=add('rose',length=36,tilt=20,rot=90,x=0,z=0); c=add('camellia',length=36,tilt=20,rot=90,x=0,z=0)
    pa,pc=pose(a),pose(c); ha,hc=E(f"__ikebana.headOf({a})"),E(f"__ikebana.headOf({c})")
    ok("push_apart_same_spot", math.dist(ha,hc)>2.0 and (pc['pushDeg']>0.5 or math.hypot(pc['x']-pa['x'],pc['z']-pa['z'])>0.5), (round(math.dist(ha,hc),2), pc['pushDeg']))
    tt=E("__ikebana.timeSolve(false)"); ok("solver_cached_fast", tt<60, tt)

    # ---- 8. 稳定性 / 水位
    E("__ikebana.setVessel('glass')"); clear(); E("__ikebana.setWater(0)")
    add('branch',length=100,tilt=80,rot=90,x=0,z=0); add('hydrangea',length=40,tilt=70,rot=80,x=0,z=0.5); pg.wait_for_timeout(200)
    st=E("__ikebana.stability")
    ok("stability_tips", st['tips'] and st['margin']<0, st)
    ok("stability_warning_text", '重心偏出，会倒' in V('#stab-msg') and V('#h-stab')=='会倒' and E("document.querySelector('#hud-stab').classList.contains('alarm')") and E("document.querySelector('#stab-card').classList.contains('alarm')"), (V('#stab-msg')[:30], V('#h-stab')))
    ok("stability_toast", '重心偏出，会倒' in E("document.querySelector('#toast').textContent"), E("document.querySelector('#toast').textContent"))
    m0=st['margin']; w0=E("__ikebana.vesselInfo().waterY"); E("__ikebana.setWater(1)"); st1=E("__ikebana.stability"); w1=E("__ikebana.vesselInfo().waterY")
    ok("water_adds_ballast", st1['margin']>m0 and st1['water']>st['water'] and w1>w0+5, (round(m0,2), round(st1['margin'],2), w0, w1))
    ok("glass_water_line_visible", '水位' in E("document.querySelector('#stab-card').innerText") and '玻璃' in V('#water-note') and V('#v-water').startswith('100%'), (V('#v-water'), V('#water-note')))
    E("__ikebana.undo()"); ok("water_undo", E("__ikebana.vesselInfo().waterY")==w0)
    clear(); add('rose',length=30,tilt=15,rot=90,x=0,z=0); st=E("__ikebana.stability")
    ok("stability_ok_small", not st['tips'] and st['margin']>0.25 and V('#h-stab')!='会倒' and '重心偏出' not in V('#stab-msg'), st)

    # ---- 9. 保存 / 读取：v3 往返 + v2 兼容
    E("__ikebana.setVessel('bamboo')"); clear(); E("__ikebana.setWater(0.3)")
    add('rose',length=30,tilt=20,rot=90,x=0,z=0,bend=35); add('hydrangea',length=24,tilt=30,rot=250,x=0,z=0)
    wd=E("__ikebana.workData('t')"); ok("save_version3", wd['version']==3 and wd['stems'][0]['bend']==35 and wd['stems'][1]['bend']==0 and abs(wd['water']-0.3)<1e-9, {k:wd[k] for k in ('version','water')})
    clear(); E(f"__ikebana.loadWork({json.dumps(wd)})")
    ok("load_v3_roundtrip", E("__ikebana.state.stems.map(s=>s.bend)")==[35,0] and abs(E("__ikebana.state.water")-0.3)<1e-9)
    v2={"app":"zhujian-ikebana","version":2,"name":"老作品","vessel":"ceramic","stems":[{"id":1,"type":"rose","seed":5,"x":0,"z":0,"length":30,"tilt":25,"rot":90,"color":"#9e1b2c"},{"id":2,"type":"camellia","seed":6,"x":1,"z":0,"length":28,"tilt":40,"rot":200,"color":"#b3222f"}],"template":None,"light":"day"}
    E(f"__ikebana.loadWork({json.dumps(v2)})")
    ok("load_v2_compatible", E("__ikebana.state.stems.length")==2 and E("__ikebana.state.stems.map(s=>s.bend||0)")==[0,0] and E("__ikebana.state.water")==0.6 and E("__ikebana.state.vessel")=='ceramic')
    bad={**v2,"version":3,"water":7,"stems":[{**v2['stems'][0],"bend":999}]}
    E(f"__ikebana.loadWork({json.dumps(bad)})"); ok("load_clamps_bend_water", E("__ikebana.state.stems[0].bend")==90 and E("__ikebana.state.water")==1)
    ok("desktop_no_console_errors", not errs, errs[:10])
    pg.close()

    # ================= mobile 390x844 touch =================
    ctx=b.new_context(viewport={"width":390,"height":844}, device_scale_factor=2, is_mobile=True, has_touch=True)
    pg=ctx.new_page(); errs=attach(pg); E=pg.evaluate
    V=lambda sel: E(f"document.querySelector('{sel}').textContent")
    pg.goto(BASE+"?quality=low"); pg.wait_for_function("window.__ikebana", timeout=90000); pg.wait_for_timeout(800)
    sid=E("__ikebana.addStem('rose',{length:34,tilt:30,rot:90,x:0,z:0})"); E("__ikebana.select(null)"); E(f"__ikebana.select({sid})"); pg.wait_for_timeout(300)
    E("document.querySelector('#s-bend').scrollIntoView({block:'center'})"); pg.wait_for_timeout(200)
    cdp=ctx.new_cdp_session(pg)
    def touch_drag(x0,y0,x1,y1,n=10):
        cdp.send("Input.dispatchTouchEvent",{"type":"touchStart","touchPoints":[{"x":x0,"y":y0}]})
        for i in range(1,n+1): cdp.send("Input.dispatchTouchEvent",{"type":"touchMove","touchPoints":[{"x":x0+(x1-x0)*i/n,"y":y0+(y1-y0)*i/n}]})
        cdp.send("Input.dispatchTouchEvent",{"type":"touchEnd","touchPoints":[]}); pg.wait_for_timeout(300)
    bx=pg.locator('#s-bend').bounding_box(); y=bx['y']+bx['height']/2
    fx=lambda v: bx['x']+8+(bx['width']-16)*(v+45)/135
    d0=E("__ikebana.undoDepth()")
    touch_drag(fx(0),y,fx(40),y)
    ok("m_bend_slider_touch", (E("__ikebana.state.stems[0].bend") or 0)>=25, E(f"__ikebana.state.stems[0].bend"))
    ok("m_bend_slider_one_undo", E("__ikebana.undoDepth()")==d0+1)
    E("__ikebana.undo()")
    E("__ikebana.setView('front',true)"); pg.wait_for_timeout(500)
    bp=E(f"__ikebana.screenOf({sid},'bend')"); d0=E("__ikebana.undoDepth()")
    touch_drag(bp['x'],bp['y'],bp['x']+40,bp['y']-8)
    ok("m_mid_handle_touch", abs(E("__ikebana.state.stems[0].bend||0"))>=6 and E("__ikebana.undoDepth()")==d0+1, (E("__ikebana.state.stems[0].bend"), bp))
    ok("m_stability_hud", E("!!document.querySelector('#hud-stab')") and V('#h-stab')!='–')
    ok("m_no_overflow", E("document.documentElement.scrollWidth<=innerWidth"))
    ok("m_no_console_errors", not errs, errs[:10])
    b.close()
json.dump(res, open(OUT+"physics_results.json","w"), ensure_ascii=False, indent=1)
fails=[k for k,v in res.items() if v.startswith("FAIL")]
print("TOTAL", len(res), "FAIL", len(fails), fails)
