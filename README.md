# 自由兰 Free Land · 3D 插花练习 v3.4（草案）

一个单页静态网站，用 Three.js（r169）在浏览器里练习插花的**结构与比例**：选器皿、插花枝、调长度/倾斜/朝向，按 池坊 / 小原流 / 西式 模板做 主枝·副枝·客枝 练习并实时评分。风格偏云南花材与竹、藤、干花工作室：木桌、亚麻垂布、竹筒与藤篮。

> **本地为 v3.0-C′（评审修复，基于 v3.0-B；尚未部署、未提交）。线上仍是 v3.0-A。** v3.0-B 备份在 `../cyber-ikebana-3d-v3b-backup/`（不含 node_modules/dist）。
>
> **v3.0-A 已上线**：https://cyber-ikebana.zeabur.app （2026-10-10 18:06 台北时间部署，Zeabur deployment `6aca0df0c0a5252069b823c3`，状态 RUNNING，线上 JS 为 `assets/index-CI-9M7J7.js`）。v3.0-A 完整备份在 `../cyber-ikebana-3d-v3a-backup/`（不含 node_modules/dist），v2.1 备份在 `../cyber-ikebana-3d-v2.1-backup/`，v1 备份在 `../cyber-ikebana-3d-v1-backup/`。

截图（v3.0-C′）：`v3c-fix-overview.png`（桌面 · 自然倾倒示例）、`v3c-fix-glass.png`（玻璃瓶 + 立真模板）、`v3c-fix-mobile.png`（390×844 手机）。

截图（v3.0-B）：`v3b-info.png`（花材信息卡）、`v3b-shopping.png`（采购清单）、`v3b-mobile.png`（手机 · 采购清单）。

截图（v3.0-A）：`v3a-overview.png`（自然倾倒 + 花头下垂）、`v3a-bend.png`（选中花枝 · 弯度滑块 + 茎中段控制点）、`v3a-stability.png`（重心偏出警告 + 玻璃瓶水位）、`v3a-mobile.png`（390×844 手机）。

旧截图：`v2.1-height.png`（桌面 · 高度控件 + 3D 高度手柄 + 整体高度）、`v2.1-mobile.png`（手机抽屉 · 高度控件）、`v2-overview.png`（整体）、`v2-closeup-1.png`（玫瑰 / 绣球近景）、`v2-closeup-2.png`（山茶 / 蝴蝶兰 / 小菊近景）、`v2-mobile.png`（390×844 手机）。

## 运行

```bash
npm install
npm run dev        # 开发模式
npm run build      # 输出到 dist/（相对路径，可放任意静态托管）
npm run preview    # 本地预览 dist/
npm run test:unit  # Node 单元测试（node --test tests/unit/，无需浏览器）
```

URL 参数：`?seed=N`（固定随机种子：新枝落点 / 挑战抽签 / 枝条形态；自动化浏览器 `navigator.webdriver` 下默认 20261010）、`?demo=1`（示例作品，另有 `?demo=closeup` / `?demo=closeup2`）、`?vessel=bamboo|tallbamboo|ceramic|suiban|basket|glass`、`?quality=high|medium|low`、`?light=morning|afternoon|night`、`?tpl=rishin|keisha|triangle|lshape|crescent`、`?wind=1`。
调试钩子 `window.__ikebana`（v1 的字段仍在，另加 `setVessel / update / setTemplate / demoThree / startChallenge / wallClearance / saveWork / exportJSON / postcard / renderImage / texturesPending` 等；v3.0-B 加 `flowerData / fieldOf / shoppingList / shopText / shopPNG / openShop / openInfo / setPriceOverride`；v3.0-C′ 加 `seed / pickAt(x,y) / deleteWork / renderNow() / memory() / loopStats() / objectCount()`，`screenOf(id, k)` 可传 0–1 的枝上位置）。

测试（v3.0-C′）：

```bash
npm run test:unit                          # tests/unit/*.test.mjs：物理（下垂/稳定性/零质量保护/插入采样）、模板匹配与评分（含穷举最优对照）、设置解析、作品格式、种子、噪声缓存上限
npm run build && npm run preview -- --port 4179 &   # 浏览器套件需要预览服务
python3 tests/e2e_test.py                  # 主流程（桌面 1440×900 + 手机 390×844 触控）
python3 tests/height_test.py               # 高度控件
python3 tests/physics_test.py              # 物理手感
python3 tests/shopping_test.py             # 花材信息 + 采购清单
python3 tests/v32_test.py                  # v3.2：默认微缩展台 / 四种底座 / 场景切换 / 未知器皿 / 扫描花懒加载 + 水下剥叶 + 花头 + 插点（npm run test:v32）
python3 tests/leak_test.py                 # 资源泄漏回归：反复换器皿/加删枝/模板/水位/画质后 renderer.info.memory 不增长（npm run test:leak）
python3 tests/screenshots_v3c.py [base_url] [out_prefix]   # v3c-fix-*.png
```

环境变量：`IKB_BASE`（被测地址，默认 `http://localhost:4179/`）、`IKB_OUT`（测试截图/下载输出目录，默认系统临时目录下 `ikb/`）。测试脚本不再含硬编码绝对路径。

旧说明：端到端测试脚本：`tests/e2e_test.py`、`tests/height_test.py`（v2.1 高度控件，桌面 + 手机触控）、`tests/physics_test.py`（v3.0-A 物理手感，桌面 + 手机触控）、`tests/shopping_test.py`（v3.0-B 花材信息 + 采购清单）（Playwright + 本机 Chrome，需先 `npm run preview -- --port 4179`），`tests/screenshots.py` 生成 v2 截图，`tests/screenshots_v3a.py` 生成 v3a 截图，`tests/screenshots_v3b.py` 生成 v3b 截图。

## v3.4 草案（2026-10-12）· P0：性能基线 + 首屏拆包 + 手机降级 + 触控 + 意向卡（仅本地，未部署）

