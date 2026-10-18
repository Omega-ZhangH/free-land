# v3.1 截图：桌面 1280x800 + 手机 390x844 → artifacts/screenshots/v3.1/（不提交）
from playwright.sync_api import sync_playwright
import json, os, sys
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "artifacts", "screenshots", "v3.1"); os.makedirs(OUT, exist_ok=True)
ARGS=["--no-sandbox","--use-angle=swiftshader","--enable-unsafe-swiftshader","--ignore-gpu-blocklist"]
BASE="http://localhost:4179/?quality=high&seed=31"
errs=[]; log={}
def page(b, w, h, mobile=False):
    ctx=b.new_context(viewport={"width":w,"height":h}, device_scale_factor=1 if not mobile else 2, is_mobile=mobile, has_touch=mobile)
    pg=ctx.new_page()
    pg.on("console", lambda m: errs.append((w, m.type, m.text)) if m.type in ("error","warning") else None)
    pg.on("pageerror", lambda e: errs.append((w, "pageerror", str(e))))
    pg.goto(BASE); pg.wait_for_function("window.__ikebana", timeout=90000)
    pg.evaluate("window.__ikebana.texturesReady()"); pg.wait_for_timeout(800)
    return pg
def ev(pg, js, arg=None): return pg.evaluate(js, arg) if arg is not None else pg.evaluate(js)
def shot(pg, name, settle=700):
    pg.wait_for_timeout(settle); ev(pg, "window.__ikebana.renderNow()"); pg.screenshot(path=f"{OUT}/{name}.png"); print("shot", name, flush=True)
ARR = """(vk) => { const k = window.__ikebana; k.setVessel(vk); k.setWind(false);
  const add = (t, o) => k.addStem(t, o);
  const ids = {};
  ids.bird = add('bird', { length: 46, tilt: 16, rot: 300, x: -0.6, z: -0.6 });
  ids.lily = add('lily', { length: 40, tilt: 22, rot: 40, x: 0.6, z: -0.3 });
  ids.calla = add('calla', { length: 38, tilt: 30, rot: 330, x: -0.8, z: 0.4, color: '#f6f3ee' });
  ids.mrose = add('mrose', { length: 34, tilt: 38, rot: 80, x: 0.7, z: 0.5 });
  ids.carnation = add('carnation', { length: 36, tilt: 44, rot: 250, x: -0.4, z: 0.8 });
  ids.sprayrose = add('sprayrose', { length: 32, tilt: 52, rot: 140, x: 0.3, z: 0.9 });
  ids.daisy = add('daisy', { length: 28, tilt: 58, rot: 200, x: 0, z: 0.3 });
  ids.euc = add('eucalyptus', { length: 40, tilt: 60, rot: 20, x: 0.5, z: 0.0 });
  k.select(null); return ids; }"""
