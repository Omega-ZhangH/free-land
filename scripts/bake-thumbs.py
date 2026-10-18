# 构建时离线生成程序花材缩略图到 public/thumbs/。
# 用法：npm run build && npx vite preview --port 4179
#       IKB_BASE=http://127.0.0.1:4179/ python3 scripts/bake-thumbs.py
# 页面要带 ?bakeThumbs=1（脚本自己加）。平时打开页面不会跑这段渲染。
import base64, os
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "public" / "thumbs"
OUT.mkdir(parents=True, exist_ok=True)
BASE = os.environ.get("IKB_BASE", "http://127.0.0.1:4179/")
ARGS = ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=ARGS)
    page = browser.new_page(viewport={"width": 800, "height": 600})
    page.goto(BASE + "?bakeThumbs=1", wait_until="domcontentloaded", timeout=120000)
    page.wait_for_function("window.__ikebana", timeout=90000)
    page.wait_for_function("window.__bakedThumbs && Object.keys(window.__bakedThumbs).length > 10", timeout=180000)
    data = page.evaluate("() => window.__bakedThumbs")
    browser.close()

for key, url in data.items():
    raw = base64.b64decode(url.split(",", 1)[1])
    path = OUT / f"{key}.png"
    path.write_bytes(raw)
    print(key, len(raw))
print("wrote", len(data), "thumbs to", OUT)