- **`?fps` 统计角标**：URL 带 `?fps` 时右下角（手机右上）显示 FPS / 每帧 CPU 提交 ms / draw calls / 三角形 / 画质 / 像素比 / 阴影贴图 / 后处理 pass。按需渲染，静止时显示「空闲」；`?fps=live` 让每帧都渲染（测持续帧率）。不带参数时不下载这段代码、界面不变（`src/app/fps-badge.js`，懒加载）。
- **首屏拆包**（`vite.config.js`）：three 核心单独 vendor chunk；花材库（程序建模 + 照片模板 + 贴图生成）单独 chunk；后处理（EffectComposer / GTAO / Bokeh / SMAA / Output / 调色）挪到 `src/stage/post.js` 懒加载，只在展台高档才下载（手机默认档完全不下载）；扫描花加载器仍是懒 chunk；意向卡、`?fps` 都是用到才加载。入口 JS 1,000 kB → 约 239 kB。数字见 `perf/baseline.md`。
- **手机后处理降级**（`src/app/scene-prefs.js` `stageCapsFor`，`src/app/util.js` `isMobileGpu`）：触屏为主指针且屏幕短边 ≤ 1024 px 时，即使手动选「高」，展台也不跑 GTAO 与景深（两者都要把整个场景再画一遍），保留 SMAA 与奶油调色；展台与工作室的阴影贴图都封顶 1024；渲染像素比「高」「中」都封顶 1.5（`pixelRatioCapFor`，桌面仍是 2 / 1.5 / 1）。桌面（鼠标）完全不变。`?mobilegpu=0|1` 可强制。
- **触控**（`src/app/interaction.js`）：单指转视角、双指捏合缩放；按在花枝 / 手柄上拖动时相机不动，第二根手指不会接管；先在空白处转视角、第二根手指落在花枝上会变成双指缩放而不是拖花枝；轻点花枝的抖动容差放宽（不会挪动）。`tests/touch_v34_test.py` 用 Chromium 多点触控模拟验收（含在画布上竖滑 / 捏合时页面不滚动、不缩放）。
- **意向卡**（`src/app/intent-card.js`，顶栏「生成意向卡」/ 手机「意向卡」，作品页也有入口）：作品图 + 花材 / 器皿清单（复用采购清单数据，`FEATURES.showPrices=false` 时不出现任何价格）+ 自由兰 Free Land 品牌 + 工作室微信二维码区。二维码图片固定从 `public/wechat-qr.png` 读取，配置在 `src/brand-config.js`；现在是标明「工作室微信二维码（待提供）」的占位图，拿到真实二维码后覆盖该文件并把 `wechatQrPending` 改为 false。不联网、不下单、不支付。
- 测量脚本：`perf/measure.py`（无头 Chromium + SwiftShader，iPhone 13 模拟 + 4× CPU 节流 + Slow 4G），结果 `perf/results-*.json`，汇总 `perf/baseline.md`。盒子没有真 GPU，FPS / GPU 时间均为「待确认（需真机）」。
- 截图：`shots/v3.4/`（`tests/screenshots_v34.py`，桌面 1280×800、手机 390×844，均 2× 设备像素比）。

## v3.2 合并（2026-10-11）· 微缩展台默认首屏 + 3D 扫描花（仅本地，未部署）

- **微缩展台（默认首屏）**：`src/stage/`（展台模块原样拷入：无缝背景、灯光、四种底座 原木 / 竹排 / 石板 / 苔藓、接触阴影；高画质走 GTAO + 景深 + SMAA 合成）。宿主胶水在 `src/app/stage-host.js`：器皿放在底座顶面（底座顶 = y 0；器皿太粗时底座等比放大），主光阴影视锥按整束花扩大；不用展台的鼠标倾斜与风（`setTilt(false)`、`setWind(0)`），光线跟随原「光线」设置。「场景」面板可切回原来的「工作室木桌」，选择存在独立的 `zhujian.scene.v1`（损坏 / 未知值回退微缩展台 + 原木）。URL：`?scene=miniature|studio`、`?plinth=wood|bamboo|slate|moss`。展台画质：app 画质「高」→ 展台 high，其余（含手机默认）→ low。
- **3D 扫描花材**：`台湾百合`（Lilium formosanum 扫描，`public/scans/taiwan-lily.glb`）与 `小菊`（c-indicum 扫描，`c-indicum.glb`），卡片带「3D 扫描」标签；原程序建模的「百合」「小菊」保留并标「程序建模」。GLB + basis 转码器懒加载（第一次加入该花材才请求，加载器单独成块 `loadScanStem-*.js`），加载前显示半透明占位。
  - 对齐：剪口 → 入口那一段的弦转到竖直（百合茎在花颈下最多偏轴约 4.2 cm，否则插进窄口瓶会穿壁）。
  - 枝长范围由扫描本身决定（花颈以上不能伸长）：剪口不低于瓶底 / 剑山针座；能做到时剪口在水面以下（1.5 cm 或水柱一半）。高瓶水少时提示「加水」。
  - 剥叶 = 所选器皿的实际水位：加载器按枝轴剥（`stripBelowCm`），再按变形后的真实顶点与当前倾斜复核一次（叶尖仍低于水面的也摘掉）；侧花头连同花梗同理，主花头永不摘。
  - 花头大小、着色（natural 着色保留扫描明暗；「扫描原色」= 不着色）沿用 v3.1 花头面板。
  - 未知数据（季节、瓶插天数、价格、处理要点、物理手感参数）一律「待确认」，物理用通用默认值并在面板注明；c-indicum 是否就是花市「小菊」同一商品：待确认（alias-decisions.json 无此条）。
- **修复**：`setVessel` 遇到未知器皿名不再崩溃（回退当前 / 默认器皿并提示，`__ikebana.setVessel` 返回 false、不留撤销步）。扫描 GLB 是交错顶点，实例化时先解交错，否则弯曲变形会写坏顶点。
- **复审修正（首屏 / 玻璃瓶）**：
  - 展台首屏用 stage 的 hero 机位：长焦 fov 17.5（竖屏 22）、俯角 23°（竖屏 24°）、方位 26° 的四分之三侧视，器皿放大、略偏下，看得到底座台面和瓶影（`heroPose`，`src/app/scene-prefs.js`）。正面 / 侧面 / 俯视按钮在展台里走同一套取景，回工作室恢复 fov 32 正视。花束长高超出取景时（未手动转视角）自动拉远。顺带修了 v3.1 起视角按钮没绑定点击的问题。
  - 展台光线与后期按 INTEGRATION.md：展台有自己的光线偏好（默认午后，`?light=` 可指定，光线按钮在展台里只改展台，不动工作室光线；作品保存当前生效的光线）。画质「中」在桌面用 stage 高档（GTAO + 景深 + SMAA + 奶油调色），手机用低档；风随「微风」开关。
  - 瓶内花枝不再穿出瓶壁：扫描枝按瓶内段实际最大半径（`wallR`）求贴壁 / 倾斜，瓶内段长度固定为扫描真实长度（不再被求解器缩短后仍按全长显示）；瓶口以下的扫描叶片 / 侧花头摘除；最后对瓶口以下的主茎顶点做几何夹紧（`scanWallClamp`，留 0.08 cm）。测试：`g_d06_*`、`g_random_scan_no_wall_crossing`。
  - 透过玻璃看到的瓶内茎用「水下」材质：比茎色浅、降饱和、偏灰绿，不再是黑色。
  - 截图脚本等花卡缩略图全部加载完（`__ikebana.thumbsReady`）再拍。
