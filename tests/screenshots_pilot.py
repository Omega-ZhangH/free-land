# 照片贴图试点截图：每种特写与实拍对照，加一盆五枝插花。
# 用法：IKB_BASE=http://127.0.0.1:4191/ python3 tests/screenshots_pilot.py
import json, os
from pathlib import Path
from playwright.sync_api import sync_playwright
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "shots" / "pilot"
ART = Path("/opt/cursor/artifacts")
OUT.mkdir(parents=True, exist_ok=True)
ART.mkdir(parents=True, exist_ok=True)
BASE = os.environ.get("IKB_BASE", "http://127.0.0.1:4191/")
ARGS = ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]
FONT = "/usr/share/fonts/truetype/droid/DroidSansFallbackFull.ttf"
IDS = ["euca_willow", "monstera", "nandina", "pussywillow", "redtwig"]
# 特写：倾斜小一点，转角让叶面朝镜头
# dist：镜头到花头的厘米数（视野约 32°）。dy：焦点相对花头的下移。
CLOSE = {
    "euca_willow": dict(length=42, tilt=8, rot=20, seed=3, dist=34, dy=8),
    "monstera": dict(length=36, tilt=6, rot=8, seed=4, dist=26, dy=2),
    "nandina": dict(length=40, tilt=8, rot=30, seed=5, dist=32, dy=6),
    "pussywillow": dict(length=50, tilt=6, rot=12, seed=6, dist=28, dy=10),
    "redtwig": dict(length=46, tilt=10, rot=25, seed=7, dist=32, dy=8),
}
ARR = """() => { const k = window.__ikebana; k.setScene('studio'); k.setVessel('suiban'); k.setWind(false);
  const ids = {};
  ids.redtwig = k.addStem('redtwig', { length: 44, tilt: 14, rot: 25, x: 0.5, z: -0.3, seed: 3 });
  ids.pussywillow = k.addStem('pussywillow', { length: 50, tilt: 8, rot: 200, x: -0.7, z: 0.2, seed: 5 });
  ids.euca_willow = k.addStem('euca_willow', { length: 38, tilt: 30, rot: 130, x: 1.1, z: 0.5, seed: 7 });
  ids.nandina = k.addStem('nandina', { length: 34, tilt: 16, rot: 300, x: -1.0, z: 0.45, seed: 9 });
  ids.monstera = k.addStem('monstera', { length: 30, tilt: 22, rot: 250, x: 0.15, z: -0.7, seed: 11 });
  k.select(null); k.setView('front', true); return ids; }"""

errs = []
log = {}

def wrap(draw, text, font, width):
    lines, cur = [], ""
    for ch in text:
        trial = cur + ch
        if draw.textlength(trial, font=font) > width and cur:
            lines.append(cur)
            cur = ch
        else:
            cur = trial
    if cur:
        lines.append(cur)
    return lines

