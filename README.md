# 自由兰 Free Land · 3D 插花练习

## 简介

自由兰是一个在浏览器中运行的 3D 插花练习应用，用于练习器皿、枝条长度、倾斜、朝向、插点和花材比例。应用使用 Vite 构建，渲染引擎为 three.js 0.169。页面包含池坊、小原流和西式等练习模板，并支持程序化花材与扫描花材。

这是本地代码仓库。版本、提交号和构建时间由构建过程写入；发布状态及外部服务信息以实际环境为准。

## 运行

需要 Node.js 与 npm。

```bash
npm ci
npm run dev
npm run build
npm run preview
```

`npm run dev` 启动开发服务器；`npm run build` 输出 `dist/`；`npm run preview` 预览构建结果。页面顶栏显示版本和短 git 提交号，例如 `v3.4 · abc1234`。浏览器控制台也会记录版本、提交号和构建时间。生产构建会生成 `dist/version.json`，其中包含版本与提交信息。

常用 URL 参数包括 `?seed=N`（固定随机种子）、`?demo=1`（示例作品）、`?vessel=...`、`?quality=high|medium|low`、`?light=...`、`?tpl=...` 和 `?wind=1`。调试接口挂在 `window.__ikebana`；具体字段以当前代码为准。

## 测试

完整测试：

```bash
npm test
```

`scripts/test-all.mjs` 依次运行 Node 单元测试与插点测试、Vite 构建、在空闲端口启动 Vite preview，并通过 Playwright 运行 `tests/templates_test.py`。测试浏览器流程需要 `python3` 与 Playwright；可选设置 `CHROME_PATH` 指定浏览器路径，设置 `SKIP_BUILD=1` 跳过构建。

也可以单独运行：

```bash
npm run test:node
npm run test:unit
npm run test:insert
npm run test:templates
```

`npm run test:templates` 需要 `IKB_BASE` 指向正在运行的 preview 地址，例如 `IKB_BASE=http://localhost:4179/`。设置 `IKB_CODEX_DIR` 可启用应用引用的 Codex 数据快照 sha 校验；不设置时跳过该校验。CI 配置位于 `ci/github-actions-ci.yml`（需由有 workflow 权限的账号复制到 `.github/workflows/ci.yml` 才会生效）。

## 目录结构

以下目录和文件已在当前仓库核对存在：

- `src/`：应用源代码。
  - `src/main.js`：入口与应用启动。
  - `src/plants.js`：花材注册及程序化模型。
  - `src/flowers-next.js`：扩展花材与花头几何。
  - `src/models3d/`：3D 模型相关代码。
  - `src/scan/`：扫描 GLB 加载与变形。
  - `src/app/`：面板、交互、数据和作品逻辑。
  - `src/stage/`：微缩展台与场景渲染。
- `public/`：静态资源。
  - `public/flower-data.json`、`public/flower-data.csv`：花材数据。
  - `public/care-copy.json`：养护文案数据。
  - `public/scans/`：扫描模型、缩略图与授权说明。
- `scripts/`：数据导入、构建和测试编排脚本。
- `data/sources/`：输入快照和来源资料。
- `tests/`：Node、Playwright 和其他测试。

## 数据

`public/flower-data.json` 是运行时可编辑的花材数据源；CSV 是表格副本。数据脚本从 `data/sources/ikebana-codex/` 读取输入，当前快照日期为 2026-10-18。可用环境变量 `IKB_CODEX_DIR` 覆盖目录，也可向相应 CLI 脚本传入目录参数。代码或现有资料没有明确来源的值必须标为“待确认”，不能据此推断。

扫描花材的尺寸和静态元数据来自代码中已有说明；季节、瓶插天数、价格、处理要点及物理参数没有可靠来源时显示“待确认”。

## 素材与授权

- 程序化花材：几何与纹理均由代码生成（`src/plants.js`、`src/flowers-next.js`、`src/models3d/`、`src/texgen.js` 等）。
- 3D 扫描模型：应用**会**从 `public/scans/` 加载 11 个外部扫描 GLB（作者 ffish.asia / floraZia.com，GLB 内嵌授权为 CC0-1.0）。逐文件来源与授权见 [`public/scans/LICENSES.md`](public/scans/LICENSES.md)。原始 Sketchfab 页面尚未在线重新核验，发布前需逐一确认。
- 其他图片（扫描缩略图、`wechat-qr.png`）的授权：待确认。

