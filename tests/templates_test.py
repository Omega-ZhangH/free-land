# v3.0-D 照片模板 + 垂枝（倾斜 >85°）浏览器测试（桌面 1440×900 + 手机 390×844 触控）
# 需先 npm run build && npm run preview -- --port 4179；环境变量 IKB_BASE 可改地址
from playwright.sync_api import sync_playwright
import os, sys, json
BASE=os.environ.get("IKB_BASE","http://localhost:4179/")
ARGS=["--no-sandbox","--use-angle=swiftshader","--enable-unsafe-swiftshader","--ignore-gpu-blocklist"]
NEW={'goblet_crescent':('高脚杯不对称新月形','glass'),'round_dome':('圆头花束形','ceramic'),'modern_free':('现代自由式','glass'),'lotus_suiban':('水盘剑山莲花式','suiban')}
res={}
def ok(name, cond, info=""):
    res[name]=("PASS" if cond else "FAIL")+(" "+str(info) if info!="" else "")
    print(name, res[name], flush=True)
def attach(pg):
    errs=[]
    pg.on("console", lambda m: errs.append(f"{m.type}: {m.text}") if m.type=="error" else None)
    pg.on("pageerror", lambda e: errs.append("PAGEERR "+str(e)))
    return errs
def slider(E, sel, v): E(f"(()=>{{const e=document.querySelector('{sel}'); e.value={v}; e.dispatchEvent(new Event('input',{{bubbles:true}})); e.dispatchEvent(new Event('change',{{bubbles:true}}));}})()")

