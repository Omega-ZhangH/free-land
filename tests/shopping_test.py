# v3.0-B 真实花材对照 + 采购清单测试（需先 npm run build && npm run preview -- --port 4179）
from playwright.sync_api import sync_playwright
import json, re, base64, sys
from pathlib import Path
import os as _os, tempfile as _tf
ROOT=Path(__file__).resolve().parents[1]
OUT=_os.environ.get("IKB_OUT", _os.path.join(_tf.gettempdir(),"ikb"))+"/"; _os.makedirs(OUT, exist_ok=True)
BASE=_os.environ.get("IKB_BASE","http://localhost:4179/")
ARGS=["--no-sandbox","--use-angle=swiftshader","--enable-unsafe-swiftshader","--ignore-gpu-blocklist"]
res={}
def ok(name, cond, info=""):
    res[name]=("PASS" if cond else "FAIL")+(" "+str(info) if info else "")
    print(name, res[name], flush=True)
def attach(pg):
    errs=[]; reqs=[]
    pg.on("console", lambda m: errs.append(f"{m.type}: {m.text}") if m.type in ("error","warning") else None)
    pg.on("pageerror", lambda e: errs.append("PAGEERR "+str(e)))
    pg.on("request", lambda r: reqs.append(r.url))
    return errs, reqs
def vis(pg, sel): return pg.evaluate(f"!document.querySelector('{sel}').classList.contains('hidden')")

