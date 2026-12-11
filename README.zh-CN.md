# Frametica

[English](README.md) · [简体中文](README.zh-CN.md)

Frametica 是一个给网页视频用的油猴脚本。它可以调节播放速度、截取视频画面，并为桌面版 YouTube 增加封面查看、字幕导出和网页全屏。

[GitHub 源码](https://github.com/rezics/frametica) · [版本与更新记录](https://github.com/rezics/frametica/releases) · [反馈问题](https://github.com/rezics/frametica/issues)

## 安装

1. 在桌面浏览器安装 [Tampermonkey（油猴）](https://www.tampermonkey.net/)。
2. 在下表选择需要的脚本，打开链接并在油猴弹出的页面点击 **安装**。
3. 打开或刷新视频页面。通用版会显示悬浮工具栏，YouTube 版会在播放器内加入新按钮。

| 脚本                  | 适用范围                                                      | GitHub 源                                                                                                 |
| --------------------- | ------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Frametica             | HTTP(S) 网页上的 HTML5 视频，排除 `https://www.youtube.com/*` | [安装通用版](https://github.com/rezics/frametica/releases/latest/download/frametica.user.js)              |
| Frametica for YouTube | 桌面版 YouTube 的 `www.youtube.com/watch` 播放页              | [安装 YouTube 版](https://github.com/rezics/frametica/releases/latest/download/frametica.youtube.user.js) |

只看 YouTube，安装 YouTube 版即可。两个版本可以同时安装，设置各自保存。脚本的桌面浏览器构建目标是 Chromium 111+ 和 Firefox 128+，油猴扩展本身的浏览器要求以扩展商店为准。

安装链接会指向最新的正式发布版。发布版会通过油猴检查 GitHub 上的更新，检查频率由油猴设置决定。也可以[从源码构建并导入](#从源码构建)。

## 使用

- **调速** · 通用版在悬浮工具栏调速，默认步长为 `0.25×`。YouTube 版可在播放器的 **Settings → Playback speed → Advanced Mode** 添加、自定义或移除速度。
- **截帧** · 点相机按钮打开截图图库。单张可保存为 PNG、复制或移除，点击时间戳可跳回对应画面。**Save all** 将原始 PNG 打包为 ZIP。
- **封面、字幕和分享卡片** · 在 YouTube 普通观看模式下，悬停或聚焦页面右侧的 **Frametica tools**。**View cover** 可以预览和下载封面，**View subtitles** 会打开 YouTube 的字幕面板并提供复制及 VTT、SRT、TXT 导出，**Create share card** 可生成 PNG 分享卡片。
- **网页全屏和快捷键** · YouTube 原生全屏按钮旁边是 **Web fullscreen**。默认按 **W** 切换网页全屏、按 **Esc** 退出、按 **S** 打开 YouTube 的 **Save to playlist**（该操作可用时）。在 **Frametica settings → Shortcuts** 可修改按键。
- **设置** · 可从油猴菜单打开 **Frametica settings**，开关功能或调整偏好。

## 常见问题

- **点链接没有出现安装界面？** 确认油猴已启用。在当前 Chromium 浏览器的油猴扩展详情中开启 **Allow User Scripts（允许用户脚本）**。如果浏览器没有这个选项，按油猴 FAQ 开启扩展开发者模式。如果浏览器把脚本下载为文件，可从油猴管理面板的 **Utilities（实用工具）** 导入该 `.user.js` 文件。[Tampermonkey FAQ](https://www.tampermonkey.net/faq.php?q=Q209)
- **YouTube 上找不到右侧工具？** 回到桌面版 YouTube 的普通观看模式。影院模式、原生全屏和网页全屏会隐藏右侧工具入口。
- **截图失败或没有可导出的字幕？** 截图需要浏览器允许读取视频帧。字幕导出需要 YouTube 已提供可用的字幕或转录文本。切换字幕轨道后若文本尚未加载，可按面板提示重新加载播放字幕。
- **如何卸载？** 在油猴管理面板停用或删除对应脚本，然后刷新视频页面。

## 从源码构建

使用 Node.js 22.13+ 和 `package.json` 中固定的 pnpm 版本。克隆仓库后运行以下命令。

```sh
git clone https://github.com/rezics/frametica.git
cd frametica
pnpm install --frozen-lockfile
pnpm build
```

在油猴管理面板导入 `dist/frametica.user.js` 或 `dist/frametica.youtube.user.js`。只构建一个版本时，使用 `pnpm build --preset default` 或 `pnpm build --preset youtube`。

`pnpm check` 检查格式、代码和类型。首次运行浏览器测试前执行 `pnpm exec playwright install chromium`，随后运行 `pnpm test`。交互式排查使用 BrowserOS Neo，可通过 `pnpm neo list` 连接 `FRAMETICA_NEO_URL` 指定的本地端点。

脚本预设和匹配规则见 [`packages/userscript/src/presets/`](packages/userscript/src/presets/)。功能和站点适配在 [`packages/plugins/src/`](packages/plugins/src/)，插件依赖由 [`packages/core/`](packages/core/) 管理，共享接口和 UI 分别位于 [`packages/contracts/`](packages/contracts/) 和 [`packages/ui/`](packages/ui/)。

## 发布与许可

推送与 `package.json` 版本一致的 `vX.Y.Z` 标签后，[GitHub Actions](.github/workflows/release.yml) 会运行检查和构建，将两个 `.user.js` 文件上传到同一个 GitHub Release。脚本元数据会指向该版本的源码标签，以及用于检查和下载更新的正式版地址。

Frametica 使用 [AGPL-3.0-only](LICENSE) 许可。分发脚本时应提供对应源码及构建脚本，或同时提供其链接。自行构建发行版时，可用 `FRAMETICA_SOURCE_URL` 指定对应源码，用 `FRAMETICA_UPDATE_BASE_URL` 指定更新文件所在目录。

界面交互参考了 [Bilibili Evolved](https://github.com/the1812/Bilibili-Evolved/blob/5015359/src/components/settings-panel/SettingsContainer.vue)。发行脚本包含 [Lucide](licenses/lucide.txt)、[shadcn/ui](licenses/shadcn.txt) 和[其他 UI 依赖](licenses/ui-dependencies.txt)的许可声明。
