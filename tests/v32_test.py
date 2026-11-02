# v3.2：微缩展台默认首屏 + 扫描花（台湾百合 / 小菊）端到端测试
# 需先 npm run build && npm run preview -- --port 4179（或 IKB_BASE=...）
from playwright.sync_api import sync_playwright
from flower_cards import ensure_flower_group
import json, os as _os, tempfile as _tf
OUT=_os.environ.get("IKB_OUT", _os.path.join(_tf.gettempdir(),"ikb"))+"/"; _os.makedirs(OUT, exist_ok=True)
BASE=_os.environ.get("IKB_BASE","http://localhost:4179/")
ARGS=["--no-sandbox","--use-angle=swiftshader","--enable-unsafe-swiftshader","--ignore-gpu-blocklist"]
res={}
def ok(name, cond, info=""):
    res[name]=("PASS" if cond else "FAIL")+(" "+str(info)[:300] if info!="" else "")
    print(name, res[name], flush=True)
def attach(pg):
    errs=[]
    pg.on("console", lambda m: errs.append(f"{m.type}: {m.text}") if m.type=="error" else None)
    pg.on("pageerror", lambda e: errs.append("PAGEERR "+str(e)))
    return errs
MOB_UA="Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1"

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

# 66cb6bf（整束取景）起：展台 hero 机位横屏 fov 22、俯角 14°、方位 26°（src/app/framing.js frameSpherePose）
HERO_FOV, HERO_ELEV, HERO_AZ = 22, 14, 26
STUDY_AZ = 0  # 中式书房默认正面：正对几架
_watchdog(900)
with sync_playwright() as p:
    b=_with_timeouts(p.chromium.launch(executable_path="/usr/bin/google-chrome", args=ARGS, headless=True))
    # ================= 桌面 =================
    ctx=b.new_context(viewport={"width":1440,"height":900})
    pg=ctx.new_page(); errs=attach(pg); reqs=[]
    pg.on("request", lambda r: reqs.append(r.url))
    pg.goto(BASE+"?quality=low"); pg.wait_for_function("window.__ikebana", timeout=90000); pg.wait_for_timeout(1200)
    E=pg.evaluate
    st=E("__ikebana.stageInfo()")
    ok("d_default_scene_ming", E("__ikebana.scene")=="chinese_ming_table" and st and st["plinth"]=="chinese_ming_table", st)
    ci=E("__ikebana.cameraInfo()")
    ok("d_hero_camera", abs(ci["fov"]-HERO_FOV)<0.01 and abs(ci["elev"]-HERO_ELEV)<1 and abs(ci["az"]-STUDY_AZ)<1, ci)
    vi=E("__ikebana.vesselInfo()"); base=st["plinthTopY"]*st["scale"]
    top=E(f"__ikebana.projectPoint([0,{vi['height']},0])"); bot=E(f"__ikebana.projectPoint([0,{-base},0])")
    frac=(bot["y"]-top["y"])/top["h"]; cy=((bot["y"]+top["y"])/2-top["top"])/top["h"]
    ok("d_hero_vessel_large_low", frac>0.4 and cy>0.5, (round(frac,3), round(cy,3)))
    ok("d_stage_light_afternoon", st["time"]=="afternoon" and E("__ikebana.settings.light")=="morning", (st["time"], E("__ikebana.settings.light")))
    ok("d_scene_seg_active", E("document.querySelector('#scene-seg .active')?.dataset.scene")=="chinese_ming_table")
    ok("d_version_label", "v3.4" in E("document.title") and "v3.4" in E("document.querySelector('header small, .brand small, small')?.textContent || document.body.innerText.slice(0,400)"))
    ok("d_lazy_no_glb_before_use", not any(u.endswith(".glb") or "basis_transcoder" in u or "loadScanStem" in u for u in reqs), [u for u in reqs if "glb" in u or "basis" in u])
    ensure_flower_group(pg, "lily")
    ensure_flower_group(pg, "twlily")
    ok("d_cards_present", E("['twlily','lily'].every(t=>document.querySelector(`.card[data-type=\"${t}\"]`))") and E("['twlily','cindicum','lily','chrysanthemum'].every(t=>__ikebana.PLANTS[t])"))
    ok("d_card_tags", E("document.querySelector('.card[data-type=\"twlily\"] .tag')?.textContent")=="实物扫描" and E("document.querySelector('.card[data-type=\"lily\"] .tag')?.textContent")=="程序建模")
    # 底座
    for pl in ["wood","bamboo","slate","moss"]:
        E(f"__ikebana.setPlinth('{pl}')"); pg.wait_for_timeout(150)
        s=E("__ikebana.stageInfo()"); ok(f"d_plinth_{pl}", s["plinth"]==pl and s["plinthTopY"]>0 and abs(s["rootY"]+s["plinthTopY"]*s["scale"])<1e-6, s)
    E("__ikebana.setPlinth('wood')")
    # 场景切换
    E("__ikebana.setScene('studio')"); pg.wait_for_timeout(200)
    ok("d_switch_studio", E("__ikebana.scene")=="studio" and E("!document.querySelector('#plinth-field') || document.querySelector('#plinth-field').classList.contains('hidden')"))
    E("document.querySelector('#scene-seg [data-scene=\"chinese_ming_table\"]').click()"); pg.wait_for_timeout(200)
    ok("d_switch_back_by_button", E("__ikebana.scene")=="chinese_ming_table")
    # 未知器皿
    vk=E("__ikebana.state.vessel"); d0=E("__ikebana.undoDepth()")
    r=E("__ikebana.setVessel('no-such-vessel')")
    ok("d_unknown_vessel_no_crash", r is False and E("__ikebana.state.vessel")==vk and E("__ikebana.undoDepth()")==d0 and E("!!document.querySelector('canvas')"))
    E("__ikebana.setVessel('glass')"); E("__ikebana.setWater(0.6)")
    # 扫描花：懒加载 + 剥叶
    a=E("__ikebana.addStem('twlily',{length:2,tilt:8,rot:30,x:0,z:0})")
    E("__ikebana.ensureScan('twlily')"); pg.wait_for_function("__ikebana.scanStatus('twlily')==='ready' || __ikebana.scanStatus().twlily==='ready'", timeout=120000) if False else None
    pg.wait_for_function(f"(()=>{{const i=__ikebana.scanInfo({a});return i && !i.pending}})()", timeout=120000)
    ok("d_lazy_glb_after_use", any(u.endswith("taiwan-lily.glb") for u in reqs) and not any(u.endswith("c-indicum.glb") for u in reqs))
    ia=E(f"__ikebana.scanInfo({a})")
    ok("d_lily_loaded", ia["triangles"]>10000 and ia["headMeshes"]>=1 and ia["procStem"] and ia["insertVisible"], ia)
    ok("d_lily_geometry_finite", ia["nanAttrs"]==0 and ia["interleaved"]==0, (ia["nanAttrs"], ia["interleaved"]))
    ok("d_lily_leaves_above_water", ia["minLeafWorldY"] is None or ia["minLeafWorldY"]>ia["waterY"], (ia["minLeafWorldY"], ia["waterY"]))
    # 台湾百合：扫描花头 + 程序花茎，不再有剥叶线
    ok("d_lily_proc_stem", ia["stripCm"] is None and ia["seam"] and ia["seam"]["rCut"]>0.1, (ia["stripCm"], ia["seam"]))
    c=E("__ikebana.addStem('cindicum',{length:1,tilt:25,rot:200,x:0.5,z:0})")
    pg.wait_for_function(f"(()=>{{const i=__ikebana.scanInfo({c});return i && !i.pending}})()", timeout=120000)
    ic=E(f"__ikebana.scanInfo({c})")
    ok("d_mum_loaded", ic["triangles"]>10000 and ic["headMeshes"]>=5, ic)
    ok("d_mum_geometry_finite", ic["nanAttrs"]==0, ic["nanAttrs"])
    ok("d_mum_leaves_above_water", ic["minLeafWorldY"] is None or ic["minLeafWorldY"]>ic["waterY"], (ic["minLeafWorldY"], ic["waterY"], ic["waterHidden"]))
    # 程序花茎：高度范围与精细模型一致，长度可自由调节
    E("__ikebana.setWater(0.95)"); pg.wait_for_timeout(300)
    ia2=E(f"__ikebana.scanInfo({a})")
    ok("d_lily_leaves_above_water_hi", ia2["minLeafWorldY"] is None or ia2["minLeafWorldY"]>ia2["waterY"], (ia2["minLeafWorldY"], ia2["waterY"]))
    lr=E(f"__ikebana.lenRange({a})")
    ok("d_lily_len_range_full", lr["min"]<=4 and lr["max"]>=100, lr)
    E(f"__ikebana.update({a},{{length:40}})"); L=E(f"__ikebana.state.stems.find(s=>s.id==={a}).length")
    ok("d_lily_len_free", abs(L-40)<1e-6, (L, lr))
    # 剑山：扫描小菊 head_8（低处侧花）剥掉
    E("__ikebana.setVessel('suiban')"); pg.wait_for_timeout(300)
    k=E("__ikebana.addStem('cindicum',{length:14,tilt:5,rot:0,x:0.5,z:0.5})"); pg.wait_for_timeout(400)
    ik=E(f"__ikebana.scanInfo({k})")
    ok("d_kenzan_geometry_finite", ik["nanAttrs"]==0 and ik["interleaved"]==0, (ik["nanAttrs"], ik["interleaved"]))
    ok("d_kenzan_upper_leaves_kept", ik["leafMeshes"]>=15 and len(ik["waterHidden"])<=6, (ik["leafMeshes"], ik["waterHidden"], ik["stripped"]))
    ok("d_kenzan_leaves_above_water", ik["minLeafWorldY"] is None or ik["minLeafWorldY"]>ik["waterY"], (ik["minLeafWorldY"], ik["waterY"]))
    ok("d_kenzan_mum_range", ik["length"]>=E(f"__ikebana.lenRange({k}).min") and not ik["pending"], ik)
    E("__ikebana.setVessel('glass')"); E("__ikebana.setWater(0.6)")
    E(f"__ikebana.update({a},{{length:9}})")
    # 花头大小 + 重新着色（面板）
    E(f"__ikebana.select({a})"); pg.wait_for_timeout(200)
    E(f"__ikebana.setHeadStyle({a},{{headScale:1.5}})"); pg.wait_for_timeout(200)
    ia3=E(f"__ikebana.scanInfo({a})")
    ok("d_head_scale", abs(ia3["headScale"]-1.5)<1e-6, ia3["headScale"])
    n=E("document.querySelectorAll('#head-host .head-swatch').length")
    E("document.querySelectorAll('#head-host .head-swatch')[1].click()"); pg.wait_for_timeout(300)
    ia4=E(f"__ikebana.scanInfo({a})")
    ok("d_recolour_panel", n>=5 and ia4["tintStrength"] and ia4["tintStrength"]>0 and ia4["tint"]!="#ffffff", (n, ia4["tintStrength"], ia4["tint"]))
    E("document.querySelectorAll('#head-host .head-swatch')[0].click()"); pg.wait_for_timeout(300)
    ok("d_recolour_scan_original", E(f"__ikebana.scanInfo({a}).tintStrength")==0)
    # 插点面板对扫描枝可用
    r=E(f"__ikebana.setInsertion({a},{{mech:'free',x:0.8,z:0.4}})"); pg.wait_for_timeout(200)
    ins=E(f"__ikebana.insertionOf({a})")
    ok("d_insertion_scan", ins is not None and not E("document.querySelector('#ins-body').classList.contains('hidden')"), ins)
    # 保存 / 读取
    w=E("__ikebana.workData('v32')"); E("__ikebana.select(null)")
    E("(w)=>__ikebana.loadWork(w)", w); pg.wait_for_timeout(500)
    types=E("__ikebana.state.stems.map(s=>s.type)")
    ok("d_save_load_scan", "twlily" in types and "cindicum" in types, types)
    # 购物清单 / 信息卡
    sl=E("__ikebana.shoppingList()")
    rows=sl.get("rows", sl) if isinstance(sl, dict) else sl
    tw=[r for r in rows if r.get("type")=="twlily"]
    ok("d_shopping_pending", tw and tw[0].get("pending") and not E("__ikebana.features.showPrices"), tw[:1])
    ok("d_field_pending", E("__ikebana.fieldOf('twlily','season').value")=="待确认" and E("__ikebana.fieldOf('cindicum','vaseLife').value")=="待确认")
    # ---- 复审：瓶口以下不穿壁（d06 那束 + 随机扫描枝），瓶内茎不发黑，hero 机位，展台光线
    E("__ikebana.state.stems.length=0; __ikebana.select(null)")
    BQ="""(vk) => { const k = window.__ikebana; k.setVessel(vk); k.setWater(0.9);
      return [k.addStem('twlily', { length: 9, tilt: 6, rot: 20, x: 0, z: -0.3 }), k.addStem('cindicum', { length: 6, tilt: 30, rot: 160, x: 0.6, z: 0.5 }),
        k.addStem('rose', { length: 22, tilt: 26, rot: 300, x: -0.6, z: 0.2 }), k.addStem('eucalyptus', { length: 26, tilt: 38, rot: 70, x: 0.4, z: -0.5 }),
        k.addStem('daisy', { length: 16, tilt: 48, rot: 230, x: -0.3, z: 0.7 })]; }"""
    ids=E(BQ, "glass")
    pg.wait_for_function(f"({json.dumps(ids[:2])}).every(i=>!__ikebana.scanInfo(i).pending)", timeout=120000); pg.wait_for_timeout(300)
    pk={i:E(f"__ikebana.vesselPoke({i})") for i in ids}
    ok("g_d06_no_wall_crossing", all(v["crossing"]==0 for v in pk.values()), {i:(v["crossing"], {k:x["d"] for k,x in v["parts"].items() if x.get("crossing")}) for i,v in pk.items()})
    ok("g_d06_axis_inside", all(E(f"__ikebana.wallClearance({i}).min")>=-1e-6 for i in ids))
    ok("g_d06_scan_trunk_inside", all((pk[i]["parts"].get("trunk") or pk[i]["parts"]["insert"])["d"]<=0.02 for i in ids[:2]), [pk[i]["parts"].get("trunk") or pk[i]["parts"].get("insert") for i in ids[:2]])  # 程序花茎（twlily）瓶内部分为 insert
    ok("g_d06_inserts_submerged_look", all((lambda m: m["submerged"] and m["l"]>0.25 and not m["receiveShadow"])(E(f"__ikebana.insertLook({i})")) for i in ids[2:]), [E(f"__ikebana.insertLook({i})") for i in ids[2:]])
    bad=[]
    import random; rnd=random.Random(32)
    for vk in ["glass","ceramic","bamboo","tallbamboo"]:
        E("__ikebana.state.stems.length=0; __ikebana.select(null)"); E(f"__ikebana.setVessel('{vk}')"); E("__ikebana.setWater(0.6)")
        for t in ["twlily","cindicum"]:
            for _ in range(3):
                i=E(f"__ikebana.addStem('{t}',{{length:{rnd.randint(1,12)},tilt:{rnd.randint(0,45)},rot:{rnd.randint(0,359)},x:{rnd.uniform(-1,1):.2f},z:{rnd.uniform(-1,1):.2f}}})")
                pg.wait_for_function(f"!__ikebana.scanInfo({i}).pending", timeout=60000)
                v=E(f"__ikebana.vesselPoke({i})"); tr=-1 if E(f"__ikebana.scanInfo({i}).procStem") else v["parts"].get("trunk",{"d":-1})["d"]  # 程序花茎：残留扫描段在花头下方（瓶口以上），按精细模型标准只看 crossing
                if v["crossing"] or tr>0.02: bad.append((vk,t,v["crossing"],tr,v["pose"]))
    ok("g_random_scan_no_wall_crossing", not bad, bad[:4])
    E("__ikebana.state.stems.length=0; __ikebana.select(null)"); E("__ikebana.setVessel('glass')")
    # hero 机位（展台）：略俯视的四分之三侧、长焦；侧面 / 俯视按钮可用；回工作室恢复原视角
    def settle():  # 等视角补间结束（固定 900 ms 偶尔不够：俯视 → 正面补间仍在进行）
        pg.wait_for_timeout(100); pg.wait_for_function("!__ikebana.cameraInfo().tween", timeout=10000); pg.wait_for_timeout(100)
    E("__ikebana.setView('front', true)"); ci=E("__ikebana.cameraInfo()")
    ok("h_hero_front", abs(ci["fov"]-HERO_FOV)<0.01 and abs(ci["elevDeg"]-HERO_ELEV)<2 and abs(ci["azDeg"]-STUDY_AZ)<2, ci)
    pg.click('#view-seg button[data-view="side"]'); settle(); cs=E("__ikebana.cameraInfo()")
    ok("h_side_button", cs["view"]=="side" and 85<cs["azDeg"]<95, cs)
    pg.click('#view-seg button[data-view="top"]'); settle(); ct=E("__ikebana.cameraInfo()")
    ok("h_top_button", ct["view"]=="top" and ct["elevDeg"]>80, ct)
    pg.click('#view-seg button[data-view="front"]'); settle(); cf=E("__ikebana.cameraInfo()")
    ok("h_front_button", abs(cf["azDeg"]-STUDY_AZ)<1.5 and abs(cf["elevDeg"]-HERO_ELEV)<1.5, cf)
    # 花束长高超出取景 → 自动拉远（没手动转视角时）
    d0=cf["dist"]; E("__ikebana.addStem('bird',{length:60,tilt:5,rot:0,x:0,z:0})"); pg.wait_for_timeout(900)
    ok("h_reframe_on_grow", E("__ikebana.cameraInfo().dist")>d0+5, (d0, E("__ikebana.cameraInfo().dist")))
    E("__ikebana.setScene('studio')"); E("__ikebana.setView('front', true)"); cs2=E("__ikebana.cameraInfo()")
    # 66cb6bf 起工作室正面也用整束取景（方位 26°，不再是正对 0°）
    ok("h_studio_view_restored", abs(cs2["fov"]-32)<0.01 and abs(cs2["azDeg"]-HERO_AZ)<1, cs2)
    E("__ikebana.setScene('miniature')")
    # 展台光线：默认午后；在展台里点光线按钮只改展台，不改工作室的光线设置
    ok("l_stage_time_default_afternoon", E("__ikebana.stageInfo().time")=="afternoon", E("__ikebana.stageInfo().time"))
    sl=E("__ikebana.settings.light")
    E("document.querySelector('#light-seg button[data-light=\"night\"]').click()")
    ok("l_stage_light_button", E("__ikebana.stageInfo().time")=="night" and E("__ikebana.settings.light")==sl and E("__ikebana.scenePrefs().time")=="night")
    E("document.querySelector('#light-seg button[data-light=\"afternoon\"]').click()")
    ok("t_thumbs_ready", E("__ikebana.thumbsReady"))
    # 正面 / 侧面 / 俯视 按钮（展台机位）
    def view_btn(v):
        E(f"document.querySelector('#view-seg button[data-view=\"{v}\"]').click()")
        pg.wait_for_function("!__ikebana.cameraInfo().tween", timeout=10000); pg.wait_for_timeout(100)
        return E("__ikebana.cameraInfo()")
    cs=view_btn("side"); ct=view_btn("top"); cf=view_btn("front")
    ok("d_view_buttons_stage", abs(cs["az"]-90)<1.5 and ct["elev"]>80 and abs(cf["az"]-STUDY_AZ)<1 and abs(cf["elev"]-HERO_ELEV)<1, (cs["az"], ct["elev"], cf["az"], cf["elev"]))
    E("__ikebana.setScene('studio')"); pg.wait_for_timeout(200)
    ok("d_studio_fov_restored", abs(E("__ikebana.cameraInfo().fov")-32)<0.01 and E("__ikebana.settings.light")=="morning")
    E("__ikebana.setScene('miniature')"); pg.wait_for_timeout(200)
    # 玻璃瓶：瓶口以下的茎 / 叶 / 侧花不穿出瓶壁（v3.2 复审：d06 扫描百合 / 小菊的叶片曾穿出瓶颈）
    E("()=>{ const k=__ikebana; k.state.stems.length=0; k.select(null); }"); E("__ikebana.setVessel('glass')"); E("__ikebana.setWater(0.9)")
    G=E("""()=>{ const k=__ikebana, a=(t,o)=>k.addStem(t,o); return [
      a('twlily',{length:9,tilt:6,rot:20,x:0,z:-0.3}), a('cindicum',{length:6,tilt:30,rot:160,x:0.6,z:0.5}),
      a('rose',{length:22,tilt:26,rot:300,x:-0.6,z:0.2}), a('eucalyptus',{length:26,tilt:38,rot:70,x:0.4,z:-0.5}), a('daisy',{length:16,tilt:48,rot:230,x:-0.3,z:0.7}),
      a('twlily',{length:9,tilt:35,rot:120,x:2,z:2}), a('cindicum',{length:6,tilt:40,rot:300,x:-2,z:-1}) ]; }""")
    pg.wait_for_function(f"({json.dumps(G)}).every(i=>{{const s=__ikebana.scanInfo(i); return !s || !s.pending}})", timeout=120000); pg.wait_for_timeout(400)
    pk=[E(f"__ikebana.vesselPoke({i})") for i in G]; wc=[E(f"__ikebana.wallClearance({i})")["min"] for i in G]
    ok("d_glass_no_crossing", all(p_["crossing"]==0 for p_ in pk), [ (p_["crossing"], {k:v for k,v in p_["parts"].items() if v.get("crossing")}) for p_ in pk])
    ins=[p_["parts"].get("insert",{}).get("d",-1) for p_ in pk]; tr=[p_["parts"].get("trunk",{}).get("d",-1) for p_ in pk]
    ok("d_glass_stems_inside", max(ins)<=0 and max(tr)<=0.05 and min(wc)>=-0.01, (ins, tr, [round(x,3) for x in wc]))
    lk=E(f"__ikebana.insertLook({G[2]})")
    ok("d_submerged_stem_look", lk["submerged"] and lk["l"]>lk["l0"]+0.05 and lk["s"]<lk["s0"] and not lk["receiveShadow"], lk)
    ok("d_no_console_errors", not errs, errs[:5])
    ctx.close()

    # ================= 手机 =================
    ctx=b.new_context(viewport={"width":390,"height":844}, device_scale_factor=2, is_mobile=True, has_touch=True, user_agent=MOB_UA)
    pg=ctx.new_page(); errs=attach(pg)
    pg.goto(BASE); pg.wait_for_function("window.__ikebana", timeout=90000); pg.wait_for_timeout(1200)
    E=pg.evaluate
    st=E("__ikebana.stageInfo()")
    ok("m_default_scene_ming", E("__ikebana.scene")=="chinese_ming_table" and st["plinth"]=="chinese_ming_table", st)
    ok("m_stage_low_tier", st["quality"]=="low" and E("__ikebana.quality")!="high", (st["quality"], E("__ikebana.quality")))
    E("__ikebana.applyQuality('low')"); pg.wait_for_timeout(300)
    ok("m_low_tier_after_low", E("__ikebana.stageInfo().quality")=="low")
    a=E("__ikebana.addStem('cindicum',{length:1,tilt:10,rot:0,x:0,z:0})")
    pg.wait_for_function(f"(()=>{{const i=__ikebana.scanInfo({a});return i && !i.pending}})()", timeout=120000)
    ok("m_scan_loads", E(f"__ikebana.scanInfo({a}).triangles")>10000)
    ok("m_no_console_errors", not errs, errs[:5])
    ctx.close()

    # 场景偏好持久化 + 损坏偏好
    ctx=b.new_context(viewport={"width":1280,"height":800}); pg=ctx.new_page(); errs=attach(pg)
    pg.goto(BASE+"?quality=low"); pg.wait_for_function("window.__ikebana", timeout=90000)
    pg.evaluate("__ikebana.setScene('studio'); __ikebana.setPlinth('moss')")
    pg.reload(); pg.wait_for_function("window.__ikebana", timeout=90000); pg.wait_for_timeout(500)
    ok("p_scene_pref_persists", pg.evaluate("__ikebana.scene")=="studio")
    pg.evaluate("localStorage.setItem('zhujian.scene.v1','{broken')")
    pg.reload(); pg.wait_for_function("window.__ikebana", timeout=90000); pg.wait_for_timeout(500)
    ok("p_broken_pref_defaults", pg.evaluate("__ikebana.scene")=="chinese_ming_table" and not errs, errs[:3])
    pg.goto(BASE+"?quality=low&scene=studio"); pg.wait_for_function("window.__ikebana", timeout=90000)
    ok("p_url_scene", pg.evaluate("__ikebana.scene")=="studio")
    # 展台反复创建 / 销毁（切场景、换画质档）不漏纹理 / 几何
    pg.goto(BASE+"?quality=medium"); pg.wait_for_function("window.__ikebana", timeout=90000); pg.wait_for_timeout(500)
    TOG="(()=>{const k=__ikebana; k.setScene('studio'); k.renderNow(); k.setScene('chinese_ming_table'); k.renderNow(); k.applyQuality('high'); k.renderNow(); k.applyQuality('medium'); return k.renderNow();})()"
    m0=pg.evaluate(TOG); ms=[pg.evaluate(TOG) for _ in range(3)]
    ok("p_stage_recreate_no_leak", all(m["textures"]==m0["textures"] and m["geometries"]==m0["geometries"] for m in ms), (m0, ms))
    ctx.close(); b.close()

fails=[k for k,v in res.items() if not v.startswith("PASS")]
json.dump(res, open(OUT+"v32_results.json","w"), ensure_ascii=False, indent=1)
print("TOTAL", len(res), "FAIL", len(fails), fails)
