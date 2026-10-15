# 3D 样品截图：玫瑰 / 百合 × 3 开放度 × 3 朝向，每种正视 + 侧视两个镜头；再拼成对照总表。
# 用法：先 npx vite --port 4297，然后 IKB_BASE=http://localhost:4297/ python3 tests/screenshots_3d_samples.py
import json, os
from pathlib import Path
from playwright.sync_api import sync_playwright
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "shots" / "3d-samples"
OUT.mkdir(parents=True, exist_ok=True)
BASE = os.environ.get("IKB_BASE", "http://localhost:4297/")
ARGS = ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]
FONT = next(f for f in ["/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc", "/usr/share/fonts/truetype/droid/DroidSansFallbackFull.ttf"] if os.path.exists(f))
TYPES = {"rose3d": "玫瑰", "lily3d": "百合"}
STATES = {"bud": "花苞", "half": "半开", "full": "盛开"}
ORIENTS = {"front": "正面", "side": "侧面", "nod": "垂头"}
VIEWS = {"front": "正视", "side": "侧视"}

def main():
    log, errs = {}, []
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=ARGS)
        pg = b.new_page(viewport={"width": 800, "height": 800})
        pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
        for t in TYPES:
            for s in STATES:
                for o in ORIENTS:
                    for v in VIEWS:
                        pg.goto(f"{BASE}samples3d.html?type={t}&state={s}&orient={o}&view={v}")
                        pg.wait_for_function("window.__sample && window.__sample.done", timeout=120000)
                        pg.wait_for_timeout(150)
                        f = OUT / f"{t}-{s}-{o}-{v}.png"
                        pg.screenshot(path=str(f))
                        log[f.name] = pg.evaluate("window.__sample.tris")
                        print(f.name, log[f.name], flush=True)
        b.close()
    font = ImageFont.truetype(FONT, 22); small = ImageFont.truetype(FONT, 16)
    S = 260
    for t, tn in TYPES.items():
        cols = [(o, v) for o in ORIENTS for v in VIEWS]
        sheet = Image.new("RGB", (120 + S * len(cols), 70 + S * len(STATES)), (244, 239, 230))
        d = ImageDraw.Draw(sheet)
        d.text((10, 8), f"{tn}（3D 样品）：行 = 开放度，列 = 朝向 × 镜头", fill=(40, 36, 30), font=font)
        for ci, (o, v) in enumerate(cols):
            d.text((120 + ci * S + 8, 42), f"{ORIENTS[o]}朝向 · {VIEWS[v]}", fill=(60, 52, 44), font=small)
        for ri, s in enumerate(STATES):
            d.text((10, 70 + ri * S + S // 2 - 20), STATES[s], fill=(40, 36, 30), font=font)
            d.text((10, 70 + ri * S + S // 2 + 8), f"{log[f'{t}-{s}-front-front.png']} 三角形", fill=(90, 80, 70), font=small)
            for ci, (o, v) in enumerate(cols):
                im = Image.open(OUT / f"{t}-{s}-{o}-{v}.png").convert("RGB").resize((S - 6, S - 6), Image.Resampling.LANCZOS)
                sheet.paste(im, (120 + ci * S, 70 + ri * S))
        sheet.save(OUT / f"contact-{t}.png")
    a, c = Image.open(OUT / "contact-rose3d.png"), Image.open(OUT / "contact-lily3d.png")
    both = Image.new("RGB", (max(a.width, c.width), a.height + c.height + 20), (244, 239, 230))
    both.paste(a, (0, 0)); both.paste(c, (0, a.height + 20)); both.save(OUT / "contact-all.png")
    (OUT / "log.json").write_text(json.dumps({"tris": log, "errors": errs[:20]}, ensure_ascii=False, indent=2))
    print("errors", errs[:5])

if __name__ == "__main__":
    main()