## 已知限制

- 扫描枝的可调长度受模型真实长度、瓶口和水位限制。
- 扫描花和部分数据字段仍有待确认内容；没有来源的花材数据必须继续标为“待确认”。
- 某些扫描模型的花头不支持换色或缩放，具体以花材卡说明为准。
- 物理效果是轻量求解和几何近似，不是刚体模拟；真实设备的 FPS 与 GPU 时间待确认。
- 价格功能默认关闭；花材信息卡保留季节、瓶插天数与养护资料。
- “发给工作室”仍是占位入口，不下单、不支付。
- 剪贴板复制在受限或非 HTTPS 环境中可能失败，可改用下载文本。

## 更新记录

历史版本说明、v1.x 至 v3.4 记录及本轮 / batch 日志已移至 [`CHANGELOG.md`](CHANGELOG.md)。

## 使用提示

1. 选择器皿后，从花材卡加入枝条。
2. 用长度、倾斜、朝向和弯度控件调整结构。
3. 需要固定入口时使用插点面板；恢复自动会交回求解器。
4. 通过模板面板练习主枝、副枝和客枝的轮廓。
5. 保存作品前检查水位、稳定性和花材信息卡中的待确认标记。
6. 使用导出功能生成图片或文字；价格功能关闭时不会输出价格。

## 开发约定

- 源代码使用 ES modules；Vite 负责开发服务器和生产构建。
- three.js 版本由 `package.json` 的依赖声明控制。
- 构建时读取当前 git 提交号，并把它注入页面、控制台日志和 `dist/version.json`。
- `public/flower-data.json` 是可直接编辑的运行时数据文件；修改后应同步检查 CSV 副本。
- 数据导入脚本应保留来源、访问日期和待确认状态。
- 扫描模型只在第一次使用对应花材时懒加载，加载前显示占位枝。
- `public/scans/LICENSES.md` 是扫描模型授权核对清单，不替代来源网站的原始页面。
- 任何许可证、来源或花材事实都不得根据文件名、常识或模型外观自行补写。

## 构建产物参考

最近一次 `npx vite build` 的主要 JavaScript chunk（未压缩）为：

- `dist/assets/three-D9g07JKx.js`：561.17 kB。
- `dist/assets/index-DiFJeGUI.js`：240.16 kB。
- `dist/assets/loadScanStem-CFGNMioT.js`：130.07 kB。
- `dist/assets/flowers-DF9YT9tX.js`：120.32 kB。
- `dist/assets/post-BBTyz6hc.js`：108.42 kB。

文件名和大小会随代码、依赖与提交变化；上述数字只是本次本地构建结果。

## 浏览器测试排查

如果 preview 端口被占用，可指定其他端口，并把同一个地址传给 `IKB_BASE`：

```bash
npm run build
npm run preview -- --port 4179
IKB_BASE=http://localhost:4179/ npm run test:templates
```

Playwright 找不到浏览器时可设置 `CHROME_PATH`。如果没有设置 `IKB_CODEX_DIR`，测试不会执行 Codex 快照 sha 校验；这不代表数据来源已经核验。

## 版本与历史

当前页面显示的版本来自构建注入值，不能仅凭 README 推断部署版本。提交号带有 `-dirty` 时，表示构建工作区存在未提交修改。

更完整的版本说明、旧版本变更、批次记录和本轮日志请查看 [`CHANGELOG.md`](CHANGELOG.md)。

## 可复现检查

构建前可运行 `git status --short` 查看工作区状态。

构建后可检查 `dist/version.json` 与页面顶栏是否显示同一提交号。

若只修改花材数据，先确认 JSON 语法，再运行单元测试。

若修改扫描加载逻辑，应至少运行 Node 测试和一次 preview 浏览器测试。

授权核验属于发布前人工步骤，不能由构建成功代替。