- **测试**：`tests/unit/v32.test.mjs`（场景偏好、枝长 / 剥叶数学、扫描花数据与 GLB 元数据、占位构建、index.html 版本与默认场景）；`tests/v32_test.py`（浏览器）。截图：`tests/screenshots_v32.py` → `shots-v3.2/`（DPR 2）。
- **已知限制**：扫描枝长可调范围窄（受花颈与水位限制）；扫描花的瓶内段不画程序化插入圆柱（与展台 demo 一致）；底座放大（k>1）时地面阴影淡出范围按原尺寸；主包约 970 kB（展台合成通道打在主包里，超 800 kB 提示）。

## v3.1 合并（2026-10-11）· 新花材 + 花头面板 + 插点 + 养护文案（仅本地，未部署）

- **新花材 7 种**（`src/flowers-next.js`，来自 agent bc-1a982318 v3 修订）：百合、多色玫瑰（含双色）、康乃馨、雏菊、多头玫瑰、鹤望兰、马蹄莲。`PLANTS` 字面量仍是原 17 种，随后 `Object.assign(PLANTS, FLOWERS)`；`BASE_PLANTS` 是原 17 种快照。宿主 `buildPlant` 先建花、再 `setHeadScale`，然后把嵌套花头组压平到根上（`flattenPlant`），因为形变只烘焙每个网格的本地矩阵。
- **花头面板**（`src/app/head-style-panel.js` + `head-style-logic.js`，agent bc-9b0f5279；接线 `src/app/head-ui.js`）：花头大小 50–200% → `stem.headScale`（1 不写入）；花色沿用 `stem.color`（#hex，或调色板 id，如双色 `bicolour`）。拖动只预览，松手一步撤销；拖回原值不留空撤销（`history.cancelPending`）。桌面是面板里的「花头」一节，手机是「花头」页签。花头放大后稳定性按面积（headScale²）加重。
- **插点**（Codex `src/app/insert-point/*` 控件 + Cursor 插点物理 `insertion-physics.js`；接线 `src/app/insert-ui.js`、`solver.computePose`）：手机「插点」页签在「高度调整」旁边。用户动过圆盘或入深 → `stem.ins = { mech, x, z, depth }`，求解器改用 `resolveStem` / `toSolverPose`；「恢复自动」删掉 `stem.ins`，回到原来的求解器（旧作品、没定插点的花枝行为不变）。机制：剑山（六角针阵，可插半径 openR 3.6 cm，入深以针长 1.2 cm 封顶）、竹筒 / 高竹筒「自由 / 开窗（正面 70°）」、藤编篮花泥格（六角 1.8 cm），其余「自由」。改入深时整枝长度不变（露出 = 整枝 − 入深）。要的入深超过能插到的深度时，先按物理的入深再解一次，插到底时逐步浅一点直到能达到要的倾斜。开窗在竹筒正面画出半透明深色窗洞（不改器皿几何）。浅水盘器内深度 1.12 cm 比针长还浅：「待确认」。
- **养护文案**：`scripts/build_care_copy.py` → `public/care-copy.json`（原文、sources、basis、flag 原样）。信息卡多了「养护要点」，有 flag 时显示 ⚠ 资料说明；没有经核对的文案显示「待确认」。
- **花材数据**：`scripts/merge_v31_flowers.py`（幂等）→ `public/flower-data.json` / `.csv`。马蹄莲 5 个颜色条目并入；通用 `lily` / `calla` 只在各品种 / 颜色「值 + 来源」完全一致时填，否则「待确认」。运行时别名 `meta.appAliases`：`mrose → rose`、`bird → strelitzia`（数据只存一份）。**Codex 别名定稿**（`ikebana-codex/alias-decisions.json`，13 merge / 16 separate / 3 待确认）直接采用：只在花材数据层跨 id 合并（本数据里涉及的只有 D10 `eucalyptus` = `eucalyptus_round`，模型 key `eucalyptus` 不改，养护文案用圆叶尤加利）；待确认（D08、D12、D21）不合并，D12 在尤加利信息卡上显示「与尤加利（银元）是否同一商品：待确认」。
- **作品格式**：`validateWork` 保留 `headScale`、`ins`、调色板 id 颜色。
- **测试**：`npm run test:unit`（含移植的 flowers / head-style-logic / v31 测试），`node --test tests/insert-point/`（Codex 插点 25 + Cursor 插点物理 16）。截图在 `shots-v3.1/`。

## v3.0-D 进行中（2026-10-10）· 照片模板 + 垂枝 + 花材数据补充（仅本地，未部署、未提交）

### 价格功能开关（2026-10-10 决定：价格暂不上线）
- 唯一开关：`src/features.js` → `FEATURES.showPrices = false`。
- 关闭时隐藏：信息卡「参考价格区间」行与价格脚注、选中面板「参考价」、采购清单的单价 / 自填单价输入 / 小计 / 合计 / 价格说明、侧栏「估算」金额、导出文字与导出图片中的一切价格；纯价格口径的信息卡提醒（`cardNoteTopic:"price"`，如小雏菊 = 多头小菊同一份报价）。明信片本来就不含价格。
- 关闭时保留：花材、枝数、上市季节、瓶插天数、处理要点（导出文字每行附季节 / 瓶插 / 处理要点；导出图片列为 花材 / 枝数 / 上市季节 / 瓶插天数）。
- 价格数据（`public/flower-data.json` 的 price 字段）、计算代码、`zhujian.priceOverride.v1` 键与 `__ikebana.setPriceOverride` 全部保留；改回 `true` 并重新构建即恢复 v3.0-B 的全部价格界面。
- 测试：`tests/shopping_test.py` 与 `tests/e2e_test.py` 断言关闭时无价格；`tests/unit/shop.test.mjs` 强制打开开关跑价格计算（合计不含待确认、自填单价、带价格文字），并检查关闭时的文字。

基于已测试的 v3.0-C′（备份：`../cyber-ikebana-3d-v3c-fix-backup/`，含 dist）。界面版本号暂仍显示 v3.0-C′。

**四个照片练习模板**（来自 `ikebana-codex/templates-from-photos.json`，`python3 scripts/import_photo_templates.py` 生成 `src/photo-templates.js`）
- 照片 · 高脚杯不对称新月形 / 圆头花束形 / 现代自由式 / 水盘剑山莲花式。主/副/客三枝 + 正面轮廓直接沿用现有评分；轮廓以半透明块面显示（不透明度 0.12），灰色细虚线为辅助枝（不计分）。
- 「示范三枝」对照片模板会换到建议器皿，按模板指定的花材插入三枝及辅助枝。
- 所有数值是从单张照片估计的，模板说明里写明。

**替身表**（`src/substitutes.js`，唯一一处）：还没有的器皿 / 花材暂用最接近的现有对象，模板说明自动显示「X 暂用「Y」代替」。新器皿 / 新花材以同名 key 加入 `VESSELS` / `PLANTS` 后自动改用真实对象，说明随之消失。

