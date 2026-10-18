# 黄天霸（真 3D）截图：桌面 1440×900 与手机 390×844，各拍（a）单枝特写（b）插进器皿的插花视图；再拼对照总表。
# 用法：npm run build && npx vite preview --port 4299，然后 IKB_BASE=http://localhost:4299/ python3 tests/screenshots_manissa.py
import json, os
from pathlib import Path
from playwright.sync_api import sync_playwright
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "artifacts" / "screenshots" / "manissa"
OUT.mkdir(parents=True, exist_ok=True)
BASE = os.environ.get("IKB_BASE", "http://localhost:4299/")
ARGS = ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]
FONT = next(f for f in ["/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc", "/usr/share/fonts/truetype/droid/DroidSansFallbackFull.ttf"] if os.path.exists(f))
DEVICES = {"desktop": dict(viewport={"width": 1440, "height": 900}, device_scale_factor=1),
           "mobile": dict(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True)}

def main():
    errs, log = [], {}
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=ARGS)
        for name, opts in DEVICES.items():
            ctx = b.new_context(**opts)
            pg = ctx.new_page()
            pg.on("pageerror", lambda e: errs.append(str(e)))
            pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
            pg.goto(BASE + "?quality=high")
            pg.wait_for_function("window.__ikebana", timeout=120000)
            pg.evaluate("window.__ikebana.texturesReady()")
            pg.wait_for_function("window.__ikebana.thumbsReady", timeout=240000)
            pg.evaluate("() => { const k = window.__ikebana; k.setWind(false); k.setScene('studio'); k.setVessel('tallbamboo'); }")
            pg.wait_for_timeout(400)
            # (a) 单枝特写：看花序
            sid = pg.evaluate("() => window.__ikebana.addStem('manissa', { length: 110, tilt: 4, rot: 0, x: 0, z: 0, seed: 3 })")
            pg.wait_for_timeout(600)
            pg.evaluate("window.__ikebana.select(null)")
            head = pg.evaluate("(id) => window.__ikebana.headOf(id)", sid)
            pg.evaluate("(h) => window.__ikebana.frameClose([h[0], h[1] - 2, h[2]], 70, [0.5, 0.5, 1])", head)
            pg.wait_for_timeout(800)
            pg.evaluate("window.__ikebana.renderNow()")
            pg.wait_for_timeout(200)
            pg.screenshot(path=str(OUT / f"{name}-closeup.png"))
            # (b) 插花视图：整枝在器皿里
            pg.evaluate("() => { const k = window.__ikebana; k.select(null); k.setView('front', true); }")
            pg.wait_for_timeout(500)
            pg.evaluate("(h) => window.__ikebana.frameClose([0, h[1] * 0.55, 0], %s, [0.35, 0.15, 1])" % (330 if name == 'desktop' else 420), head)
            pg.wait_for_timeout(900)
            pg.evaluate("window.__ikebana.renderNow()")
            pg.wait_for_timeout(200)
            pg.screenshot(path=str(OUT / f"{name}-vase.png"))
            log[name] = {"head": head, "stems": pg.evaluate("window.__ikebana.state ? window.__ikebana.state().stems?.length : null") if False else None}
            ctx.close()
        b.close()
    font = ImageFont.truetype(FONT, 26)
    tiles = [("desktop-closeup.png", "桌面 · 单枝特写"), ("desktop-vase.png", "桌面 · 插进器皿"), ("mobile-closeup.png", "手机 · 单枝特写"), ("mobile-vase.png", "手机 · 插进器皿")]
    H = 700
    ims = []
    for f, lab in tiles:
        im = Image.open(OUT / f).convert("RGB"); s = H / im.height
        ims.append((im.resize((int(im.width * s), H), Image.Resampling.LANCZOS), lab))
    W = sum(i.width for i, _ in ims) + 20 * (len(ims) + 1)
    sheet = Image.new("RGB", (W, H + 110), (244, 239, 230)); d = ImageDraw.Draw(sheet)
    d.text((20, 12), "黄天霸（真 3D，参照 OT 百合 'Manissa'）", fill=(40, 36, 30), font=font)
    x = 20
    for im, lab in ims:
        sheet.paste(im, (x, 60)); d.text((x, 60 + H + 8), lab, fill=(60, 52, 44), font=font); x += im.width + 20
    sheet.save(OUT / "contact-manissa.png")
    (OUT / "log.json").write_text(json.dumps({"errors": errs[:20], **log}, ensure_ascii=False, indent=2))
    print("errors", errs[:5])

if __name__ == "__main__":
    main()
