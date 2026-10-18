# v3.0-B 截图：花材信息卡 / 采购清单 / 手机
from playwright.sync_api import sync_playwright
import sys
from pathlib import Path
import os as _os, tempfile as _tf
ROOT=Path(__file__).resolve().parents[1]
BASE=_os.environ.get("IKB_BASE","http://localhost:4179/")
D=str(ROOT / "artifacts" / "screenshots")+"/"; _os.makedirs(D, exist_ok=True)
ARGS=["--no-sandbox","--use-angle=swiftshader","--enable-unsafe-swiftshader","--ignore-gpu-blocklist"]
which=sys.argv[1:] or ["info","shopping","mobile"]
NATURAL="""(()=>{const k=__ikebana; k.setVessel('bamboo'); document.querySelector('#btn-clear').click(); k.setWater(0.6);
 const a=[['branch',58,250,'#5a4636'],['hydrangea',30,80,'#8fa6d6'],['camellia',34,160,'#b3222f'],['rose',38,300,'#9e1b2c'],['rose',34,330,'#9e1b2c'],['rose',36,20,'#9e1b2c'],['chrysanthemum',30,200],['eucalyptus',44,120]];
 for(const [t,L,r,c] of a) k.addStem(t,{length:L,tilt:5,rot:r,x:0,z:0,color:c,seed:L*31+r});
 k.settleAll(); k.select(null); k.setView('front',true); return k.state.stems.length;})()"""
def ready(pg, url):
    pg.goto(url); pg.wait_for_function("window.__ikebana && __ikebana.flowerData()", timeout=90000)
    pg.wait_for_function("window.__ikebana.thumbsReady", timeout=120000)
    pg.evaluate("localStorage.removeItem('zhujian.priceOverride.v1')")
with sync_playwright() as p:
    b=p.chromium.launch(executable_path="/usr/bin/google-chrome", args=ARGS)
    errs=[]
    if "info" in which:
        pg=b.new_page(viewport={"width":1440,"height":900}); pg.on("pageerror", lambda e: errs.append(str(e)))
        ready(pg, BASE+"?quality=high&light=morning"); pg.evaluate(NATURAL)
        sid=pg.evaluate("__ikebana.state.stems.find(s=>s.type==='rose').id"); pg.evaluate(f"__ikebana.select({sid})")
        pg.wait_for_function("__ikebana.texturesPending()===0", timeout=60000); pg.wait_for_timeout(800)
        pg.evaluate("__ikebana.openInfo('hydrangea')"); pg.wait_for_timeout(400)
        pg.screenshot(path=D+"v3b-info.png"); pg.close()
    if "shopping" in which:
        pg=b.new_page(viewport={"width":1440,"height":900}); pg.on("pageerror", lambda e: errs.append(str(e)))
        ready(pg, BASE+"?quality=high&light=morning"); print("stems", pg.evaluate(NATURAL))
        pg.evaluate("__ikebana.setPriceOverride('camellia', 6)")
        pg.wait_for_function("__ikebana.texturesPending()===0", timeout=60000); pg.wait_for_timeout(800)
        pg.evaluate("__ikebana.openShop()"); pg.wait_for_timeout(400)
        pg.screenshot(path=D+"v3b-shopping.png")
        pg.evaluate("__ikebana.setPriceOverride('camellia','')"); pg.close()
    if "mobile" in which:
        c=b.new_context(viewport={"width":390,"height":844}, device_scale_factor=2, is_mobile=True, has_touch=True)
        pg=c.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)))
        ready(pg, BASE+"?light=morning"); pg.evaluate(NATURAL)
        pg.tap('#panel-nav button[data-tab="works"]'); pg.wait_for_timeout(300)
        pg.tap('#btn-shop2'); pg.wait_for_timeout(600)
        pg.screenshot(path=D+"v3b-mobile.png"); c.close()
    print("errors", errs); b.close()
