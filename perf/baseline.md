# 自由兰 Free Land · v3.4 P0 性能基线（之前 v3.3 / 之后 v3.4）

> 全部数字来自本机实测，没有估算；没测到的写「待确认」。
> - 之前：`v3.3-baseline` 分支（commit 6c29aa7）`vite build` 产物；之后：`v3.4-p0` 分支当前构建。
> - 测量：`python3 perf/measure.py <dist> before|after`（无头 Chrome 154 + SwiftShader 软件渲染，gzip 静态服务 `perf/serve-gzip.mjs`），汇总表由 `python3 perf/report.py` 生成（下方「明细」原样粘贴）。
> - 测量时间：之前 2026-10-12 00:50 +0800；之后 2026-10-12 01:15 +0800（盒子时间，UTC+8）。
> - 盒子没有真 GPU：**帧率、GPU 时间全部待确认（需真机）**；SwiftShader 单帧 ms 只能粗略相对比较，噪声很大。

## 一、构建产物（核心结论）

| 项目 | v3.3（之前） | v3.4（之后） | 来源 |
|---|---:|---:|---|
| 入口 JS（index-*.js）原始 | 1,000.04 kB | 239.02 kB | `vite build` 输出 |
| 入口 JS gzip（vite 报告） | 320.96 kB | 93.11 kB | `vite build` 输出 |
| 800 kB chunk 警告 | 有 | 无 | `vite build` 输出 |
| three 核心 vendor chunk | （在入口内） | 560.83 kB / gzip 143.15 kB | `vite build` 输出 |
| 花材库 chunk（flowers） | （在入口内） | 97.02 kB / gzip 38.73 kB | `vite build` 输出 |
| 后处理 chunk（post，仅展台高档加载） | （在入口内） | 108.42 kB / gzip 50.51 kB | `vite build` 输出 |
| 扫描花加载器 chunk（loadScanStem，懒加载） | 130.01 kB / gzip 44.72 kB | 130.07 kB / gzip 44.74 kB | `vite build` 输出 |
| 意向卡 chunk（点按钮才加载） | – | 4.59 kB / gzip 2.45 kB | `vite build` 输出 |
| `?fps` 角标 chunk（带参数才加载） | – | 1.27 kB / gzip 0.80 kB | `vite build` 输出 |
| dist 目录总计 | 5,592,781 B（≈5.59 MB） | 5,635,994 B（≈5.64 MB） | `du -sb` |
| 扫描花 GLB（不变，用到才下载） | 1,555,020 / 1,270,868 / 791,136 B | 同左 | `ls -l dist/scans` |
| Basis 解码器 wasm（不变，用到才下载） | 527,333 B（+ basis_transcoder.js 57,529 B） | 同左 | `ls -l dist/basis` |

说明：
- 「main JS ~1000 kB / 321 kB gzip」与审阅报告一致（vite 报告 1,000.04 kB / 320.96 kB；Python gzip -9 实测 1,009,484 B / 320,266 B，口径差异来自 kB=1000 vs 字节与压缩级别）。
- dist 总量 +43,213 B：其中二维码占位图 public/wechat-qr.png 29,340 B，其余为新增的意向卡 / `?fps` chunk、CSS 与拆包后的 chunk 间导入胶水；**首屏要下载、解析的 JS 变少才是目标**。
- 扫描 GLB 与 Basis 解码器在 v3.3 就已是「用到扫描花才下载」，v3.4 保持（`tests/v32_test.py` 的 `d_lazy_no_glb_before_use` 通过）。真正拆出来的是后处理（手机默认档完全不下载）、意向卡、`?fps`。

## 二、首屏下载的 JS（gzip 传输字节，浏览器 Resource Timing 实测）

| 场景 | v3.3 | v3.4 | 变化 |
|---|---:|---:|---:|
| 手机默认（iPhone 13 模拟，4× CPU 节流，Slow 4G） | 329.7 kB | 284.4 kB | -14% |
| 手机手动「高」 | 329.7 kB | 335.1 kB | +2% |
| 桌面「高」（1440×900，不节流） | 329.7 kB | 335.1 kB | +2% |

（含 texworker 4 个 worker 各 2.3 kB。）高档总字节略增是因为后处理 chunk 被单独请求；但它是并行下载，且入口 chunk 小了，首帧时间仍下降（见明细）。

## 三、手机渲染降级（实测设置，来自页面 `#perf-info` / `stageInfo()`）

