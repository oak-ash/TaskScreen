# TaskScreen

TaskScreen 是面向教室多媒体设备的早读任务大屏，支持 **Windows 与 Linux**，使用 **Tauri 2 + Rust + TypeScript/Vite + Lit + @material/web** 构建。

- 无参数启动：Material Design 3 设置界面（默认深色）。
- `--reading` / `-r` 启动：无边框全屏早读界面。
- 主任务单科、多条背诵范围；次要任务科目/条目不限。
- 设置页提供 16:9 实时预览，与全屏界面共用同一个布局组件。
- Windows 系统强调色 / Linux GNOME/KDE 强调色 → 完整 MD3 明暗语义色板；取色失败自动回退。
- 所有 MD3 文本配对保证 WCAG 对比度 ≥ 4.5:1。
- 任务过期自动清理；阅读模式在未设置/过期时提示创建。
- 支持自定义阅读背景/文字色、系统已安装字体、本地 `.ttf/.otf` 字体文件。

## 快速开始

要求：Node.js ≥ 22、pnpm 11、Rust stable ≥ 1.97；Windows 需要 WebView2（Windows 11 通常已内置），Linux 需要 WebKitGTK 4.1。

```bash
pnpm install
pnpm tauri dev          # 设置模式
pnpm tauri dev -- -- --reading   # 阅读模式
```

Linux 依赖（Ubuntu 22.04/24.04）：

```bash
sudo apt-get install -y \
  libwebkit2gtk-4.1-dev libgtk-3-dev libsoup-3.0-dev \
  libjavascriptcoregtk-4.1-dev libayatana-appindicator3-dev \
  librsvg2-dev libxdo-dev libssl-dev patchelf pkg-config build-essential
```

`pnpm-workspace.yaml` 中的 `allowBuilds` 用于允许 esbuild 执行安装脚本（pnpm 11 的构建脚本审批机制）。

生产构建：

```bash
pnpm typecheck
pnpm build
pnpm tauri build
```

Windows/Linux 安装包由 GitHub Actions 构建，本地不需要、也不建议执行 `tauri build`。

Linux 打包（CI 默认只构建 `.deb`）：

```bash
pnpm tauri build --bundles deb
```

产物在 `src-tauri/target/release/bundle/deb/`。AppImage 需要额外下载 `AppRun`/`linuxdeploy`，可手动执行 `pnpm tauri build --bundles appimage`；部分受限网络环境可能在下载阶段失败。Linux 侧优先 X11；Wayland 也可运行，但全屏时序和合成器行为需要目标机验收。

已在 Ubuntu 24.04（aarch64）+ WebKitGTK 2.52 + X11（Xvfb/Openbox）完成冒烟测试：设置页、阅读模式全屏、主/次任务分栏、实时预览、退出确认、Esc 直接退出、未设置任务提示、自定义浅色配色、本地字体文件加载均正常。Windows 构建继续由 Windows 工作流负责。

### Linux 界面验证（X11 / WebKitGTK）

![Linux 设置界面](docs/screenshots/linux-settings.png)

![Linux 阅读模式](docs/screenshots/linux-reading.png)

![Linux 未设置任务提示](docs/screenshots/linux-no-task.png)

![Linux 自定义浅色阅读配色](docs/screenshots/linux-reading-light.png)

## 启动参数与外部调度

| 启动方式 | 行为 |
| --- | --- |
| 无参数 | 设置模式，普通窗口；优先 1500×950，按当前显示器工作区和 DPI 自动缩小 |
| `--reading` | 阅读模式，无边框全屏 |
| `-r` | `--reading` 的短别名 |

Windows 的 ClassIsland“运行程序”动作中：

- 程序：安装目录下的 `TaskScreen.exe`（具体文件名以安装包为准，可在文件选择器中确认）。
- 参数：`--reading`

Linux 上 ClassIsland 不可用，可用桌面会话的 autostart、systemd user timer 或教室管理系统触发 `taskscreen --reading`。TaskScreen 本身仍不实现自启动、定时器或计划任务；启动时机完全交给外部调度器。

## 使用说明

1. 无参数启动，填写主任务科目与背诵范围。范围 A / B 会直接拼接，例如 A=`第一课至`、B=`第五课`，显示为“背诵第一课至第五课”。
2. 可选启用次要任务；每一项显示在阅读界面右侧，并连续编号。
3. 调整阅读背景色、文字色、字体与过期时长。
4. 点击“保存任务”。保存后计时开始，默认 24 小时过期。
5. 以 `--reading` 启动即可全屏展示。

阅读模式：

- 右上角退出按钮 → 二次确认。
- `Esc` → 直接退出应用（不再确认）。
- 未设置/已过期 → 显示“未设置任务，是否现在创建？”，点击后切回设置模式。
- 阅读界面不跟随 MD3 主题，始终使用用户设置的颜色。

## 数据与过期策略

配置路径：

```text
Windows: %APPDATA%\com.taskscreen.app\taskscreen.json
Linux:   ~/.config/com.taskscreen.app/taskscreen.json
```