| 拟用 | 名称 | 暂用 |
|---|---|---|
| goblet | 高脚玻璃杯 | 玻璃瓶 |
| mushroom_bottle | 绿玻璃蘑菇形瓶 | 玻璃瓶 |
| dendrobium | 石斛兰 | 蝴蝶兰 |
| fern | 蕨叶 | 尤加利 |
| palmfan | 蒲葵扇叶 | 叶兰 |
| lotus_flower / lotus_bud | 荷花 / 荷花苞 | 干莲蓬 |
| lotus_pod_fresh | 青莲蓬 | 干莲蓬 |
| lotus_leaf | 荷叶 | 叶兰 |
| curly_willow | 卷枝（白卷藤） | 藤条 |
| waxflower | 松红梅类细叶 | 满天星 |

**垂枝（倾斜 > 85°）**：尤加利、蝴蝶兰、兰叶、藤条的倾斜上限提高到 150°（其他花材仍为 85°）。茎出瓶口的角度仍按 85° 求解，瓶口、瓶壁、两点支撑、互推的规则都不变；多出来的角度转成额外弯度，让弦（入口 → 枝梢）达到目标。垂下部分如果会贴到瓶身外壁或碰到桌面，就每次收小 5°，面板显示「受器皿/桌面限制」。评分对垂枝用弦角度。作品文件按花材钳制倾斜，旧作品不受影响。

**花材数据**（`python3 scripts/merge_flower_additions.py && python3 scripts/flower_data_csv.py`）
- 只合并有来源的值，没有来源的保持「待确认」并保留原因说明。每个值的来源、访问日期和其他来源都显示在信息卡里。
- 新增的 15 种花材保留在数据中，标 `inApp:false`，界面暂不显示。
- 品名 / 口径提醒（`cardNote`）显示在信息卡顶部：勿忘我 = 补血草 Limonium；雏菊价格 = 多头小菊；兰叶 = 春兰叶（推测）等。

**测试**：`node --test tests/unit/`（新增 cascade / photo-templates / flowerdata）、`python3 tests/templates_test.py`（照片模板 + 垂枝，桌面 + 手机）。截图：`python3 tests/screenshots_v3d.py` → `v3d-templates.png`、`v3d-info.png`、`v3d-mobile.png`。

## v3.0-C′ 更新日志（2026-10-10）· 评审修复（仅本地，未部署、未提交）

依据 `ikebana-review/review.md` 逐条修复；界面与手感不变（截图与 v3.0-B 对照一致），重点是稳健性、资源释放、耗电与可测试性。

**P0**
- 本地设置 `JSON.parse` 包 try/catch，损坏时回退默认值并清掉坏键（`src/app/settings.js`）；写入也包 try/catch（隐私模式/配额满不再抛错）。
- 删除花枝统一走 `disposeStemObject(o)`：释放茎/花头/叶几何体、材质，以及之前漏掉的 `o.proxy`（拾取代理）几何体。

**P1**
- 切换器皿时 `disposeVessel()` 释放旧器皿的几何体、InstancedMesh、材质和**克隆出来的**竹纹等贴图（共享贴图不动）。
- 重叠警告：共用一个 SpriteMaterial，精灵按池复用。
- 比例带 / 模板引导线 / 角色徽章清空时释放几何体、材质和文字贴图；角色徽章三枚复用。
- 额外发现并修复：选中框、gizmo、引导线每帧 `setFromPoints` / `computeLineDistances` 会新建 GPU 缓冲（持续泄漏），改为原地更新。
- 按需渲染：只有风动/摇摆衰减、镜头补间或拖转、拖拽、或界面改动（dirty 标记）时才渲染；静止时 0 帧。高清截图 / 明信片导出照常。
- 手机阴影贴图上限：高画质 1536、其余 1024（桌面 4096/2048/1024 不变）。
- 模板评分：主/副/客角色按全排列（分支定界）全局最优匹配，匹配和评分用同一套权重（角度 0.6 / 长度 0.4）；缺枝计固定代价。
- 新增 Node 单元测试（物理、模板评分等）和浏览器资源泄漏回归测试（`renderer.info.memory`）。

**P2**
- `stabilityOf` 零质量 / 非有限值保护（返回 `valid:false`，界面显示“无法计算”）；`thetaAt` 防除零。
- 器皿贴合检测 `fits()` 的采样数随插入深度增加（10–48 点）。
- 默认随机种子可复现：`?seed=N`；自动化浏览器下固定 20261010；导入缺 seed 的作品用 类型+序号 哈希。
- 作品删除按 ID（不再按列表下标，排序/并发删除不会删错）。
- 提示条 / 空状态文字在窄屏换行；新增 aria-live 读屏区域；撤销/重做按钮加 aria-label；手机面板标签按钮 44 px 高。
- 测试脚本去掉硬编码绝对路径（`IKB_BASE` / `IKB_OUT`）。
- 热路径复用临时向量（拖拽、gizmo、重叠检测、稳定性）。

**评审中的“未验证建议”**
- `main.js`（1827 行）拆成 `src/app/` 下 16 个模块，行为不变（`main.js` 现 184 行，只负责启动、示例与调试钩子）。
- 玻璃瓶水体几何体只分配一次，调水位时原地写入，不再重建。
- 切换画质只重建受画质影响的器皿（玻璃）和花材（绣球、满天星），不再全部重建。
- 程序化噪声缓存加上限（格点 96 / FBM 48）。

**品牌更名**
- 「竹间」更名为「自由兰 Free Land」：页面标题、顶栏品牌（标记字改为「兰」）、明信片与采购清单图片的印章、采购清单文本/图片抬头、下载文件名（`自由兰插花-*.png/json`、`自由兰明信片-*.png`、`自由兰采购清单-*.png/txt`）。
- localStorage 键（`zhujian.works.v2` / `zhujian.settings.v2` / `zhujian.priceOverride.v1`）与作品 JSON 的格式标识 `app: "zhujian-ikebana"` **保持不变**：用户看不到，改了会丢失已保存作品/设置、旧导出文件也无法导入。

**测试稳定性**
- e2e `drag_move_clamped` 偶发失败：三枝花在屏幕上可能遮住第 2 枝，点到的是别的枝。现用 `pickAt` 沿第 2 枝找到确实能点中的位置再拖；加上固定种子，落点可复现。
- height_test `d_vessels_wallfit_kenzan_height` 陶瓶 80° 偶发失败：80° 近水平时花头下垂使“+3 cm”只升高约 0.8 cm（随枝条 seed 变化，阈值 1.0 cm 时有时过有时不过），而界面已正确提示“接近水平”。测试对 ≥80° 改为“高度不降低且出现接近水平提示”（与原 85° 规则一致）。

### 模块结构（v3.0-C′）