with sync_playwright() as p:
    b=p.chromium.launch(executable_path="/usr/bin/google-chrome", args=ARGS)
    ctx=b.new_context(viewport={"width":1440,"height":900}, accept_downloads=True)
    ctx.grant_permissions(["clipboard-read","clipboard-write"], origin=BASE.rstrip('/'))
    pg=ctx.new_page(); errs,reqs=attach(pg)
    pg.goto(BASE+"?quality=low"); pg.wait_for_function("window.__ikebana && __ikebana.flowerData()", timeout=90000); pg.wait_for_timeout(600)
    E=pg.evaluate
    E("localStorage.removeItem('zhujian.priceOverride.v1')")
    data=json.load(open("public/flower-data.json", encoding="utf-8"))
    F=data["flowers"]

    # ---- 1. 数据文件：每个字段要么有来源+访问日期，要么为「待确认」
    bad=[]
    for t,fl in F.items():
        for k in ("season","price","vaseLife","care"):
            f=fl[k]
            if f["value"]!="待确认" and not (f.get("source","").startswith("http") and f.get("accessed")): bad.append((t,k))
    ok("data_fields_sourced_or_pending", not bad, bad)
    # v3.0-D：合并补充数据后，只有绣球 / 莲花 / 莲蓬 的季节有（新闻）来源，其余仍待确认
    # v3.1：马蹄莲 4 个颜色条目（ikebana-codex 补充，花卉网来源）也有季节
    # PR-B：百合三条（lily / lily_yellow / lily_white）补了低质量来源的两季供货说明
    ok("data_seasons_sourced_only_known", {t for t,fl in F.items() if fl["season"]["value"]!="待确认"} <= {"hydrangea","lotusflower","lotuspod","calla_yellow","calla_pink","calla_purple","calla_winered","lily","lily_yellow","lily_white"}, [t for t,fl in F.items() if fl["season"]["value"]!="待确认"])
    # v3.1：app 花材 id 经 meta.appAliases（mrose→rose、bird→strelitzia）对应到数据条目
    AL=data["meta"].get("appAliases",{}); APP={AL.get(k,k) for k in (E("Object.keys(__ikebana.PLANTS||{})") or [])}
    ok("data_new_flowers_hidden", all(fl.get("inApp") is False for t,fl in F.items() if t not in APP) and all(F[t].get("inApp") is True for t in APP) and any(fl.get("inApp") is False for fl in F.values()))
    ok("data_covers_all_plants", bool(APP) and APP<=set(F.keys()), sorted(APP-set(F.keys())))

    # v3.0-D：价格功能暂不上线（src/features.js FEATURES.showPrices=false）——以下断言价格全部隐藏
    ok("flag_prices_off", E("__ikebana.features && __ikebana.features.showPrices")==False)
    noprice=lambda s: ('¥' not in s) and ('参考价' not in s) and ('单价' not in s) and ('合计' not in s) and ('小计' not in s)
    # ---- 2. 花材卡片 ⓘ → 信息卡
    # 主花里玫瑰 / 百合是分组卡（.card-family），本身没有 ⓘ；品种卡收在分组里，默认不在 DOM 中
    n=E("document.querySelectorAll('#cards .card:not(.card-family) .info-btn').length"); ok("info_btn_on_cards", n>0 and n==E("document.querySelectorAll('#cards .card:not(.card-family)').length"), n)
    ok("info_btn_title_no_price", '参考价' not in E("document.querySelector('#cards .info-btn').title"))
    before=E("__ikebana.state.stems.length")
    pg.click('#cards .card .info-btn')
    ok("info_btn_no_add_stem", E("__ikebana.state.stems.length")==before)
    ok("info_modal_open", vis(pg,'#info-modal'))
    # 待确认字段收在折叠的 details 里，innerText 读不到；textContent 仍包含季节 / 瓶插 / 处理要点
    txt=E("document.querySelector('#info-body').textContent")
    ok("info_has_fields", all(k in txt for k in ("上市季节","瓶插","处理要点")), txt[:120])
    ok("info_no_price_row", noprice(txt) and '参考价格区间' not in txt, txt[:200])
    ok("info_marks_pending", E("document.querySelectorAll('#info-body .pending').length")>=1)
    pg.click('#info-close'); ok("info_close", not vis(pg,'#info-modal'))
    # rose 信息卡：仍有来源链接，但不显示 0.75 元等价格
    E("__ikebana.openInfo('rose')"); rt=E("document.querySelector('#info-body').innerText")
    ok("info_rose_sources_no_price", E("document.querySelectorAll('#info-body a[href^=\"http\"]').length")>=1 and '0.75' not in rt and noprice(rt), rt[:200])
    pg.click('#info-close')
    # 纯价格口径提醒（小菊 = 小雏菊同一份报价）随价格隐藏
    E("__ikebana.openInfo('chrysanthemum')"); ok("info_price_note_hidden", '小雏菊' not in E("document.querySelector('#info-body').innerText")); pg.click('#info-close')

    # ---- 3. 选中枝的面板信息
    E("document.querySelector('#btn-clear').click()")
    add=lambda t: E(f"__ikebana.addStem('{t}',{{length:30,tilt:20,rot:90,x:0,z:0}})")
    r1=add('rose'); add('rose'); add('rose'); add('hydrangea'); add('azalea'); add('azalea')
    E(f"__ikebana.select({r1})"); pg.wait_for_timeout(200)
    si=E("document.querySelector('#sel-info').innerText")
    ok("sel_info_visible", vis(pg,'#sel-info') and '玫瑰' in si)
    ok("sel_info_no_price", noprice(si) and '瓶插' in si, si)
    ok("sel_info_pending_season", E("document.querySelectorAll('#sel-info .pending').length")>=1)
    E("document.querySelector('#sel-info-more').click()"); ok("sel_info_more_opens_card", vis(pg,'#info-modal')); pg.click('#info-close')

    # ---- 4. 采购清单：花材 + 枝数 + 季节 / 瓶插，无价格 / 小计 / 合计
    L=E("__ikebana.shoppingList()")
    rows={r['type']:r for r in L['rows']}
    ok("shop_counts", rows['rose']['count']==3 and rows['hydrangea']['count']==1 and rows['azalea']['count']==2 and L['stems']==6 and L['kinds']==3, {k:v['count'] for k,v in rows.items()})
    # 价格数据与计算仍在（开关打开即恢复），只是不显示
    exp_min=3*F['rose']['price']['perStemMin']+F['hydrangea']['price']['perStemMin']
    ok("shop_price_math_intact", abs(L['totalMin']-exp_min)<1e-6 and L['pendingCount']==1)
    mini=E("document.querySelector('#shop-mini').innerText")
    ok("shop_mini_no_price", '6 枝' in mini and noprice(mini) and '估算' not in mini, mini)
    pg.click('#btn-shop'); ok("shop_modal_open", vis(pg,'#shop-modal'))
    ok("shop_table_rows", E("document.querySelectorAll('#shop-rows tr').length")==3)
    head=E("document.querySelector('#shop-table thead').innerText")
    ok("shop_head_no_price", '上市季节' in head and '瓶插' in head and noprice(head), head)
    body=E("document.querySelector('#shop-modal .modal-card').innerText")
    ok("shop_modal_no_price", noprice(body) and '玫瑰' in body, body[:300])
    ok("shop_no_price_inputs", E("document.querySelectorAll('#shop-modal .price-in').length")==0)
    ok("shop_total_hidden", E("document.querySelector('#shop-modal .shop-total').offsetParent===null") and E("document.querySelector('#shop-note').offsetParent===null"))
    ok("shop_row_shows_pending", E("document.querySelectorAll('#shop-rows .pending').length")>=1)
    ok("shop_section_hint_no_price", '参考价' not in E("document.querySelector('#shop-sec-hint').innerText"))
    # 自填单价的 localStorage 键与 API 保留不变（界面不显示）
    E("__ikebana.setPriceOverride('azalea','5')")
    ok("override_key_unchanged", json.loads(E("localStorage.getItem('zhujian.priceOverride.v1')") or '{}').get('azalea')==5)
    ok("override_not_shown", noprice(E("document.querySelector('#shop-modal .modal-card').innerText")) and '自填' not in E("document.querySelector('#shop-modal .modal-card').innerText"))
    E("__ikebana.setPriceOverride('azalea','')")

    # ---- 6. 导出文字（剪贴板 + .txt）：不含价格
    t=E("__ikebana.shopText()")
    ok("text_content", '玫瑰 × 3 枝' in t and '待确认' in t and '瓶插' in t and '上市季节' in t, t[:200])
    ok("text_no_price", noprice(t) and '元' not in t, t)
    pg.click('#shop-copy'); pg.wait_for_timeout(300)
    clip=E("navigator.clipboard.readText()")
    ok("copy_to_clipboard", '采购清单' in clip and '× 3 枝' in clip and noprice(clip), clip[:60])
    with pg.expect_download() as d: pg.click('#shop-txt')
    path=d.value.path(); body=open(path,encoding='utf-8-sig').read()
    ok("download_txt", d.value.suggested_filename.endswith('.txt') and '× 2 枝' in body and noprice(body), d.value.suggested_filename)

    # ---- 7. 导出 PNG（列为 花材/枝数/上市季节/瓶插天数，无合计）
    with pg.expect_download() as d: pg.click('#shop-png')
    fn=d.value.suggested_filename; raw=open(d.value.path(),'rb').read()
    ok("download_png", fn.endswith('.png') and raw[:8]==b'\x89PNG\r\n\x1a\n' and len(raw)>20000, (fn,len(raw)))
    open(OUT+"shop-export.png","wb").write(raw)

    # ---- 8. 「发给工作室」占位：只弹窗，不发请求
    n0=len(reqs); pg.click('#shop-studio'); pg.wait_for_timeout(500)
    msg=E("document.querySelector('#studio-modal').innerText")
    ok("studio_dialog", vis(pg,'#studio-modal') and '尚未接通' in msg and '不会发送' in msg, msg[:60])
    newreq=[u for u in reqs[n0:] if not u.startswith('data:') and not u.startswith('blob:')]
    ok("studio_no_network", not newreq, newreq)
    pg.click('#studio-ok'); ok("studio_close", not vis(pg,'#studio-modal'))
    pg.click('#shop-close')
    ok("desktop_no_console_errors", not errs, errs[:10])
    ctx.close()

    # ---- 9. 手机：抽屉「作品」页打开采购清单
    mc=b.new_context(viewport={"width":390,"height":844}, device_scale_factor=2, is_mobile=True, has_touch=True, user_agent="Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1")
    pg=mc.new_page(); errs,reqs=attach(pg); E=pg.evaluate
    pg.goto(BASE+"?demo=1"); pg.wait_for_function("window.__ikebana && __ikebana.flowerData()", timeout=90000); pg.wait_for_timeout(800)
    pg.tap('#panel-nav button[data-tab="flowers"]')
    pg.tap('#cards .card .info-btn'); ok("mobile_info_card", vis(pg,'#info-modal')); pg.tap('#info-close')
    pg.tap('#panel-nav button[data-tab="works"]')
    ok("mobile_shop_mini", E("document.querySelector('#shop-mini').offsetParent!==null") and '枝' in E("document.querySelector('#shop-mini').innerText"))
    pg.tap('#btn-shop2'); pg.wait_for_timeout(300)
    ok("mobile_shop_open", vis(pg,'#shop-modal') and E("document.querySelectorAll('#shop-rows tr').length")>=3)
    box=E("(()=>{const r=document.querySelector('#shop-modal .modal-card').getBoundingClientRect();return [r.left,r.right,innerWidth]})()")
    ok("mobile_shop_fits", box[0]>=-1 and box[1]<=box[2]+1, box)
    ok("mobile_no_overflow", E("document.documentElement.scrollWidth<=innerWidth"))
    pg.tap('#shop-studio'); ok("mobile_studio", vis(pg,'#studio-modal')); pg.tap('#studio-ok')
    ok("mobile_no_console_errors", not errs, errs[:10])
    b.close()

fails=[k for k,v in res.items() if v.startswith("FAIL")]
print(f"\n{len(res)-len(fails)}/{len(res)} passed", "FAILS:"+",".join(fails) if fails else "")
sys.exit(1 if fails else 0)
