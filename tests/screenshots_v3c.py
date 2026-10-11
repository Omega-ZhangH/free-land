# v3.0-C′ 截图 / 视觉对比：python3 tests/screenshots_v3c.py [base_url] [out_prefix]
# 默认 base_url=http://localhost:4179/，out_prefix=<项目根>/v3c-fix  → v3c-fix-overview.png / v3c-fix-mobile.png / v3c-fix-glass.png
from playwright.sync_api import sync_playwright
from pathlib import Path
import sys
ROOT = Path(__file__).resolve().parents[1]
BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:4179/"
OUT = sys.argv[2] if len(sys.argv) > 2 else str(ROOT / "v3c-fix")
ARGS = ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]
NATURAL = """(()=>{const k=__ikebana; k.setVessel('bamboo'); document.querySelector('#btn-clear').click(); k.setWater(0.6);
 const a=[['branch',58,250,'#5a4636'],['hydrangea',30,80,'#8fa6d6'],['camellia',34,160,'#b3222f'],['rose',38,300,'#9e1b2c'],['rose',34,330,'#9e1b2c'],['chrysanthemum',30,200],['eucalyptus',44,120]];
 for(const [t,L,r,c] of a) k.addStem(t,{length:L,tilt:5,rot:r,x:0,z:0,color:c,seed:L*31+r});
 k.settleAll(); k.select(null); k.setView('front',true); return k.state.stems.length;})()"""
GLASS = """(()=>{const k=__ikebana; k.setVessel('glass'); document.querySelector('#btn-clear').click(); k.setWater(0.45);
 k.setTemplate('rishin'); k.demoThree(); k.select(null); k.setView('front',true); return k.state.stems.length;})()"""
def ready(pg, url):
    pg.goto(url); pg.wait_for_function("window.__ikebana", timeout=90000)
    pg.wait_for_function("[...document.querySelectorAll('.card img')].every(i=>i.src.startsWith('data:'))", timeout=120000)
def settle(pg):
    pg.wait_for_function("__ikebana.texturesPending()===0", timeout=60000); pg.wait_for_timeout(900)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=ARGS)
    errs = []
    pg = b.new_page(viewport={"width": 1440, "height": 900}); pg.on("pageerror", lambda e: errs.append(str(e)))
    ready(pg, BASE + "?quality=high&light=morning"); pg.evaluate(NATURAL); settle(pg)
    pg.screenshot(path=OUT + "-overview.png")
    pg.evaluate(GLASS); settle(pg); pg.screenshot(path=OUT + "-glass.png"); pg.close()
    c = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
    pg = c.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)))
    ready(pg, BASE + "?light=morning"); pg.evaluate(NATURAL); settle(pg)
    pg.screenshot(path=OUT + "-mobile.png"); c.close()
    print("errors", errs); b.close()
