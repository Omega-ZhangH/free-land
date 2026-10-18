# v3.3 观音瓶 / 梅瓶 截图：每个器型 × 每种釉（桌面 1440×900，1–3 枝）+ 插点控件 + 多枝靠口沿 + 「瓶口已满」+ 手机一枝独插
# 用法：npm run build && npx vite preview --port 4191；IKB_BASE=http://localhost:4191/ python3 tests/screenshots_v33_vases.py
from playwright.sync_api import sync_playwright
import json, os
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "artifacts", "screenshots", "vases"); os.makedirs(OUT, exist_ok=True)
BASE=os.environ.get("IKB_BASE","http://localhost:4191/")
ARGS=["--no-sandbox","--use-angle=swiftshader","--enable-unsafe-swiftshader","--ignore-gpu-blocklist"]
MOB_UA="Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1"
errs=[]; log={}
def page(b, w, h, q="", mobile=False, dpr=2):
    kw=dict(viewport={"width":w,"height":h}, device_scale_factor=dpr)
    if mobile: kw.update(is_mobile=True, has_touch=True, user_agent=MOB_UA)
    pg=b.new_context(**kw).new_page()
    pg.on("console", lambda m: errs.append((w, m.type, m.text)) if m.type in ("error","warning") else None)
    pg.on("pageerror", lambda e: errs.append((w, "pageerror", str(e))))
    pg.goto(BASE+q); pg.wait_for_function("window.__ikebana", timeout=120000)
    pg.evaluate("window.__ikebana.texturesReady()")
    pg.wait_for_function("window.__ikebana.thumbsReady", timeout=180000)
    pg.wait_for_timeout(1200)
    return pg
def ev(pg, js, arg=None): return pg.evaluate(js, arg) if arg is not None else pg.evaluate(js)
def shot(pg, name, settle=1200):
    pg.wait_for_timeout(settle); ev(pg, "window.__ikebana.renderNow()"); pg.wait_for_timeout(250)
    pg.screenshot(path=f"{OUT}/{name}.png"); print("shot", name, flush=True)
def shot_full(pg, name):
    # SwiftShader 渲染很慢，toast 3.6 s 计时可能已过：画面稳定后再试插一枝（会再次被拒），立刻截图
    pg.wait_for_timeout(1500); ev(pg, "window.__ikebana.renderNow()"); pg.wait_for_timeout(300)
    r=ev(pg, "()=>{ const k=window.__ikebana; const id=k.addStem('hydrangea',{length:30,tilt:30,rot:90,x:0,z:0}); return {id, toast:document.querySelector('#toast').textContent, hidden:document.querySelector('#toast').classList.contains('hidden')}; }")
    pg.screenshot(path=f"{OUT}/{name}.png"); print("shot", name, r, flush=True); return r
def scroll_to(pg, sel):
    ev(pg, f"()=>{{ const p=document.querySelector('#panel'); const e=document.querySelector('{sel}'); if(p&&e) p.scrollTop += e.getBoundingClientRect().top - p.getBoundingClientRect().top - 8; }}")
# 每个组合的花枝：[type, length, tilt, rot, color, 插点(瓶口半径的比例, 方位°) 或 None=自动]
ARR={
 ("meiping","qinghua"):[("camellia",40,20,330,"#b3222f",None),("branch",48,42,55,None,(0.9,55)),("camellia",26,52,215,"#f6f1e6",(0.85,215))],
 ("meiping","yingqing"):[("branch",50,28,300,None,(0.8,300)),("camellia",30,46,70,"#f3b3c0",(0.85,70))],
 ("meiping","jilan"):[("camellia",42,24,320,"#f6f1e6",None)],
 ("guanyin","qinghua"):[("branch",52,24,320,None,(0.75,320)),("camellia",34,44,60,"#e0566e",(0.85,60)),("eucalyptus",36,58,200,None,(0.85,200))],
 ("guanyin","yingqing"):[("orchid",44,30,40,"#f7f4f0",(0.8,40)),("orchidleaf",50,22,300,None,(0.7,300))],
 ("guanyin","jilan"):[("calla",44,16,340,None,None)],
}
SETUP="""(a)=>{ const [v,g,list]=a, k=window.__ikebana; k.setVessel(v); k.setGlaze(g); k.setWind(false); document.querySelector('#btn-clear').click(); k.setWater(0.6);
  const o=k.vesselInfo().openR, ids=[];
  for (const [t,len,tilt,rot,col,ins] of list) {
    const opt={length:len,tilt,rot,x:0,z:0}; if(col) opt.color=col; const id=k.addStem(t,opt); ids.push(id);
    if (ins) { const a=ins[1]*Math.PI/180; k.setInsertion(id,{mech:'free',x:Math.sin(a)*o*ins[0],z:Math.cos(a)*o*ins[0]}); }
  }
  k.select(null); k.setView('front', true);
  return {ids, vessel:Object.assign(k.vesselInfo(), k.vesselExtra()), stems:k.state.stems.map(s=>({type:s.type,tilt:s.tilt,rot:s.rot,length:s.length,ins:s.ins||null})), ins:ids.map(i=>k.insertionOf(i)), mouth:k.mouthLoad(), stability:k.stability}; }"""