| 档位 | v3.3 | v3.4 |
|---|---|---|
| 手机默认（自动画质 → 低） | 像素比 1.00 · 阴影 1024 · 无后处理 | 不变 |
| 手机手动「高」（微缩展台） | 像素比 2.00 · 阴影 1536（#perf-info 实测）· 后处理 Render+GTAO+Bokeh+SMAA+Output+调色（v3.3 源码，无运行时字段） | 像素比 1.50 · 阴影 1024 · Render+SMAA+Output+调色（stageInfo().passes 实测） |
| 桌面「高」 | #perf-info 阴影 4096 · 展台 6 pass（v3.3 源码） | 不变：stageInfo().passes = render+gtao+bokeh+smaa+output+grade，每帧 draw 数与 v3.3 完全相同 |

手机「高」档微缩展台每帧 draw 调用：445 → 150（含 11 枝示例花束），见明细。

## 四、待确认（需真机 / 线上）

- 手机真实 FPS（平均、1% low）、GPU 帧时间：待确认（真机 + `?fps=live` 角标 / Spector.js / Xcode GPU 帧捕获）。
- 线上 TTFB、Content-Encoding、Cache-Control、LCP（flower.aiyunbot.com / zeabur）：待确认（未部署 v3.4，线上未测）。
- 真机触控手感（捏合灵敏度、iOS Safari 手势冲突）：待确认；Chromium 模拟多点触控 18/18 通过（`tests/touch_v34_test.py`）。

## 五、明细（`python3 perf/report.py` 原样输出）

### 构建产物（vite build，gzip -9 实测）

**v3.3（之前）**

| 文件 | 原始 kB | gzip kB |
|---|---:|---:|
| index-D9mWkJnU.css | 26.1 | 6.2 |
| index-_IMcHiZk.js | 1009.5 | 320.3 |
| loadScanStem-T517dSZN.js | 130.0 | 44.7 |
| texworker-z9GlkILl.js | 4.5 | 2.0 |

**v3.4（之后）**

| 文件 | 原始 kB | gzip kB |
|---|---:|---:|
| flowers-wptH01Po.js | 100.5 | 38.7 |
| fps-badge-vwIAMegV.js | 1.3 | 0.8 |
| index-C9qOGc2a.js | 245.1 | 93.0 |
| index-D2IAk5C9.css | 27.0 | 6.4 |
| intent-card-Q7TCEqx4.js | 4.9 | 2.4 |
| loadScanStem-BxRKbV_K.js | 130.1 | 44.7 |
| post-DKei84be.js | 108.4 | 50.4 |
| texworker-z9GlkILl.js | 4.5 | 2.0 |
| three-BPITXFbj.js | 560.8 | 142.7 |

### 首次加载（中位数，ms；3 次冷启动）

| 场景 | 指标 | v3.3 | v3.4 | 变化 |
|---|---|---:|---:|---:|
| mobile-iphone13-4xCPU-slow4G | FCP | 1432 | 900 | -37% |
| mobile-iphone13-4xCPU-slow4G | LCP | 1432 | 900 | -37% |
| mobile-iphone13-4xCPU-slow4G | DOMContentLoaded | 5312 | 4225 | -20% |
| mobile-iphone13-4xCPU-slow4G | 首帧 3D（__ikebana 就绪） | 7159 | 5823 | -19% |
| mobile-iphone13-4xCPU-slow4G | 长任务阻塞合计（≈TBT） | 4989 | 3931 | -21% |
| mobile-iphone13-4xCPU-slow4G | 首屏 JS 传输字节（gzip） | 329.7 kB | 284.4 kB | -14% |
| mobile-iphone13-4xCPU-slow4G | 首屏 JS 解压后字节 | 1027.6 kB | 924.5 kB | -10% |
| mobile-iphone13-4xCPU-slow4G-high | FCP | 820 | 876 | +7% |
| mobile-iphone13-4xCPU-slow4G-high | LCP | 820 | 876 | +7% |
| mobile-iphone13-4xCPU-slow4G-high | DOMContentLoaded | 7113 | 6359 | -11% |
| mobile-iphone13-4xCPU-slow4G-high | 首帧 3D（__ikebana 就绪） | 9876 | 8131 | -18% |
| mobile-iphone13-4xCPU-slow4G-high | 长任务阻塞合计（≈TBT） | 7755 | 6242 | -20% |
| mobile-iphone13-4xCPU-slow4G-high | 首屏 JS 传输字节（gzip） | 329.7 kB | 335.1 kB | +2% |
| mobile-iphone13-4xCPU-slow4G-high | 首屏 JS 解压后字节 | 1027.6 kB | 1033.0 kB | +1% |
| desktop-1440-nothrottle-high | FCP | 508 | 404 | -20% |
| desktop-1440-nothrottle-high | LCP | 508 | 404 | -20% |
| desktop-1440-nothrottle-high | DOMContentLoaded | 3080 | 2365 | -23% |
| desktop-1440-nothrottle-high | 首帧 3D（__ikebana 就绪） | 6098 | 4104 | -33% |
| desktop-1440-nothrottle-high | 长任务阻塞合计（≈TBT） | 2985 | 1638 | -45% |
| desktop-1440-nothrottle-high | 首屏 JS 传输字节（gzip） | 329.7 kB | 335.1 kB | +2% |
| desktop-1440-nothrottle-high | 首屏 JS 解压后字节 | 1027.6 kB | 1033.0 kB | +1% |

