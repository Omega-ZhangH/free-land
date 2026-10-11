# v3.1：新花材 + 花头缩放 + 插点 反复增删，几何 / 贴图数量应稳定
from playwright.sync_api import sync_playwright
import json
ARGS=["--no-sandbox","--use-angle=swiftshader","--enable-unsafe-swiftshader","--ignore-gpu-blocklist"]
errs=[]
with sync_playwright() as p:
    b=p.chromium.launch(executable_path="/usr/bin/google-chrome", args=ARGS)
    pg=b.new_page(viewport={"width":1280,"height":800})
    pg.on("console", lambda m: errs.append((m.type, m.text)) if m.type in ("error",) else None)
    pg.on("pageerror", lambda e: errs.append(("pageerror", str(e))))
    pg.goto("http://localhost:4179/?quality=medium&seed=7"); pg.wait_for_function("window.__ikebana", timeout=90000); pg.wait_for_timeout(1000)
    CYCLE="""(vk)=>{ const k=window.__ikebana; k.setVessel(vk);
      const ids=['lily','mrose','carnation','daisy','sprayrose','bird','calla'].map((t,i)=>k.addStem(t,{length:30,tilt:20+i*5,rot:i*50,x:0,z:0}));
      k.setHeadStyle(ids[1],{headScale:1.6,color:'bicolour'}); k.setHeadStyle(ids[0],{headScale:0.6,color:'#f4b6c8'}); k.setHeadStyle(ids[6],{headScale:1.4});
      const m = vk==='suiban'?'kenzan':vk==='basket'?'ring':'free';
      k.setInsertion(ids[2],{mech:m,x:0.5,z:0.5,depth:2}); k.setInsertion(ids[3],{mech:vk==='bamboo'?'window':m,x:0,z:3,depth:5});
      k.renderNow(); for (const i of ids) { k.select(i); } k.select(null);
      k.state.stems.length=0; k.update(ids[0]===undefined?0:-1, {}); }"""
    # update(-1) would fail; use clear button instead
    CYCLE=CYCLE.replace("k.update(ids[0]===undefined?0:-1, {});","document.querySelector('#btn-clear').click(); k.renderNow();")
    mems=[]
    for r in range(5):
        for vk in ("bamboo","suiban","basket"):
            pg.evaluate(CYCLE, vk)
        pg.wait_for_timeout(300)
        mems.append(pg.evaluate("window.__ikebana.renderNow()"))
    print(json.dumps(mems)); print("errs", errs)
    b.close()
