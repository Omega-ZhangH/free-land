# v3.0-A 截图：自然倾倒 + 花头下垂 / 弯度控件 / 稳定性警告 / 手机
from playwright.sync_api import sync_playwright
import sys
from pathlib import Path
import os as _os, tempfile as _tf
ROOT=Path(__file__).resolve().parents[1]
BASE=_os.environ.get("IKB_BASE","http://localhost:4179/")
D=str(ROOT / "artifacts" / "screenshots")+"/"; _os.makedirs(D, exist_ok=True)
ARGS=["--no-sandbox","--use-angle=swiftshader","--enable-unsafe-swiftshader","--ignore-gpu-blocklist"]
which=sys.argv[1:] or ["overview","bend","stability","mobile"]
# 宽口竹筒、少量花枝：靠瓶口自然外倒，重花头下垂
NATURAL="""(()=>{const k=__ikebana; k.setVessel('bamboo'); document.querySelector('#btn-clear').click(); k.setWater(0.6);
 const a=[['branch',58,250,'#5a4636'],['hydrangea',30,80,'#8fa6d6'],['camellia',34,160,'#b3222f'],['orchid',40,20,'#f7f4f0'],['rose',38,300,'#9e1b2c'],['eucalyptus',44,120]];
 for(const [t,L,r,c] of a) k.addStem(t,{length:L,tilt:5,rot:r,x:0,z:0,color:c,seed:L*31+r});
 k.settleAll(); k.select(null); k.setView('front',true); return k.state.stems.map(s=>[s.type,s.tilt]);})()"""
def ready(pg, url):
    pg.goto(url); pg.wait_for_function("window.__ikebana", timeout=90000)
    pg.wait_for_function("window.__ikebana.thumbsReady", timeout=120000)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path="/usr/bin/google-chrome", args=ARGS)
    errs=[]
    if "overview" in which:
        pg=b.new_page(viewport={"width":1440,"height":900}); pg.on("pageerror", lambda e: errs.append(str(e)))
        ready(pg, BASE+"?quality=high&light=morning")
        print("natural", pg.evaluate(NATURAL)); pg.wait_for_function("__ikebana.texturesPending()===0", timeout=60000); pg.wait_for_timeout(1500)
        pg.screenshot(path=D+"v3a-overview.png"); pg.close()
    if "bend" in which:
        pg=b.new_page(viewport={"width":1440,"height":900}); pg.on("pageerror", lambda e: errs.append(str(e)))
        ready(pg, BASE+"?quality=high&light=morning"); pg.evaluate(NATURAL)
        sid=pg.evaluate("__ikebana.state.stems.find(s=>s.type==='orchid').id")
        pg.evaluate(f"__ikebana.update({sid},{{bend:40}})"); pg.evaluate(f"__ikebana.select({sid})")
        pg.evaluate("(()=>{const P=document.querySelector('#panel'),c=document.querySelector('#phys-card');P.scrollTop+=c.getBoundingClientRect().top-P.getBoundingClientRect().top-260})()")
        pg.wait_for_function("__ikebana.texturesPending()===0", timeout=60000); pg.wait_for_timeout(1500)
        pg.screenshot(path=D+"v3a-bend.png"); pg.close()
    if "stability" in which:
        pg=b.new_page(viewport={"width":1440,"height":900}); pg.on("pageerror", lambda e: errs.append(str(e)))
        ready(pg, BASE+"?quality=high&light=morning")
        pg.evaluate("""(()=>{const k=__ikebana; k.setVessel('glass'); k.setWater(0.25);
          k.addStem('branch',{length:100,tilt:78,rot:90,x:0,z:0,seed:7}); k.addStem('hydrangea',{length:40,tilt:68,rot:80,x:0,z:0.5,color:'#8fa6d6',seed:9});
          k.addStem('rose',{length:34,tilt:40,rot:110,x:0,z:0,seed:11}); k.select(null); k.setView('front',true);})()""")
        pg.evaluate("(()=>{const P=document.querySelector('#panel'),c=document.querySelector('#stab-card');P.scrollTop+=c.getBoundingClientRect().top-P.getBoundingClientRect().top-120})()")
        pg.wait_for_timeout(300); pg.evaluate("document.querySelector('#toast')&&0")
        pg.wait_for_function("__ikebana.texturesPending()===0", timeout=60000); pg.wait_for_timeout(800)
        print("stab", pg.evaluate("__ikebana.stability"))
        pg.screenshot(path=D+"v3a-stability.png"); pg.close()
    if "mobile" in which:
        ctx=b.new_context(viewport={"width":390,"height":844}, device_scale_factor=3, is_mobile=True, has_touch=True)
        pg=ctx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)))
        ready(pg, BASE+"?quality=medium"); pg.evaluate(NATURAL)
        sid=pg.evaluate("__ikebana.state.stems.find(s=>s.type==='hydrangea').id")
        pg.evaluate(f"__ikebana.update({sid},{{bend:25}})"); pg.evaluate(f"__ikebana.select({sid})"); pg.wait_for_timeout(300)
        pg.tap('#panel-nav button[data-tab="adjust"]'); pg.wait_for_timeout(300)
        pg.evaluate("(()=>{const P=document.querySelector('#panel'),c=document.querySelector('#s-bend');P.scrollTop+=c.getBoundingClientRect().top-P.getBoundingClientRect().top-120})()")  # 让弯度滑块露在底部标签栏下方
        pg.wait_for_timeout(1500)
        pg.screenshot(path=D+"v3a-mobile.png"); ctx.close()
    print("errs", errs)
    b.close()
