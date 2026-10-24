# 花材库动态预览：截图 + 连续帧 + 暂停/减少动态校验。IKB_BASE=http://127.0.0.1:<port>/ python3 tests/library_motion_shots.py
import os, hashlib, json, time
from playwright.sync_api import sync_playwright
BASE = os.environ.get("IKB_BASE", "http://127.0.0.1:4317/").rstrip("/") + "/"
OUT = "pr-assets/library-motion"
ARGS = ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]
os.makedirs(OUT, exist_ok=True)
res = {}
def h(b): return hashlib.md5(b).hexdigest()
def wait_ready(pg):
    pg.wait_for_function("window.__libMotion && window.__libMotion.state().cards > 0", timeout=60000)
    pg.wait_for_timeout(4500)  # 页面加载时的点击/按键计时过去
def lib(pg): return pg.locator("#cards")
with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=ARGS, headless=True)
    for w, hgt, mob in [(1440, 900, False), (390, 844, True)]:
        ctx = b.new_context(viewport={"width": w, "height": hgt}, device_scale_factor=1, is_mobile=mob, has_touch=mob)
        pg = ctx.new_page(); pg.goto(BASE, wait_until="load"); wait_ready(pg)
        st = pg.evaluate("window.__libMotion.state()")
        res[f"state_{w}"] = st
        pg.screenshot(path=f"{OUT}/library-{w}.png")
        lib(pg).screenshot(path=f"{OUT}/cards-{w}.png") if lib(pg).is_visible() else None
        ctx.close()
    # 连续帧（1440，桌面卡片区），每 1.5 s 一帧，共 8 帧（约 12 s）
    ctx = b.new_context(viewport={"width": 1440, "height": 900}, record_video_dir=f"{OUT}/_video", record_video_size={"width": 720, "height": 450})
    pg = ctx.new_page(); pg.goto(BASE, wait_until="load"); wait_ready(pg)
    hashes = []
    for i in range(8):
        img = lib(pg).screenshot(path=f"{OUT}/frame-{i+1}.png"); hashes.append(h(img)); pg.wait_for_timeout(1500)
    res["frames_distinct"] = len(set(hashes))
    # 暂停：按住时完全停；松手 3 s 后恢复
    pg.mouse.move(5, 890); pg.mouse.down()
    pg.wait_for_timeout(400)
    a = lib(pg).screenshot(path=f"{OUT}/paused-a.png"); c1 = pg.evaluate("window.__libMotion.state()")
    pg.wait_for_timeout(2000)
    bb = lib(pg).screenshot(path=f"{OUT}/paused-b.png"); c2 = pg.evaluate("window.__libMotion.state()")
    res["held_identical"] = h(a) == h(bb); res["held_clock"] = [c1["clock"], c2["clock"]]; res["held_amp"] = c2["amp"]
    pg.mouse.up(); t0 = time.time()
    pg.wait_for_timeout(1500); c3 = pg.evaluate("window.__libMotion.state()")
    pg.wait_for_timeout(3500); c4 = pg.evaluate("window.__libMotion.state()")
    res["after_release_1.5s"] = c3; res["after_release_5s"] = c4
    ctx.close()
    vids = [f for f in os.listdir(f"{OUT}/_video")]
    if vids: os.replace(f"{OUT}/_video/{vids[0]}", f"{OUT}/library-motion-1440.webm")
    for f in os.listdir(f"{OUT}/_video"): os.remove(f"{OUT}/_video/{f}")
    os.rmdir(f"{OUT}/_video")
    # 减少动态：两张间隔 3 s 截图应完全一致
    ctx = b.new_context(viewport={"width": 1440, "height": 900}, reduced_motion="reduce")
    pg = ctx.new_page(); pg.goto(BASE, wait_until="load"); wait_ready(pg); lib(pg).screenshot(); pg.wait_for_timeout(1500)  # 元素截图会让更多卡进入可见区，先预热一次
    r1 = lib(pg).screenshot(path=f"{OUT}/reduced-a.png"); pg.wait_for_timeout(3000)
    r2 = lib(pg).screenshot(path=f"{OUT}/reduced-b.png")
    res["reduced_identical"] = h(r1) == h(r2); res["reduced_state"] = pg.evaluate("window.__libMotion.state()")
    ctx.close(); b.close()
print(json.dumps(res, ensure_ascii=False, indent=1))
ok = res["frames_distinct"] >= 6 and res["held_identical"] and res["reduced_identical"] and res["after_release_5s"]["amp"] > 0.99 and res["after_release_1.5s"]["amp"] == 0
print("PASS" if ok else "FAIL"); raise SystemExit(0 if ok else 1)
