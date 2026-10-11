# v3.0-D 截图：python3 tests/screenshots_v3d.py [base_url] [out_prefix]
# 默认 base_url=http://localhost:4179/，out_prefix=<项目根>/v3d → v3d-templates.png / v3d-info.png / v3d-shop.png / v3d-mobile.png（价格功能关闭）
from playwright.sync_api import sync_playwright
from pathlib import Path
import sys
ROOT = Path(__file__).resolve().parents[1]
BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:4179/"
OUT = sys.argv[2] if len(sys.argv) > 2 else str(ROOT / "v3d")
ARGS = ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]
def ready(pg, url):
    pg.goto(url); pg.wait_for_function("window.__ikebana", timeout=90000); pg.wait_for_timeout(600)
def settle(pg, ms=1800):
    pg.evaluate("__ikebana.texturesReady()"); pg.wait_for_timeout(ms)
errs = []
with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=ARGS)
    pg = b.new_page(viewport={"width": 1440, "height": 900})
    pg.on("pageerror", lambda e: errs.append(str(e))); pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
    ready(pg, BASE + "?quality=high&light=morning")
    # 模板：高脚杯新月（含 140° 垂枝 + 半透明轮廓），面板滚到练习区，选择器展开为列表
    pg.evaluate("""(()=>{const k=__ikebana; document.querySelector('#btn-clear').click(); k.setTemplate('goblet_crescent'); k.demoThree(); k.select(null); k.setView('front',true);
      const s=document.querySelector('#tpl-select'); s.size=10; s.style.height='auto';
      s.closest('section').scrollIntoView({block:'start'});})()""")
    settle(pg); pg.screenshot(path=OUT + "-templates.png")
    # 信息卡：叶兰（MSU/UF 瓶插 + 品名提醒；价格功能关闭 → 无价格行）
    pg.evaluate("(()=>{const s=document.querySelector('#tpl-select'); s.size=0; s.style.height=''; __ikebana.openInfo('aspidistra');})()")
    pg.wait_for_timeout(500); pg.screenshot(path=OUT + "-info.png")
    # 采购清单：当前模板作品，价格 / 小计 / 合计全部隐藏，只留花材、枝数、季节、瓶插
    pg.evaluate("(()=>{document.querySelector('#info-close').click(); __ikebana.openShop();})()")
    pg.wait_for_timeout(500); pg.screenshot(path=OUT + "-shop.png"); pg.close()
    ctx = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
    pg = ctx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)))
    ready(pg, BASE + "?light=morning")
    pg.evaluate("(()=>{const k=__ikebana; k.setTemplate('lotus_suiban'); k.demoThree(); k.select(null); k.setView('front',true); document.querySelector('.panel-nav button[data-tab=practice]').click();})()")
    settle(pg); pg.screenshot(path=OUT + "-mobile.png"); ctx.close()
    b.close()
print("errors", errs)