| 文件 | 行数 | 内容 |
|---|---:|---|
| `src/main.js` | 184 | 启动：示例作品、风动 frameHook、渐进缩略图、`window.__ikebana` 调试钩子 |
| `src/app/util.js` | 28 | `$`/`$$`、clamp、URL 参数、`isMobile`、会话种子与 `rand`、toast（同步写入读屏区）、下载 |
| `src/app/seed.js` | 19 | mulberry32、FNV-1a `hashSeed`（纯函数） |
| `src/app/settings.js` | 28 | 本地设置的安全读写（`parseSettings` 回退默认值） |
| `src/app/store.js` | 30 | 共享状态 `app`、`objects`、分析结果、上层回调 `hooks` |
| `src/app/renderer.js` | 268 | 渲染器/场景/灯光/画质/阴影上限、按需渲染循环（`invalidate`/`frameHooks`/`beforeRender`）、释放与线段工具 |
| `src/app/solver.js` | 449 | 器皿切换、贴合约束 `fits`、花枝对象建/删（`disposeStemObject`）、姿态求解、高度、稳定性与重叠数据 |
| `src/app/overlays.js` | 308 | 比例带、模板引导、角色徽章、重叠警告、重心标记、尺子、选中框与 gizmo |
| `src/app/history.js` | 28 | 撤销/重做栈 |
| `src/app/sync.js` | 34 | `sync()` / `afterChange()` 总调度 |
| `src/app/panel.js` | 315 | 右侧面板：花材卡片、器皿、滑块、高度控件、键盘、手机抽屉 |
| `src/app/practice.js` | 98 | 模板选择、评分、示范、挑战 |
| `src/app/interaction.js` | 168 | 指针拾取、拖动、gizmo 拖拽（鼠标 + 触控） |
| `src/app/workformat.js` | 33 | 作品 JSON 校验 / 按 ID 删除（纯函数，单元测试覆盖） |
| `src/app/works.js` | 83 | 作品保存/读取/导入/导出 |
| `src/app/exporter.js` | 109 | 高清截图、明信片导出 |
| `src/app/shop-ui.js` | 79 | 花材信息卡、采购清单界面 |
| `src/physics.js` | 239 | 下垂/稳定性/插入采样等纯物理函数 |
| `src/templates.js` | 100 | 五种模板、角色全局匹配与评分 |
| `src/plants.js` | 821 | 17 种花材程序化建模 |
| `src/vessels.js` | 284 | 6 种器皿（含 `disposeVessel`、水体原地更新） |
| `src/geom.js` | 200 | 几何工具 |
| `src/texgen.js` | 207 | 程序化噪声与贴图（缓存有上限） |
| `src/textures.js` | 81 | 贴图加载/Worker 调度 |
| `src/texworker.js` | 6 | 贴图 Worker |
| `src/shop.js` | 146 | 花材数据与采购清单 |
| `tests/unit/*.test.mjs` | 249 | Node 单元测试（20 项） |
| `tests/leak_test.py` | 54 | 浏览器资源泄漏回归测试 |

依赖方向：util/seed/settings/store → renderer → solver → overlays → history/sync → 界面模块（panel/practice/interaction/works/exporter/shop-ui）→ main。下层通过 `hooks`、`frameHooks`、`beforeRender`、`exportHidden` 注册表回调上层，避免循环引用。

### v3.0-C′ 已知限制
- 手机低画质仍用 PCFSoftShadowMap（评审建议的 PCFShadowMap 未改，避免画面变化）。
- 自动化浏览器下随机种子固定，新枝落点因此与 v3.0-B 不同（普通用户仍是随机）。
- 模板改为全局匹配后，单枝时可能被判为副枝/客枝（取得分最高的角色），评分可能与 v3.0-B 略有不同。

## v3.0-B 更新日志（2026-10-10）· 真实花材对照 + 采购清单（仅本地，未部署）

- **花材信息卡**：每张花材卡片左上角新增 ⓘ（点 ⓘ 只看信息，不会加花）；选中花枝时「高度调整」面板顶部显示该花材的参考价 / 瓶插 / 上市季节，「ⓘ 详情」打开完整信息卡。信息卡包含：昆明斗南常见上市季节、参考价格区间、瓶插天数、处理要点，每个字段附来源链接与访问日期；无可靠公开来源的字段显示橙色虚线框「待确认」。
- **可编辑数据文件**：`public/flower-data.json`（构建后在 `dist/flower-data.json`，改完刷新即生效，无需重新构建）+ 表格副本 `public/flower-data.csv`（UTF-8 BOM，Excel 可直接打开）。每个字段格式为 `{value, source, accessed, note?}`，价格另有 `perStemMin / perStemMax`（元/枝，用于计算）。数据由 `scripts/build_flower_data.py` 生成；直接改 JSON 后执行 `python3 scripts/flower_data_csv.py` 重新生成 CSV。数据加载失败时所有字段显示「待确认」，不影响练习功能。
- **采购清单**（顶栏「采购清单」；手机在抽屉「作品」页 →「07 采购清单」）：按当前作品自动统计每种花材枝数、单价（参考价区间 / 待确认）、小计与估算合计。合计**不含待确认花材**，并写明「合计不含待确认的 N 种花材（…，共 X 枝）」。每行单价可直接填写（如工作室实际报价），保存在本机 localStorage（`zhujian.priceOverride.v1`），标为「自填」；清空即恢复参考价。
- **导出**：「导出图片 PNG」（清单表格 + 作品缩略图 + 数据说明）、「复制文字」（剪贴板，失败时自动退回 execCommand）、「下载 .txt」。
- **「发给工作室」**：仅占位，点击只弹出「尚未接通」说明；不发任何网络请求，不涉及下单或支付（测试会检查点击后无新请求）。
- 新测试 `tests/shopping_test.py`（信息卡、待确认标记、选中面板、计数/合计、单价覆盖持久化、PNG/剪贴板/.txt 导出、占位按钮无网络请求、桌面 1440×900 与手机 390×844 触控无控制台错误）；截图脚本 `tests/screenshots_v3b.py`。
- 截图：`v3b-info.png`（花材信息卡 + 选中面板）、`v3b-shopping.png`（真实作品的采购清单）、`v3b-mobile.png`（手机抽屉打开的采购清单）。

### 数据来源（访问日期均为 2026-10-10）

