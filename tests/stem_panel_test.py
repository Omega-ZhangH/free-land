# 端到端：选中指示（3D 高亮框 + 名称标签）与右侧 / 底部「选中花枝」面板；截图到 shots/
import os, sys, pathlib
from playwright.sync_api import sync_playwright
ROOT=pathlib.Path(__file__).resolve().parent.parent; sys.path.insert(0, str(ROOT/"tests"))
from flower_cards import click_flower_card
SHOTS=os.environ.get("IKB_SHOTS", str(ROOT/"shots")); os.makedirs(SHOTS, exist_ok=True)
URL=os.environ.get("IKB_URL","http://localhost:4179/")+"?quality=low&nohint"
ARGS=["--no-sandbox","--use-angle=swiftshader","--enable-unsafe-swiftshader"]
fails=[]
def ok(n,c,info=""):
    print(("PASS " if c else "FAIL ")+n, info)
    if not c: fails.append(n)
def box(pg,sel): return pg.evaluate(f"(()=>{{const r=document.querySelector('{sel}').getBoundingClientRect();return {{x:r.x,y:r.y,w:r.width,h:r.height}}}})()")
def run(b, w, h, tag, mobile):
    pg=b.new_page(viewport={"width":w,"height":h}, is_mobile=mobile, has_touch=mobile); E=pg.evaluate; errs=[]
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(URL); pg.wait_for_function("window.__ikebana", timeout=120000); pg.wait_for_timeout(800)
    click_flower_card(pg,"ruiyundian_white",tap=mobile); pg.wait_for_timeout(1500)
    E("__ikebana.select(null)"); pg.wait_for_timeout(300)
    click_flower_card(pg,"rose",tap=mobile); pg.wait_for_timeout(1500)
    sid=E("__ikebana.state.stems[0].id"); E(f"__ikebana.select({sid})"); pg.wait_for_timeout(1200)
    ok(f"{tag} 面板出现", pg.is_visible("#stem-panel"))
    ok(f"{tag} 面板标题=花名", pg.inner_text("#sel-name")=="瑞云殿（白）", pg.inner_text("#sel-name"))
    ok(f"{tag} 名称标签", pg.is_visible("#sel-label") and pg.inner_text("#sel-label")=="瑞云殿（白）")
    ok(f"{tag} 高度/角度/旋转在面板内", E("['#s-height','#s-tilt','#s-rot','#h-mode','#ins-widget','#head-host'].every(q=>document.querySelector('#stem-panel '+q))"))
    ok(f"{tag} 左侧无单枝控件", E("!document.querySelector('#panel #s-height, #panel #s-tilt, #panel #insert-sec')"))
    sp=box(pg,"#stem-panel")
    head=E(f"__ikebana.screenOf({sid},1)")
    if mobile:
        ok(f"{tag} 底部面板不遮花", head['y'] < sp['y']-10 and sp['y']>h*0.45, f"head={head} sheetTop={sp['y']}")
        ok(f"{tag} 无横向滚动", E("document.documentElement.scrollWidth<=innerWidth"))
    else:
        ok(f"{tag} 右侧面板", sp['x']>w-400 and sp['h']>h*0.8, sp)
        ok(f"{tag} 花头在面板左边", head['x'] < sp['x'], head)
    pg.screenshot(path=f"{SHOTS}/{tag}-stem-panel.png")
    pg.click("#sp-nav [data-sp=insert]"); pg.wait_for_timeout(400)
    ok(f"{tag} 点位页", pg.is_visible("#ins-widget")); pg.screenshot(path=f"{SHOTS}/{tag}-stem-panel-insert.png")
    pg.click("#sp-nav [data-sp=adjust]")
    pg.click("#sp-close"); pg.wait_for_timeout(500)
    ok(f"{tag} 关闭=取消选中", E("__ikebana.selectedId")==None and not pg.is_visible("#stem-panel") and not pg.is_visible("#sel-label"))
    pg.screenshot(path=f"{SHOTS}/{tag}-no-selection.png")
    ok(f"{tag} 无页面错误", not errs, errs[:2]); pg.close()
with sync_playwright() as p:
    b=p.chromium.launch(executable_path="/usr/bin/google-chrome", args=ARGS, headless=True)
    run(b,1440,900,"desktop-1440",False); run(b,390,844,"mobile-390",True); b.close()
print("FAILS:", fails); sys.exit(1 if fails else 0)