字体目录：

```text
Windows: %APPDATA%\com.taskscreen.app\fonts\
Linux:   ~/.config/com.taskscreen.app/fonts/
```

任务数据示例：

```json
{
  "schemaVersion": 1,
  "task": {
    "main": {
      "course": "语文",
      "goals": [{ "rangeA": "第一课至", "rangeB": "第五课" }]
    },
    "secondary": [
      { "course": "英语", "rangeA": "Unit 1", "rangeB": "Unit 3" }
    ]
  },
  "savedAt": 1764300000000,
  "expiryHours": 24,
  "presets": {
    "courses": ["语文", "数学"],
    "rangeA": ["第一课至"],
    "rangeB": ["第五课"]
  },
  "display": {
    "background": "#0B1220",
    "textColor": "#F2F5F9",
    "font": { "kind": "default" }
  },
  "themeMode": "dark"
}
```

过期规则：

- 基准是 `savedAt`（最后一次保存任务的时间），`expiresAt = savedAt + expiryHours × 3600000`。
- 默认 24 小时，允许 1–168 小时。
- 每次启动先检查过期，再执行模式逻辑。
- 过期后清空 `task` 与 `savedAt`，保留预设、显示设置、主题偏好。
- 设置模式启动时自动清除并提示；阅读模式启动时显示创建提示。
- 保存任务会刷新 `savedAt`，也就是重新计时。

## 动态取色数据流

```text
系统强调色（Windows / Linux GNOME/KDE）
  └─ invoke("plugin:window-integration|get_accent_color") -> "#rrggbb" | null
       └─ invoke("get_m3_palette", { accentColor })
            ├─ 解析为 ARGB：0xFFRRGGBB
            ├─ 失败/null：使用默认种子 #4A6FA5，source = fallback
            ├─ aphrody_m3_tokens::dynamic::seed_to_palette(seed)
            │    └─ 13 阶主色 tone（返回给前端 tones/toneValues）
            ├─ DynamicScheme::from_argb(seed, TonalSpot, light/dark)
            │    └─ 49 个 MD3 语义角色
            ├─ WCAG 对比度审计 + 黑/白兜底校正
            └─ 返回 seed/source/tones/light/dark/contrast
                 └─ 前端写入 :root 的 --md-sys-color-*
                      └─ matchMedia / onThemeChanged 切换 light/dark
```

两点说明：

1. **为什么前端先取强调色**：`tauri-plugin-window-integration` 只把 `get_accent_color` 暴露为 IPC command，没有公开的 Rust 函数；因此由前端取色，Rust command 负责解析、回退、色板生成与对比度校正。
2. **为什么 13 阶色板之外还要展开 49 个角色**：`seed_to_palette` 返回的是主色家族的 13 个 tone，只靠它会把 secondary/tertiary/error 压成同一色系。`get_m3_palette` 保留 13 阶 `tones` 字段，同时用同 crate 的 `DynamicScheme` 展开完整角色表，保证 MD3 语义正确。

Linux 上该插件读取 GNOME 的 `accent-color` 或 KDE 的 `kdeglobals`；其他桌面环境返回 `null` 时使用默认种子色。前端不会在色板就绪前渲染 MD3 界面；启动加载页使用 CSS 系统色 `Canvas/CanvasText`，不会出现硬编码的 MD3 语义色兜底。

## 对比度保证

Rust 侧使用 WCAG 相对亮度公式计算 `(L1 + 0.05) / (L2 + 0.05)`，检查：

- `on-primary/primary`、`on-secondary/secondary`、`on-tertiary/tertiary`、`on-error/error`
- 四组 `on-*-container/*-container`
- `on-surface/surface`、`on-surface-variant/surface-variant`、`on-background/background`、`inverse-on-surface/inverse-surface`
- `on-surface` 对 5 个 `surface-container-*` 层级
- `primary/surface`、`error/surface`

共 19 对 × 明暗两套 = 38 项。低于 4.5:1 时用白色/黑色中对比度更高者替换前景色，并记录在 `contrast.adjustments`。标准 M3 TonalSpot 色板通常全部通过；校正分支是兜底，代码中有注释说明。设置页“动态配色”卡片显示 `passed/checked`。

设置界面本身只使用 primary、surface、outline、error 等语义角色，避免引入过多色系；所有颜色只写 `var(--md-sys-color-*)`，不写具体色值兜底。

## 自定义字体

- 设置页字体来源：默认 / 系统已安装字体 / 本地字体文件。
- 本地文件通过 Tauri 文件对话框选择，Rust 校验 `.ttf/.otf`、大小 ≤ 32 MB，复制到应用 `fonts/` 目录。
- 前端通过 `load_font_bytes` 获取 ArrayBuffer，使用 `FontFace` API 加载；`load_font_bytes` 只允许读取应用字体目录，避免变成任意文件读取接口。
- 系统字体输入名称后直接应用；回退栈同时包含 Linux 的 Noto Sans CJK SC、Source Han Sans SC、WenQuanYi Micro Hei 和 Windows 的微软雅黑、Segoe UI。
- 自定义字体只作用于阅读界面。设置界面使用仓库内 `HarmonyOS_Sans_SC_Bold.ttf` 作为标题字体，正文使用系统 UI 字体。
- 自定义背景/文字色只作用于阅读界面，默认 `#0B1220` / `#F2F5F9`。