| 来源 | 网址 | 用于 |
|---|---|---|
| 多德花卉批发网 · 今日花价（昆明斗南，2026-10-10 报价） | http://www.duood.com/Default.aspx 、http://www.duood.com/GoodsList.aspx | 玫瑰 / 绣球 / 小菊 / 尤加利 参考价 |
| UC Davis Postharvest Center · Roses | https://postharvest.ucdavis.edu/produce-facts-sheets/roses-spray-rose-sweetheart-rose | 玫瑰 瓶插天数、处理要点 |
| UC Davis Postharvest Center · Chrysanthemum | https://postharvest.ucdavis.edu/produce-facts-sheets/chrysanthemum | 小菊 处理要点 |
| UC Davis Postharvest Center · Baby's Breath | https://postharvest.ucdavis.edu/produce-facts-sheets/babys-breath-gypsophilia | 满天星 处理要点 |
| UC Davis Postharvest Center · Eucalyptus | https://postharvest.ucdavis.edu/produce-facts-sheets/eucalyptus | 尤加利 处理要点 |
| UC Davis Postharvest Center · Orchids | https://postharvest.ucdavis.edu/produce-facts-sheets/orchids | 蝴蝶兰 处理要点 |
| Chicago Botanic Garden · cut hydrangeas | https://www.chicagobotanic.org/blog/how-to/secret-long-lasting-cut-hydrangeas | 绣球 处理要点（泡水、斜剪） |
| Mississippi State Univ. Extension P3853 · Professional Florist's Manual | https://www.accessibility.extension.msstate.edu/sites/default/files/publications/P3853_web.pdf | 绣球 明矾处理 |
| NC State Extension · Selecting & Caring for Cut Flowers | https://gardening.ces.ncsu.edu/gardening-plants/flowers-2/selecting-caring-for-cut-flowers/ | 山茶 / 杜鹃枝 / 叶兰 / 兰叶 / 芦苇 / 竹枝 的**通用**切花处理要点（信息卡上注明为通用建议） |

**已有来源的字段**：参考价 — 玫瑰（¥15–60/扎·20 枝 ≈ ¥0.75–3.00/枝）、绣球（¥9–16/枝）、小菊（报价名「小雏菊」¥0.8–1.2/枝）、尤加利（圆叶尤加利 ¥7–9/枝）；瓶插天数 — 玫瑰（约 10 天）；处理要点 — 玫瑰、绣球、小菊、尤加利、满天星、蝴蝶兰（专门资料），山茶、杜鹃枝、叶兰、兰叶、芦苇、竹枝（通用资料）。

**待确认**：全部 17 种的「昆明斗南常见上市季节」；山茶、蝴蝶兰、满天星（报价按公斤，未换算）、杜鹃枝、叶兰、兰叶、芦苇、藤条、竹枝、干枝、干莲蓬、干芦苇、兔尾草 的参考价；除玫瑰外所有花材的瓶插天数；藤条、干枝、干莲蓬、干芦苇、兔尾草（干花/干材）的处理要点。

### v3.0-B 已知限制

- 参考价是批发商**某一天**的报价快照（C–A 级），每日波动，不含包装、损耗、运费和工作室服务费；只能作预算参考，以工作室实际报价为准（可在清单里自填）。
- 上市季节全部「待确认」：没找到可靠、可引用的斗南分品种上市季节公开资料，没有自行编写。
- 按公斤 / 按扎报价的花材（如满天星）未自动换算成每枝价格，保持「待确认」。
- 多数花材的瓶插天数、山茶等的价格仍待确认；部分处理要点是通用切花建议，不是该花材的专门资料。
- 有价格区间时，小计和合计也显示区间；自填单价后变为单一数值。自填单价只存在本机浏览器，换设备或清除浏览器数据会丢失。
- 「发给工作室」未接通（占位）：没有后端、账号、订单或支付。
- 剪贴板复制在非 HTTPS / 受限浏览器中可能失败，这时请用「下载 .txt」。
- 测试偶发失败（非 v3.0-B 引入，未改动物理/几何代码）：`e2e_test.py` 的 `drag_move_clamped`（与第三枝随机落点有关，v3.0-A 构建上同样复现，6 次中 1 次失败）；`height_test.py` 的 `d_vessels_wallfit_kenzan_height`（ceramic:80 一次失败，重跑 49/49 通过）。

## v3.0-A 更新日志（2026-10-10）· 花材物理手感（已部署）

存档格式升到 `version: 3`（新增每枝 `bend` 和整体 `water`），可直接读取 v1/v2 的 JSON（缺省 弯度 0°、水位 60%，越界值会被钳制）。

- **两点支撑 / 自然倾倒**：`state` 里保存的是「意图」（入口、倾斜、朝向、弯度），由 `computePose` 推导真实摆放。在竹筒、高竹筒、陶瓶、玻璃瓶里，花茎立在瓶底并滑向倾斜一侧靠在瓶口上（两点：瓶口 + 瓶底或瓶壁），途中碰到先插的花枝会停在它旁边。粗茎（如绣球）会离内壁多留一点。剑山（针位）和藤篮（花泥）固定不滑动。保留倾斜滑块，另有「自然倾倒」按钮（单枝）和「全部自然倾倒」：按重力加大倾斜，直到末端离开瓶底抵住瓶壁或靠到先插的枝上。从花材卡片加入时（瓶类器皿）会自动做一次自然倾倒。每次操作都是一步撤销。
- **花头自重下垂**：茎的骨架曲线为 θ(u)=θb·u+θd·u³，在 CPU 上逐顶点变形（含 InstancedMesh 的叶片、花瓣）。下垂角 = 重量系数 × 40° ×（0.3+0.7·sin 倾斜），绣球 > 蝴蝶兰 > 山茶 > 莲 > 玫瑰 > … > 干枝。面板显示「自重下垂 N°」。
- **弯度**：新增「弯度」滑块（−45°～90°）。也可以拖茎中段的青绿色 3D 控制点（标签「⌒ 弯 N°」），鼠标和触控都支持。拖动在弯曲平面上取点，用二分法反求弯度。花尖小球移到 0.8 L 处，避免和控制点重叠。
- **互相支撑**：轻量松弛求解，不做刚体模拟。后插的枝若穿过先插的枝（茎骨架折线或花头），会绕入口转开最小角度，并区分交叉方向：被托住时倾斜变小，显示「被『X』托住 N°」；否则显示「被挤开」。瓶类最多偏转 25°，剑山/花泥最多 6°。插花顺序有影响：先插的托住后插的，反过来不会。
- **稳定性**：计算茎段、花头、入水段的质量与器皿 + 水（剑山取剑山底座）的合成重心，和底座半径比较。面板「稳定性」卡片有余量条，HUD 有「稳定 N%」。重心超出底座时卡片和 HUD 变红，显示「重心偏出，会倒」（同时弹出提示，并在 3D 里显示重心球、垂线和底座圈）。「显示重心」开关可以常驻显示。
- **水位**：「水位」滑块。玻璃瓶的水体按水位重建，并显示水面线；陶瓶加了水面。水量计入配重（藤篮按花泥含水计算）。
- **高度**：花尖高度改为取变形后顶点在姿态倾斜下的最高点，所以弯曲、下垂后 `#s-height`、−/+、3D 高度手柄、「整体高度」、HUD 仍然与逐顶点实测一致（误差 < 0.6 cm）。近水平且花头下垂时，高度随枝长不单调；现在牛顿步卡住时会按目标方向逐档搜索枝长。
- **性能**：姿态和变形只在编辑时求解，不在每帧求解；以姿态 + 枝长 + 弯度为键缓存。swiftshader 下 11 枝全量重新变形约 100 ms，缓存命中的求解约 0.5～1.5 ms。
- 小修：桌面点选花枝后，若低帧率导致 rAF 迟迟不触发，面板滚动到「高度」时用定时兜底。
- 测试：新增 `tests/physics_test.py`（49 项），覆盖下垂排序、弯曲后高度精度、弯度滑块拖动/撤销/重做、中段控制点（鼠标 + 触控）、两点支撑、剑山/花泥固定、卡片加入自然倾倒、托住与插花顺序、挤开、缓存求解耗时、稳定性警告文字/HUD/提示、水位配重与玻璃水位、v3 往返和 v2 兼容、手机无横向溢出、无控制台错误。`e2e_test.py` 无需修改；`height_test.py` 只调整了一处断言：竹筒/玻璃瓶 85° 近水平的玫瑰在花头下垂后，+1 cm ×3 只升高约 0.7 cm（v2.1 要求 > 1 cm），现在对 ≥85° 的情况要求「不降低且弹出『接近水平』提示」。`screenshots_v3a.py` 的手机截图改为滚到弯度滑块（原来被标签栏挡住）。本地验证结果（2026-10-10 17:55）：`npm run build` 通过；physics 49/49、height 49/49、e2e 36/36 通过。

