# 真 3D 百合批次截图：tabledance / siberia / siberia_double × 桌面 1440×900 / 手机 390×844 × 单枝特写 / 插进器皿。
# 输出压缩 JPEG（q82）到 artifacts/screenshots/lily3d-batch/（不提交），再拼 contact.jpg。
# 用法：npm run build && npx vite preview --port 4311，然后 IKB_BASE=http://localhost:4311/ python3 tests/screenshots_lily3d_batch.py
import io, json, os
from pathlib import Path
from playwright.sync_api import sync_playwright
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "artifacts" / "screenshots" / "lily3d-batch"
OUT.mkdir(parents=True, exist_ok=True)
BASE = os.environ.get("IKB_BASE", "http://localhost:4311/")
ARGS = ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]
FONT = next(f for f in ["/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc", "/usr/share/fonts/truetype/droid/DroidSansFallbackFull.ttf"] if os.path.exists(f))
PLANTS = [("tabledance", "粉百合 Tabledance"), ("siberia", "白百合 西伯利亚"), ("siberia_double", "重瓣白百合")]
DEVICES = {"desktop": dict(viewport={"width": 1440, "height": 900}, device_scale_factor=1),
           "mobile": dict(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True)}

def save(pg, path):
    Image.open(io.BytesIO(pg.screenshot())).convert("RGB").save(path, "JPEG", quality=82, optimize=True)

def shoot(pg, key, dev, errs):
    pg.goto(BASE + "?quality=high")
    pg.wait_for_function("window.__ikebana", timeout=120000)
    pg.evaluate("window.__ikebana.texturesReady()")
    pg.wait_for_function("window.__ikebana.thumbsReady", timeout=240000)
    pg.evaluate("() => { const k = window.__ikebana; k.setWind(false); k.setScene('studio'); k.setVessel('tallbamboo'); }")
    pg.wait_for_timeout(400)
    sid = pg.evaluate("(t) => window.__ikebana.addStem(t, { length: 110, tilt: 4, rot: 0, x: 0, z: 0, seed: 3 })", key)
    pg.wait_for_timeout(600)
    pg.evaluate("window.__ikebana.select(null)")
    head = pg.evaluate("(id) => window.__ikebana.headOf(id)", sid)
    pg.evaluate("(h) => window.__ikebana.frameClose([h[0], h[1] - 2, h[2]], 70, [0.5, 0.5, 1])", head)
    pg.wait_for_timeout(800); pg.evaluate("window.__ikebana.renderNow()"); pg.wait_for_timeout(200)
    save(pg, OUT / f"{key}-{dev}-closeup.jpg")
    pg.evaluate("() => { const k = window.__ikebana; k.select(null); k.setView('front', true); }")
    pg.wait_for_timeout(500)
    pg.evaluate("(h) => window.__ikebana.frameClose([0, h[1] * 0.55, 0], %s, [0.35, 0.15, 1])" % (330 if dev == "desktop" else 420), head)
    pg.wait_for_timeout(900); pg.evaluate("window.__ikebana.renderNow()"); pg.wait_for_timeout(200)
    save(pg, OUT / f"{key}-{dev}-vase.jpg")
    return head

def main():
    errs, log = [], {}
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=ARGS)
        for dev, opts in DEVICES.items():
            ctx = b.new_context(**opts); pg = ctx.new_page()
            pg.on("pageerror", lambda e: errs.append(str(e)))
            pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
            for key, _ in PLANTS:
                log[f"{key}-{dev}"] = shoot(pg, key, dev, errs)
            ctx.close()
        b.close()
    font = ImageFont.truetype(FONT, 22)
    H = 360; rows = []
    for key, lab in PLANTS:
        ims = []
        for f in [f"{key}-desktop-closeup", f"{key}-desktop-vase", f"{key}-mobile-closeup", f"{key}-mobile-vase"]:
            im = Image.open(OUT / f"{f}.jpg"); s = H / im.height
            ims.append(im.resize((int(im.width * s), H), Image.Resampling.LANCZOS))
        rows.append((lab, ims))
    W = max(sum(i.width for i in ims) + 20 * (len(ims) + 1) for _, ims in rows)
    sheet = Image.new("RGB", (W, len(rows) * (H + 50) + 20), (244, 239, 230)); d = ImageDraw.Draw(sheet)
    y = 10
    for lab, ims in rows:
        d.text((20, y), lab + "（桌面特写 / 桌面插器皿 / 手机特写 / 手机插器皿）", fill=(40, 36, 30), font=font)
        x = 20
        for im in ims: sheet.paste(im, (x, y + 36)); x += im.width + 20
        y += H + 50
    sheet.save(OUT / "contact.jpg", "JPEG", quality=80, optimize=True)
    (OUT / "log.json").write_text(json.dumps({"errors": errs[:20], "heads": log}, ensure_ascii=False, indent=2))
    print("errors", errs[:5])

if __name__ == "__main__":
    main()
