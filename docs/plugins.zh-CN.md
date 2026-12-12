# Frametica 插件开发指南

[使用指南](../README.zh-CN.md) · [English](plugins.md) · [完整示例订阅源](../registry/index.json)

Frametica 支持两种扩展方式。若要做一套配色或几个可绑定快捷键的播放器动作，先试[订阅源](#发布订阅源)。需要读取页面、跟踪播放器或绘制自定义界面时，使用随脚本构建的 TypeScript 插件。两种方式都进入同一个插件库。

## 新增原生插件

在 [packages/plugins/src](../packages/plugins/src/) 下新建目录。下面的例子为 B 站视频标题增加可调字号，包含两个文件。

`packages/plugins/src/example-video-title/plugin.json`

```json
{ "sites": ["bilibili"], "export": "features" }
```

`packages/plugins/src/example-video-title/index.ts`

```ts
import { defineFeature, numberField, stylesheet } from '../sdk';

export const features = [
  defineFeature({
    id: 'example-video-title',
    group: 'display',
    icon: 'article',
    label: 'Video title size',
    description: 'Adjust the title on Bilibili video pages.',
    zh: { label: '视频标题字号', description: '调整哔哩哔哩播放页的标题字号。' },
    hosts: ['www.bilibili.com'],
    permissions: ['page.style'],
    settings: { size: numberField('Font size (px)', '字号（像素）', 22, 14, 30) },
    activate(ctx, options) {
      stylesheet(ctx.signal, `#viewbox_report .video-title { font-size: ${options.size}px !important; }`);
    },
  }),
];
```

执行 `pnpm build --preset bilibili`，将产物导入油猴。在 **插件库** 搜索“视频标题字号”并安装。改为 26 后保存，再禁用插件，标题应恢复站点字号。无需修改站点预设或管理面板。

- [构建脚本](../scripts/build.mjs) 扫描各一级目录的 `plugin.json`，按 `sites` 选择 `index.ts` 或 `index.tsx` 的具名数组导出。`default`、`youtube`、`bilibili` 分别对应通用版、YouTube 版、B 站版。清单中每个站点只能出现一次。
- 一个数组可以包含多项独立功能。每项 `id` 必须稳定、唯一且不含 `/`。原生代码随脚本打包，模块顶层只定义元数据与函数，所有页面副作用放在 `activate` 内。未安装时不启动。
- `hosts` 将运行范围进一步收窄到指定主机，例如只在 `live.bilibili.com` 启动。路径和页面类型由插件自行判断。`permissions` 用来向用户说明能力。原生插件与脚本共享执行环境，加入构建前应审查源码。
- [SDK](../packages/plugins/src/sdk/index.ts) 的 `toggle`、`numberField`、`choice` 和 `keywords` 分别生成开关、数字、单选和多行文本。管理面板根据 [SettingField](../packages/contracts/src/manager.ts) 渲染表单。`options` 会推断出相应的类型，设置保存在插件自己的 ID 下。
- `defineFeature` 在本插件选项变化时重新启动该功能。若界面使用 `activate(ctx, options, zh)` 的第三个参数生成文案，请设置 `localized: true`，使语言切换也会重新渲染。

### 依赖、播放器和清理

`dependencies` 列出需要用户安装并启用的功能 ID，例如分享卡片依赖 `thumbnail`。当依赖被禁用或当前主机不匹配时，面板会显示原因，插件保持已安装。

`requires` 列出实现需要的类型化服务。引用 [contracts](../packages/contracts/src/index.ts) 导出的同一个令牌，再通过 `ctx.get(token)` 取得服务。`defineFeature` 已声明 `preferences`。使用 `watchPlayer(ctx, setup)` 前，请从 `@frametica/contracts` 导入 `players`，并声明 `requires: [players]`。

当服务由另一个可选插件提供时，同时在 `dependencies` 声明提供者的功能 ID，在 `requires` 声明服务令牌。用户可以先安装使用服务的插件。它会等待提供者安装并启用，卸载提供者时也会自动暂停。

- 将窗口监听器绑定到 `ctx.signal`。通过 `ctx.onDispose` 注销工具、快捷键、计时器和观察器，恢复被改动的站点状态。
- `watchPlayer` 在切换播放器、视频或分 P 时终止上一次的局部信号。将播放器事件和请求绑定到 `setup(player, signal)` 的第二个参数。异步操作返回后先检查 `signal.aborted`，避免上一集的字幕或封面污染当前页面。
- 底层服务可使用 [definePlugin](../packages/core/src/index.ts) 声明 `provides`，在同步启动阶段逐个调用 `ctx.provide`。运行时按依赖顺序启动，按相反顺序清理。重复 ID、重复提供服务、缺失服务或循环依赖会使依赖图校验失败。
- [插件管理服务](../packages/plugins/src/registry/index.ts) 将设置写入串行队列，保存成功后再替换受影响的插件。新插件或新选项导致同步启动异常时会尝试回滚，其他独立功能继续运行。运行期异步请求失败需要由插件自行处理。诊断入口为 **关于 → 诊断**。

可参考[跨站播放工具](../packages/plugins/src/playback-tools/)、[B 站播放器](../packages/plugins/src/bilibili-player/)和[动态与评论](../packages/plugins/src/bilibili-enhancements/)。

## 发布订阅源

把下面的 UTF-8 JSON 粘贴到 **订阅源**，或保存为文件后通过 **打开文件** 读取。点击 **添加订阅源 → 浏览**，分别安装指令和主题。安装指令后可在快捷工具栏运行，也可在 **快捷键** 中绑定按键。主题需在 **外观与工具栏** 选中并保存。

```json
{
  "schemaVersion": 1,
  "id": "example",
  "name": "Example catalog",
  "plugins": [
    {
      "id": "replay",
      "version": "1.0.0",
      "label": "Replay",
      "description": "Go back five seconds.",
      "zh": { "label": "回听", "description": "后退 5 秒。" },
      "author": "Example",
      "sites": ["default", "youtube", "bilibili"],
      "commands": [{ "id": "back", "label": "Go back", "zh": "后退", "action": "seek", "value": -5 }]
    },
    {
      "id": "sakura",
      "version": "1.0.0",
      "label": "Sakura",
      "description": "Pink highlights with Bilibili controls.",
      "author": "Example",
      "sites": ["bilibili", "youtube"],
      "theme": { "style": "bilibili", "accent": "#e54c87", "darkAccent": "#ff92bc" }
    }
  ]
}
```

### 格式与更新

| 字段            | 规则                                                                                                                                                                          |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `schemaVersion` | 目前为数字 `1`。订阅源需要 `id`、`name`、`plugins`。                                                                                                                          |
| `id`            | 源、插件、指令各自在所属范围内唯一。英文小写字母开头，可含数字、下划线、短横线和以点分隔的非空段。最长 48 个字符。`official` 和 `constructor` 保留，源还不能使用 `personal`。 |
| 插件信息        | 必填 `version`、`label`、`description`、`author`、`sites` 和 `id`。版本号使用稳定的 `x.y.z` 数字格式。可选的 `zh` 同时提供中文名称和简介。                                    |
| `theme`         | `style` 取 `neutral`、`youtube` 或 `bilibili`。浅色 `accent` 与深色 `darkAccent` 均使用 `#RRGGBB`。一个主题包不能同时包含指令。                                               |
| `commands`      | 每个指令包 1 至 12 条，每条提供 `id`、`label`、`action` 和可选的中文名 `zh`。数值类指令需要 `value`。                                                                         |
| 数值动作        | `seek` 是相对秒数，范围 −3600 至 3600。`rate` 是绝对倍速，范围 0.25 至 4。`volume` 是音量增减的百分点，范围 −100 至 100。                                                     |
| 其他动作        | `copy-time`、`toggle-loop`、`capture`、`mute`、`play-pause`、`picture-in-picture`。倍速和截图指令分别依赖播放倍速与视频截图。                                                 |