### v3.0-A 已知限制
- 这是几何近似，不是刚体或有限元仿真：没有动量和碰撞响应，只有「瓶口 + 瓶底/瓶壁」两点支撑和针对先插花枝的单次推开松弛；后插的枝不会反过来推动先插的枝。
- 互推偏转有上限（瓶类 25°、剑山/花泥 6°），极度拥挤时仍可能有轻微穿插，重叠警告依旧保留。
- 质量为按花材估计的经验值（茎线密度、花头质量、器皿质量），稳定性只用于练习提示。
- 弯曲只在倾斜平面内（不做侧向扭弯）；下垂只取决于花材和倾斜，不随枝长变化。
- 接近水平（≥80°）且花头较重时，花尖高度随枝长几乎不变甚至来回起伏（约 ±1.5 cm）：−/+ 每次最多改 12 cm 枝长并提示「减小倾斜更有效」，高度不一定能精确到 1 cm 一档。
- 低端设备上全量重新变形（换器皿、读取作品）约 100 ms 级，单枝编辑只重算这一枝。

## v2.1 更新日志（2026-10-10）· 高度调节

用户反馈「插花作品不能调节高度」。排查结论：原来的「枝长（露出入口）」滑块**功能上是生效的**（桌面/手机触控、竹筒/陶瓶/玻璃瓶/水盘剑山/藤篮、瓶壁约束收小倾斜或缩短入水段时都能改变枝长，撤销也正常），问题在于**找不到 + 单位不对**：
- 桌面 1440×900 下它排在花材卡片之后，滑块位于 y≈830px，几乎在面板首屏之外，下面的倾斜/朝向全部不可见；未选中时只是一排灰掉的滑块，没有任何提示。
- 它调的是**沿茎的长度**而不是高度：倾斜 60° 时枝长 +66 cm 花尖只升高约 25 cm，倾斜 80° 以上几乎看不出变化，体感就是「调了没反应」。
- HUD「最高」用旋转后的包围盒估算，倾斜时比真实花尖偏高几厘米，与面板数值也对不上。

改动：
- **「高度」控件**（替换「枝长」滑块）：显示选中花枝的**花尖离桌面高度（cm，含花头）**，滑块单位就是 cm；**− / + 按钮每次 1 cm**；下方仍显示枝长（露出入口）与上/下限提示。高度通过反推枝长实现（割线法 + 每枝记忆斜率，1–3 次重建），倾斜、朝向、入口点、剑山针位都不变；到达枝长 4 / 110 cm 时按钮置灰并提示（如「减小倾斜可以更高」）。
- **精确花尖高度**：每次生成花枝时对 0–85° 每个整数倾斜预计算所有顶点（实例化小花取包围盒角点）的最高点，得到与朝向无关的高度表；面板、HUD「最高」、比例、3D 标签都用同一个数（与逐顶点实测误差 0，实例化花材 ≤1.5 cm 保守）。
- **3D 高度手柄**：选中花枝后，花头正上方出现**紫色上下双箭头**（与橙色倾斜球、蓝色朝向环区分）和「↕ 高 N cm」标签；上下拖动直接调高度，鼠标与触控都可用（触控区放大），俯视时按屏幕位移换算。
- **整体高度**：显示作品总高（桌面到最高花尖）；「整体升降 −1 cm / +1 cm」让每枝花尖一起升降；「等比缩放」滑块（50–150%，松手后回到 100%）与 −/+（每次 5%）按比例缩放所有花枝露出入口的长度。器皿入口、瓶壁、剑山针位约束不变；每次操作是**一步撤销**。
- **找得到**：未选中时显示紫色虚线提示框「先点一枝花，再调高度」；桌面在画面中点选花枝会自动把面板滚到「高度」；画面顶部另有「高度 − N cm +」快捷条（仅桌面）；手机分页改名「高度调整」，点选花枝时从花材/场景/作品页自动跳过去，高度控件在抽屉首屏，按钮加大到 42×38。
- 评分、主:副:客比例仍按枝长（插花惯例）计算，高度变化会实时反映到评分与 HUD 比例。
- 其他：开始新的撤销记录前先提交未完成的滑块快照（防止 `change` 未触发时撤销串步）。

## v2 相对 v1 的改动

### 1. 花材写实化（全部程序化生成）
- **通用几何**：带真实厚度的参数曲面（正面 + 背面 + 侧边条，平滑法线），花瓣有瓣缘外卷、瓣尖外翻、横向内扣；叶片有中脉对折、叶尖下垂、扭转、锯齿，**背面颜色更浅**（双面叶）。茎为自然弯曲（S 形 + 弯向）且**逐渐变细**的变径管，带节点鼓起。
- **贴图**：叶脉法线 + 叶脉底色、花瓣细纹、树皮、绒毛、竹皮、藤编、陶釉、木纹、亚麻，**全部 1024×1024 Canvas 程序生成**，开启 mipmap 与渲染器最大各向异性过滤；像素在 Web Worker 池里并行计算（先显示底色占位，算好后原地替换，首屏不再卡住）。
- **材质**：MeshStandard / MeshPhysical PBR；花瓣用 sheen 绒光 + 很弱的同色自发光模拟透光；花瓣顶点色渐变（基部深、边缘浅）；陶瓷/竹皮用 clearcoat；玻璃用 transmission；RoomEnvironment 环境光照。
- **重点花材**：斗南玫瑰（26 片螺旋分层花瓣 + 芽心 + 萼片 + 五小叶复叶 + 刺）；绣球（约 230 朵四瓣小花 InstancedMesh 组成花球，每朵颜色微差）；尤加利（圆形对生叶，十字交互排列，带侧枝）；芦苇（主轴 + 数十分枝 + 数百小穗的羽状花穗）；小菊（半球花盘 + 管状小花 + 两轮舌状花瓣，花心清晰可见）。
- **性能**：每枝花按材质合并几何（一种材质一个 draw call），小花/小穗/雄蕊/绒毛用 InstancedMesh；共享几何缓存。

