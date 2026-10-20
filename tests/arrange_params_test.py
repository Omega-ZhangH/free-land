# 模板插花参数（depth / faceYaw·facePitch / drape / headScale）浏览器测试
# 需先 npm run build && npx vite preview --port 4179；IKB_BASE 可改地址
# ARR_WRITE_BASELINE=1：在未改动的代码上运行，写出「不设字段」的枝姿态基线
from playwright.sync_api import sync_playwright
import os, sys, json
BASE=os.environ.get("IKB_BASE","http://localhost:4179/")
ARGS=["--no-sandbox","--use-angle=swiftshader","--enable-unsafe-swiftshader","--ignore-gpu-blocklist"]
FIX=os.path.join(os.path.dirname(__file__),"fixtures","arrange_baseline.json")
TPLS=['rishin','keisha','crescent','goblet_crescent','round_dome','lotus_suiban']
res={}
def ok(name, cond, info=""):
    res[name]=("PASS" if cond else "FAIL")+(" "+str(info) if info!="" else "")
    print(name, res[name], flush=True)
SNAP="""()=>__ikebana.state.stems.map(s=>{const p=__ikebana.poseOf(s.id);return {type:s.type,x:s.x,z:s.z,length:s.length,tilt:s.tilt,rot:s.rot,bend:s.bend,keys:Object.keys(s).sort().join(','),
 pose:{x:p.x,z:p.z,tilt:p.tilt,rot:p.rot,lin:p.lin,thB:p.thB,thD:p.thD,casc:p.casc,chordTilt:p.chordTilt},tip:__ikebana.tipHeight(s.id)}})"""
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.environ.get('CHROME_PATH') or ("/usr/bin/google-chrome" if os.path.exists("/usr/bin/google-chrome") else None), args=ARGS)
    pg=b.new_page(viewport={"width":1280,"height":860}); errs=[]
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(BASE+"?quality=low&seed=7"); pg.wait_for_function("window.__ikebana", timeout=90000); pg.wait_for_timeout(500)
    E=pg.evaluate
    clear=lambda: E("document.querySelector('#btn-clear').click()")
    snaps={}
    for k in TPLS:
        clear(); E("__ikebana.setVessel('bamboo')"); E(f"__ikebana.setTemplate('{k}')"); E("__ikebana.demoThree()")
        snaps[k]=E(SNAP)
    if os.environ.get("ARR_WRITE_BASELINE"):
        json.dump(snaps, open(FIX,"w"), ensure_ascii=False, indent=1); print("baseline written", FIX); b.close(); sys.exit(0)
    base=json.load(open(FIX))
    for k in TPLS:
        ok(f"unchanged_{k}", snaps[k]==base[k], "" if snaps[k]==base[k] else json.dumps([snaps[k],base[k]],ensure_ascii=False)[:600])
    # ---- 新字段：在临时模板里设置，经 demoThree 插入
    E("__ikebana.setVessel('ceramic')")
    H=E("__ikebana.vesselInfo().height")
    def tpl(stems):
        E("""s=>{__ikebana.TEMPLATES.__arr={name:'arr',desc:'',vessel:'ceramic',stems:s};__ikebana.setTemplate('__arr');}""", stems)
        clear(); E("__ikebana.demoThree()"); return E("__ikebana.state.stems.map(s=>({...s}))")
    plain=dict(len=0.9,tilt=10,rot=0,mat='rose')
    st=tpl([plain]); tip0=E(f"__ikebana.tipHeight({st[0]['id']})")
    st=tpl([dict(plain,depth=12)]); sid=st[0]['id']; tip1=E(f"__ikebana.tipHeight({sid})")
    ok("depth_stored", st[0].get('depth')==12, st[0].get('depth'))
    ok("depth_lowers_tip_12cm", abs((tip0-tip1)-12*0.98)<1.5, (tip0,tip1))
    # 焦点花压到 1.0H：短枝 + 插深
    st=tpl([dict(len=0.15,tilt=0,rot=0,mat='rose',depth=0)]); sid=st[0]['id']
    r=E(f"__ikebana.arrangeInfo({sid})"); ok("focal_to_1H", 0.8*H<=E(f"__ikebana.setFocalHeight({sid},{H})")<=1.1*H, (H, E(f"__ikebana.tipHeight({sid})")))
    # 手动调节：选中后按「]」更深、「[」更浅；滑块
    E(f"__ikebana.select({sid})"); d0=E(f"__ikebana.state.stems.find(s=>s.id==={sid}).depth||0")
    pg.keyboard.press("]"); pg.keyboard.press("]"); d1=E(f"__ikebana.state.stems.find(s=>s.id==={sid}).depth")
    ok("key_deeper", abs(d1-d0-2)<1e-6, (d0,d1))
    pg.keyboard.press("["); ok("key_shallower", abs(E(f"__ikebana.state.stems.find(s=>s.id==={sid}).depth")-d1+1)<1e-6)
    ok("depth_slider_visible", E("!document.querySelector('#depth-row').classList.contains('hidden')"))
    E("(()=>{const e=document.querySelector('#s-depth'); e.value=5; e.dispatchEvent(new Event('input',{bubbles:true})); e.dispatchEvent(new Event('change',{bubbles:true}));})()")
    ok("depth_slider_sets", E(f"__ikebana.state.stems.find(s=>s.id==={sid}).depth")==5)
    u=E("__ikebana.undoDepth()"); E("__ikebana.undo()"); ok("depth_undo", E(f"__ikebana.state.stems.find(s=>s.id==={sid}).depth")!=5)
    # 花头朝向
    st=tpl([plain]); p0=E(f"__ikebana.poseOf({st[0]['id']})"); t0=E(f"__ikebana.tipHeight({st[0]['id']})")
    st=tpl([dict(plain,faceYaw=45,facePitch=45)]); sid=st[0]['id']; a=E(f"__ikebana.arrangeInfo({sid})")
    import math
    want=[-math.cos(math.radians(45))*math.sin(math.radians(45)), math.sin(math.radians(45)), math.cos(math.radians(45))*math.cos(math.radians(45))]
    dot=sum(x*y for x,y in zip(a['faceDir'],want))
    ok("face_left_up", dot>0.97, (a['faceDir'],want))
    p1=E(f"__ikebana.poseOf({sid})"); ok("face_stem_unchanged", all(abs(p0[k]-p1[k])<1e-9 for k in ('x','z','tilt','rot','thB','thD')), (p0['tilt'],p1['tilt']))
    # 垂枝
    st=tpl([dict(len=0.9,tilt=60,rot=0,mat='rattan',drape=True,drapeDepth=0.6)]); sid=st[0]['id']; a=E(f"__ikebana.arrangeInfo({sid})")
    ok("drape_tip_0p6H", abs(a['minY']-0.6*H)<0.08*H, (a['minY'],0.6*H))
    hc=E(f"__ikebana.hangCheck({sid})"); ok("drape_outside_vessel", hc['clear'] is None or hc['clear']>=0, hc)
    st=tpl([dict(len=0.9,tilt=30,rot=0,mat='chrysanthemum' if E("!!__ikebana.PLANTS.chrysanthemum") else 'rose',drape=True,drapeDepth=0.5)]); a=E(f"__ikebana.arrangeInfo({st[0]['id']})")
    ok("drape_any_material", a['minY']<H, a['minY'])
    # 花头尺寸（上下限 0.5–2）
    st=tpl([dict(plain,headScale=1.8)]); ok("headscale_18", st[0].get('headScale')==1.8)
    st=tpl([dict(plain,headScale=9)]); ok("headscale_clamp_hi", st[0].get('headScale')==2)
    st=tpl([dict(plain,headScale=0.1)]); ok("headscale_clamp_lo", st[0].get('headScale')==0.5)
    st=tpl([plain]); ok("no_new_keys", not any(k in st[0] for k in ('depth','faceYaw','facePitch','drape','drapeDepth','headScale')), list(st[0].keys()))
    # 保存 / 读取
    st=tpl([dict(plain,depth=6,faceYaw=-30,facePitch=10,headScale=1.5),dict(len=0.8,tilt=50,rot=90,mat='rattan',drape=True,drapeDepth=0.7)])
    w=E("__ikebana.workData()"); E("w=>__ikebana.loadWork(w)", w); st2=E("__ikebana.state.stems.map(s=>({...s}))")
    keys=('depth','faceYaw','facePitch','drape','drapeDepth','headScale')
    ok("save_load_roundtrip", [[s.get(k) for k in keys] for s in st]==[[s.get(k) for k in keys] for s in st2], st2)
    ok("no_page_errors", not errs, errs[:3])
    b.close()
fails=[k for k,v in res.items() if not v.startswith("PASS")]
print("SUMMARY", len(res)-len(fails), "/", len(res), "FAIL:", fails)
sys.exit(1 if fails else 0)
