import { build } from 'esbuild';
import tailwind from '@tailwindcss/postcss';
import postcss from 'postcss';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const { version, license } = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
const iconLicense = await readFile(new URL('../licenses/lucide.txt', import.meta.url), 'utf8');
const shadcnLicense = await readFile(new URL('../licenses/shadcn.txt', import.meta.url), 'utf8');
const uiNotices = await readFile(new URL('../licenses/ui-dependencies.txt', import.meta.url), 'utf8');
const upstream = 'https://github.com/rezics/frametica';
const source = process.env.FRAMETICA_SOURCE_URL || `${upstream}/tree/v${version}`;
if (!/^https:\/\/[^\s]+$/.test(source)) throw new Error('FRAMETICA_SOURCE_URL must be an HTTPS URL');
const updateBase = process.env.FRAMETICA_UPDATE_BASE_URL?.replace(/\/$/, '');
if (updateBase && !/^https:\/\/[^\s]+$/.test(updateBase)) {
  throw new Error('FRAMETICA_UPDATE_BASE_URL must be an HTTPS URL');
}

const presets = JSON.parse(
  await readFile(new URL('../packages/userscript/src/presets/metadata.json', import.meta.url), 'utf8'),
);
const args = process.argv.slice(2);
if (args.length && (args.length !== 2 || args[0] !== '--preset' || !Object.hasOwn(presets, args[1]))) {
  throw new Error(`Usage: pnpm build [--preset ${Object.keys(presets).join('|')}]`);
}
const selected = args.length ? [presets[args[1]]] : Object.values(presets);
const theme = fileURLToPath(new URL('../packages/ui/src/frametica.css', import.meta.url));
const sheet = await postcss([tailwind({ base: root, optimize: true })]).process(await readFile(theme, 'utf8'), {
  from: theme,
});
// Browsers can ignore @property registrations inside shadow roots. Scope Tailwind's defaults to each surface.
const shadowDefaults = postcss.rule({ selector: '*, ::before, ::after, ::backdrop' });
sheet.root.walkAtRules('property', (rule) => {
  if (!rule.params.startsWith('--tw-')) return;
  const initial = rule.nodes?.find((node) => node.type === 'decl' && node.prop === 'initial-value');
  shadowDefaults.append(postcss.decl({ prop: rule.params, value: initial?.value ?? 'initial' }));
  rule.remove();
});
sheet.root.prepend(postcss.atRule({ name: 'layer', params: 'frametica-properties', nodes: [shadowDefaults] }));
const shadowCss = sheet.root.toString();
const embeddedTheme = {
  name: 'frametica-shadow-styles',
  setup(esbuild) {
    esbuild.onLoad({ filter: /[/\\]frametica\.css$/ }, () => ({ contents: shadowCss, loader: 'text' }));
  },
};

for (const preset of selected) {
  const { id, file } = preset;
  const entry = `./packages/userscript/src/presets/${id}.ts`;
  const updateUrl = updateBase ? `${updateBase}/${file}` : undefined;
  const header = [
    '// ==UserScript==',
    `// @name         ${preset.name}`,
    `// @namespace    ${upstream}`,
    `// @version      ${version}`,
    '// @description  Playback and capture tools for web video',
    `// @homepageURL  ${upstream}`,
    `// @source       ${source}`,
    `// @license      ${license}`,
    ...(updateUrl ? [`// @updateURL    ${updateUrl}`, `// @downloadURL  ${updateUrl}`] : []),
    ...preset.match.map((pattern) => `// @match        ${pattern}`),
    ...(preset.exclude ?? []).map((pattern) => `// @exclude      ${pattern}`),
    '// @run-at       document-idle',
    '// @noframes',
    '// @grant        GM_getValue',
    '// @grant        GM_setValue',
    '// @grant        GM_registerMenuCommand',
    '// @grant        GM_unregisterMenuCommand',
    ...(preset.grants ?? []).map((grant) => `// @grant        ${grant}`),
    ...(preset.connect ?? []).map((host) => `// @connect      ${host}`),
    '// ==/UserScript==',
    `// SPDX-License-Identifier: ${license}`,
    `// Corresponding source: ${source}`,
    `/*! Lucide 0.545.0\n${iconLicense.trimEnd()}\n*/`,
    `/*! shadcn/ui\n${shadcnLicense.trimEnd()}\n*/`,
    `/*! UI dependency notices\n${uiNotices.trimEnd()}\n*/`,
  ].join('\n');
  await build({
    absWorkingDir: root,
    stdin: {
      resolveDir: root,
      sourcefile: `${id}.entry.ts`,
      contents: `import preset from ${JSON.stringify(entry)};
        import { runUserscript } from './packages/userscript/src/host';
        void runUserscript(preset, ${JSON.stringify(version)}).catch((error) => console.error('[Frametica] Could not start', error));`,
    },
    bundle: true,
    format: 'iife',
    target: ['chrome111', 'firefox128'],
    plugins: [embeddedTheme],
    define: { 'process.env.NODE_ENV': '"production"' },
    minify: true,
    banner: { js: header },
    legalComments: 'inline',
    outfile: `dist/${file}`,
    logLevel: 'info',
  });
}
