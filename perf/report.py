# 把 results-before.json / results-after.json 汇总成 Markdown 表（写到 stdout）
import json, os
H = os.path.dirname(os.path.abspath(__file__))
B = json.load(open(os.path.join(H, "results-before.json"))); A = json.load(open(os.path.join(H, "results-after.json")))
kb = lambda n: f"{n/1000:.1f}"
def pct(b, a): return f"{(a-b)/b*100:+.0f}%" if b else "–"
print("### 构建产物（vite build，gzip -9 实测）\n")
for lab, R in (("v3.3（之前）", B), ("v3.4（之后）", A)):
    print(f"**{lab}**\n\n| 文件 | 原始 kB | gzip kB |\n|---|---:|---:|")
    for d in R["dist"]: print(f"| {d['file']} | {kb(d['raw'])} | {kb(d['gzip'])} |")
    print()
print("### 首次加载（中位数，ms；3 次冷启动）\n")
print("| 场景 | 指标 | v3.3 | v3.4 | 变化 |\n|---|---|---:|---:|---:|")
for k in B["load"]:
    b, a = B["load"][k], A["load"].get(k)
    if not a: continue
    for m, lab in (("fcp", "FCP"), ("lcp", "LCP"), ("dcl", "DOMContentLoaded"), ("first3d", "首帧 3D（__ikebana 就绪）"), ("tbt", "长任务阻塞合计（≈TBT）"), ("jsTransfer", "首屏 JS 传输字节（gzip）"), ("jsDecoded", "首屏 JS 解压后字节")):
        bv, av = b[m], a[m]
        fmt = (lambda v: f"{v/1000:.1f} kB") if m.startswith("js") else (lambda v: f"{v}")
        print(f"| {k} | {lab} | {fmt(bv)} | {fmt(av)} | {pct(bv, av)} |")
print()
for k in A["load"]:
    files = sorted({"%s (%.1f kB)" % (j['name'], j['transfer'] / 1000) for j in A['load'][k]['jsFiles']})
    print(f"- v3.4 `{k}` 首屏下载的 JS：" + ", ".join(files))
print("\n### 每帧 draw calls（WebGL draw* 调用实数，含阴影 / 后处理 pass）与 SwiftShader 单帧耗时（仅供相对比较）\n")
print("| 设备档 | 场景 | v3.3 draws | v3.4 draws | v3.3 ms* | v3.4 ms* |\n|---|---|---:|---:|---:|---:|")
for dev in B["scenes"]:
    for sc in B["scenes"][dev]:
        b = B["scenes"][dev][sc]; a = A["scenes"].get(dev, {}).get(sc, {})
        print(f"| {dev} | {sc} | {b['draws']} | {a.get('draws','–')} | {b['renderMs']} | {a.get('renderMs','–')} |")
