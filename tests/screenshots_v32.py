# v3.2 截图（devicePixelRatio 2）：桌面 1440x900 + 手机 390x844 → artifacts/screenshots/v3.2/（不提交）
# 用法：IKB_BASE=http://localhost:4179/ python3 tests/screenshots_v32.py
from playwright.sync_api import sync_playwright
import json, os
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "artifacts", "screenshots", "v3.2"); os.makedirs(OUT, exist_ok=True)
BASE=os.environ.get("IKB_BASE","http://localhost:4179/")
ARGS=["--no-sandbox","--use-angle=swiftshader","--enable-unsafe-swiftshader","--ignore-gpu-blocklist"]
MOB_UA="Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1"
errs=[]; log={}
def page(b, w, h, q="", mobile=False):
    kw=dict(viewport={"width":w,"height":h}, device_scale_factor=2)
    if mobile: kw.update(is_mobile=True, has_touch=True, user_agent=MOB_UA)
    ctx=b.new_context(**kw); pg=ctx.new_page()
    pg.on("console", lambda m: errs.append((w, m.type, m.text)) if m.type in ("error","warning") else None)
    pg.on("pageerror", lambda e: errs.append((w, "pageerror", str(e))))
    pg.goto(BASE+q); pg.wait_for_function("window.__ikebana", timeout=120000)
    pg.evaluate("window.__ikebana.texturesReady()")
    pg.wait_for_function("window.__ikebana.thumbsReady", timeout=180000)   # 卡片缩略图全部生成完
    pg.wait_for_timeout(1500)
    return pg
def ev(pg, js, arg=None): return pg.evaluate(js, arg) if arg is not None else pg.evaluate(js)
def shot(pg, name, settle=1200):
    pg.wait_for_timeout(settle); ev(pg, "window.__ikebana.renderNow()"); pg.wait_for_timeout(300)
    pg.screenshot(path=f"{OUT}/{name}.png"); print("shot", name, flush=True)
def scroll_to(pg, sel):
    ev(pg, f"()=>{{ const p=document.querySelector('#panel'); const e=document.querySelector('{sel}'); if(p&&e) p.scrollTop += e.getBoundingClientRect().top - p.getBoundingClientRect().top - 8; }}")
WAIT_SCAN="(ids)=>ids.every(i=>{ const s=window.__ikebana.scanInfo(i); return !s || !s.pending; })"
BOUQUET="""(vk) => { const k = window.__ikebana; k.setVessel(vk); k.setWater(0.9); k.setWind(false);
  const ids = {};
  ids.twlily = k.addStem('twlily', { length: 9, tilt: 6, rot: 20, x: 0, z: -0.3 });
  ids.cindicum = k.addStem('cindicum', { length: 6, tilt: 30, rot: 160, x: 0.6, z: 0.5 });
  ids.rose = k.addStem('rose', { length: 22, tilt: 26, rot: 300, x: -0.6, z: 0.2, color: '#c8334a' });
  ids.euc = k.addStem('eucalyptus', { length: 26, tilt: 38, rot: 70, x: 0.4, z: -0.5 });
  ids.daisy = k.addStem('daisy', { length: 16, tilt: 48, rot: 230, x: -0.3, z: 0.7 });
  k.select(null); return ids; }"""
def bouquet(pg, vk="glass"):
    ids=ev(pg, BOUQUET, vk)
    pg.wait_for_function(f"({WAIT_SCAN})({json.dumps([ids['twlily'], ids['cindicum']])})", timeout=120000)
    pg.wait_for_timeout(500); return ids