[解析器](../packages/plugins/src/registry/source.ts) 限制每个目录为 1 至 128 个插件、最多 512 KiB。每个版本最多添加 24 个自定义源。远程地址必须使用 HTTPS，允许当前页面跨域访问，不能带认证信息、片段或重定向。请求不发送登录凭据和来源页地址，超时为 15 秒。添加、刷新目录不会执行远程 JavaScript 或 CSS，也不会自动安装或升级。

安装时保存独立副本，标识由 `源 ID/插件 ID` 组成。远程源只在手动刷新时获取目录。同一来源、匹配站点、相同类型的新版本会进入 **可用更新**。升级前可检查权限变化。相同 ID 和动作会保留自定义值，复用指令 ID 时改变动作会清除原绑定。可回滚至上一个版本和对应指令设置。禁用或移除源不会卸载已有插件。

## 主题与设置

- [主题插件](../packages/plugins/src/registry/themes.ts) 通过 `registerSkin` 注册样式和深浅两套配色。站点主题改变控件、间距、圆角与强调色。选择 **跟随站点** 后，[共享界面层](../packages/ui/src/surface.tsx) 根据站点主题标志和背景色更新所有界面。通用版跟随系统色彩偏好。浅色或深色可以单独固定。
- 原生面板使用站点的文字、表面和边框颜色，并为不可用的变量提供回退。各个 Shadow DOM 共用一套主题监听。自定义主题有独立的浅色和深色强调色，按钮及文字会调整对比度。B 站的“深色阅读主题”独立控制网页正文。
- 个人主题保存为本地插件，编辑会产生新版本。导出的主题是可在其他版本导入的独立订阅目录。卸载当前主题会回到站点默认主题。[查看编辑器截图](images/theme-editor.png)
- [用户脚本宿主](../packages/userscript/src/host.ts) 以 `frametica:<站点>:settings:v1` 为键，使用油猴存储。通过 [GM_addValueChangeListener](https://www.tampermonkey.net/documentation.php?locale=en&q=GM_values) 同步其他标签页的更改。没有油猴存储时回退到同源 `localStorage` 与 `storage` 事件。旧版 `speedStep` 和 `speedPanel` 会迁入 `options.playback-speed`。
- [备份](../packages/plugins/src/registry/backup.ts) 只还原本脚本已安装插件的设置，不导入目录或安装插件。导入前会检查版本、站点和结构。现有的可选原生功能通过 `enabled[id]` 区分未安装、已禁用和已启用三种状态，缺少该键表示未安装。

## 验证

运行 `pnpm check` 和目标版本的构建。按改动选择测试，例如 `pnpm exec playwright test tests/plugin-packs.spec.mjs` 检查站点隔离，`tests/registry.spec.mjs` 验证目录与回滚，`tests/theme-editor.spec.mjs` 验证主题预览与持久化。为新功能添加模拟页面，覆盖安装前、运行中、站内切换、改设置和卸载后的行为。

B 站功能设计参考 [Bilibili-Evolved](https://github.com/the1812/Bilibili-Evolved)。Frametica 使用自己的站点适配、运行时、主题和清单格式，不加载上游组件或订阅源。
