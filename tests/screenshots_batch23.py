# 花材库第二、三批截图：桌面 1440x900 + 手机 390x844 → artifacts/screenshots/batch23/（不提交）
# 用法：IKB_BASE=http://localhost:4190/ python3 tests/screenshots_batch23.py
from playwright.sync_api import sync_playwright
import json, os
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "artifacts", "screenshots", "batch23"); os.makedirs(OUT, exist_ok=True)
BASE=os.environ.get("IKB_BASE","http://localhost:4190/")
ARGS=["--no-sandbox","--use-angle=swiftshader","--enable-unsafe-swiftshader","--ignore-gpu-blocklist"]
MOB_UA="Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1"
NEW=['plum','pine','snowwillow','wheat','lotuspod_scan','pompon','statice_scan','foxtail']
errs=[]; log={}
def page(b, w, h, q="", mobile=False, dpr=1):
    kw=dict(viewport={"width":w,"height":h}, device_scale_factor=dpr)
    if mobile: kw.update(is_mobile=True, has_touch=True, user_agent=MOB_UA)
    ctx=b.new_context(**kw); pg=ctx.new_page()
    pg.on("console", lambda m: errs.append((w, m.type, m.text)) if m.type=="error" else None)
    pg.on("pageerror", lambda e: errs.append((w, "pageerror", str(e))))
    pg.goto(BASE+q); pg.wait_for_function("window.__ikebana", timeout=120000)
    pg.evaluate("window.__ikebana.texturesReady()")
    pg.wait_for_function("window.__ikebana.thumbsReady", timeout=240000)
    for t in NEW: pg.evaluate("(t)=>window.__ikebana.ensureScan(t)", t)
    pg.wait_for_timeout(1000); return pg
def ev(pg, js, arg=None): return pg.evaluate(js, arg) if arg is not None else pg.evaluate(js)
def shot(pg, name, settle=1200, clip=None):
    pg.wait_for_timeout(settle); ev(pg, "window.__ikebana.renderNow()"); pg.wait_for_timeout(300)
    pg.screenshot(path=f"{OUT}/{name}.png", clip=clip); print("shot", name, flush=True)
def scroll_to(pg, sel):
    ev(pg, f"()=>{{ const p=document.querySelector('#panel'); const e=document.querySelector('{sel}'); if(p&&e) p.scrollTop += e.getBoundingClientRect().top - p.getBoundingClientRect().top - 8; e&&e.scrollIntoView({{block:'center'}}); }}")
ARR="""() => { const k = window.__ikebana; k.setVessel('suiban'); k.setWind(false);
  const ids = {};
  ids.plum = k.addStem('plum', { length: 18, tilt: 22, rot: 200, x: -0.6, z: -0.4 });
  ids.pine = k.addStem('pine', { length: 12, tilt: 30, rot: 30, x: 0.5, z: 0.3 });
  ids.snowwillow = k.addStem('snowwillow', { length: 30, tilt: 35, rot: 120, x: 0.2, z: -0.6 });
  ids.pompon = k.addStem('pompon', { length: 24, tilt: 12, rot: 330, x: -0.2, z: 0.4 });
  ids.statice = k.addStem('statice_scan', { length: 16, tilt: 40, rot: 260, x: -0.7, z: 0.6 });
  ids.wheat = k.addStem('wheat', { length: 36, tilt: 8, rot: 90, x: 0.0, z: -0.2 });
  ids.lotus = k.addStem('lotuspod_scan', { length: 22, tilt: 25, rot: 60, x: 0.7, z: -0.1 });
  k.select(null); return ids; }"""
WAIT="(ids)=>ids.every(i=>{ const s=window.__ikebana.scanInfo(i); return !s || !s.pending; })"
with sync_playwright() as p:
    b=p.chromium.launch(executable_path="/usr/bin/google-chrome", args=ARGS)
    pg=page(b,1440,900,"?quality=high")
    ids=ev(pg, ARR); pg.wait_for_function(f"({WAIT})({json.dumps(list(ids.values()))})", timeout=120000)
    log["stems"]={k:ev(pg,"(i)=>window.__ikebana.scanInfo(i)", i) for k,i in ids.items()}
    ev(pg,"window.__ikebana.setView('front', true)"); shot(pg,"d01-arrangement-suiban", 2000)
    ev(pg,"()=>window.__ikebana.frameClose([0,18,0],105,[0.2,0.25,1])"); shot(pg,"d01b-arrangement-close", 1500)
    ev(pg,"window.__ikebana.setView('front', true)")
    pg.click('#cat-tabs button[data-cat=line]'); scroll_to(pg,'.card[data-type="plum"]'); shot(pg,"d02-library-line-new", 800)
    pg.click('#cat-tabs button[data-cat=dried]'); scroll_to(pg,'.card[data-type="wheat"]'); shot(pg,"d02b-library-dried-new", 800)
    ev(pg,"window.__ikebana.openShop()"); shot(pg,"d03-shopping-list", 1000)
    log["shop"]=ev(pg,"()=>window.__ikebana.shoppingList()")
    pg.keyboard.press("Escape"); pg.wait_for_timeout(300)
    ev(pg,"window.__ikebana.openInfo('plum')"); shot(pg,"d04-info-plum", 800)
    pg.close()
    # 特写：每种单独一枝
    pg=page(b,1440,900,"?quality=high")
    R=ev(pg,"()=>{const r=document.querySelector('canvas').getBoundingClientRect(); return [r.x,r.y,r.width,r.height]}")
    cw=min(R[2],R[3]*0.8); clip={"x":R[0]+(R[2]-cw)/2,"y":R[1]+40,"width":cw,"height":R[3]-90}
    ev(pg,"()=>{const k=window.__ikebana; k.setVessel('suiban'); k.setWind(false);}")
    for t in NEW:
        i=ev(pg,"(t)=>window.__ikebana.addStem(t,{length: Math.round(window.__ikebana.PLANTS[t].defLen*0.85), tilt:0, rot:0, x:0, z:0})", t)
        pg.wait_for_function(f"({WAIT})([{json.dumps(i)}])", timeout=120000)
        ev(pg,"(i)=>window.__ikebana.select(null)", i)
        h=ev(pg,"(i)=>window.__ikebana.headOf(i)", i); L=ev(pg,"(t)=>window.__ikebana.PLANTS[t].defLen", t)
        ev(pg,"(a)=>window.__ikebana.frameClose([a[0],a[1]-a[3]*0.45,a[2]],a[3]*1.9+10,[0.15,0.1,1])", [h[0],h[1],h[2],L])
        shot(pg,f"c-{t}", 1500, clip=clip)
        ev(pg,"window.__ikebana.undo()")
    pg.close()
    # 手机
    pg=page(b,390,844,"",True,2)
    ids=ev(pg, ARR); pg.wait_for_function(f"({WAIT})({json.dumps(list(ids.values()))})", timeout=120000)
    ev(pg,"window.__ikebana.setView('front', true)"); shot(pg,"m01-arrangement", 2000)
    # 手机插入第一枝后抽屉收起，分类标签不可点；先拉开
    pg.click('#sheet-handle'); pg.click('#cat-tabs button[data-cat=line]'); scroll_to(pg,'.card[data-type="plum"]'); shot(pg,"m02-library-line-new", 800)
    b.close()
json.dump({"errs":errs,"log":log}, open(f"{OUT}/log.json","w"), ensure_ascii=False, indent=1, default=str)
print("errs", errs[:8])