with sync_playwright() as p:
    b=p.chromium.launch(executable_path="/usr/bin/google-chrome", args=ARGS)
    # ---------- 桌面 ----------
    pg=page(b,1440,900,"?quality=high")
    log["first"]={"scene":ev(pg,"window.__ikebana.scene"), "stage":ev(pg,"window.__ikebana.stageInfo()"), "stems":ev(pg,"window.__ikebana.state.stems.length")}
    shot(pg,"d01-first-screen-stage-default", 2500)
    ids=bouquet(pg); log["ids"]=ids
    ev(pg,"window.__ikebana.setView('front', true)")
    for i,pl in enumerate(["wood","bamboo","slate","moss"]):
        ev(pg,f"window.__ikebana.setPlinth('{pl}')"); shot(pg,f"d0{2+i}-plinth-{pl}", 1800)
    log["stage_after"]=ev(pg,"window.__ikebana.stageInfo()")
    ev(pg,"window.__ikebana.setPlinth('wood')")
    shot(pg,"d06-bouquet-scan-lily-mum-plus-existing", 1800)
    # 瓶内段特写：隔着玻璃的入水茎（浅灰绿，不发黑），瓶口以下不穿壁
    ev(pg,"()=>window.__ikebana.frameClose([0,17,0],95,[0.45,0.22,1])"); shot(pg,"d06b-glass-closeup-submerged-stems", 1500)
    ev(pg,"window.__ikebana.setView('front', true)")
    log["scan"]={n:ev(pg,"(i)=>window.__ikebana.scanInfo(i)", ids[n]) for n in ("twlily","cindicum")}
    log["poke"]={n:ev(pg,"(i)=>window.__ikebana.vesselPoke(i)", i) for n,i in ids.items()}
    # 花头面板：给扫描台湾百合重新着色（真实点击面板）
    ev(pg,"window.__ikebana.setView('front', true)")
    ev(pg,"(i)=>window.__ikebana.select(i)", ids["twlily"]); scroll_to(pg, "#head-sec")
    pg.locator("#head-sec .head-swatch").nth(1).click()
    ev(pg,"""()=>{ const s=document.querySelector('#head-sec input[type=range]'); s.value=120; s.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true})); s.dispatchEvent(new Event('input',{bubbles:true})); s.dispatchEvent(new Event('change',{bubbles:true})); s.dispatchEvent(new PointerEvent('pointerup',{bubbles:true})); }""")
    log["recolour"]=ev(pg,"(i)=>{ const s=window.__ikebana.scanInfo(i); return {tint:s.tint, strength:s.tintStrength, headScale:s.headScale}; }", ids["twlily"])
    h=ev(pg,"(i)=>window.__ikebana.headOf(i)", ids["twlily"]); ev(pg,"(a)=>window.__ikebana.frameClose([a[0],a[1]-4,a[2]],130,[0.3,0.2,1])", h)
    shot(pg,"d07-head-panel-recolour-scan-lily", 1500)
    # 插点面板（选中扫描小菊，手动插点）
    ev(pg,"window.__ikebana.setView('front', true)")
    ev(pg,"(i)=>window.__ikebana.select(i)", ids["cindicum"])
    ev(pg,"(i)=>window.__ikebana.setInsertion(i,{mech:'free',x:1.2,z:0.8})", ids["cindicum"])
    scroll_to(pg, "#insert-sec")
    log["ins"]=ev(pg,"(i)=>window.__ikebana.insertionOf(i)", ids["cindicum"])
    shot(pg,"d08-insertion-panel-scan-mum", 1500)
    # 花材卡片（扫描 / 程序建模标签）
    ev(pg,"()=>window.__ikebana.select(null)"); scroll_to(pg, '.card[data-type="twlily"]')
    shot(pg,"d09-flower-cards-tags", 800)
    ev(pg,"window.__ikebana.openInfo('twlily')"); shot(pg,"d10-info-card-twlily-pending", 800)
    pg.close()
    # ---------- 手机 ----------
    pg=page(b,390,844,"",True)
    log["m_first"]={"scene":ev(pg,"window.__ikebana.scene"), "stage":ev(pg,"window.__ikebana.stageInfo()"), "quality":ev(pg,"window.__ikebana.quality")}
    shot(pg,"m01-mobile-first-screen", 2500)
    pg.close()
    pg=page(b,390,844,"?quality=low",True)
    bouquet(pg); ev(pg,"window.__ikebana.setView('front', true)")
    log["m_low"]={"stage":ev(pg,"window.__ikebana.stageInfo()"), "quality":ev(pg,"window.__ikebana.quality")}
    shot(pg,"m02-mobile-low-tier-bouquet", 2000)
    pg.close(); b.close()
json.dump({"log":log,"errors":errs}, open(f"{OUT}/shots-log.json","w"), ensure_ascii=False, indent=1, default=str)
print("ERRORS", json.dumps(errs, ensure_ascii=False)[:3000])
