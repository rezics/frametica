# Frametica

Frametica is a local browser toolkit for changing video playback speed, saving a frame as a PNG, and accessing YouTube covers and subtitles. It is built as a userscript from a preset of plugins.

| Preset    | Built script                     | Where it runs                                                                                                                                                                                                              |
| --------- | -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `default` | `dist/frametica.user.js`         | Top-level HTTP(S) pages with an HTML5 video. Uses the floating toolbar.                                                                                                                                                    |
| `youtube` | `dist/frametica.youtube.user.js` | Desktop YouTube watch pages. Enhances YouTube's Playback speed submenu and adds a camera button at the left edge of its bottom-right controls. The right-edge tools button opens covers, subtitle downloads, and settings. |

To use both scripts together, the default preset excludes `https://www.youtube.com/*`. Each preset has its own settings, also available via the **Frametica settings** userscript menu. The generic toolbar starts with a `0.25×` speed step. Frame capture is available when the browser allows reading the current frame.

The camera opens a screenshot gallery at the top right with the newest capture first. Each entry has save, copy, and remove controls. Select its timestamp to seek. **Save all** downloads one ZIP of the original PNGs and **Discard all** clears the list.

On YouTube, **Settings → Playback speed** opens the native speed controls by default. **Advanced Mode** at the bottom opens a vertical list where you can apply, add, and remove speeds. Select **+**, type a speed, and press **Enter** to save it. **Esc** cancels the entry. Saved values survive reloads. Choose **Advanced** under **Default playback speed panel** in Frametica settings to open the vertical list directly. Playback at a saved speed depends on browser and player support.

The subtitle widget exports the active YouTube transcript as WebVTT. It uses the language selected in YouTube's transcript panel and estimates cue end times from adjacent starts when the transcript supplies only start times. Videos with a usable YouTube transcript support this export. [YouTube transcript help](https://support.google.com/youtube/answer/15930243)

In normal view, the right-edge box button peeks out and slides into view when hovered or focused. **View cover** opens a full-viewport image viewer with link, open-original, and download actions. Scroll to zoom and drag a zoomed image to pan. Press **Esc**, select the close button, or click around the image to dismiss it. **View subtitles** opens the native YouTube transcript and adds a track picker, Copy text, and VTT, SRT, or TXT download. The picker follows the player's active captions in both directions. Copies and downloads use the subtitle text already fetched by the player. If the player has selected a language but its text is still unavailable, the panel keeps the selection and offers to reload playback subtitles. The tools are hidden in theater mode, YouTube fullscreen, and Frametica web fullscreen.

**Web fullscreen** sits next to the native fullscreen control and fills the current browser viewport. Select it again or press **Esc** to return to the previous layout.

**Frametica settings → Shortcuts** lists actions from Frametica and YouTube. Add multiple keys to an action, disable individual keys or an entire action, or reset an action to its defaults. On YouTube, **W** toggles Frametica web fullscreen, **Esc** exits it, and **S** opens the current video's **Save to playlist** chooser when YouTube exposes its chooser button. YouTube’s registered keys keep their usual behavior unless you change them here. Browser shortcuts remain under browser control.

Open **Frametica tools → Create share card** to preview a YouTube card with the video cover, channel banner and avatar, title, and available stats. **Copy PNG** and **Download PNG** export the same 1200 × 1000 image.

## Build and install

Use Node.js 22.13 or later and the pnpm version pinned in `package.json`. The desktop browser targets for the built scripts are Chromium 111+ and Firefox 128+. [Tailwind CSS browser compatibility](https://tailwindcss.com/docs/compatibility#browser-support)

```sh
pnpm install --frozen-lockfile
pnpm build
```

Import the file for your preset into Tampermonkey, or serve `dist/` locally and open the `.user.js` URL in the userscript manager. To build one preset, run `pnpm build --preset default` or `pnpm build --preset youtube`.

```sh
pnpm check
pnpm exec playwright install chromium
pnpm test
```

`pnpm check` runs Oxfmt, type-aware Oxlint, and TypeScript. Run `pnpm format` to apply formatting. The browser tests check for uncaught exceptions and Frametica error logs while exercising video fixtures, including the settings theme and keyboard focus, the tool launcher's hover, and the player display modes. Set `FRAMETICA_BROWSER_CHANNEL=chrome` to use an installed Chrome instead of Playwright's Chromium.

Use BrowserOS Neo for interactive browser debugging. Prefer its registered MCP tools. To connect directly, set `FRAMETICA_NEO_URL` to the local URL shown in Neo and run `pnpm neo list`. Run `pnpm neo run .temp/neo-arguments.json` to send a JSON argument file containing the `code` field. Use a task-owned browser tab for live checks and keep the Playwright fixture suite for regression tests.

## Plugins and presets

Each built-in plugin has its own directory and entry point under `packages/plugins/src/`. It declares the service or command capabilities it provides and requires. `packages/core/` resolves the dependency graph, activates providers before consumers, and cleans them up in reverse order. Disabling a feature also deactivates its dependent plugins. `packages/contracts/` holds the interfaces shared across platform providers, features, and UI plugins.

For example, `frame-capture` registers the `capture.frame` command. The generic `frame-capture-button` contributes to the common floating toolbar, while `youtube-frame-capture` calls the same command from the native bottom-right controls. `youtube-speed-control` calls the shared speed command from YouTube's own gear menu. The shared `caption-export` plugin formats cues from a platform provider, and `caption-tool` contributes its download UI to the `tools-panel` capability. Adding another site can reuse these commands and replace the platform providers and presentation plugins through its preset.

The widget interaction was informed by the settings and widgets panel in [Bilibili Evolved](https://github.com/the1812/Bilibili-Evolved/blob/5015359/src/components/settings-panel/SettingsContainer.vue). Local reference checkouts can live under the ignored `.temp/` directory.

The files in `packages/userscript/src/presets/` select statically imported plugins and feature defaults. To add a preset, define it in that directory and add its URL patterns and output name to `metadata.json`. Keep platform DOM access in the platform plugins and userscript-manager APIs in the userscript host.

`packages/ui/` provides the React mounting layer, shared Tailwind theme, and local shadcn components built on Base UI. The build compiles the stylesheet into each userscript and loads it into Frametica's shadow roots. YouTube's native player controls stay in the platform plugins. The settings dialog and tools panel use the same theme and Lucide React icons.

## License and releases

Frametica is licensed under [AGPL-3.0-only](LICENSE). Distribute the matching source and build scripts alongside the userscript, or link to them from the download. The build defaults to the `v<version>` source tag in this repository. Set `FRAMETICA_SOURCE_URL` to the matching source URL for a fork or another release location.

Player-control SVGs come from [Lucide 0.545.0](https://github.com/lucide-icons/lucide/tree/2811d60184abb0917b716da13d8841ded48d0c31/icons). Both userscripts include the [Lucide vector license](licenses/lucide.txt), the [shadcn license](licenses/shadcn.txt), and the [UI dependency notices](licenses/ui-dependencies.txt).
