# 花材库动态 v2：组卡 + 扫描卡截图、录屏、390 手机滚动卡顿测量。IKB_BASE=http://127.0.0.1:<port>/ python3 tests/library_motion_v2_shots.py
import os, json, hashlib
from playwright.sync_api import sync_playwright
BASE = os.environ.get("IKB_BASE", "http://127.0.0.1:4318/").rstrip("/") + "/"
OUT = "pr-assets/library-motion"
ARGS = ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]
res = {}
md5 = lambda b: hashlib.md5(b).hexdigest()
def ready(pg):
    pg.wait_for_function("window.__libMotion && window.__libMotion.state().cards > 0", timeout=60000)
    pg.wait_for_timeout(4500)
def cat(pg, k):
    pg.click(f'#cat-tabs button[data-cat="{k}"]'); pg.wait_for_timeout(500)
def canvases(pg, sel):
    return pg.evaluate(f"[...document.querySelectorAll('{sel}')].map(c=>({{t:c.dataset.motionType||c.dataset.type, canvas:!!c.querySelector('.lib-motion-canvas')}}))")
def wait_scan_canvas(pg, n=1, ms=60000):
    pg.wait_for_function(f"[...document.querySelectorAll('#cards .card[data-type]')].filter(c=>c.querySelector('.lib-motion-canvas')).length>={n}", timeout=ms)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=ARGS, headless=True)
    for w, h, mob in [(1440, 900, False), (390, 844, True)]:
        ctx = b.new_context(viewport={"width": w, "height": h}, is_mobile=mob, has_touch=mob,
                            record_video_dir=f"{OUT}/_v{w}", record_video_size={"width": w // 2, "height": h // 2})
        pg = ctx.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.goto(BASE, wait_until="load"); ready(pg)
        # 组卡（主花分类：玫瑰 / 百合）
        fam = pg.locator("#cards .card-family").first; fam.scroll_into_view_if_needed(); pg.wait_for_timeout(4500)
        res[f"group_{w}"] = canvases(pg, "#cards .card-family")
        pg.locator("#cards").screenshot(path=f"{OUT}/group-cards-{w}.png")
        # 扫描卡（线条分类：梅枝 / 松枝 / 雪柳 / 狗尾草）
        cat(pg, "line"); pg.wait_for_timeout(500)
        pg.locator('#cards .card[data-type="plum"]').scroll_into_view_if_needed()
        try: pg.wait_for_function("['plum','pine'].some(t=>document.querySelector(`#cards .card[data-type=${t}] .lib-motion-canvas`))", timeout=90000); res[f"scan_loaded_{w}"] = True
        except Exception as e: res[f"scan_loaded_{w}"] = f"timeout {e}"[:80]
        pg.wait_for_timeout(4500)
        res[f"scan_{w}"] = pg.evaluate("[...document.querySelectorAll('#cards .card[data-type]')].map(c=>({t:c.dataset.type, canvas:!!c.querySelector('.lib-motion-canvas')}))")
        pg.locator("#cards").screenshot(path=f"{OUT}/scan-cards-{w}.png")
        a = pg.locator("#cards").screenshot(); pg.wait_for_timeout(1500); bb = pg.locator("#cards").screenshot()
        res[f"scan_moving_{w}"] = md5(a) != md5(bb)
        res[f"toasts_{w}"] = pg.evaluate("(()=>{const t=document.querySelector('#toast');return t&&!t.classList.contains('hidden')?t.textContent:''})()")
        res[f"errors_{w}"] = errs
        if not mob:
            # 墙色采样（第一张动态卡左上 / 右上 / 左中），应接近缩略图底色 #f1ece2
            res["wall_rgb"] = pg.evaluate("""(()=>{const c=document.querySelector('#cards .lib-motion-canvas');const g=document.createElement('canvas');g.width=c.width;g.height=c.height;const x=g.getContext('2d');x.drawImage(c,0,0);
              const px=(u,v)=>[...x.getImageData(Math.round(u*c.width),Math.round(v*c.height),1,1).data].slice(0,3);return {top_left:px(.06,.06),top_right:px(.94,.06),mid_left:px(.06,.45)}})()""")
        vid = pg.video; ctx.close()
        os.replace(vid.path(), f"{OUT}/library-motion-v2-{w}.webm")
        os.rmdir(f"{OUT}/_v{w}")
    b.close()
print(json.dumps(res, ensure_ascii=False, indent=1))
ok = all(x["canvas"] for k in ("group_1440", "group_390") for x in res[k]) and res["scan_loaded_1440"] is True and res["scan_loaded_390"] is True \
    and res["scan_moving_1440"] and res["scan_moving_390"] and not res["toasts_1440"] and not res["toasts_390"] and not res["errors_1440"] and not res["errors_390"]
print("PASS" if ok else "FAIL")
