# Developing Frametica plugins

[User guide](../README.md) · [简体中文](plugins.zh-CN.md) · [Example catalog](../registry/index.json)

For a color theme or a set of player commands, start with a [portable source](#publish-a-portable-source). To access a page, follow the active player or render a custom view, write a TypeScript feature bundled with the script. Both appear in the same library.

## Add a native feature

Create a directory under [packages/plugins/src](../packages/plugins/src/). This example adds an adjustable font size for Bilibili video titles. It needs two files.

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

Run `pnpm build --preset bilibili` and import the resulting userscript into Tampermonkey. Search for “Video title size” under **Plugin library**. Install the plugin, set the size to 26, save, then disable it. The original site styling should return. The preset and manager need no edits.

- The [build script](../scripts/build.mjs) scans direct child directories for `plugin.json` and imports the named array export from `index.ts` or `index.tsx` for the selected editions. Use any of `default`, `youtube` and `bilibili` once each in `sites`.
- A pack may export several independently installable features. Give each a stable, unique ID without a slash. Keep module initialization free of page effects. Put those in `activate` so uninstalled features remain inactive.
- Use `hosts` for exact hostname restrictions such as `live.bilibili.com`. Check relevant routes within the feature. The manager displays `permissions` to users. Bundled code shares the userscript's privileges and needs source review before distribution.
- The [SDK](../packages/plugins/src/sdk/index.ts) supplies `toggle`, `numberField`, `choice` and `keywords`. The manager renders [SettingField](../packages/contracts/src/manager.ts) definitions and stores the inferred values under the feature ID.
- `defineFeature` restarts a feature when its options change. Set `localized: true` to restart on language changes if `activate(ctx, options, zh)` uses the third argument to render labels.

### Dependencies and cleanup

Declare user-facing feature IDs in `dependencies`. Share cards, for example, require `thumbnail`. A disabled dependency or an unmatched host suspends the feature and displays the reason in the manager.

Use `requires` for typed capabilities. Import the original token from [contracts](../packages/contracts/src/index.ts), then call `ctx.get(token)`. The SDK already declares `preferences`. Before calling `watchPlayer(ctx, setup)`, import `players` from `@frametica/contracts` and specify `requires: [players]`.

For a service supplied by another optional plugin, declare the provider's feature ID in `dependencies` and its capability token in `requires`. Users can install the consumer first. It waits for the provider to be installed and enabled, and stops if the provider is removed.

- Attach listeners with `ctx.signal`. Register cleanup for quick tools, shortcuts, timers and observers with `ctx.onDispose`. Restore any site state you changed.
- `watchPlayer` aborts the previous media scope when the player, video or part changes. Use the second argument of `setup(player, signal)` for media-specific requests and events. Check `signal.aborted` before applying asynchronous results.
- Lower-level services use [definePlugin](../packages/core/src/index.ts). Declare tokens in `provides` and register each once with `ctx.provide` during synchronous activation. The runtime starts providers before consumers and disposes in reverse order. Graph validation rejects duplicate IDs, duplicate providers, missing capabilities and cycles.
- The [manager](../packages/plugins/src/registry/index.ts) serializes writes and replaces affected plugins after saving. It attempts to roll back failed synchronous startup or reconfiguration while independent branches keep running. Handle asynchronous failures in the feature. Check **About → Diagnostics** for startup errors.

See [shared playback tools](../packages/plugins/src/playback-tools/), the [Bilibili player adapter](../packages/plugins/src/bilibili-player/) and [feed and comment enhancements](../packages/plugins/src/bilibili-enhancements/) for working examples.

## Publish a portable source

Paste this UTF-8 JSON in **Sources** or save it and choose **Open file**. Select **Add source → Browse** and install each package you want. Player commands appear in quick tools and can be bound under **Shortcuts**. Select your theme under **Appearance** and save.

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

### Format and updates

| Field           | Rules                                                                                                                                                                                                                                                                   |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `schemaVersion` | Use the number `1`. A source needs `id`, `name` and `plugins`.                                                                                                                                                                                                          |
| `id`            | Unique within the parent. Start with a lowercase ASCII letter, followed by lowercase letters, digits, underscores or hyphens. Dots can separate nonempty segments. Limit IDs to 48 characters. `official` and `constructor` are reserved, as is `personal` for sources. |
| Plugin metadata | Supply `id`, `version`, `label`, `description`, `author` and `sites`. Use stable numeric `x.y.z` versions. The optional `zh` object supplies both a Chinese label and description.                                                                                      |
| `theme`         | Choose `neutral`, `youtube` or `bilibili` for `style`. Both `accent` and `darkAccent` must be `#RRGGBB`. A theme cannot contain player commands.                                                                                                                        |
| `commands`      | A command package has 1 to 12 commands with `id`, `label`, `action` and an optional Chinese label `zh`. Numeric actions require `value`.                                                                                                                                |
| Numeric actions | `seek` moves by −3600 to 3600 seconds, `rate` sets a speed of 0.25 to 4, and `volume` changes volume by −100 to 100 percentage points.                                                                                                                                  |
| Other actions   | `copy-time`, `toggle-loop`, `capture`, `mute`, `play-pause`, `picture-in-picture`. Rate and capture depend on speed controls and screenshots respectively.                                                                                                              |

The [parser](../packages/plugins/src/registry/source.ts) accepts 1 to 128 packages per catalog up to 512 KiB, with up to 24 custom sources per edition. Serve remote catalogs over HTTPS with CORS enabled for the requesting page. URLs cannot include credentials or fragments. Requests omit cookies and referrers, reject redirects and time out after 15 seconds. Adding or refreshing a source cannot execute remote JavaScript or CSS, install packages or apply upgrades automatically.

The manager stores a local copy keyed by `source-id/plugin-id`. Refreshes are manual. Newer versions from the same origin, for the same package type and site, appear under **Updates**. Review permission changes before upgrading. Unchanged command IDs and actions retain customized values. Changing the action discards the previous binding. Rollback restores the previous version and its command settings. Disabling or removing a catalog leaves installed packages intact.

## Themes and storage

- [Theme plugins](../packages/plugins/src/registry/themes.ts) register a style and two accents through `registerSkin`. Site themes adjust controls, spacing, radii and accents. With **Match site** selected, the [shared UI](../packages/ui/src/surface.tsx) observes site theme flags and background color, or the system preference on the general edition. Light or dark mode can be fixed independently.
- Native palettes use site text, background and border tokens with fallbacks. A shared observer keeps Shadow DOM surfaces in sync. Custom accents have contrast adjustments for text and controls. Bilibili's dark reading plugin changes the page itself separately.
- Personal themes are versioned local plugins. Export creates an independent portable source usable by all editions. Removing the selected theme restores the site default. [Preview the editor](images/theme-editor.png)
- The [host](../packages/userscript/src/host.ts) stores preferences under `frametica:<edition>:settings:v1` and uses [GM_addValueChangeListener](https://www.tampermonkey.net/documentation.php?locale=en&q=GM_values) for remote updates. Without userscript storage, it falls back to same-origin `localStorage` and storage events. Legacy `speedStep` and `speedPanel` migrate to `options.playback-speed`.
- A [settings backup](../packages/plugins/src/registry/backup.ts) applies to installed features in the matching edition. Import validates the format, site and structure. It cannot install plugins or add sources. For optional native features a missing `enabled[id]` means uninstalled, while an explicit boolean indicates installed and disabled or enabled.

## Verification

Run `pnpm check` and build the target edition. Choose focused tests, such as `pnpm exec playwright test tests/plugin-packs.spec.mjs` for site isolation, `tests/registry.spec.mjs` for catalog updates and rollback, or `tests/theme-editor.spec.mjs` for previews and persistence. Add a local fixture covering inactive defaults, activation, site navigation, option changes and cleanup.

[Bilibili-Evolved](https://github.com/the1812/Bilibili-Evolved) inspired the Bilibili feature set. Frametica uses its own adapters, runtime, themes and manifests. It does not load upstream components or catalogs.