with sync_playwright() as p:
    b=p.chromium.launch(executable_path="/usr/bin/google-chrome", args=ARGS)
    pg=page(b,1440,900,"?quality=high")
    for (v,g),lst in ARR.items():
        r=ev(pg, SETUP, [v,g,[list(x) for x in lst]]); log[f"{v}-{g}"]=r
        shot(pg, f"d-{v}-{g}-{len(lst)}stems", 1800)
    # 插点控件：梅瓶口内任选一点（选中一枝，滚到「插点」面板）
    r=ev(pg, SETUP, ["meiping","qinghua",[list(x) for x in ARR[("meiping","qinghua")]]])
    ev(pg, "(i)=>window.__ikebana.select(i)", r["ids"][1]); scroll_to(pg, "#insert-sec")
    log["widget"]={"note":ev(pg,"document.querySelector('#ins-note').textContent"),"state":ev(pg,"document.querySelector('#ins-state').textContent"),"hints":ev(pg,"[...document.querySelectorAll('#ins-hints li')].map(l=>l.textContent)")}
    shot(pg, "d-insert-widget-meiping-mouth-disc", 1500)
    # 多枝靠口沿：观音瓶 6 枝，插点沿瓶口一圈，外倾靠在口沿上；近景看瓶口
    many=[("camellia",34,38,0,"#b3222f",(0.9,0)),("branch",46,30,60,None,(0.9,60)),("camellia",30,46,120,"#f6f1e6",(0.9,120)),("eucalyptus",38,52,180,None,(0.9,180)),("rose",30,40,240,"#c8334a",(0.9,240)),("orchidleaf",48,26,300,None,(0.9,300))]
    r=ev(pg, SETUP, ["guanyin","qinghua",[list(x) for x in many]]); log["many_rim"]=r
    shot(pg, "d-guanyin-6stems-leaning-on-rim", 1800)
    ev(pg, "()=>window.__ikebana.frameClose([0,34,0],70,[0.15,0.75,1])"); shot(pg, "d-guanyin-6stems-rim-closeup", 1500)
    pg.close()
    # ---------- 手机 ----------
    pg=page(b,390,844,"?quality=medium",True)
    ev(pg, "()=>{ const k=window.__ikebana; k.setWind(false); document.querySelector('#btn-clear').click(); k.setTemplate('ikkarin'); k.demoThree(); k.select(null); k.setView('front', true); }")
    log["m_ikkarin"]={"vessel":ev(pg,"window.__ikebana.vesselInfo().key"),"glaze":ev(pg,"window.__ikebana.vesselExtra().glaze"),"stems":ev(pg,"window.__ikebana.state.stems.map(s=>[s.type,s.tilt,s.rot,s.length])"),"score":ev(pg,"window.__ikebana.lastScore && window.__ikebana.lastScore.total"),"desc":ev(pg,"document.querySelector('#tpl-desc').textContent")}
    shot(pg, "m-meiping-ikkarin-template", 2000)
    # 瓶口已满：梅瓶里一枝枝加粗茎花材，直到放不下
    r=ev(pg, """()=>{ const k=window.__ikebana; k.setTemplate(''); document.querySelector('#btn-clear').click(); k.setVessel('meiping'); k.setGlaze('jilan');
      const types=['hydrangea','camellia','branch','hydrangea','lily','camellia','hydrangea','branch','hydrangea','camellia','hydrangea','hydrangea'];
      let n=0, rejected=null; for (let i=0;i<types.length;i++){ const id=k.addStem(types[i],{length:22+(i%4)*6,tilt:20+(i*13)%45,rot:(i*67)%360,x:0,z:0}); if(id==null){rejected=types[i];break;} n++; }
      k.select(null); return {n, rejected, mouth:k.mouthLoad(), toast:document.querySelector('#toast').textContent, visible:!document.querySelector('#toast').classList.contains('hidden')}; }""")
    log["m_full"]=r
    log["m_full_retry"]=shot_full(pg, "m-meiping-mouth-full-message")
    pg.close()
    # 桌面版「瓶口已满」
    pg=page(b,1440,900,"?quality=high")
    r=ev(pg, """()=>{ const k=window.__ikebana; k.setWind(false); document.querySelector('#btn-clear').click(); k.setVessel('guanyin'); k.setGlaze('yingqing');
      const types=['hydrangea','camellia','branch','eucalyptus','hydrangea','rose','hydrangea','camellia','hydrangea','branch','hydrangea','hydrangea','hydrangea','hydrangea','hydrangea','hydrangea','hydrangea','hydrangea'];
      let n=0, rejected=null; for (let i=0;i<types.length;i++){ const id=k.addStem(types[i],{length:24+(i%5)*6,tilt:15+(i*11)%50,rot:(i*47)%360,x:0,z:0}); if(id==null){rejected=types[i];break;} n++; }
      k.select(null); k.setView('front', true); return {n, rejected, mouth:k.mouthLoad(), toast:document.querySelector('#toast').textContent}; }""")
    log["d_full"]=r
    log["d_full_retry"]=shot_full(pg, "d-guanyin-mouth-full-message")
    pg.close(); b.close()
json.dump({"log":log,"errors":errs}, open(f"{OUT}/shots-log.json","w"), ensure_ascii=False, indent=1, default=str)
print("ERRORS", json.dumps(errs, ensure_ascii=False)[:3000])
