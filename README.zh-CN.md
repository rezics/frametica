<h1 align="center">
  <img src="docs/images/frametica.svg" width="100%" alt="Frametica">
</h1>

<p align="center">
  <a href="https://github.com/rezics/frametica/releases"><img src="https://img.shields.io/github/v/release/rezics/frametica?logo=github&amp;label=&amp;labelColor=202438&amp;color=2864b7" alt="最新正式版"></a>
  <a href="https://www.tampermonkey.net/"><img src="https://img.shields.io/badge/Tampermonkey-202438?logo=tampermonkey&amp;logoColor=white" alt="Tampermonkey（油猴）"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/AGPL--3.0--only-c62f5e" alt="AGPL-3.0-only 许可证"></a>
</p>

<p align="center">
  <strong>调节倍速，截取画面，按需安装插件</strong><br>
  适用于哔哩哔哩、YouTube 等视频站点的油猴脚本。
</p>

<p align="center">
  <a href="README.md">English</a> ·
  <a href="#安装">安装</a> ·
  <a href="docs/plugins.zh-CN.md">插件开发</a> ·
  <a href="https://github.com/rezics/frametica/issues">反馈问题</a>
</p>

## 安装

先在桌面浏览器安装 [Tampermonkey（油猴）](https://www.tampermonkey.net/)。从下表选择版本，在油猴中确认安装，然后刷新页面。三个版本可共存，各自保存设置。

> [!NOTE]
> **哔哩哔哩版和插件管理面板需要 v0.4.0 或更高版本。** 如果[最新正式版](https://github.com/rezics/frametica/releases/latest)仍是 v0.3.x，请先[从源码构建](#从源码构建)。升级时请一并更新通用版，避免旧版抢先接管 B 站页面。

| 点击安装                                                                                                            | 适用范围                                                                        |
| ------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| [**哔哩哔哩版**](https://github.com/rezics/frametica/releases/latest/download/frametica.bilibili.user.js) · v0.4.0+ | `www.bilibili.com`、`t.bilibili.com`、`space.bilibili.com`、`live.bilibili.com` |
| [**YouTube 版**](https://github.com/rezics/frametica/releases/latest/download/frametica.youtube.user.js)            | 桌面版 `www.youtube.com` 的视频播放页和 Shorts                                  |
| [**通用版**](https://github.com/rezics/frametica/releases/latest/download/frametica.user.js)                        | 其他 HTTP(S) 页面上的 HTML5 视频，排除上述站点的 HTTPS 页面                     |

## 第一次使用

<p align="center">
  <a href="docs/images/bilibili-library.png"><img src="docs/images/bilibili-library.png" width="49%" alt="哔哩哔哩浅色插件库与记忆倍速选项"></a>
  <a href="docs/images/youtube-manager.png"><img src="docs/images/youtube-manager.png" width="49%" alt="YouTube 深色管理面板与原生倍速选项"></a>
</p>

- **打开管理面板**。从油猴菜单进入 **Frametica 设置** 或 **Frametica settings**。也可以展开播放页边缘的快捷工具栏。B 站没有视频的页面也有设置入口。
- **选择插件**。在 **插件库** 里搜索名称或用途，查看适用站点、权限和默认选项，点击 **安装** 并确认。安装立即生效。在 **已安装** 中可切换开关、调整选项或卸载可选插件。修改选项后点击 **保存**。
- **切换外观**。进入 **外观与工具栏**，选择 **跟随站点** 和 **自动**，界面会跟随当前网站的配色。YouTube 使用黑白控件、圆形按钮和红色点缀，B 站使用蓝粉强调色和紧凑的小圆角控件。还可以切换语言、密度、工具栏位置，拖动或用箭头调整工具顺序。
- **自制主题**。在 **外观与工具栏 → 新建主题** 选择界面风格和两套强调色，实时预览深浅模式。**创建主题** 会把主题插件保存到本机，再点 **保存** 应用选择。在 **已安装 → 主题** 可编辑个人主题、回退到上一版或导出主题。[查看编辑器截图](docs/images/theme-editor.png)
- **配置快捷键**。在 **快捷键** 搜索操作或按键，添加、替换或禁用按键。输入框、录入快捷键时和打开弹窗时不会触发播放操作。

B 站版默认使用简体中文，YouTube 和通用版默认使用英文。英文界面可从 **Appearance → 简体中文 → 保存** 切换。

## 插件与使用场景

三个版本都提供倍速和截图图库。单张截图可保存为 PNG、复制或移除，点时间戳跳回对应画面，也可将全部截图打包为 ZIP。**画面调整、AB 循环、逐帧播放、定时停止、画中画、快捷倍速** 是三个版本共用的可选插件。通用版还可安装网页全屏。

### 哔哩哔哩

新安装时有 7 个常用功能和 1 个站点主题。播放页可直接调速、截图、查看封面、搜索和导出字幕、生成分享卡片、切换网页全屏、复制视频信息和时间点链接。插件库另有 42 个 B 站专属插件、6 个跨站工具和 3 个主题。

| 场景             | 可以安装的功能                                                                                                                |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| 看视频和番剧     | 记忆倍速、默认画质与播放模式、自动连播、从头播放、分 P 切换、离开时暂停、时钟与剩余时长、迷你播放器、自动关灯、鼠标和触摸手势 |
| 查找与保存       | 弹幕开关、过滤与时间戳跳转，搜索当前分 P 弹幕池并导出 XML、JSON 或 ASS，保存页面提供的公开音视频文件                          |
| 主页与播放页     | 自定义导航栏、搜索框按编号直达、隐藏推荐与弹窗、过滤 UP 主或标题、展开简介与选集、深色阅读、清理链接参数                      |
| 动态、空间和评论 | 过滤关键词与作者、调整动态宽度、复制链接、查看高清头像、保存原图、导出动态和专栏图集                                          |
| 收藏与稍后再看   | 调用站内收藏和稍后再看入口、跳转普通播放页、选择推荐视频的打开方式                                                            |
| 直播             | 精简礼物和通知、设置前后台音量、默认模式与画质、静音或暂停首页预览                                                            |

默认用 <kbd>Shift</kbd> + <kbd>↑</kbd> / <kbd>↓</kbd> 调速，<kbd>W</kbd> 切换网页全屏，<kbd>Esc</kbd> 退出。

<details>
<summary>展开查看可选插件的快捷键</summary>

| 快捷键                                                      | 操作                                            |
| ----------------------------------------------------------- | ----------------------------------------------- |
| <kbd>Alt</kbd> + <kbd>M</kbd>                               | 切换迷你播放器                                  |
| <kbd>Alt</kbd> + <kbd>↑</kbd> / <kbd>↓</kbd>                | 切换分 P                                        |
| <kbd>Alt</kbd> + <kbd>B</kbd> / <kbd>C</kbd> / <kbd>W</kbd> | 分别切换弹幕、字幕、宽屏                        |
| <kbd>Alt</kbd> + <kbd>0</kbd>                               | 回到开头                                        |
| <kbd>Alt</kbd> + <kbd>Enter</kbd>                           | 直达顶栏搜索框中输入的 BV、av 或 UID 对应的页面 |

</details>

### YouTube

在播放器的 **Settings → Playback speed → Advanced Mode** 管理自定义倍速。在普通观看模式展开右侧 **Frametica tools**，可查看封面、生成 PNG 分享卡片、搜索和复制字幕或导出 VTT、SRT、TXT。

在 Shorts 页面，打开 **Frametica 工具 → 生成分享卡片**，即可复制或下载当前短视频的 PNG 卡片。卡片包含 Shorts 链接，优先使用竖版封面。

用 <kbd>W</kbd> 切换网页全屏，<kbd>Esc</kbd> 退出，<kbd>S</kbd> 打开站内可用的 **Save to playlist**。

## 订阅源和备份

- 官方插件随脚本提供，可离线安装。**订阅源 → 打开文件** 可载入[示例目录](registry/index.json)，也可粘贴 JSON 或允许跨域访问的 HTTPS 地址。点 **添加订阅源 → 浏览** 后再选择插件。示例含听写与复习、视频笔记、樱花粉和石墨蓝。
- 订阅源只接受 Frametica 主题和预定义播放器指令。不会执行远程脚本、样式表或 Bilibili-Evolved 组件。手动刷新远程目录后，在 **可用更新** 查看权限并确认升级。可回退上一版，移除订阅源会保留已安装的插件。
- **导入与导出** 备份当前版本已保存的插件设置、倍速、快捷键和外观选择。订阅源、插件内容、个人主题文件和截图需另行保留。迁移到另一台设备时，先安装同一站点版本和需要的插件，再导入备份。

## 常见问题

- **没有弹出安装界面？** 确认油猴已启用。若 Chromium 浏览器提供 **允许用户脚本** 开关，请在扩展详情中开启。浏览器若下载了文件，可从油猴管理面板的 **实用工具** 导入。[Tampermonkey FAQ](https://www.tampermonkey.net/faq.php?q=Q209)
- **找不到工具或插件没有生效？** 返回普通观看模式，查看 **已安装** 中的适用域名、依赖和状态。隐藏工具栏后仍可从油猴打开设置。**关于 → 诊断** 会显示启动错误。
- **截图或字幕不可用？** 读取视频画面需要浏览器允许。字幕导出依赖站点提供的可访问字幕或转录文本。逐帧功能按设定帧率估算步长，画中画需要浏览器和播放器支持。
- **下载结果不完整？** 弹幕导出范围为当前弹幕池，屏幕过滤依赖 DOM 渲染。音视频下载只列出当前普通视频页已提供的公开文件，DASH 音视频分开保存，不自动合并。番剧、受保护和加密媒体不提供下载。
- **如何卸载？** 在油猴管理面板停用或删除对应脚本，再刷新页面。

## 从源码构建

构建目标为 Chromium 111+ 和 Firefox 128+。使用 Node.js 22.13+ 与 `package.json` 固定的 pnpm 版本。

```sh
git clone https://github.com/rezics/frametica.git
cd frametica
pnpm install --frozen-lockfile
pnpm build
```

从油猴管理面板导入 `dist/frametica.bilibili.user.js`、`dist/frametica.youtube.user.js` 或 `dist/frametica.user.js`。只构建单个版本时，执行 `pnpm build --preset bilibili`，或将参数换为 `youtube`、`default`。

运行 `pnpm check` 检查格式、代码和类型。首次运行浏览器测试前执行 `pnpm exec playwright install chromium`。构建后可运行 `pnpm exec playwright test tests/manager.spec.mjs` 验证管理面板。用 BrowserOS Neo 调试时，通过 `FRAMETICA_NEO_URL` 指定本地端点，运行 `pnpm neo list`。

[插件开发指南](docs/plugins.zh-CN.md)介绍插件清单、生命周期、设置、主题和订阅格式。

## 发布与许可

推送与 `package.json` 版本一致的 `vX.Y.Z` 标签后，[GitHub Actions](.github/workflows/release.yml) 会执行检查和构建，将三个脚本上传到同一个 GitHub Release。正式版由油猴按配置的周期检查更新。

[Frametica](https://github.com/rezics/frametica) 使用 [AGPL-3.0-only](LICENSE) 许可。分发脚本时应提供对应源码及构建脚本，或同时提供其链接。自行构建发行版时，可用 `FRAMETICA_SOURCE_URL` 指定对应源码，用 `FRAMETICA_UPDATE_BASE_URL` 指定更新文件所在目录。

管理面板交互和 B 站功能设计参考了 [Bilibili Evolved](https://github.com/the1812/Bilibili-Evolved/blob/5015359/src/components/settings-panel/SettingsContainer.vue)。发行脚本包含 [Lucide](licenses/lucide.txt)、[shadcn/ui](licenses/shadcn.txt) 和[其他 UI 依赖](licenses/ui-dependencies.txt)的许可声明。