def composite(canvas_png, ref_jpg, dest, caption):
    left = Image.open(canvas_png).convert("RGB")
    right = Image.open(ref_jpg).convert("RGB")
    H = 860
    def fit(im, box_w):
        s = min(box_w / im.width, H / im.height)
        return im.resize((max(1, int(im.width * s)), max(1, int(im.height * s))), Image.Resampling.LANCZOS)
    L, R = fit(left, 780), fit(right, 780)
    gap, pad, cap_h = 28, 24, 150
    W = pad + L.width + gap + R.width + pad
    img = Image.new("RGB", (W, pad + H + 16 + cap_h), (244, 239, 230))
    img.paste(L, (pad, pad + (H - L.height) // 2))
    img.paste(R, (pad + L.width + gap, pad + (H - R.height) // 2))
    draw = ImageDraw.Draw(img)
    font = ImageFont.truetype(FONT, 22)
    small = ImageFont.truetype(FONT, 18)
    y0 = pad + H + 12
    draw.text((pad, y0), caption[0], fill=(40, 36, 30), font=font)
    y = y0 + 34
    for line in wrap(draw, caption[1], small, W - pad * 2):
        draw.text((pad, y), line, fill=(70, 62, 52), font=small)
        y += 26
    img.save(dest, quality=92)
    print("composite", dest, flush=True)

def main():
    licenses = json.loads((ROOT / "public" / "pilot" / "licenses.json").read_text())
    by_id = {}
    for t in licenses["textures"]:
        by_id.setdefault(t["appId"], []).append(t)
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=ARGS)
        ctx = b.new_context(viewport={"width": 1440, "height": 900}, device_scale_factor=1)
        pg = ctx.new_page()
        pg.on("console", lambda m: errs.append((m.type, m.text)) if m.type == "error" else None)
        pg.on("pageerror", lambda e: errs.append(("pageerror", str(e))))
        pg.goto(BASE + "?quality=high")
        pg.wait_for_function("window.__ikebana", timeout=120000)
        pg.evaluate("window.__ikebana.texturesReady()")
        pg.wait_for_function("() => window.__ikebana.pilotReady()", timeout=120000)
        pg.wait_for_function("window.__ikebana.thumbsReady", timeout=240000)
        pg.evaluate("window.__ikebana.setWind(false)")
        pg.evaluate("window.__ikebana.setScene('studio')")
        pg.wait_for_timeout(400)

        cards = pg.evaluate("""(ids) => ids.map(id => {
          const el = document.querySelector('.card[data-type="'+id+'"]');
          const p = window.__ikebana.PLANTS[id];
          return { id, name: p && p.name, cat: p && p.cat, tag: el && el.querySelector('.tag') && el.querySelector('.tag').textContent, found: !!el };
        })""", IDS)
        log["cards"] = cards

        # 采购清单按当前瓶里的花枝列。先插上 5 枝再打开。
        pg.evaluate(ARR)
        pg.wait_for_timeout(500)
        pg.evaluate("window.__ikebana.openShop()")
        pg.wait_for_timeout(400)
        shop = pg.evaluate("""(ids) => {
          const L = window.__ikebana.shoppingList();
          const rows = (L.rows || []).filter(r => ids.includes(r.type)).map(r => ({ type: r.type, name: r.name, pending: r.pending, count: r.count }));
          const season = ids.map(id => ({ id, season: window.__ikebana.fieldOf(id, 'season'), price: window.__ikebana.fieldOf(id, 'price') }));
          return { pendingCount: L.pendingCount, pendingNames: L.pendingNames, rows, season };
        }""", IDS)
        log["shop"] = shop
        pg.screenshot(path=str(OUT / "shop.png"))
        pg.click("#shop-close")
        pg.wait_for_timeout(300)

        pg.click('#cat-tabs button[data-cat=foliage]')
        pg.wait_for_timeout(200)
        pg.evaluate("""() => { const p=document.querySelector('#panel'); const e=document.querySelector('.card[data-type="monstera"]'); if(p&&e) p.scrollTop += e.getBoundingClientRect().top - p.getBoundingClientRect().top - 8; }""")
        pg.wait_for_timeout(300)
        pg.screenshot(path=str(OUT / "library-foliage.png"))
        pg.click('#cat-tabs button[data-cat=line]')
        pg.wait_for_timeout(200)
        pg.evaluate("""() => { const p=document.querySelector('#panel'); const e=document.querySelector('.card[data-type="pussywillow"]'); if(p&&e) p.scrollTop += e.getBoundingClientRect().top - p.getBoundingClientRect().top - 8; }""")
        pg.wait_for_timeout(300)
        pg.screenshot(path=str(OUT / "library-line.png"))

        pg.evaluate("() => { const k=window.__ikebana; k.setScene('studio'); k.setVessel('suiban'); k.setWind(false); document.querySelector('#btn-clear').click(); }")
        pg.wait_for_timeout(200)
        box = pg.locator("canvas").bounding_box()

        for tid in IDS:
            spec = CLOSE[tid]
            sid = pg.evaluate("""(s) => window.__ikebana.addStem(s.type, { length: s.length, tilt: s.tilt, rot: s.rot, x: 0, z: 0, seed: s.seed })""", {**spec, "type": tid})
            pg.wait_for_timeout(400)
            pg.evaluate("window.__ikebana.select(null)")
            head = pg.evaluate("(id) => window.__ikebana.headOf(id)", sid)
            pg.evaluate("(a) => window.__ikebana.frameClose([a[0], a[1] - a[4], a[2]], a[3], [0.38, 0.5, 1])", [head[0], head[1], head[2], spec["dist"], spec["dy"]])
            pg.wait_for_timeout(700)
            pg.evaluate("window.__ikebana.renderNow()")
            pg.wait_for_timeout(200)
            raw = OUT / f"raw-{tid}.png"
            pg.locator("canvas").screenshot(path=str(raw))
            refs = by_id[tid]
            cap_name = f"{refs[0]['material']}  ·  左：模型特写    右：实拍参照"
            bits = []
            for t in refs:
                bits.append(f"{t['subject']} — {t['author']} — {t['license']} — {t['sourcePage']}")
            composite(raw, ROOT / "public" / "pilot" / refs[0]["reference"], ART / f"pilot-closeup-{tid.replace('_', '-')}.png", (cap_name, "  |  ".join(bits)))
            pg.evaluate("window.__ikebana.undo()")
            pg.wait_for_timeout(150)

        ids = pg.evaluate(ARR)
        log["arrangementIds"] = ids
        pg.wait_for_timeout(800)
        pg.evaluate("window.__ikebana.renderNow()")
        pg.wait_for_timeout(250)
        pg.locator("canvas").screenshot(path=str(ART / "pilot-arrangement.png"))
        pg.screenshot(path=str(OUT / "arrangement-page.png"))
        b.close()
    log["errs"] = errs[:20]
    (OUT / "log.json").write_text(json.dumps(log, ensure_ascii=False, indent=2, default=str))
    print("errs", errs[:8])
    print("cards", json.dumps(log["cards"], ensure_ascii=False))
    print("shop", json.dumps(log["shop"], ensure_ascii=False)[:2000])

if __name__ == "__main__":
    main()
