# 新中式花器/配花 PR 对比图：左 实拍局部 / 中 正面 / 右 侧面 → pr-assets/xinzhongshi-vessels/<id>_compare.png
# 用法：npx vite --port 5198 &  然后  python3 scripts/xzv/shoot.py [id ...]
import os, sys, json
from pathlib import Path
from playwright.sync_api import sync_playwright
from PIL import Image, ImageDraw, ImageFont
ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'pr-assets' / 'xinzhongshi-vessels'; RAW = Path('/tmp/xzv-raw'); RAW.mkdir(exist_ok=True)
A = os.environ.get('XZV_REF', '/home/box/sand-data/agents/080553ce-0326-4954-bdb2-d89f8f72daaf/attachments/')
Q, G, J = [A + n for n in ['f88b91a0b0ea5556bd3020941186bb797dd796d3466b1881a3c3963169176c63.png', 'cffb803d33782aec7e3287c50b99ae423d4ce27b5f70859e3056004780f5be44.png', '4effc36dc64dbccd3b0766c004016bbaa1316c704dac229f7e147f9a5083ae9f.png']]
CROPS = {'qinghua_guan': (Q, (1220, 1340, 1620, 1840)), 'frosted_cone': (G, (1240, 1380, 1500, 1740)), 'green_qinghua_guan': (J, (1260, 1380, 1620, 1660)),
         'scabiosa_pod': (G, (1560, 1110, 1740, 1290)), 'weeping_sprig': (G, (1090, 1240, 1420, 1720)), 'white_spray': (G, (1020, 940, 1380, 1320))}
BASE = os.environ.get('XZV_BASE', 'http://localhost:5198/scripts/xzv/render.html')
ARGS = ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]
IDS = sys.argv[1:] or list(CROPS)
info = {}
with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=ARGS)
    pg = b.new_page(viewport={"width": 600, "height": 800})
    for i in IDS:
        for v in ['front', 'side']:
            pg.goto(f"{BASE}?id={i}&view={v}" + ('&stems=1' if i == 'frosted_cone' else ''), timeout=120000)
            pg.wait_for_function("window.__done", timeout=180000)
            info[i] = pg.evaluate("window.__done")
            pg.locator('#c').screenshot(path=str(RAW / f"{i}_{v}.png"))
    b.close()
try: font = ImageFont.truetype('/usr/share/fonts/opentype/noto/NotoSerifCJK-Bold.ttc', 22)
except Exception: font = ImageFont.load_default()
for i in IDS:
    src, box = CROPS[i]; h = 640
    ref = Image.open(src).convert('RGB').crop(box); ref = ref.resize((int(ref.width * h / ref.height), h), Image.LANCZOS)
    f, s = [Image.open(RAW / f"{i}_{v}.png").convert('RGB').resize((480, 640)) for v in ['front', 'side']]
    im = Image.new('RGB', (ref.width + 980, h + 36), (20, 20, 20)); d = ImageDraw.Draw(im); x = 0
    for lab, pimg in [('参考原图局部', ref), ('渲染 正面', f), ('渲染 侧面', s)]:
        im.paste(pimg, (x, 36)); d.text((x + 8, 6), lab, fill=(240, 240, 240), font=font); x += pimg.width + 10
    im.save(OUT / f"{i}_compare.png")
print(json.dumps(info, ensure_ascii=False))