with sync_playwright() as p:
    b=p.chromium.launch(executable_path="/usr/bin/google-chrome", args=ARGS)
    # ---------- 桌面 ----------
    pg=page(b,1280,800)
    ids=ev(pg, ARR, "bamboo"); log["ids"]=ids
    ev(pg,"window.__ikebana.setView('front', true)"); shot(pg,"d01-overview-new-flowers", 1500)
    log["poses"]=ev(pg, "(ids)=>Object.fromEntries(Object.entries(ids).map(([n,i])=>[n,{tip:window.__ikebana.tipHeight(i), head:window.__ikebana.headOf(i), pose:window.__ikebana.poseOf(i)}]))", ids)
    h=ev(pg,"(i)=>window.__ikebana.headOf(i)", ids["lily"]); ev(pg,"(a)=>window.__ikebana.frameClose(a,48,[0.2,0.25,1])", h); shot(pg,"d02-lily-closeup")
    h=ev(pg,"(i)=>window.__ikebana.headOf(i)", ids["calla"]); ev(pg,"(a)=>window.__ikebana.frameClose(a,34,[-0.25,0.2,1])", h); shot(pg,"d03-calla-closeup")
    ev(pg,"()=>{ const p=document.querySelector('#panel'); const c=[...document.querySelectorAll('#cards .card')].find(x=>x.textContent.includes('百合')); p.scrollTop += c.getBoundingClientRect().top - p.getBoundingClientRect().top - 60; }")
    shot(pg,"d01b-flower-cards-new", 1500)
    ev(pg,"()=>{ document.querySelector('#panel').scrollTop = 0; }")
    # 花头面板：多色玫瑰 → 180% + 双色
    ev(pg,"window.__ikebana.setView('front', true)")
    ev(pg,"(i)=>window.__ikebana.select(i)", ids["mrose"])
    ev(pg,"()=>{ const p=document.querySelector('#panel'); p.scrollTop += document.querySelector('#head-sec').getBoundingClientRect().top - p.getBoundingClientRect().top - 8; }")
    shot(pg,"d04a-head-panel-before")
    # 真实操作面板：拖滑块到 180%、点「双色」
    sl=pg.locator("#head-sec input[type=range]").first
    ev(pg,"""()=>{ const s=document.querySelector('#head-sec input[type=range]'); s.value=180; s.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true})); s.dispatchEvent(new Event('input',{bubbles:true})); s.dispatchEvent(new Event('change',{bubbles:true})); s.dispatchEvent(new PointerEvent('pointerup',{bubbles:true})); }""")
    pg.locator("#head-sec .head-swatch", has_text="双色").first.click()
    log["mrose_after"]=ev(pg,"(i)=>window.__ikebana.state.stems.find(s=>s.id===i)", ids["mrose"])
    log["undoDepth_after_head"]=ev(pg,"window.__ikebana.undoDepth()")
    h=ev(pg,"(i)=>window.__ikebana.headOf(i)", ids["mrose"]); ev(pg,"(a)=>window.__ikebana.frameClose(a,70,[0.3,0.3,1])", h)
    shot(pg,"d04b-head-panel-resized-recoloured")
    # 插点：竹筒开窗
    ev(pg,"window.__ikebana.setView('front', true)")
    ev(pg,"(i)=>window.__ikebana.select(i)", ids["carnation"])
    ev(pg,"window.__ikebana.setMechanic('window')")
    ev(pg,"(i)=>window.__ikebana.setInsertion(i,{mech:'window',x:0.4,z:3.4})", ids["carnation"])
    ev(pg,"()=>{ const p=document.querySelector('#panel'); p.scrollTop += document.querySelector('#insert-sec').getBoundingClientRect().top - p.getBoundingClientRect().top - 8; }")
    log["ins_window"]=ev(pg,"(i)=>window.__ikebana.insertionOf(i)", ids["carnation"])
    shot(pg,"d05-insert-bamboo-window", 1000)
    ev(pg,"(a)=>window.__ikebana.frameClose(a,40,[0.35,0.15,1])", [0,12,0]); shot(pg,"d05b-bamboo-window-closeup")
    ev(pg,"window.__ikebana.setView('front', true)")
    # 剑山
    ev(pg,"()=>{ const k=window.__ikebana; k.state.stems.length=0; k.select(null); }")
    ev(pg,"window.__ikebana.setVessel('suiban')")
    k2=ev(pg,"""()=>{ const k=window.__ikebana; const a=k.addStem('lily',{length:46,tilt:12,rot:330,x:-1,z:-0.5}); const b=k.addStem('calla',{length:38,tilt:35,rot:60,x:1,z:0.5}); const c=k.addStem('carnation',{length:28,tilt:55,rot:160,x:0,z:1.2});
      k.setInsertion(a,{mech:'kenzan',x:-1.2,z:-0.6,depth:1.2}); k.setInsertion(b,{mech:'kenzan',x:1.5,z:0.4,depth:3}); k.setInsertion(c,{mech:'kenzan',x:0.2,z:1.6}); k.select(b); return {a,b,c}; }""")
    log["ins_kenzan"]={n:ev(pg,"(i)=>window.__ikebana.insertionOf(i)", i) for n,i in k2.items()}
    ev(pg,"()=>{ const p=document.querySelector('#panel'); p.scrollTop += document.querySelector('#insert-sec').getBoundingClientRect().top - p.getBoundingClientRect().top - 8; }")
    shot(pg,"d06-insert-kenzan", 1000)
    # 信息卡（养护文案）
    ev(pg,"window.__ikebana.openInfo('eucalyptus')"); shot(pg,"d07-info-card-care-eucalyptus")
    pg.keyboard.press("Escape"); ev(pg,"()=>document.querySelector('#info-modal').classList.add('hidden')")
    ev(pg,"window.__ikebana.openInfo('lily')"); shot(pg,"d07b-info-card-lily")
    ev(pg,"()=>document.querySelector('#info-modal').classList.add('hidden')")
    # 采购清单：总览作品
    ev(pg,"()=>{ const k=window.__ikebana; k.state.stems.length=0; k.select(null); }")
    ev(pg, ARR, "bamboo")
    ev(pg,"window.__ikebana.openShop()"); shot(pg,"d08-shopping-list-no-prices")
    log["shopText"]=ev(pg,"window.__ikebana.shopText()")
    pg.close()
    # ---------- 手机 ----------
    pg=page(b,390,844,True)
    ids=ev(pg, ARR, "bamboo")
    ev(pg,"window.__ikebana.setView('front', true)"); shot(pg,"m01-overview-new-flowers", 1500)
    ev(pg,"(i)=>window.__ikebana.select(i)", ids["mrose"])
    pg.locator("#panel-nav button[data-tab=head]").click(); shot(pg,"m02-tab-head")
    pg.locator("#head-sec .head-swatch", has_text="双色").first.click()
    pg.locator("#head-sec [data-part=plus]").click(); pg.locator("#head-sec [data-part=plus]").click()
    shot(pg,"m03-tab-head-after")
    ev(pg,"(i)=>window.__ikebana.select(i)", ids["carnation"])
    pg.locator("#panel-nav button[data-tab=insert]").click()
    pg.locator("#ins-mech button[data-mech=window]").click(); shot(pg,"m04-tab-insert-window", 1000)
    ev(pg,"()=>{ const k=window.__ikebana; k.state.stems.length=0; k.select(null); }")
    ev(pg,"window.__ikebana.setVessel('suiban')")
    ev(pg,"""()=>{ const k=window.__ikebana; const a=k.addStem('lily',{length:46,tilt:12,rot:330,x:-1,z:-0.5}); k.setInsertion(a,{mech:'kenzan',x:-1.2,z:-0.6,depth:1.2}); k.select(a); }""")
    pg.locator("#panel-nav button[data-tab=insert]").click(); shot(pg,"m05-tab-insert-kenzan", 1000)
    pg.locator("#panel-nav button[data-tab=adjust]").click(); shot(pg,"m06-tab-adjust")
    log["navOverflow"]=ev(pg,"()=>{const n=document.querySelector('#panel-nav'); return {sw:n.scrollWidth, cw:n.clientWidth, btns:[...n.children].map(b=>[b.textContent, Math.round(b.getBoundingClientRect().left), Math.round(b.getBoundingClientRect().width)])}}")
    ev(pg,"window.__ikebana.openInfo('eucalyptus')"); shot(pg,"m07-info-card-care")
    ev(pg,"()=>document.querySelector('#info-modal').classList.add('hidden')")
    ev(pg,"window.__ikebana.openShop()"); shot(pg,"m08-shopping-list")
    pg.close(); b.close()
json.dump({"log":log,"errors":errs}, open(f"{OUT}/shots-log.json","w"), ensure_ascii=False, indent=1, default=str)
print("ERRORS", json.dumps(errs, ensure_ascii=False)[:3000])
