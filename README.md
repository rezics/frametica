# Frametica

Frametica is a local browser toolkit for changing video playback speed, saving a frame as a PNG, and opening or copying YouTube thumbnails. It is built as a userscript from a preset of plugins.

| Preset | Built script | Where it runs |
| --- | --- | --- |
| `default` | `dist/frametica.user.js` | Top-level HTTP(S) pages with an HTML5 video. Uses the floating toolbar. |
| `youtube` | `dist/frametica.youtube.user.js` | Desktop YouTube watch pages. Uses native toolbar slots with floating controls as a fallback. Adds thumbnail tools. |

To use both scripts together, the default preset excludes `https://www.youtube.com/*`. Each preset has its own settings. Open settings from the gear button or the **Frametica settings** userscript menu. The initial speed step is `0.25×`, with a supported range of `0.25×` to `4×` subject to the browser and player. Frame capture is available when the browser allows reading the current frame.

## Build and install

Use Node.js 22 or later and the pnpm version pinned in `package.json`.

```sh
pnpm install --frozen-lockfile
pnpm build
```

Import the file for your preset into Tampermonkey, or serve `dist/` locally and open the `.user.js` URL in the userscript manager. To build one preset, run `pnpm build --preset default` or `pnpm build --preset youtube`.

```sh
pnpm typecheck
pnpm exec playwright install chromium
pnpm test
```

The tests run both built scripts against a synthetic video page. They exercise settings persistence, native and floating toolbar placements, player replacement, frame export, and thumbnail changes during navigation. Set `FRAMETICA_BROWSER_CHANNEL=chrome` to use an installed Chrome instead of Playwright's Chromium.

## Plugins and presets

Each built-in plugin has its own directory and entry point under `packages/plugins/src/`. It declares the service or command capabilities it provides and requires. `packages/core/` resolves the dependency graph, activates providers before consumers, and cleans them up in reverse order. Disabling a feature also deactivates its dependent plugins. `packages/contracts/` holds the interfaces shared across platform providers, features, and UI plugins.

For example, `frame-capture` registers the `capture.frame` command. `frame-capture-button` submits a control that calls the command. `youtube-toolbar-slots` and `floating-toolbar-slots` offer positions with semantic roles and layout information. `toolbar-renderer` picks from the available positions and moves controls when the host page replaces a toolbar.

The files in `packages/userscript/src/presets/` select statically imported plugins, feature defaults, and URL patterns. To add a preset, define it in that directory and add its output name to `scripts/build.mjs`. Keep platform DOM access in the appropriate platform plugins and userscript-manager APIs in the userscript host.

## License and releases

Frametica is licensed under [AGPL-3.0-only](LICENSE). Distribute the matching source and build scripts alongside the userscript, or link to them from the download. The build defaults to the `v<version>` source tag in this repository. Set `FRAMETICA_SOURCE_URL` to the matching source URL for a fork or another release location.