- v3.4 `mobile-iphone13-4xCPU-slow4G` 首屏下载的 JS：flowers-wptH01Po.js (39.0 kB), index-C9qOGc2a.js (93.3 kB), texworker-z9GlkILl.js (2.3 kB), three-BPITXFbj.js (143.0 kB)
- v3.4 `mobile-iphone13-4xCPU-slow4G-high` 首屏下载的 JS：flowers-wptH01Po.js (39.0 kB), index-C9qOGc2a.js (93.3 kB), post-DKei84be.js (50.7 kB), texworker-z9GlkILl.js (2.3 kB), three-BPITXFbj.js (143.0 kB)
- v3.4 `desktop-1440-nothrottle-high` 首屏下载的 JS：flowers-wptH01Po.js (39.0 kB), index-C9qOGc2a.js (93.3 kB), post-DKei84be.js (50.7 kB), texworker-z9GlkILl.js (2.3 kB), three-BPITXFbj.js (143.0 kB)

### 每帧 draw calls（WebGL draw* 调用实数，含阴影 / 后处理 pass）与 SwiftShader 单帧耗时（仅供相对比较）

| 设备档 | 场景 | v3.3 draws | v3.4 draws | v3.3 ms* | v3.4 ms* |
|---|---|---:|---:|---:|---:|
| desktop-high | miniature-empty | 67 | 67 | 787.1 | 533 |
| desktop-high | miniature-demo11 | 445 | 445 | 1365.6 | 939.4 |
| desktop-high | miniature-guanyin-demo11 | 424 | 424 | 978 | 1061.1 |
| desktop-high | miniature-guanyin-demo11-noshadow | 259 | 259 | 839 | 740.4 |
| desktop-high | miniature-glass-demo11 | 464 | 464 | 2288.4 | 1679.5 |
| desktop-high | studio-empty | 18 | 18 | 255.4 | 248.7 |
| desktop-high | studio-demo11 | 144 | 144 | 1225.7 | 869.2 |
| desktop-high | studio-guanyin-demo11 | 137 | 137 | 1439.2 | 894.2 |
| desktop-high | studio-guanyin-demo11-noshadow | 82 | 82 | 1109.5 | 1063.8 |
| mobile-default | miniature-empty | 19 | 19 | 328 | 40.2 |
| mobile-default | miniature-demo11 | 145 | 145 | 9996.8 | 474.8 |
| mobile-default | miniature-guanyin-demo11 | 138 | 138 | 10443.6 | 463.2 |
| mobile-default | miniature-guanyin-demo11-noshadow | 83 | 83 | 6263.4 | 505.6 |
| mobile-default | miniature-glass-demo11 | 135 | 135 | 486.5 | 471.1 |
| mobile-default | studio-empty | 18 | 18 | 139.8 | 51.3 |
| mobile-default | studio-demo11 | 144 | 144 | 1531.4 | 446.7 |
| mobile-default | studio-guanyin-demo11 | 137 | 137 | 1631.2 | 569.8 |
| mobile-default | studio-guanyin-demo11-noshadow | 82 | 82 | 1437.9 | 573.1 |
| mobile-high | miniature-empty | 67 | 24 | 594.5 | 102.8 |
| mobile-high | miniature-demo11 | 445 | 150 | 2029.5 | 231.6 |
| mobile-high | miniature-guanyin-demo11 | 424 | 143 | 2483.8 | 254.9 |
| mobile-high | miniature-guanyin-demo11-noshadow | 259 | 88 | 1534.6 | 159.1 |
| mobile-high | miniature-glass-demo11 | 464 | 192 | 2620.2 | 849.1 |
| mobile-high | studio-empty | 18 | 18 | 311.9 | 94.6 |
| mobile-high | studio-demo11 | 144 | 144 | 2263 | 706.7 |
| mobile-high | studio-guanyin-demo11 | 137 | 137 | 994.2 | 669.9 |
| mobile-high | studio-guanyin-demo11-noshadow | 82 | 82 | 964.1 | 884.7 |
