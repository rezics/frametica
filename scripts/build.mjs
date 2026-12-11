import { build } from 'esbuild';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const { version, license } = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
const iconLicense = await readFile(new URL('../licenses/lucide.txt', import.meta.url), 'utf8');
const upstream = 'https://github.com/rezics/frametica';
const source = process.env.FRAMETICA_SOURCE_URL || `${upstream}/tree/v${version}`;
if (!/^https:\/\/[^\s]+$/.test(source)) throw new Error('FRAMETICA_SOURCE_URL must be an HTTPS URL');

const outputs = new Map([
  ['default', 'frametica.user.js'],
  ['youtube', 'frametica.youtube.user.js'],
]);
const args = process.argv.slice(2);
if (args.length && (args.length !== 2 || args[0] !== '--preset' || !outputs.has(args[1]))) {
  throw new Error('Usage: pnpm build [--preset default|youtube]');
}
const selected = args.length ? [[args[1], outputs.get(args[1])]] : [...outputs];

for (const [id, output] of selected) {
  const entry = `./packages/userscript/src/presets/${id}.ts`;
  const metadata = await build({
    absWorkingDir: root,
    entryPoints: [entry],
    bundle: true,
    format: 'esm',
    write: false,
    platform: 'node',
  });
  const { default: preset } = await import(`data:text/javascript;base64,${Buffer.from(metadata.outputFiles[0].contents).toString('base64')}`);
  const header = [
    '// ==UserScript==',
    `// @name         ${preset.name}`,
    `// @namespace    ${upstream}`,
    `// @version      ${version}`,
    '// @description  Playback and capture tools for web video',
    `// @homepageURL  ${upstream}`,
    `// @source       ${source}`,
    `// @license      ${license}`,
    ...preset.match.map((pattern) => `// @match        ${pattern}`),
    ...(preset.exclude ?? []).map((pattern) => `// @exclude      ${pattern}`),
    '// @run-at       document-idle',
    '// @noframes',
    '// @grant        GM_getValue',
    '// @grant        GM_setValue',
    '// @grant        GM_registerMenuCommand',
    '// @grant        GM_unregisterMenuCommand',
    '// ==/UserScript==',
    `// SPDX-License-Identifier: ${license}`,
    `// Corresponding source: ${source}`,
    `/*! Lucide 0.545.0\n${iconLicense.trimEnd()}\n*/`,
  ].join('\n');
  await build({
    absWorkingDir: root,
    stdin: {
      resolveDir: root,
      sourcefile: `${id}.entry.ts`,
      contents: `import preset from ${JSON.stringify(entry)};
        import { runUserscript } from './packages/userscript/src/host';
        void runUserscript(preset).catch((error) => console.error('[Frametica] Could not start', error));`,
    },
    bundle: true,
    format: 'iife',
    target: ['chrome110', 'firefox115'],
    minify: true,
    banner: { js: header },
    legalComments: 'inline',
    outfile: `dist/${output}`,
    logLevel: 'info',
  });
}