### 2. 17 种花材 · 五类（每枝可选色板 + 自定义取色器）
| 类别 | 花材 |
|---|---|
| 主花 | 斗南玫瑰（8 个色系：酒红/正红/粉/裸粉/香槟白/金黄/紫/橙）、山茶、蝴蝶兰、绣球 |
| 配花 | 小菊、满天星、杜鹃枝 |
| 叶材 | 尤加利、叶兰、兰叶 |
| 线条 | 芦苇、藤条、竹枝、干枝 |
| 干花 | 干莲蓬、干芦苇、兔尾草 |

### 3. 6 种器皿
竹筒（25 cm）、高竹筒（40 cm）、陶瓶（22 cm，窄颈鼓腹）、浅水盘 + 剑山（Ø32 cm，约 230 根实例化针，花枝吸附到针位网格、固定在剑山区域内）、藤编篮（程序化编织纹 + 双股绞边 + 苔藓面）、玻璃瓶（透射材质 + 水体，能看到瓶内花茎）。

### 4. 手感 / 约束
- 入口点限制在瓶口内；**瓶内茎段不穿壁**：按器皿内壁轮廓 `innerR(y)` 采样检查入水段，依次尝试「缩短入水段（茎末端抵住瓶壁）→ 入口点贴向瓶口另一侧 → 收小倾斜」，面板会提示当前是哪种情况。
- 花枝重叠检测：花头相撞、茎段交叉、两枝下半段并行贴在一起时，画面中出现红色虚线圈，HUD 显示「N 处重叠」；新加花枝自动选择离已有花头最远的位置和朝向（简单避让）。
- **3D 旋转手柄**：拖动顶端橙色圆球直接设倾斜 + 朝向；拖动底部蓝色圆环/圆点旋转朝向；手柄有放大的隐形触控区，手机可用。滑块依然可用。每枝有加粗的隐形拾取体，细茎也容易点中。
- 撤销/重做覆盖所有编辑（含手柄拖动、颜色、器皿）。

### 5. 练习模式
- 模板：池坊 · 立真、小原流 · 倾斜型、西式 · 三角形、L 形、新月形。目标长度按器皿尺寸 S =（高 + 口径/宽）计算。
- 画面叠加：主/副/客三枝的半透明目标方向管 + 虚线 + 端点 + 标签（长度、角度）；西式模板另有半透明轮廓剪影。
- 评分：自动把花枝匹配到主/副/客（也可在「调整」里手动指定角色），逐枝显示角度偏差、长度偏差（%）、单枝分，以及总分、等级、主:副:客比例 vs 目标、主枝 / S。花头上显示「主/副/客」小标。
- 「示范三枝」按模板摆出参考（得分约 99–100），方便对照。
- 「随机花材挑战」：随机抽一个模板 + 5–6 种花材（保证有主花/线条/叶材），清空作品，只给这些花材的快捷按钮。

### 6. 场景
木桌（程序化木纹 + 法线 + 清漆）、亚麻桌旗、带自然褶皱的亚麻垂布背景；光线预设 **晨光 / 午后 / 夜灯**（夜灯为暖色聚光灯）；**微风**开关（每枝绕入口点轻摆，带阵风起伏，长枝摆幅更大）。

### 7. 作品
- 本机保存多份命名作品（localStorage，含缩略图，最多 40 份），可打开/删除。
- 导出 / 导入 JSON（导入会校验字段、过滤未知花材、限制数值范围）。
- **4×6 明信片**：输入一句祝福，生成 1200×1800 PNG（自动取景、2× 超采样、纸纹、日期/器皿/花材、「自由兰 FREE LAND」印章）。
- 截图：按当前视角输出 2× 尺寸 PNG，并做 2× 超采样（分块渲染，不受 GPU 最大尺寸限制）。

### 8. 手机与性能
- 手机：底部抽屉 + 「花材 / 调整 / 练习 / 场景 / 作品」分页；点选花枝自动跳到「调整」页；手柄触控区放大。
- 画质 高 / 中 / 低（手机上也可切换）：像素比上限 2 / 1.5 / 1，阴影贴图 4096（手机 2048）/ 2048 / 1024，低画质下玻璃改为普通透明、绣球/满天星减量。默认按设备自动选择（手机→中，桌面多核→高，软件渲染→低），帧率持续低于 26 fps 时自动降一级（手动选择后不再自动调整）。「柔和阴影」可单独关闭。
- 渲染：MSAA 抗锯齿、sRGB 输出、ACES Filmic 色调映射、PCFSoft 软阴影。

## 素材与授权

- **所有花材、器皿、纹理均为本项目原创代码程序化生成**（参数曲面、变径管、Lathe 旋转体、InstancedMesh、Canvas 像素计算的纹理）。**没有下载或使用任何外部 3D 模型、图片、贴图或 HDR**，因此不存在第三方素材授权问题。
- 依赖：`three`（MIT），其中使用了 three 自带的 `OrbitControls`、`BufferGeometryUtils`、`RoomEnvironment`（同属 three.js 仓库，MIT，程序化环境光，不含图片）；构建工具 `vite`（MIT）。
- 字体使用系统字体（PingFang SC / Noto Sans SC / 宋体等），不打包字体文件。

## 已知限制

- 写实度是「程序化近似」：花瓣没有真正的次表面散射（用 sheen + 弱自发光近似），近看仍能看出规则化的造型；山茶、杜鹃、蝴蝶兰的结构比玫瑰/绣球简化。
- 物理是几何约束而不是刚体模拟：花枝之间不会互相推开，只给出重叠警示和加枝时的避让；入水段按直线计算（瓶口以上才有自然弯曲）。
- 重叠检测基于花头球和茎轴线的近似，细小叶片之间的穿插不检测。
- 评分只看三枝主结构的入口方向（倾斜/朝向）与枝长，不评价花材搭配、色彩与留白。
- 「最高花枝 / 比例」按包围盒估算（含花头、花穗）；水盘与藤篮用「高 + 宽」作比例基准。
- 首次打开需在后台生成 9 张 1024 纹理（Worker 并行，约 1–3 秒，期间显示底色）；软件渲染环境（无 GPU）下会自动选择低画质。
- 打包 JS 约 636 KB（gzip 约 173 KB），其中大部分是 three.js；另有 4.5 KB 的纹理 Worker。
- 作品存在浏览器本地，换浏览器/清缓存会丢失，请用「导出 JSON」备份。
- 卡片缩略图在纹理生成后用第二个 WebGL 上下文逐帧渲染（完成后释放）。