## 项目结构

```text
.
├─ src/
│  ├─ app.ts                 启动、模式路由、字体预加载、错误屏
│  ├─ api.ts                 invoke 封装与取色编排
│  ├─ types.ts               Rust 数据结构的 TS 镜像
│  ├─ theme/palette.ts       写入 --md-sys-color-*、主题监听
│  ├─ theme/contrast.ts      前端对比度警告
│  ├─ theme/fonts.ts         FontFace 加载与字体栈
│  ├─ components/
│  │  ├─ settings-view.ts    设置页
│  │  ├─ reading-view.ts     阅读模式、退出确认、未设置提示
│  │  ├─ reading-surface.ts  主/次任务共享布局与字号自适应
│  │  ├─ preview-pane.ts     16:9 实时预览
│  │  └─ preset-input.ts     文本输入 + 预设下拉
│  └─ styles/                fonts.css / app.css / reading.css
├─ src-tauri/
│  ├─ src/lib.rs              Builder、setup、AppState
│  ├─ src/cli.rs             --reading/-r 解析
│  ├─ src/commands.rs        Tauri commands
│  ├─ src/model.rs           数据模型、校验、过期判断
│  ├─ src/storage.rs         配置读写、损坏备份、过期清理
│  ├─ src/color.rs           取色回退、13 tones、49 角色、对比度
│  ├─ src/fonts.rs           字体导入/读取/路径校验
│  ├─ src/window.rs          设置/阅读窗口形态切换
│  ├─ tauri.conf.json        窗口、CSP、CLI、基础打包配置
│  ├─ tauri.linux.conf.json  Linux 打包目标（默认 deb）
│  └─ capabilities/          最小权限声明
├─ .github/workflows/build-windows.yml
├─ .github/workflows/build-linux.yml
└─ src/assets/fonts/HarmonyOS_Sans_SC_Bold.ttf
```

## 权限与安全

`src-tauri/capabilities/default.json` 只授予：

- `core:default`
- `dialog:default`（选择字体文件）
- `window-integration:default`（读取系统强调色）

没有 fs、shell、http、autostart 权限。字体文件读取、配置读写、窗口形态切换都由自定义 Rust command 完成；字体读取命令会 canonicalize 并限制在应用 `fonts/` 目录内。

CSP：

```text
default-src 'self'; connect-src ipc: http://ipc.localhost;
img-src 'self' data:; style-src 'self' 'unsafe-inline';
font-src 'self'; script-src 'self'
```

`style-src 'unsafe-inline'` 用于动态写入 `--md-sys-color-*` 与阅读界面的内联变量。

## GitHub Actions

工作流：

- `.github/workflows/build-windows.yml`：Windows NSIS/MSI
- `.github/workflows/build-linux.yml`：Linux `.deb`（AppImage 可手动构建）

触发：

- `workflow_dispatch`
- push 到 `main`
- push tag `v*`
- pull request 到 `main`

关键命令：

```bash
pnpm install --frozen-lockfile
pnpm typecheck
pnpm build
cargo fmt --manifest-path src-tauri/Cargo.toml -- --check
cargo test --manifest-path src-tauri/Cargo.toml --lib
# Windows
pnpm tauri build
# Linux（CI 使用）
pnpm tauri build --bundles deb
```

产物：

- Windows：`src-tauri/target/release/bundle/nsis/*.exe`、`bundle/msi/*.msi`
- Linux：`src-tauri/target/release/bundle/deb/*.deb`（AppImage 为可选手动目标）

Windows 工作流在 `v*` tag 时创建草稿 Release；Linux 工作流上传 artifact，不自动创建 Release，避免两个工作流并发操作同一 Release。未配置代码签名证书，Windows 可能显示 SmartScreen 未知发布者提示。

## 第三方许可

- Tauri、@material/web、aphrody-m3-tokens 分别遵循其仓库中的 MIT / Apache-2.0 许可。
- `src/assets/fonts/HarmonyOS_Sans_SC_Bold.ttf` 由项目提供；对外分发时请遵守该字体原始许可。

## 已知限制

- Windows 与 Linux 均已加入构建配置；Linux 以 X11 优先，Wayland 需目标机验收。图形界面需要在实际桌面会话中验收。
- 安装包未签名。
- 系统字体名称不做安装校验，依赖浏览器回退栈。
- 导入的旧字体文件不会自动清理。
- 阅读界面按 16:9 单显示器优先设计；其他比例下会自动缩放并留边。
- Windows 需要较新的 WebView2；Linux 需要较新的 WebKitGTK（容器查询 `cqw`、`color-mix`）。
- 不包含自启动、定时器、托盘或单实例逻辑；Linux 上由外部调度器启动。
