# Frametica

[English](README.md) · [简体中文](README.zh-CN.md)

Frametica is a userscript for changing video playback speed and saving video frames as PNGs. It also adds cover previews, subtitle exports, and web fullscreen to desktop YouTube.

[GitHub source](https://github.com/rezics/frametica) · [Releases](https://github.com/rezics/frametica/releases) · [Report an issue](https://github.com/rezics/frametica/issues)

## Install

1. Install [Tampermonkey](https://www.tampermonkey.net/) in your desktop browser.
2. Open the install link for the script you want and select **Install** in Tampermonkey.
3. Open or refresh a video page. The general script adds a floating toolbar. The YouTube script adds controls to the player.

| Script                | Where it runs                                                         | GitHub install                                                                                                          |
| --------------------- | --------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Frametica             | HTTP(S) pages with HTML5 video, excluding `https://www.youtube.com/*` | [Install Frametica](https://github.com/rezics/frametica/releases/latest/download/frametica.user.js)                     |
| Frametica for YouTube | Desktop YouTube watch pages at `www.youtube.com/watch`                | [Install Frametica for YouTube](https://github.com/rezics/frametica/releases/latest/download/frametica.youtube.user.js) |

Install the YouTube version if you only watch on YouTube. You can run both scripts side by side, and each keeps its own settings. The scripts target Chromium 111+ and Firefox 128+. Check your browser's extension store for Tampermonkey's browser requirements.

The links install the latest stable release. Tampermonkey checks for updates from GitHub on the schedule configured in the extension. You can also [build and import a local copy](#build-from-source).

## Use Frametica

- **Playback speed** · Use the floating toolbar to adjust speed in `0.25×` steps by default. On YouTube, open **Settings → Playback speed → Advanced Mode** to add, select, or remove custom speeds.
- **Frame capture** · Select the camera button to capture a frame and open the gallery. Save an individual frame as PNG, copy it, remove it, or select its timestamp to seek. **Save all** downloads the original PNGs as a ZIP.
- **Covers, subtitles, and share cards** · Hover over or focus **Frametica tools** at the right edge of a YouTube watch page in normal view. **View cover** previews and downloads the cover. **View subtitles** opens the YouTube subtitle panel, where you can copy text or export VTT, SRT, or TXT. **Create share card** generates a PNG.
- **Web fullscreen and shortcuts** · **Web fullscreen** sits next to YouTube's fullscreen button. Press **W** to toggle it, **Esc** to exit, or **S** to open **Save to playlist** when YouTube makes that action available. Customize keys in **Frametica settings → Shortcuts**.
- **Settings** · Open **Frametica settings** from the Tampermonkey menu to toggle features and change preferences.

## Troubleshooting

- **The install prompt is missing.** Make sure Tampermonkey is enabled. In Chromium browsers with the **Allow User Scripts** toggle, enable it in the extension details. If the toggle is unavailable, follow Tampermonkey's instructions for enabling extension developer mode. If the browser downloads the `.user.js` file, import it from **Utilities** in the Tampermonkey dashboard. [Tampermonkey FAQ](https://www.tampermonkey.net/faq.php?q=Q209)
- **The YouTube tools are missing.** Return to normal view on a desktop YouTube watch page. The right-edge tools are hidden in theater mode, native fullscreen, and web fullscreen.
- **Frame capture fails or subtitles are unavailable.** The browser must allow Frametica to read the video frame. Subtitle export needs captions or a transcript from YouTube. If a newly selected track hasn't loaded, follow the prompt to reload playback subtitles.
- **Remove the script.** Disable or delete it from the Tampermonkey dashboard, then refresh the video page.

## Build from source

Use Node.js 22.13 or newer and the pnpm version pinned in `package.json`.

```sh
git clone https://github.com/rezics/frametica.git
cd frametica
pnpm install --frozen-lockfile
pnpm build
```

Import `dist/frametica.user.js` or `dist/frametica.youtube.user.js` from the Tampermonkey dashboard. To build a single script, run `pnpm build --preset default` or `pnpm build --preset youtube`.

Run `pnpm check` for formatting, lint, and type checks. To run the browser suite, first install Playwright Chromium with `pnpm exec playwright install chromium`, then run `pnpm test`. For interactive debugging, use BrowserOS Neo. To connect to a local endpoint, set `FRAMETICA_NEO_URL` and run `pnpm neo list`.

The [userscript presets](packages/userscript/src/presets/) define URL matching and select the [feature and site plugins](packages/plugins/src/). The [core](packages/core/) manages plugin dependencies, with common interfaces in [contracts](packages/contracts/) and shared components in [UI](packages/ui/).

## Releases and license

Push a `vX.Y.Z` tag that matches the version in `package.json`. [GitHub Actions](.github/workflows/release.yml) runs checks, builds both scripts, and uploads the two `.user.js` files to a GitHub Release. The script headers link to the matching source tag and the stable update URLs.

Frametica is licensed under [AGPL-3.0-only](LICENSE). If you distribute a built script, provide the corresponding source and build scripts or link to them. When building a release yourself, use `FRAMETICA_SOURCE_URL` for the matching source and `FRAMETICA_UPDATE_BASE_URL` for the directory hosting updates.

The tools panel draws on [Bilibili Evolved](https://github.com/the1812/Bilibili-Evolved/blob/5015359/src/components/settings-panel/SettingsContainer.vue). The bundled scripts include license notices for [Lucide](licenses/lucide.txt), [shadcn/ui](licenses/shadcn.txt), and [other UI dependencies](licenses/ui-dependencies.txt).
