from playwright.sync_api import sync_playwright
from flower_cards import click_flower_card
import json, time, struct, os
from pathlib import Path
import os as _os, tempfile as _tf
ROOT=Path(__file__).resolve().parents[1]
OUT=_os.environ.get("IKB_OUT", _os.path.join(_tf.gettempdir(),"ikb"))+"/"; _os.makedirs(OUT, exist_ok=True)
BASE=_os.environ.get("IKB_BASE","http://localhost:4179/")
ARGS=["--no-sandbox","--use-angle=swiftshader","--enable-unsafe-swiftshader","--ignore-gpu-blocklist"]
res={}
def png_size(path):
    with open(path,'rb') as f: h=f.read(24)
    return struct.unpack('>II', h[16:24])
def ok(name, cond, info=""):
    res[name]=("PASS" if cond else "FAIL")+(" "+str(info) if info else "")
    print(name, res[name], flush=True)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path="/usr/bin/google-chrome", args=ARGS)
    ctx=b.new_context(viewport={"width":1440,"height":900}, accept_downloads=True)
    pg=ctx.new_page()
    errs=[]
    pg.on("console", lambda m: errs.append(f"{m.type}: {m.text}") if m.type in ("error","warning") else None)
    pg.on("pageerror", lambda e: errs.append("PAGEERR "+str(e)))
    pg.goto(BASE+"?quality=medium"); pg.wait_for_function("window.__ikebana", timeout=90000); pg.wait_for_timeout(1500)
    pg.evaluate("localStorage.clear()")
    E=lambda s: pg.evaluate(s)
    # 1 add stems via UI cards
    pg.click('#cat-tabs button[data-cat="main"]'); click_flower_card(pg, "rose")
    pg.click('#cat-tabs button[data-cat="line"]'); pg.click('.card[data-type="reed"]')
    pg.click('#cat-tabs button[data-cat="foliage"]'); pg.click('.card[data-type="eucalyptus"]')
    n=E("__ikebana.state.stems.length"); ok("add_stems_ui", n==3, n)
    # colour swatch
    sid=E("__ikebana.selectedId")
    pg.click('#swatches button:nth-child(2)'); c=E(f"__ikebana.state.stems.find(s=>s.id==={sid}).color"); ok("color_swatch", c=="#a7b8a2", c)
    # 2 gizmo tip drag
    E("__ikebana.select(1)"); E("__ikebana.update(1,{tilt:10,rot:0,x:0,z:0})"); pg.wait_for_timeout(300)
    t=E("__ikebana.screenOf(1,'tip')")
    pg.mouse.move(t['x'],t['y']); pg.mouse.down(); 
    for i in range(1,11): pg.mouse.move(t['x']-i*14,t['y']+i*5)
    pg.mouse.up(); s1=E("__ikebana.state.stems.find(s=>s.id===1)")
    ok("gizmo_tip_drag", s1['tilt']>20 and 200<s1['rot']<340, {k:s1[k] for k in ('tilt','rot')})
    r=E("__ikebana.screenOf(1,'ring')"); before=s1['rot']
    pg.mouse.move(r['x'],r['y']); pg.mouse.down()
    for i in range(1,11): pg.mouse.move(r['x']+i*12,r['y']+i*3)
    pg.mouse.up(); s1=E("__ikebana.state.stems.find(s=>s.id===1)")
    ok("gizmo_ring_drag", s1['rot']!=before, f"{before}->{s1['rot']}")
    ok("undo_after_gizmo", E("__ikebana.undoDepth()")>=5)
    # 3 drag stem position
    E("__ikebana.update(2,{x:0,z:0,tilt:5})"); pg.wait_for_timeout(200)
    # v3.0-C′：第三枝的落点可能在屏幕上挡住第 2 枝 —— 沿第 2 枝找一个确实会点中它的位置再拖（不再偶发选中别的枝）
    m=None
    # 手势版：拖茎的根部区（下 30%）= 移动插入点；中段竖拖改为调高度
    for k in (0.15,0.1,0.2,0.25,0.05):
        q=E(f"__ikebana.screenOf(2,{k})")
        if E(f"__ikebana.pickAt({q['x']},{q['y']})")==2: m=q; break
    if m is None: m=E("__ikebana.screenOf(2)")
    pg.mouse.move(m['x'],m['y']); pg.mouse.down(); pg.mouse.move(m['x']+60,m['y'],steps=6); pg.mouse.up()
    s2=E("__ikebana.state.stems.find(s=>s.id===2)"); ok("drag_move_clamped", abs(s2['x'])>0.3 and (s2['x']**2+s2['z']**2)**0.5<=E("__ikebana.vesselInfo().openR")+0.01, (s2['x'],s2['z']))
    # 4 wall constraint
    walls={}
    for v in ['bamboo','tallbamboo','ceramic','glass','basket']:
        E(f"__ikebana.setVessel('{v}')")
        worst=99
        for (x,z,tilt,rot) in [(3,0,85,90),(3,0,85,270),(0,2,70,0),(-2,-2,60,45),(0,0,85,180)]:
            E(f"__ikebana.update(1,{{x:{x},z:{z},tilt:{tilt},rot:{rot}}})")
            w=E("__ikebana.wallClearance(1)"); worst=min(worst,w['min'])
        walls[v]=round(worst,3)
    ok("wall_constraint_no_penetration", all(w>=-0.01 for w in walls.values()), walls)
    E("__ikebana.setVessel('ceramic')"); E("__ikebana.update(1,{x:2,z:0,tilt:80,rot:90})")
    ok("ceramic_tilt_info", True, {**E("__ikebana.stemInfo(1)"), **E("__ikebana.wallClearance(1)"), 'state':E("(({x,z,tilt})=>({x,z,tilt}))(__ikebana.state.stems[0])")})
    # 5 kenzan
    E("__ikebana.setVessel('suiban')")
    E("__ikebana.update(1,{x:1.13,z:0.77,tilt:70,rot:30})"); s=E("__ikebana.state.stems.find(s=>s.id===1)")
    zi=s['z']/(0.5*0.866); xi=(s['x']-(0.25 if round(zi)%2 else 0))/0.5
    ok("kenzan_snap", abs(zi-round(zi))<1e-3 and abs(xi-round(xi))<1e-3 and s['tilt']==70, (s['x'],s['z'],s['tilt']))
    E("__ikebana.update(1,{x:9,z:0})"); s=E("__ikebana.state.stems.find(s=>s.id===1)")
    ok("kenzan_inside_area", (s['x']**2+s['z']**2)**0.5<=3.61, (s['x'],s['z']))
    E("__ikebana.select(1)"); pg.wait_for_timeout(300); pg.screenshot(path=OUT+"t-kenzan.png")
    # 6 overlap warning
    E("__ikebana.setVessel('bamboo')")
    E("__ikebana.update(1,{x:0,z:0,tilt:20,rot:40,length:30})"); E("__ikebana.update(3,{x:0.2,z:0,tilt:21,rot:42,length:30})")
    ov=E("__ikebana.overlaps.length"); ok("overlap_warning", ov>0 and E("!document.querySelector('#hud-warn').classList.contains('hidden')"), ov)
    # 7 template + scoring
    pg.click('#btn-clear')
    pg.select_option('#tpl-select','triangle'); E("__ikebana.demoThree()"); sc=E("__ikebana.lastScore.total")
    ok("template_demo_score_high", sc>=90, sc)
    ids=E("__ikebana.state.stems.map(s=>s.id)")
    E(f"__ikebana.update({ids[0]},{{tilt:35, length:30}})"); sc2=E("__ikebana.lastScore")
    ok("score_drops_on_deviation", sc2['total']<sc, {"total":sc2['total'],"main":{k:sc2['result'][0].get(k) for k in ('ang','lenDev','score')}})
    ok("score_box_visible", E("!document.querySelector('#score-box').classList.contains('hidden') && document.querySelector('#score-box').textContent.includes('角度偏差')"))
    scores={}
    for tk in ['rishin','keisha','triangle','lshape','crescent']:
        pg.click('#btn-clear'); pg.select_option('#tpl-select',tk); E("__ikebana.demoThree()"); scores[tk]=E("__ikebana.lastScore.total")
    ok("all_templates_demo", all(v>=85 for v in scores.values()), scores)
    pg.wait_for_timeout(300); pg.screenshot(path=OUT+"t-template.png")
    # 8 challenge
    pg.click('#btn-challenge'); ch=E("__ikebana.practice.challenge")
    ok("challenge", ch and len(ch['types'])>=5 and E("__ikebana.state.stems.length")==0 and E("__ikebana.practice.tpl")==ch['tpl'], ch)
    pg.click('#challenge-box button[data-t]'); ok("challenge_add", E("__ikebana.state.stems.length")==1)
    E("__ikebana.demoThree()"); ok("challenge_demo_uses_dealt", all(s['type'] in ch['types'] for s in E("__ikebana.state.stems")))
    pg.screenshot(path=OUT+"t-challenge.png")
    pg.click('#challenge-box button[data-end]')
    # 9 lighting + wind
    for L in ['afternoon','night','morning']:
        pg.click(f'#light-seg button[data-light="{L}"]'); pg.wait_for_timeout(400); pg.screenshot(path=OUT+f"t-light-{L}.png")
    ok("lighting", E("__ikebana.settings.light")=="morning")
    pg.check('#t-wind'); pg.wait_for_timeout(1500); sw=E("__ikebana.swayOf(__ikebana.state.stems[0].id)")
    ok("wind_sway", abs(sw['x'])+abs(sw['z'])>0.001, sw)
    pg.uncheck('#t-wind')
    # 10 save/load
    pg.select_option('#tpl-select','')
    E("__ikebana.loadDemo('bamboo')"); n0=E("__ikebana.state.stems.length")
    pg.fill('#work-name','秋日竹影'); pg.click('#btn-save')
    pg.fill('#work-name','第二件'); E("__ikebana.update(__ikebana.state.stems[0].id,{tilt:44})"); pg.click('#btn-save')
    ok("save_works", E("__ikebana.listWorks().length")==2 and E("document.querySelectorAll('#works-list li').length")==2)
    pg.click('#btn-clear'); pg.click('#works-list li:nth-child(2) button[data-a=load]')
    ok("load_work", E("__ikebana.state.stems.length")==n0, E("__ikebana.state.stems.length"))
    with pg.expect_download() as dl: pg.click('#btn-export')
    d=dl.value; jp=OUT+"export.json"; d.save_as(jp); j=json.load(open(jp))
    ok("export_json", j['app']=='zhujian-ikebana' and len(j['stems'])==n0, d.suggested_filename)
    pg.click('#btn-clear'); pg.set_input_files('#file-import', jp); pg.wait_for_timeout(800)
    ok("import_json", E("__ikebana.state.stems.length")==n0)
    # 11 screenshot + postcard
    with pg.expect_download() as dl: pg.click('#btn-shot')
    sp=OUT+"shot.png"; dl.value.save_as(sp); ok("screenshot_hires", png_size(sp)[0]>=2000, png_size(sp))
    pg.click('#btn-postcard'); pg.fill('#pc-text','愿你岁岁常欢愉'); pg.click('#pc-render')
    with pg.expect_download() as dl: pg.click('#pc-download')
    pp=OUT+"postcard.png"; dl.value.save_as(pp); ok("postcard_1200x1800", png_size(pp)==(1200,1800), png_size(pp))
    pg.click('#pc-close')
    # 12 quality switch
    pg.click('#quality-seg button[data-q="low"]'); ok("quality_low", E("__ikebana.quality")=="low")
    pg.click('#quality-seg button[data-q="high"]'); ok("quality_high", E("__ikebana.quality")=="high")
    pg.uncheck('#t-shadow'); pg.check('#t-shadow')
    # v3.0-D 价格功能关闭：信息卡 / 选中面板 / 采购清单 / 导出文字均不出现价格
    nop=lambda t: not any(w in t for w in ('¥','参考价','单价','小计','合计'))
    ok("prices_flag_off", E("__ikebana.features.showPrices")==False)
    E("__ikebana.openInfo('rose')"); ok("prices_hidden_info", nop(E("document.querySelector('#info-body').innerText"))); E("document.querySelector('#info-close').click()")
    E("__ikebana.openShop()"); pg.wait_for_timeout(200)
    ok("prices_hidden_shop", nop(E("document.querySelector('#shop-modal .modal-card').innerText")) and E("document.querySelectorAll('.price-in').length")==0)
    E("document.querySelector('#shop-close').click()")
    ok("prices_hidden_text_mini", nop(E("__ikebana.shopText()")) and nop(E("document.querySelector('#shop-mini').innerText")))
    ok("desktop_no_console_errors", not errs, errs[:10])
    ctx.close()
    # ---- mobile
    ctx=b.new_context(viewport={"width":390,"height":844}, device_scale_factor=2, is_mobile=True, has_touch=True, user_agent="Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1")
    pg=ctx.new_page(); errs=[]
    pg.on("console", lambda m: errs.append(f"{m.type}: {m.text}") if m.type in ("error","warning") else None)
    pg.on("pageerror", lambda e: errs.append("PAGEERR "+str(e)))
    pg.goto(BASE); pg.wait_for_function("window.__ikebana", timeout=90000); pg.wait_for_timeout(1500)
    E=lambda s: pg.evaluate(s)
    ok("mobile_auto_quality", E("__ikebana.quality") in ("medium","low"), E("__ikebana.quality"))
    click_flower_card(pg, "rose", tap=True)
    # 手机第一枝插入后抽屉收起，分类标签被藏进 #flowers-sec；先拉开再换分类
    pg.tap('#sheet-handle'); pg.tap('#cat-tabs button[data-cat="filler"]'); pg.tap('.card[data-type="chrysanthemum"]')
    ok("mobile_add", E("__ikebana.state.stems.length")==2)
    pg.tap('#panel-nav button[data-tab="adjust"]'); ok("mobile_tab_adjust", E("getComputedStyle(document.querySelector('#adjust')).display")!="none")
    # 每枝的颜色在选中花枝面板（手机底部抽屉）里：显式选中后改色，再关闭抽屉
    E("__ikebana.select(__ikebana.state.stems[1].id)"); pg.wait_for_timeout(300)
    pg.tap('#sp-nav button[data-sp="adjust"]'); pg.tap('#swatches button:nth-child(3)'); pg.tap('#sp-close'); pg.wait_for_timeout(300)
    pg.tap('#panel-nav button[data-tab="practice"]'); pg.tap('#btn-challenge'); ok("mobile_challenge", E("!!__ikebana.practice.challenge"))
    pg.tap('#panel-nav button[data-tab="scene"]'); pg.tap('#light-seg button[data-light="afternoon"]')
    pg.tap('#panel-nav button[data-tab="flowers"]')
    ok("mobile_no_overflow", E("document.documentElement.scrollWidth<=innerWidth"), E("[document.documentElement.scrollWidth,innerWidth]"))
    E("__ikebana.loadDemo('bamboo')"); E("__ikebana.select(3)"); pg.wait_for_timeout(500)
    # touch gizmo drag via CDP touch
    t=E("__ikebana.screenOf(3,'tip')"); before=E("__ikebana.state.stems.find(s=>s.id===3).tilt")
    cdp=ctx.new_cdp_session(pg)
    cdp.send("Input.dispatchTouchEvent",{"type":"touchStart","touchPoints":[{"x":t['x'],"y":t['y']}]})
    for i in range(1,8): cdp.send("Input.dispatchTouchEvent",{"type":"touchMove","touchPoints":[{"x":t['x']+i*8,"y":t['y']+i*2}]})
    cdp.send("Input.dispatchTouchEvent",{"type":"touchEnd","touchPoints":[]})
    s3=E("__ikebana.state.stems.find(s=>s.id===3)"); ok("mobile_touch_gizmo", (s3['tilt'],s3['rot'])!=(before,220) , (before, s3['tilt'], s3['rot']))
    pg.wait_for_timeout(600); pg.screenshot(path=OUT+"t-mobile.png")
    ok("mobile_no_console_errors", not errs, errs[:10])
    b.close()
json.dump(res, open(OUT+"results.json","w"), ensure_ascii=False, indent=1)
