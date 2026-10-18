# v3.4 截图：桌面 1280x800 + 手机 390x844（devicePixelRatio 2）→ artifacts/screenshots/v3.4/（不提交）
# 用法：IKB_BASE=http://localhost:4179/ [IKB_REF=http://localhost:4190/（v3.3 构建，可选，做桌面对比图）] python3 tests/screenshots_v34.py
from playwright.sync_api import sync_playwright
import json, os, base64
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "artifacts", "screenshots", "v3.4"); os.makedirs(OUT, exist_ok=True)
BASE = os.environ.get("IKB_BASE", "http://localhost:4179/")
REF = os.environ.get("IKB_REF", "")
ARGS = ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]
MOB_UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1"
errs = []; log = {}
def page(b, w, h, q="", mobile=False, base=None):
    kw = dict(viewport={"width": w, "height": h}, device_scale_factor=2)
    if mobile: kw.update(is_mobile=True, has_touch=True, user_agent=MOB_UA)
    ctx = b.new_context(**kw); pg = ctx.new_page()
    pg.on("console", lambda m: errs.append((w, m.type, m.text)) if m.type == "error" else None)
    pg.on("pageerror", lambda e: errs.append((w, "pageerror", str(e))))
    pg.goto((base or BASE) + q); pg.wait_for_function("window.__ikebana", timeout=180000)
    pg.evaluate("window.__ikebana.texturesReady()")
    pg.wait_for_function("window.__ikebana.thumbsReady", timeout=240000)
    # v3.4：展台高档的后处理是懒加载的，等它接上再拍（v3.3 没有 passes 字段，直接过）
    pg.wait_for_function("(() => { const s = window.__ikebana.stageInfo(); return !s || !('post' in s) || s.post !== 'pending'; })()", timeout=60000)
    pg.wait_for_timeout(1500)
    return pg
def ev(pg, js, arg=None): return pg.evaluate(js, arg) if arg is not None else pg.evaluate(js)
def shot(pg, name, settle=1200, **kw):
    pg.wait_for_timeout(settle); ev(pg, "window.__ikebana.renderNow()"); pg.wait_for_timeout(300)
    pg.screenshot(path=f"{OUT}/{name}.png", **kw); print("shot", name, flush=True)
def save_dataurl(url, name):
    open(f"{OUT}/{name}.png", "wb").write(base64.b64decode(url.split(",", 1)[1])); print("card", name, flush=True)
def demo(pg):
    ev(pg, "(() => { const k = window.__ikebana; k.setWind(false); k.loadDemo('bamboo'); k.select(null); k.setView('front', true); })()"); pg.wait_for_timeout(800)

with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=ARGS)
    # ---------- 桌面参考：v3.3（同一渲染器、同一参数），用来确认桌面画面没有降级 ----------
    if REF:
        pg = page(b, 1280, 800, "?quality=high", base=REF)
        shot(pg, "d00a-v3.3-reference-default-scene", 2500)
        demo(pg); shot(pg, "d00b-v3.3-reference-demo-bouquet", 1800)
        pg.context.close()
    # ---------- 桌面 v3.4 ----------
    pg = page(b, 1280, 800, "?quality=high")
    log["desktop"] = {"stage": ev(pg, "window.__ikebana.stageInfo()"), "device": ev(pg, "window.__ikebana.device()")}
    shot(pg, "d01-default-scene", 2500)
    demo(pg); shot(pg, "d02-demo-bouquet", 1800)
    pg.context.close()
    pg = page(b, 1280, 800, "?quality=high&fps")
    demo(pg); shot(pg, "d03-fps-badge", 1600)
    log["desktop_fps"] = ev(pg, "window.__ikebana.frameStats()")
    shot(pg, "d04-intent-button-topbar", 300, clip={"x": 600, "y": 0, "width": 680, "height": 60})
    pg.click("#btn-intent")
    pg.wait_for_function("document.querySelector('#intent-img').naturalWidth > 0 && document.querySelector('#intent-busy').classList.contains('hidden')", timeout=120000)
    shot(pg, "d05-intent-modal", 600)
    save_dataurl(ev(pg, "document.querySelector('#intent-img').src"), "d06-intent-card")
    log["desktop_card_rows"] = ev(pg, "window.__ikebana.intentRows()")
    pg.context.close()
    # ---------- 手机 v3.4 ----------
    pg = page(b, 390, 844, "", mobile=True)
    log["mobile_default"] = {"stage": ev(pg, "window.__ikebana.stageInfo()"), "device": ev(pg, "window.__ikebana.device()"), "quality": ev(pg, "window.__ikebana.quality")}
    shot(pg, "m01-default-scene", 2500)
    demo(pg); shot(pg, "m02-demo-bouquet", 1800)
    pg.context.close()
    pg = page(b, 390, 844, "?fps", mobile=True)
    demo(pg); shot(pg, "m03-fps-badge", 1600)
    shot(pg, "m04-intent-button-topbar", 300, clip={"x": 0, "y": 0, "width": 390, "height": 56})
    # 作品页里的第二个入口
    ev(pg, "document.querySelector('#panel-nav button[data-tab=\"works\"]').click()"); pg.wait_for_timeout(500)
    ev(pg, "document.querySelector('#btn-intent2').scrollIntoView({block:'center'})")
    shot(pg, "m05-mobile-ui-works-tab-intent-button", 800)
    pg.click("#btn-intent")
    pg.wait_for_function("document.querySelector('#intent-img').naturalWidth > 0 && document.querySelector('#intent-busy').classList.contains('hidden')", timeout=120000)
    shot(pg, "m06-intent-modal", 600)
    save_dataurl(ev(pg, "document.querySelector('#intent-img').src"), "m07-intent-card")
    ev(pg, "document.querySelector('#intent-close').click()")
    ev(pg, "document.querySelector('#panel-nav button[data-tab=\"flowers\"]').click()"); pg.wait_for_timeout(500)
    shot(pg, "m08-mobile-ui-flowers-panel", 1000)
    pg.context.close()
    # 手机手动选「高」：后处理降级（无 GTAO / 景深，阴影 1024）
    pg = page(b, 390, 844, "?quality=high&fps", mobile=True)
    demo(pg); shot(pg, "m09-mobile-high-capped-fps", 1800)
    log["mobile_high"] = {"stage": ev(pg, "window.__ikebana.stageInfo()"), "device": ev(pg, "window.__ikebana.device()")}
    pg.context.close()
    b.close()
log["errors"] = errs
json.dump(log, open(f"{OUT}/log.json", "w"), ensure_ascii=False, indent=1, default=str)
print("errors:", errs)
