# v3.0-C′ 资源泄漏回归测试（renderer.info.memory）
# 用法：npm run build && npm run preview -- --port 4179；python3 tests/leak_test.py
# 环境变量：IKB_BASE（默认 http://localhost:4179/）
from playwright.sync_api import sync_playwright
import os, sys
BASE=os.environ.get("IKB_BASE","http://localhost:4179/")
ARGS=["--no-sandbox","--use-angle=swiftshader","--enable-unsafe-swiftshader","--ignore-gpu-blocklist"]
VESSELS=['bamboo','tallbamboo','ceramic','suiban','basket','glass','meiping','guanyin']
TYPES=['rose','hydrangea','orchid','gypsophila','branch','camellia']
fails=0
def ok(name, cond, info=""):
    global fails
    if not cond: fails+=1
    print(name, "PASS" if cond else "FAIL", info, flush=True)

# 一轮“搅动”：换器皿 / 加删枝 / 模板开关 / 水位 / 画质 / 选中（gizmo）/ 重叠警告 / 挑战，最后回到同一状态
CYCLE="""async () => {
  const k = window.__ikebana, clear = () => document.querySelector('#btn-clear').click();
  for (const v of %s) {
    k.setVessel(v); clear();
    for (const t of %s) k.addStem(t, { length: 26, tilt: 20, rot: 40, x: 0, z: 0 });
    const ids = k.state.stems.map(s => s.id); k.select(ids[0]); k.select(ids[2]);
    k.setTemplate('rishin'); k.demoThree(); k.setTemplate('triangle'); k.setTemplate('goblet_crescent'); k.setTemplate('lotus_suiban'); k.setTemplate('');
    if (v === 'meiping' || v === 'guanyin') { for (const g of ['yingqing', 'jilan', 'qinghua']) { k.setGlaze(g); k.renderNow(); } }
    if (v === 'glass') { for (const f of [0.1, 0.5, 0.9, 0.3]) k.setWater(f); }
    k.renderNow();
  }
  k.applyQuality('low'); k.renderNow(); k.applyQuality('high'); k.renderNow(); k.applyQuality('medium');
  k.startChallenge(); k.setTemplate('');
  k.setVessel('bamboo'); clear(); k.loadDemo('bamboo'); k.select(null); k.setWater(0.6);
  await new Promise(r => setTimeout(r, 300));
  return k.renderNow();
}""" % (VESSELS, TYPES)

def run(p, label, ctx_kw):
    b=p.chromium.launch(executable_path="/usr/bin/google-chrome", args=ARGS)
    pg=b.new_context(**ctx_kw).new_page(); errs=[]
    pg.on("console", lambda m: errs.append(f"{m.type}: {m.text}") if m.type=="error" else None)
    pg.on("pageerror", lambda e: errs.append("PAGEERR "+str(e)))
    pg.goto(BASE+"?quality=medium&demo=1"); pg.wait_for_function("window.__ikebana", timeout=90000)
    pg.evaluate("__ikebana.texturesReady()"); pg.wait_for_timeout(800)
    for _ in range(2): base=pg.evaluate(CYCLE)          # 预热两轮（着色器/缓存/纹理首建）
    mems=[pg.evaluate(CYCLE) for _ in range(4)]
    g=[m['geometries'] for m in mems]; t=[m['textures'] for m in mems]
    print(label, "baseline", base, "after", mems[-1], flush=True)
    ok(f"{label}_geometries_stable", max(g)-base['geometries']<=2 and g[-1]<=base['geometries']+2, f"{base['geometries']} -> {g}")
    ok(f"{label}_textures_stable", max(t)-base['textures']<=1 and t[-1]<=base['textures']+1, f"{base['textures']} -> {t}")
    ok(f"{label}_object_count", pg.evaluate("__ikebana.objectCount()")==len(pg.evaluate("__ikebana.state.stems")))
    ok(f"{label}_no_console_errors", not errs, errs[:3])
    b.close()

with sync_playwright() as p:
    run(p, "desktop", dict(viewport={"width":1440,"height":900}))
    run(p, "mobile", dict(viewport={"width":390,"height":844}, is_mobile=True, has_touch=True, device_scale_factor=2))
print("RESULT", "PASS" if fails==0 else f"{fails} FAIL"); sys.exit(1 if fails else 0)
