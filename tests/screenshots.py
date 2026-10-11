from playwright.sync_api import sync_playwright
import json, base64, sys
from pathlib import Path
import os as _os, tempfile as _tf
ROOT=Path(__file__).resolve().parents[1]
BASE=_os.environ.get("IKB_BASE","http://localhost:4179/")
D=str(ROOT)+"/"
T=_os.environ.get("IKB_OUT", _os.path.join(_tf.gettempdir(),"ikb"))+"/"; _os.makedirs(T, exist_ok=True)
ARGS=["--no-sandbox","--use-angle=swiftshader","--enable-unsafe-swiftshader","--ignore-gpu-blocklist"]
which=sys.argv[1:] or ["overview","close1","close2","mobile","height","mobileh"]
def save_data(url, path):
    open(path,'wb').write(base64.b64decode(url.split(',')[1]))
with sync_playwright() as p:
    b=p.chromium.launch(executable_path="/usr/bin/google-chrome", args=ARGS)
    errs=[]
    if "overview" in which:
        pg=b.new_page(viewport={"width":1600,"height":1000}, device_scale_factor=1.5)
        pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.goto(BASE+"?demo=1&quality=high&light=morning"); pg.wait_for_function("window.__ikebana", timeout=90000)
        pg.wait_for_function("[...document.querySelectorAll('.card img')].every(i=>i.src.startsWith('data:'))", timeout=120000)
        pg.evaluate("__ikebana.select(null)"); pg.wait_for_timeout(1500)
        pg.screenshot(path=D+"v2-overview.png")
        pg.close()
    for name, demo, sid, dist, d in [("close1","closeup",1,15,[0.15,0.55,1]),("close2","closeup2",1,17,[-0.2,0.45,1])]:
        if name not in which: continue
        pg=b.new_page(viewport={"width":1400,"height":1000})
        pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.goto(BASE+f"?demo={demo}&quality=high&light=morning"); pg.wait_for_function("window.__ikebana", timeout=90000)
        pg.wait_for_function("__ikebana.texturesPending()===0", timeout=60000); pg.wait_for_timeout(800); pg.evaluate("__ikebana.select(null)")
        h=pg.evaluate(f"__ikebana.headOf({sid})")
        if name=="close2": h=[h[0]-1.5,h[1]+0.5,h[2]]
        pg.evaluate(f"__ikebana.frameClose({json.dumps(h)},{dist},{json.dumps(d)})"); pg.wait_for_timeout(500)
        url=pg.evaluate("__ikebana.renderImage(1600,1200,{ss:2})")
        save_data(url, D+f"v2-closeup-{name[-1]}.png")
        pg.close()
    if "mobile" in which:
        ctx=b.new_context(viewport={"width":390,"height":844}, device_scale_factor=3, is_mobile=True, has_touch=True)
        pg=ctx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.goto(BASE+"?demo=1&quality=medium"); pg.wait_for_function("window.__ikebana", timeout=90000)
        pg.wait_for_function("[...document.querySelectorAll('.card img')].every(i=>i.src.startsWith('data:'))", timeout=120000)
        pg.evaluate("__ikebana.select(3)"); pg.wait_for_timeout(300)
        pg.tap('#panel-nav button[data-tab="flowers"]'); pg.wait_for_timeout(1200)
        pg.screenshot(path=D+"v2-mobile.png")
    if "height" in which:
        # v2.1：桌面，选中一枝，显示「高度」控件（cm、−/+）、3D 高度手柄与「整体高度」
        pg=b.new_page(viewport={"width":1440,"height":900})
        pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.goto(BASE+"?demo=1&quality=high&light=morning"); pg.wait_for_function("window.__ikebana", timeout=90000)
        pg.wait_for_function("[...document.querySelectorAll('.card img')].every(i=>i.src.startsWith('data:'))", timeout=120000)
        pg.evaluate("__ikebana.select(3)"); pg.click('#h-plus'); pg.click('#h-minus')
        pg.evaluate("(()=>{const P=document.querySelector('#panel');P.scrollTop=document.querySelector('#adjust').offsetTop-P.offsetTop-4})()")
        pg.wait_for_timeout(1500)
        pg.screenshot(path=D+"v2.1-height.png")
        pg.close()
    if "mobileh" in which:
        ctx=b.new_context(viewport={"width":390,"height":844}, device_scale_factor=3, is_mobile=True, has_touch=True)
        pg=ctx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.goto(BASE+"?demo=1&quality=medium"); pg.wait_for_function("window.__ikebana", timeout=90000)
        pg.wait_for_function("[...document.querySelectorAll('.card img')].every(i=>i.src.startsWith('data:'))", timeout=120000)
        pg.evaluate("__ikebana.select(3)"); pg.wait_for_timeout(400)
        pg.tap('#h-plus'); pg.wait_for_timeout(1200)
        pg.screenshot(path=D+"v2.1-mobile.png")
        ctx.close()
    print("errs", errs)
    b.close()