with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.environ.get('CHROME_PATH') or ("/usr/bin/google-chrome" if os.path.exists("/usr/bin/google-chrome") else None), args=ARGS)
    pg=b.new_page(viewport={"width":1440,"height":900}); errs=attach(pg)
    pg.goto(BASE+"?quality=low"); pg.wait_for_function("window.__ikebana", timeout=90000); pg.wait_for_timeout(600)
    E=pg.evaluate
    clear=lambda: E("document.querySelector('#btn-clear').click()")
    # ---- 1. 模板选择器
    opts=E("[...document.querySelectorAll('#tpl-select option')].map(o=>[o.value,o.textContent])")
    ok("picker_has_13_templates", len([o for o in opts if o[0]])==13, len(opts))  # 2026-10-20：+3 个作品模板（yoongcu）
    ok("picker_new_names", all(any(k==o[0] and n in o[1] for o in opts) for k,(n,_) in NEW.items()))
    # ---- 2. 每个照片模板：说明（暂用…代替）、半透明轮廓、辅助枝、示范得分
    scores={}
    for k,(n,vk) in NEW.items():
        clear(); E("__ikebana.setVessel('bamboo')"); pg.select_option('#tpl-select',k)
        desc=E("document.querySelector('#tpl-desc').textContent")
        g=E("__ikebana.tplGuideInfo()")
        ok(f"{k}_desc_substitutes", '暂用' in desc and '代替' in desc and '照片估计' in desc, desc[-80:])
        ok(f"{k}_silhouette", g['silhouette'] is not None and g['silhouette']['transparent'] and 0 < g['silhouette']['opacity'] < 0.3 and g['extras']>=1, g)
        E("__ikebana.demoThree()")
        sc=E("__ikebana.lastScore"); scores[k]=sc['total']
        n_ext=len(E(f"__ikebana.TEMPLATES['{k}'].extras"))
        ok(f"{k}_demo", E("__ikebana.vesselInfo().key")==vk and sc['total']>=85 and E("__ikebana.state.stems.length")==3+n_ext, (E("__ikebana.vesselInfo().key"), sc['total'], E("__ikebana.state.stems.length")))
        st=E("__ikebana.stability"); ok(f"{k}_stability_valid", st is None or (st.get('valid', True) and st['mass']>0), st and st.get('margin'))
    print("scores", scores)
    # ---- 3. 高脚杯新月：约 140° 的下垂尤加利
    clear(); pg.select_option('#tpl-select','goblet_crescent'); E("__ikebana.demoThree()")
    st=E("__ikebana.state.stems"); hang=[s for s in st if s['tilt']>=130]
    ok("goblet_has_cascade_stem", len(hang)==1 and hang[0]['type']=='eucalyptus', [(s['type'],s['tilt']) for s in st])
    hid=hang[0]['id']; po=E(f"__ikebana.poseOf({hid})"); hc=E(f"__ikebana.hangCheck({hid})")
    ok("cascade_chord_140", abs(po['chordTilt']-140)<=3 and po['tilt']<=85.01 and po['casc']>0 and not po['cascadeLimited'], {k:round(po[k],1) if isinstance(po[k],float) else po[k] for k in ('tilt','chordTilt','casc','cascadeLimited')})
    ok("cascade_outside_vessel", hc['clear'] is None or hc['clear']>=0, hc)
    ok("cascade_below_rim_above_table", hc['minY']<hc['rim']-5 and hc['minY']>0.3, hc)
    # ---- 4. 手动垂枝：滑块上限按花材、显示「垂枝」、撤销、保存 / 读取
    clear(); pg.select_option('#tpl-select',''); E("__ikebana.setVessel('ceramic')")
    rid=E("__ikebana.addStem('rose',{length:30,tilt:40,rot:90,x:1,z:0})")
    ok("slider_max_rose_85", E("document.querySelector('#s-tilt').max")=="85")
    slider(E,'#s-tilt',140); ok("rose_clamped_85", E(f"__ikebana.state.stems.find(s=>s.id==={rid}).tilt")<=85)
    eid=E("__ikebana.addStem('eucalyptus',{length:30,tilt:40,rot:270,x:-1,z:0})")
    ok("slider_max_eucalyptus_150", E("document.querySelector('#s-tilt').max")=="150")
    d0=E("__ikebana.undoDepth()")
    slider(E,'#s-tilt',120)
    po=E(f"__ikebana.poseOf({eid})")
    ok("manual_cascade_120", abs(po['chordTilt']-120)<=3 and '垂枝' in E("document.querySelector('#v-tilt').textContent"), (round(po['chordTilt'],1), E("document.querySelector('#v-tilt').textContent")))
    ok("manual_cascade_one_undo", E("__ikebana.undoDepth()")==d0+1)
    hc=E(f"__ikebana.hangCheck({eid})"); ok("manual_cascade_clear_of_ceramic", hc['clear'] is None or hc['clear']>=0, hc)
    th=E("__ikebana.totalHeight()"); ok("height_finite_with_cascade", isinstance(th,(int,float)) and 22<th<200, th)
    h0=E(f"__ikebana.tipHeight({eid})"); E(f"__ikebana.nudgeHeight(1,{eid})"); h1=E(f"__ikebana.tipHeight({eid})")
    ok("height_nudge_cascade_no_nan", h1==h1 and h1>=h0-0.6, (round(h0,2), round(h1,2)))
    E(f"__ikebana.update({eid},{{tilt:120}})")
    w=E("__ikebana.workData('垂枝')"); n_before=len(w['stems'])
    clear(); E(f"__ikebana.loadWork({json.dumps(w)})")
    ok("save_load_keeps_cascade", any(s['type']=='eucalyptus' and s['tilt']==120 for s in E("__ikebana.state.stems")))
    E("__ikebana.undo()")
    ok("undo_load_restores_empty", len(E("__ikebana.state.stems"))==0)
    E("__ikebana.undo()")
    ok("undo_clear_restores_cascade", any(s['type']=='eucalyptus' and s['tilt']==120 for s in E("__ikebana.state.stems")) and len(E("__ikebana.state.stems"))==n_before)
    # 剑山 / 低器皿：垂枝碰到桌面时自动收小
    clear(); E("__ikebana.setVessel('suiban')")
    kid=E("__ikebana.addStem('eucalyptus',{length:60,tilt:150,rot:90,x:0,z:0})")
    po=E(f"__ikebana.poseOf({kid})"); hc=E(f"__ikebana.hangCheck({kid})")
    ok("suiban_cascade_limited_by_table", hc['minY']>0.3 and (po['cascadeLimited'] or po['chordTilt']<=150.5), (po['chordTilt'], po['cascadeLimited'], hc))
    ok("desktop_no_console_errors", not errs, errs[:3])
    pg.close()
    # ---- 5. 手机
    ctx=b.new_context(viewport={"width":390,"height":844}, device_scale_factor=2, is_mobile=True, has_touch=True)
    pg=ctx.new_page(); errs=attach(pg); E=pg.evaluate
    pg.goto(BASE+"?quality=low"); pg.wait_for_function("window.__ikebana", timeout=90000); pg.wait_for_timeout(600)
    E("__ikebana.setTemplate('lotus_suiban')"); E("__ikebana.demoThree()")
    ok("m_lotus_demo", E("__ikebana.vesselInfo().key")=='suiban' and E("__ikebana.lastScore.total")>=85, E("__ikebana.lastScore.total"))
    E("__ikebana.setTemplate('goblet_crescent')"); pg.wait_for_timeout(200)
    ok("m_no_overflow", E("document.documentElement.scrollWidth")<=390, E("document.documentElement.scrollWidth"))
    ok("m_no_console_errors", not errs, errs[:3])
    b.close()
fails=[k for k,v in res.items() if v.startswith("FAIL")]
print("TOTAL", len(res), "FAIL", len(fails), fails)
sys.exit(1 if fails else 0)
