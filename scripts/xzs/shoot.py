# 新中式花材 PR 截图：每个 id 出正面 / 侧面渲染，与参考实拍左右拼成一张。
# 用法：npx vite --port 5197 &  然后  python3 scripts/xzs/shoot.py
import os, sys, json
from pathlib import Path
from playwright.sync_api import sync_playwright
from PIL import Image
ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'pr-assets' / 'xinzhongshi'; OUT.mkdir(parents=True, exist_ok=True)
REF = Path(os.environ.get('XZS_REF', '/tmp/xzs-ref'))
BASE = os.environ.get('XZS_BASE', 'http://localhost:5197/scripts/xzs/render.html')
IDS = sys.argv[1:] or ['amaranthus_green', 'gentian', 'spider_chrysanthemum', 'siberia_double']
COLOR = {'siberia_double': '%23eef3da'}  # 重瓣百合用新加的「白绿」色
ARGS = ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]
info = {}
with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=ARGS)
    pg = b.new_page(viewport={"width": 600, "height": 800})
    for i in IDS:
        for v in ['front', 'side']:
            for crop in ['', 'head']:
                pg.goto(f"{BASE}?id={i}&view={v}&crop={crop}&color={COLOR.get(i, '')}", timeout=120000)
                pg.wait_for_function("window.__done", timeout=120000)
                info[i] = pg.evaluate("window.__done")
                pg.locator('#c').screenshot(path=str(OUT / f"{i}-{v}{'-head' if crop else ''}.png"))
    b.close()
for i in IDS:
    ims = [Image.open(OUT / f"{i}-{n}.png").convert('RGB') for n in ['front', 'side', 'front-head']]
    ref = REF / f"{i}.jpg"
    if ref.exists():
        r = Image.open(ref).convert('RGB'); r = r.resize((int(r.width * 800 / r.height), 800)); ims = [r] + ims
    W = sum(m.width for m in ims); out = Image.new('RGB', (W, 800), (46, 50, 54)); x = 0
    for m in ims: out.paste(m, (x, 0)); x += m.width
    out.save(OUT / f"{i}-compare.jpg", quality=88)
print(json.dumps(info, ensure_ascii=False))
