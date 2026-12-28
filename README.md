<h1 align="center">
  <img src="docs/images/frametica.svg" width="100%" alt="Frametica">
</h1>

<p align="center">
  <a href="https://github.com/rezics/frametica/releases"><img src="https://img.shields.io/github/v/release/rezics/frametica?logo=github&amp;label=&amp;labelColor=202438&amp;color=2864b7" alt="Latest stable release"></a>
  <a href="https://www.tampermonkey.net/"><img src="https://img.shields.io/badge/Tampermonkey-202438?logo=tampermonkey&amp;logoColor=white" alt="Tampermonkey"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/AGPL--3.0--only-c62f5e" alt="License AGPL-3.0-only"></a>
</p>

<p align="center">
  <strong>Playback controls, screenshots and plugins</strong><br>
  A userscript for YouTube, Bilibili and other HTML5 video sites.
</p>

<p align="center">
  <a href="README.zh-CN.md">简体中文</a> ·
  <a href="#install">Install</a> ·
  <a href="docs/plugins.md">Plugin guide</a> ·
  <a href="https://github.com/rezics/frametica/issues">Issues</a>
</p>

## Install

Install [Tampermonkey](https://www.tampermonkey.net/) in your desktop browser. Choose an edition, confirm installation and refresh the page. All three editions can run side by side with separate settings.

> [!NOTE]
> **Bilibili and the plugin manager require v0.4.0 or later.** If the [latest release](https://github.com/rezics/frametica/releases/latest) is still v0.3.x, [build from source](#build-from-source). When upgrading, update the general script too so it leaves Bilibili pages to the Bilibili edition.

| Install                                                                                                           | Where it runs                                                                      |
| ----------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| [**YouTube**](https://github.com/rezics/frametica/releases/latest/download/frametica.youtube.user.js)             | Desktop watch pages and Shorts on `www.youtube.com`                                |
| [**Bilibili**](https://github.com/rezics/frametica/releases/latest/download/frametica.bilibili.user.js) · v0.4.0+ | `www.bilibili.com`, `t.bilibili.com`, `space.bilibili.com` and `live.bilibili.com` |
| [**General**](https://github.com/rezics/frametica/releases/latest/download/frametica.user.js)                     | Other HTTP(S) pages with HTML5 video, excluding the HTTPS hosts above              |

## First steps

<p align="center">
  <a href="docs/images/youtube-manager.png"><img src="docs/images/youtube-manager.png" width="49%" alt="YouTube in dark mode · Installed plugins and native speed options"></a>
  <a href="docs/images/bilibili-library.png"><img src="docs/images/bilibili-library.png" width="49%" alt="Bilibili in light mode · Plugin library and speed memory options"></a>
</p>

- **Open settings** from the Tampermonkey menu or the quick tools at the edge of a video page. Bilibili also has a settings button on pages without a player. Bilibili starts in Chinese. Choose **外观与工具栏 → English → Save** to switch languages.
- **Choose features** in **Plugin library**. Search by name or task, review the sites, permissions and defaults, and confirm installation. Installation is immediate. In **Installed**, toggle features, configure options and select **Save**. Optional plugins can be uninstalled.
- **Match the site** in **Appearance**. With **Match site** and **Automatic**, YouTube uses rounded monochrome controls and red highlights. Bilibili uses compact corners with blue and pink accents. Choose a density, move or hide the quick tools, and reorder actions by dragging or using the arrows.
- **Make a theme** under **Appearance → New theme**. Choose a control style and preview light and dark accents. **Create theme** stores a local plugin. **Save** applies your selection. Open **Installed → Themes** to edit a personal theme, roll back an edit or export a theme. [Preview the editor](docs/images/theme-editor.png)
- **Remap shortcuts** under **Shortcuts**. Search by action or key and add aliases, replace keys, or disable bindings.

## What you can do

All editions include speed controls and a screenshot gallery. Capture a PNG, copy or save it, click a timestamp to seek, or save the gallery as a ZIP. Optional tools include picture adjustments, A–B looping, frame stepping, a sleep timer, picture-in-picture and preset speeds. The general edition also offers web fullscreen as a plugin.

### YouTube

Open **Settings → Playback speed → Advanced Mode** in the player to manage custom speeds. In normal view, open **Frametica tools** at the right edge to preview covers, create PNG share cards, search and copy subtitles, or export VTT, SRT or TXT.

On Shorts, use **Frametica tools → Create share card** to copy or download a PNG for the current Short. The card includes the Shorts link and uses a portrait cover when available.

Press <kbd>W</kbd> for web fullscreen, <kbd>Esc</kbd> to exit, or <kbd>S</kbd> to open **Save to playlist** when available.

### Bilibili

The initial set includes speed, screenshots, cover previews, subtitle search and export, share cards, web fullscreen, video details with timestamped links, and a site theme. The library offers 42 Bilibili plugins, six shared tools and three additional themes.

| Where                        | Optional features                                                                                                                                                                                      |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Player                       | Remember speed, choose available quality and player mode, set autoplay and episode behavior, pause on leaving, adjust mouse and touch gestures, float the player, dim the page and show remaining time |
| Danmaku and media            | Control visibility, filter and jump to timestamps, search the current part's danmaku pool, export XML, JSON or ASS, and save public playback files                                                     |
| Home and watch pages         | Customize navigation, open IDs through search, filter recommendations, simplify the page, hide popups, expand descriptions and episode titles, clean links and enable dark reading                     |
| Feeds, profiles and comments | Filter authors or keywords, adjust layout, copy permalinks, preview avatars, save originals and export image collections                                                                               |
| Library                      | Open native favorites and Watch Later controls, redirect queued items to regular watch pages and control how related links open                                                                        |
| Live                         | Simplify chat and gift panels, change background volume, prefer an available quality or mode, and mute or pause homepage previews                                                                      |

Use <kbd>Shift</kbd> + <kbd>↑</kbd> / <kbd>↓</kbd> to change speed, <kbd>W</kbd> for web fullscreen and <kbd>Esc</kbd> to exit.

<details>
<summary>More shortcuts with optional plugins</summary>

| Shortcut                                                    | Action                                                          |
| ----------------------------------------------------------- | --------------------------------------------------------------- |
| <kbd>Alt</kbd> + <kbd>M</kbd>                               | Toggle the mini player                                          |
| <kbd>Alt</kbd> + <kbd>↑</kbd> / <kbd>↓</kbd>                | Switch parts                                                    |
| <kbd>Alt</kbd> + <kbd>B</kbd> / <kbd>C</kbd> / <kbd>W</kbd> | Toggle danmaku, subtitles or wide mode, respectively            |
| <kbd>Alt</kbd> + <kbd>0</kbd>                               | Return to the start                                             |
| <kbd>Alt</kbd> + <kbd>Enter</kbd>                           | Open the BV, av or UID identifier entered in the top search box |

</details>

## Sources and backups

- Official plugins ship with the script. In **Sources**, open the [example catalog](registry/index.json), paste JSON, or enter a CORS-enabled HTTPS URL. Select **Add source → Browse** and install the packages you want. The example includes Study shortcuts, Video notes, Sakura and Graphite.
- Sources accept Frametica themes and predefined player commands. They cannot load remote scripts, stylesheets or Bilibili-Evolved components. Refresh a remote source manually, then review permissions and approve upgrades in **Updates**. You can roll back one version. Removing the source keeps installed plugins.
- **Backup** exports saved options, speeds, shortcuts and appearance for this edition. Keep separate copies of sources, plugins, personal themes and screenshots. On a new device install the matching edition and desired plugins before importing settings.

## Troubleshooting

- **No install prompt?** Enable Tampermonkey. If Chromium offers **Allow User Scripts** in the extension details, enable it. If the browser downloads the file, import it through **Utilities** in the Tampermonkey dashboard. [Tampermonkey FAQ](https://www.tampermonkey.net/faq.php?q=Q209)
- **Missing tools?** Return to normal view. Check the domain, dependencies and status in **Installed**. The Tampermonkey menu remains available if the dock is hidden. Check **About → Diagnostics** for startup errors.
- **Missing frames or subtitles?** The browser must allow frame access. Subtitle export requires captions or a transcript. Frame stepping estimates the interval from your configured frame rate. Picture-in-picture depends on browser and player support.
- **Incomplete downloads?** Danmaku export covers the current pool. On-screen filtering requires DOM rendering. Only public files supplied by regular Bilibili video pages are listed. DASH audio and video are separate downloads. Episodes, protected and encrypted streams are excluded.
- **Remove a script** by disabling or deleting it in Tampermonkey, then refreshing the page.

## Build from source

Use Node.js 22.13 or newer and the pnpm version pinned in `package.json`. Build targets are Chromium 111+ and Firefox 128+.

```sh
git clone https://github.com/rezics/frametica.git
cd frametica
pnpm install --frozen-lockfile
pnpm build
```

Import `dist/frametica.user.js`, `dist/frametica.youtube.user.js` or `dist/frametica.bilibili.user.js` from the Tampermonkey dashboard. To build a single edition, run `pnpm build --preset bilibili`, substituting `youtube` or `default` as needed.

Run `pnpm check` for formatting, lint and type checks. Install Playwright Chromium with `pnpm exec playwright install chromium` before the first browser test. After building, run `pnpm exec playwright test tests/manager.spec.mjs` to test the manager. For BrowserOS Neo debugging, set `FRAMETICA_NEO_URL` to the local endpoint and run `pnpm neo list`.

The [plugin development guide](docs/plugins.md) covers manifests, runtime lifecycle, settings, themes and the source format.

## Releases and license

Push a `vX.Y.Z` tag matching `package.json`. [GitHub Actions](.github/workflows/release.yml) runs checks, builds all three scripts, and uploads them to one GitHub Release. Tampermonkey checks for updates on its configured schedule.

[Frametica](https://github.com/rezics/frametica) is licensed under [AGPL-3.0-only](LICENSE). If you distribute a built script, provide the corresponding source and build scripts or link to them. When building a release yourself, use `FRAMETICA_SOURCE_URL` for the matching source and `FRAMETICA_UPDATE_BASE_URL` for the directory hosting updates.

The manager and Bilibili feature set draw on [Bilibili Evolved](https://github.com/the1812/Bilibili-Evolved/blob/5015359/src/components/settings-panel/SettingsContainer.vue). The bundled scripts include license notices for [Lucide](licenses/lucide.txt), [shadcn/ui](licenses/shadcn.txt), and [other UI dependencies](licenses/ui-dependencies.txt).
