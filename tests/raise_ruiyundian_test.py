# 端到端：①瑞云殿 +/− 高度能变（修复前两边都提示「接近水平」不动）②近水平枝「保持角度」→ 扶起预览 →「扶起到」确认 ≈67 cm
# 需要 preview 在 4179；截图写到 shots/（IKB_SHOTS 可改）
import os, sys, pathlib
from playwright.sync_api import sync_playwright
ROOT=pathlib.Path(__file__).resolve().parent.parent; sys.path.insert(0, str(ROOT/"tests"))
from flower_cards import click_flower_card
SHOTS=os.environ.get("IKB_SHOTS", str(ROOT/"shots")); os.makedirs(SHOTS, exist_ok=True)
URL=os.environ.get("IKB_URL","http://localhost:4179/")+"?quality=low&nohint"
fails=[]
def ok(n,c,info=""):
    print(("PASS " if c else "FAIL ")+n, info)
    if not c: fails.append(n)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox","--use-angle=swiftshader","--enable-unsafe-swiftshader"], headless=True)
    pg=b.new_page(viewport={"width":1440,"height":900}); E=pg.evaluate
    pg.goto(URL); pg.wait_for_function("window.__ikebana", timeout=120000); pg.wait_for_timeout(800)
    click_flower_card(pg,"ruiyundian_white"); pg.wait_for_timeout(2500)
    sid=E("__ikebana.selectedId"); h0=E(f"__ikebana.tipHeight({sid})"); L0=E(f"__ikebana.state.stems.find(s=>s.id=={sid}).length")
    pg.screenshot(path=f"{SHOTS}/ruiyundian-before.png")
    for _ in range(5): pg.click("#h-plus"); pg.wait_for_timeout(250)
    h1=E(f"__ikebana.tipHeight({sid})"); lim=pg.inner_text("#h-limit")
    pg.wait_for_timeout(2000); pg.screenshot(path=f"{SHOTS}/ruiyundian-after-up5.png")
    ok("瑞云殿 +5 升高", h1-h0>3, f"L0={L0} {h0:.1f}->{h1:.1f} limit='{lim}'")
    ok("无接近水平提示", "接近水平" not in pg.content())
    for _ in range(10): pg.click("#h-minus"); pg.wait_for_timeout(250)
    h2=E(f"__ikebana.tipHeight({sid})")
    pg.wait_for_timeout(2000); pg.screenshot(path=f"{SHOTS}/ruiyundian-after-down10.png")
    ok("瑞云殿 −10 降低", h1-h2>6, f"{h1:.1f}->{h2:.1f}")
    # ② 近水平：倾斜 80°，保持角度模式拉到 67
    E("__ikebana.setVessel('suiban')"); E(f"__ikebana.update({sid},{{x:0,z:0,tilt:82,length:40}})"); E(f"__ikebana.select({sid})"); pg.wait_for_timeout(800)
    print("tilt now", E(f"__ikebana.state.stems.find(s=>s.id=={sid}).tilt"), E(f"__ikebana.tipHeight({sid})"))
    pg.click("#h-mode [data-mode=keep]")
    t0=E(f"__ikebana.state.stems.find(s=>s.id=={sid}).tilt"); rot0=E(f"__ikebana.state.stems.find(s=>s.id=={sid}).rot")
    pg.screenshot(path=f"{SHOTS}/raise67-before.png")
    pg.eval_on_selector("#s-height","(el)=>{el.value=67;el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}))}")
    pg.wait_for_timeout(1200)
    t1=E(f"__ikebana.state.stems.find(s=>s.id=={sid}).tilt")
    ok("保持角度不自动改角", t1==t0, f"{t0}->{t1}")
    btn=pg.locator(".toast-action"); vis=btn.count()>0 and btn.first.is_visible()
    ok("出现「扶起到」按钮", vis, btn.first.inner_text() if vis else "")
    pg.screenshot(path=f"{SHOTS}/raise67-ghost.png")
    if vis: btn.first.click(); pg.wait_for_timeout(1000)
    st=E(f"__ikebana.state.stems.find(s=>s.id=={sid})"); h3=E(f"__ikebana.tipHeight({sid})")
    ok("确认后≈67 cm 且朝向不变", abs(h3-67)<=1.5 and st["tilt"]<t0 and st["rot"]==rot0, f"h={h3:.1f} tilt={st['tilt']} rot={st['rot']}")
    pg.screenshot(path=f"{SHOTS}/raise67-after.png")
    b.close()
print("FAILS:", fails); sys.exit(1 if fails else 0)
