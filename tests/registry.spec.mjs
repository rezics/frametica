import { expect, test } from '@playwright/test';
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
import { parseSource, newer } from '../packages/plugins/src/registry/source.ts';

const presetRoot = fileURLToPath(new URL('../packages/userscript/src/', import.meta.url));
const sourceUrl = 'https://registry.frametica.test/themes.json';
const host = 'https://frametica.test/';
const key = 'frametica:default:settings:v1';
const pkg = {
  id: 'cobalt',
  label: 'Cobalt',
  version: '1.0.0',
  description: 'A portable color theme',
  author: 'Example',
  sites: ['default', 'bilibili', 'youtube'],
  theme: { style: 'neutral', accent: '#4356ff', darkAccent: '#9ca3ff' },
};
function catalog(plugin = pkg) {
  return { id: 'lab', name: 'Theme laboratory', schemaVersion: 1, plugins: [plugin] };
}

test('registry boundaries reject unusable manifests, code, CSS payloads and duplicate identifiers', () => {
  const parse = (value) => parseSource(JSON.stringify(value));
  expect(parse(catalog()).plugins[0].theme).toEqual(pkg.theme);
  for (const invalid of [
    { ...catalog(), schemaVersion: 2 },
    { ...catalog(), plugins: [pkg, pkg] },
    { ...catalog(), id: 'official' },
    { ...catalog(), id: ' personal ' },
    { ...catalog(), id: '../official' },
    catalog({ ...pkg, version: '1.0.a' }),
    catalog({ ...pkg, theme: { ...pkg.theme, accent: 'url(https://example.org)' } }),
    catalog({ ...pkg, theme: undefined, entry: 'alert(1)' }),
    catalog({ ...pkg, entry: 'extra.js' }),
    catalog({ ...pkg, css: '.player { display:none }' }),
    catalog({ ...pkg, zh: { label: 2, description: '介绍' } }),
    catalog({ ...pkg, commands: [{ id: 'run', action: 'mute', label: 'Click' }] }),
    catalog({ ...pkg, theme: undefined, commands: [{ id: 'run', action: 'script', label: 'Code' }] }),
    catalog({ ...pkg, theme: undefined, commands: [{ id: 'run', action: 'rate', value: 900, label: 'Invalid' }] }),
  ])
    expect(() => parse(invalid)).toThrow();
  expect(newer('1.10.0', '1.9.9')).toBe(true);
  expect(newer('1.10.0', '2.0.0')).toBe(false);
  expect(() => parse({ ...catalog(), extra: '字'.repeat(180_000) })).toThrow('512 KiB');
});

test('updated commands retain custom values but never inherit bindings from another action', async ({ page }) => {
  const command = (id, action, value) => ({ id, action, label: id, value });
  const release = (version, commands) => catalog({ ...pkg, theme: undefined, version, commands });
  let index = release('1.0.0', [
    command('play', 'rate', 1.25),
    command('seek', 'seek', -4),
    command('more', 'volume', 10),
  ]);
  await page.route(sourceUrl, (route) =>
    route.fulfill({ json: index, headers: { 'access-control-allow-origin': '*' } }),
  );
  await prepare(page);
  await page.evaluate(async (url) => {
    const { manager, prefs } = window.api;
    await manager.addSource(url);
    await manager.install('lab/cobalt');
    await prefs.setOptions('lab/cobalt', { play: 1.4, more: 15 });
    const binding = { enabled: true, bindings: [{ key: 'x', enabled: true }] };
    await prefs.update({
      shortcuts: {
        'lab/cobalt/more': binding,
        'playback.speed-up': { ...binding, bindings: [{ key: 'y', enabled: true }] },
      },
    });
  }, sourceUrl);
  index = catalog({ ...pkg, version: '1.1.0' });
  await page.evaluate(() => window.api.manager.refreshSource('lab'));
  expect((await item(page, 'lab/cobalt')).updateVersion).toBeUndefined();
  index = release('1.1.0', [command('play', 'rate', 1.5), command('seek', 'seek', -6), command('more', 'seek', 30)]);
  await page.evaluate(async () => {
    await window.api.manager.refreshSource('lab');
    await window.api.manager.update('lab/cobalt');
  });
  const config = async () => page.evaluate(() => window.api.prefs.get());
  const after = await config();
  expect(after.options['lab/cobalt']).toEqual({ play: 1.4, seek: -6, more: 30 });
  expect(after.shortcuts['lab/cobalt/more']).toBeUndefined();
  await page.reload();
  await inject(page);
  await page.evaluate(() => window.api.manager.rollback('lab/cobalt'));
  const old = await config();
  expect(old.options['lab/cobalt']).toEqual({ play: 1.4, seek: -4, more: 15 });
  expect(old.shortcuts['lab/cobalt/more'].bindings[0].key).toBe('x');
  expect(old.shortcuts['playback.speed-up'].bindings[0].key).toBe('y');
  await page.evaluate(async () => {
    const { manager } = window.api;
    const backup = manager.exportSettings();
    await manager.uninstall('lab/cobalt');
    await manager.importSettings(backup);
  });
  expect((await config()).shortcuts['lab/cobalt/more']).toBeUndefined();
});

let bundle;
test.beforeAll(async () => {
  // Keep privileged handles inside this fixture. Production userscripts never expose them on window.
  const result = await build({
    stdin: {
      resolveDir: presetRoot,
      contents: `
      import preset from './presets/default';
      import { runUserscript } from './host';
      import { pluginManager } from '@frametica/contracts';
      import { capability } from '@frametica/core';
      import { defineFeature, numberField } from '@frametica/plugins/sdk';
      const optionalService=capability('optional-service');
      const provider={
        id:'provider',label:'Service',description:'fixture',group:'tools',optional:true,defaultEnabled:false,
        plugins:[{id:'service',provides:[optionalService],activate(ctx){
          window.branch??=[];
          window.branch.push('start provider');
          ctx.provide(optionalService,'start consumer');
          ctx.onDispose(()=>window.branch.push('stop provider'));
        }}]
      };
      const consumer=defineFeature({
        id:'consumer',label:'Consumer',description:'fixture',group:'tools',
        dependencies:['provider'], requires:[optionalService],
        activate(ctx){
          window.branch.push(ctx.get(optionalService));
          ctx.onDispose(()=>window.branch.push('stop consumer'));
        }
      });
      const configurable=defineFeature({
        id:'configurable',label:'Configurable',description:'fixture',group:'tools',requires:[pluginManager],
        settings:{value:numberField('Value','值',1,1,5)},
        activate(ctx, options){
          window.activationLog??=[];
          window.activationLog.push(ctx.get(pluginManager).get().site+'+'+options.value);
          ctx.onDispose(()=>window.activationLog.push('-'+options.value));
          if(options.value===3) throw new Error('unsupported setting')
        }
      });
      const failing={id:'broken',label:'Broken',description:'fixture',group:'tools',defaultEnabled:true,
        plugins:[{id:'broken',activate(){throw new Error('fixture failure')}}]};
      window.ready=runUserscript({...preset,features:[...preset.features,failing,configurable,consumer,provider]},'1.0.0').then(api=>{window.api=api});
    `,
    },
    bundle: true,
    format: 'iife',
    loader: { '.css': 'text' },
    write: false,
    define: { 'process.env.NODE_ENV': '"production"' },
  });
  bundle = result.outputFiles[0].text;
});

async function prepare(page, initial, userscript) {
  await page.route(host, (route) =>
    route.fulfill({ contentType: 'text/html', body: '<body><video width="320" height="180"></video></body>' }),
  );
  await page.goto(host);
  if (initial)
    await page.evaluate(([id, settings]) => localStorage.setItem(id, JSON.stringify(settings)), [key, initial]);
  if (userscript) await page.addScriptTag({ path: userscript });
  else await inject(page);
}
async function inject(page) {
  await page.addScriptTag({ content: bundle });
  await page.evaluate(() => window.ready);
}
const item = (page, id) => page.evaluate((key) => window.api.manager.get().plugins.find((p) => p.id === key), id);

test('optional providers can be installed after their consumers and removed independently across reloads', async ({
  page,
}) => {
  await prepare(page);
  await page.evaluate(() => window.api.manager.install('consumer'));
  expect(await item(page, 'consumer')).toMatchObject({
    installed: true,
    status: 'blocked',
    reason: 'Requires installation of Service',
  });
  expect((await item(page, 'provider')).installed).toBe(false);
  expect(await page.evaluate(() => window.branch)).toBeUndefined();
  await page.evaluate(() => window.api.manager.install('provider'));
  expect((await item(page, 'consumer')).status).toBe('active');
  await page.evaluate(() => window.api.manager.uninstall('provider'));
  expect((await item(page, 'consumer')).status).toBe('blocked');
  expect(await page.evaluate(() => window.branch)).toEqual([
    'start provider',
    'start consumer',
    'stop consumer',
    'stop provider',
  ]);
  await page.reload();
  await inject(page);
  expect((await item(page, 'consumer')).status).toBe('blocked');
  expect((await item(page, 'playback-speed')).status).toBe('active');
  await page.evaluate(() => window.api.manager.install('provider'));
  expect(await page.evaluate(() => window.branch)).toEqual(['start provider', 'start consumer']);
});

test('incomplete, malformed and unrelated settings backups fail before writing or touching live plugins', async ({
  page,
}) => {
  await prepare(page);
  const valid = await page.evaluate(async () => {
    const { manager, prefs } = window.api;
    await manager.install('configurable');
    await prefs.setOptions('configurable', { value: 4 });
    return JSON.parse(manager.exportSettings());
  });
  const before = await page.evaluate((name) => [localStorage.getItem(name), window.activationLog], key);
  const invalid = (changes) => ({ ...valid, settings: { ...valid.settings, ...changes } });
  for (const backup of [
    '{',
    { ...valid, site: 'bilibili' },
    invalid({ enabled: [] }),
    invalid({ options: {} }),
    invalid({ options: { ...valid.settings.options, configurable: [{}] } }),
    invalid({ appearance: {} }),
    invalid({ shortcuts: { bad: { enabled: true, bindings: [{}] } } }),
    invalid({ speedPresets: '1.5' }),
  ]) {
    await expect(
      page.evaluate((json) => window.api.manager.importSettings(json), JSON.stringify(backup)),
    ).rejects.toThrow('complete Frametica');
  }
  await expect(page.evaluate(() => window.api.manager.importSettings('{broken'))).rejects.toThrow('complete Frametica');
  expect(await page.evaluate((name) => [localStorage.getItem(name), window.activationLog], key)).toEqual(before);
});

test('restoring a backup preserves later plugins and commands with a new meaning', async ({ page }) => {
  const release = (version, action, value) =>
    catalog({ ...pkg, version, theme: undefined, commands: [{ id: 'play', label: 'Play', action, value }] });
  let index = release('1.0.0', 'rate', 1.25);
  await page.route(sourceUrl, (route) =>
    route.fulfill({ json: index, headers: { 'access-control-allow-origin': '*' } }),
  );
  await prepare(page);
  const [first, second] = await page.evaluate(async (url) => {
    const { manager, prefs } = window.api;
    const first = manager.exportSettings();
    await manager.addSource(url);
    await manager.install('lab/cobalt');
    await prefs.setOptions('lab/cobalt', { play: 1.8 });
    await prefs.update({
      shortcuts: { 'lab/cobalt/play': { enabled: true, bindings: [{ enabled: true, key: 'x' }] } },
    });
    return [first, manager.exportSettings()];
  }, sourceUrl);
  index = release('1.1.0', 'seek', 10);
  await page.evaluate(async () => {
    const { manager, prefs } = window.api;
    await manager.refreshSource('lab');
    await manager.update('lab/cobalt');
    await prefs.setOptions('lab/cobalt', { play: 40 });
    await prefs.update({
      shortcuts: { 'lab/cobalt/play': { enabled: true, bindings: [{ enabled: true, key: 'y' }] } },
    });
    await manager.install('configurable');
    await prefs.setOptions('configurable', { value: 4 });
  });
  for (const backup of [first, second]) {
    const restored = await page.evaluate(async (file) => {
      await window.api.manager.importSettings(file);
      return window.api.prefs.get();
    }, backup);
    expect(restored.enabled.configurable).toBe(true);
    expect(restored.options.configurable.value).toBe(4);
    expect(restored.options['lab/cobalt'].play).toBe(40);
    expect(restored.shortcuts['lab/cobalt/play'].bindings[0].key).toBe('y');
  }
});

test('userscript subscriptions consume remote changes once and detach when disposed', async ({ page }) => {
  await page.addInitScript(() => {
    window.writes = 0;
    window.GM_getValue = () => undefined;
    window.GM_setValue = (name, value) => {
      window.writes++;
      window.listener(name, undefined, value, false);
    };
    window.GM_addValueChangeListener = (key, cb) => {
      window.listener = cb;
      window.storageKey = key;
      return 12;
    };
    window.GM_removeValueChangeListener = (id) => (window.removed = id);
  });
  await prepare(page);
  expect(await page.evaluate(() => window.storageKey)).toBe(key);
  await page.evaluate(() => {
    window.listener('frametica:bilibili:settings:v1', undefined, { enabled: { configurable: true } }, true);
    window.listener(
      window.storageKey,
      undefined,
      { appearance: { theme: 'dark' }, enabled: { 'theme.iris': true } },
      true,
    );
  });
  const bar = page.locator('[data-frametica-toolbar]');
  await expect(bar).toHaveAttribute('data-theme', 'dark');
  expect((await item(page, 'theme.iris')).installed).toBe(true);
  expect(await page.evaluate(() => window.activationLog)).toBeUndefined();
  expect(await page.evaluate(() => window.writes)).toBe(0);
  await page.evaluate(() => window.api.prefs.setOptions('playback-speed', { speedStep: 0.35 }));
  expect(await page.evaluate(() => window.writes)).toBe(1);
  await page.evaluate(() => window.api.dispose());
  expect(await page.evaluate(() => window.removed)).toBe(12);
  await expect(page.locator('[data-frametica-active]')).toHaveCount(0);
});

test('a second local tab keeps installed packages and applies only its unsaved appearance fields', async ({
  page,
  context,
}) => {
  const other = await context.newPage();
  await other.addInitScript(() => {
    window.GM_registerMenuCommand = (_title, open) => {
      window.openManager = open;
      return 1;
    };
  });
  await prepare(page);
  await prepare(other, undefined, fileURLToPath(new URL('../dist/frametica.user.js', import.meta.url)));
  await other.evaluate(() => window.openManager());
  const dialog = other.getByRole('dialog', { name: 'Frametica settings' });
  await dialog.getByRole('button', { name: 'Appearance', exact: true }).click();
  await dialog.getByRole('button', { name: 'Compact', exact: true }).click();
  const id = await page.evaluate(async (skin) => {
    const { manager, prefs } = window.api;
    const id = await manager.saveTheme('Cloud blue', skin);
    await prefs.update(({ appearance }) => ({ appearance: { ...appearance, theme: 'dark', skin: id } }));
    return id;
  }, pkg.theme);
  await expect(dialog.getByRole('button', { name: 'Cloud blue', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(dialog.getByRole('button', { name: 'Dark', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.locator('[data-frametica-toolbar]')).toHaveAttribute('data-density', 'compact');
  expect(await page.evaluate(() => window.api.prefs.get().appearance)).toMatchObject({
    skin: id,
    theme: 'dark',
    density: 'compact',
  });
  await page.evaluate((id) => window.api.manager.uninstall(id), id);
  await expect(other.locator('[data-frametica-toolbar]')).toHaveCSS('--fm-brand', '#3abfa0');
  await other.close();
});

test('configuration failures clean partial effects, roll back storage and preserve other plugins', async ({ page }) => {
  await prepare(page, { enabled: { configurable: true } });
  const set = (value) => page.evaluate((value) => window.api.prefs.setOptions('configurable', { value }), value);
  await set(2);
  await expect(set(3)).rejects.toThrow('Settings restored');
  expect((await item(page, 'configurable')).status).toBe('active');
  expect(await page.evaluate((key) => JSON.parse(localStorage.getItem(key)).options.configurable, key)).toEqual({
    value: 2,
  });
  await page.evaluate(async () => {
    window.api.manager.watch(() => {
      throw new Error('listener');
    });
    window.api.prefs.watch(() => {
      throw new Error('listener');
    });
    window.api.prefs.watch(() => (window.notified = true));
    await window.api.prefs.setOptions('playback-speed', { speedStep: 0.4 });
  });
  expect(await page.evaluate(() => window.notified)).toBe(true);
  expect(await page.evaluate(() => window.activationLog)).toEqual([
    'default+1',
    '-1',
    'default+2',
    '-2',
    'default+3',
    '-3',
    'default+2',
  ]);
  await set(4);
  expect(await page.evaluate(() => window.api.prefs.options('configurable'))).toEqual({ value: 4 });
});

test('a bad native module and damaged source do not prevent settings migration, install or disposal', async ({
  page,
}) => {
  await prepare(page, {
    speedStep: 0.4,
    speedPresets: [1.3, 1.6],
    enabled: { 'frame-capture': false },
    library: { sources: [null], installations: [{}] },
  });
  expect((await item(page, 'broken')).status).toBe('failed');
  expect((await item(page, 'playback-speed')).status).toBe('active');
  expect((await item(page, 'frame-capture')).status).toBe('disabled');
  expect(await page.evaluate(() => window.api.prefs.options('playback-speed'))).toEqual({ speedStep: 0.4 });
  await expect(page.getByRole('button', { name: 'Frametica settings' })).toBeVisible();
  await page.evaluate(async () => {
    const { prefs, manager } = window.api;
    await Promise.all([manager.install('theme.iris'), prefs.setOptions('playback-speed', { speedStep: 0.5 })]);
    await prefs.update((current) => ({ appearance: { ...current.appearance, skin: 'theme.iris' } }));
  });
  await page.reload();
  await inject(page);
  const restored = await page.evaluate(() => window.api.prefs.get());
  expect(restored.options['playback-speed'].speedStep).toBe(0.5);
  expect(restored.speedPresets).toEqual([1.3, 1.6]);
  expect(restored.appearance.skin).toBe('theme.iris');
  await page.evaluate(() => window.api.dispose());
  await expect(page.locator('[data-frametica-toolbar]')).toHaveCount(0);
});

test('an offline theme keeps its installed palette across refresh failures, upgrades, rollback and source removal', async ({
  page,
}) => {
  let index = catalog();
  let requests = 0;
  await page.route(sourceUrl, (route) => {
    requests++;
    return route.fulfill({ json: index, headers: { 'access-control-allow-origin': '*' } });
  });
  await prepare(page);
  const bar = page.locator('[data-frametica-toolbar]');
  await expect(bar).toBeVisible();
  await page.evaluate(async (url) => {
    const { manager, prefs } = window.api;
    await manager.addSource(url);
    await manager.install('lab/cobalt');
    await prefs.update((settings) => ({ appearance: { ...settings.appearance, skin: 'lab/cobalt' } }));
  }, sourceUrl);
  await expect(bar).toHaveCSS('--fm-brand', '#4356ff');
  index = { ...index, id: 'replacement' };
  await expect(page.evaluate(() => window.api.manager.refreshSource('lab'))).rejects.toThrow('Source ID changed');
  await expect(bar).toHaveCSS('--fm-brand', '#4356ff');
  index = catalog({ ...pkg, version: '1.1.0', theme: { ...pkg.theme, accent: '#008579' } });
  await page.evaluate(() => window.api.manager.refreshSource('lab'));
  expect((await item(page, 'lab/cobalt')).updateVersion).toBe('1.1.0');
  await expect(bar).toHaveCSS('--fm-brand', '#4356ff');
  await page.evaluate(() => window.api.manager.update('lab/cobalt'));
  await expect(bar).toHaveCSS('--fm-brand', '#008579');
  await page.reload();
  await inject(page);
  await expect(bar).toHaveCSS('--fm-brand', '#008579');
  expect(requests).toBe(3);
  await page.evaluate(() => window.api.manager.rollback('lab/cobalt'));
  await expect(bar).toHaveCSS('--fm-brand', '#4356ff');
  await page.evaluate(() => window.api.manager.removeSource('lab'));
  await expect(page.evaluate((json) => window.api.manager.addSource(json), JSON.stringify(catalog()))).rejects.toThrow(
    'belongs to an installed plugin',
  );
  await expect(bar).toHaveCSS('--fm-brand', '#4356ff');
  await page.evaluate(() => window.api.manager.uninstall('lab/cobalt'));
  expect(await page.evaluate(() => window.api.prefs.get().appearance.skin)).toBe('auto');
  await expect(bar).toHaveCSS('--fm-brand', '#10a68c');
});

test('personal theme plugins use the same persistent version and rollback path as subscriptions', async ({ page }) => {
  await prepare(page);
  const bar = page.locator('[data-frametica-toolbar]');
  const id = await page.evaluate(async (skin) => {
    const { prefs, manager } = window.api;
    const id = await manager.saveTheme('Blue', skin);
    await prefs.update(({ appearance }) => ({ appearance: { ...appearance, skin: id } }));
    return id;
  }, pkg.theme);
  expect(id).toMatch(/^personal\/theme-/);
  expect((await item(page, id)).sourceId).toBe('personal');
  await expect(bar).toHaveCSS('--fm-brand', '#4356ff');
  const edit = (target, theme) =>
    page.evaluate(([key, skin]) => window.api.manager.saveTheme('Custom', skin, key), [target, theme]);
  await expect(edit('theme.neutral', pkg.theme)).rejects.toThrow('Not a personal theme');
  await expect(edit(id, { ...pkg.theme, accent: 'red' })).rejects.toThrow('Invalid theme');
  await edit(id, { ...pkg.theme, accent: '#153da0', style: 'bilibili' });
  await expect(bar).toHaveCSS('--fm-brand', '#153da0');
  await expect(bar).toHaveAttribute('data-skin', 'bilibili');
  await page.reload();
  await inject(page);
  expect((await item(page, id)).version).toBe('1.0.1');
  await page.evaluate((id) => window.api.manager.rollback(id), id);
  await expect(bar).toHaveCSS('--fm-brand', '#4356ff');
  expect((await item(page, id)).label).toBe('Blue');
  await page.evaluate((id) => window.api.manager.uninstall(id), id);
  await expect(bar).toHaveCSS('--fm-brand', '#10a68c');
  expect(await item(page, id)).toBeUndefined();
});

test('dependency toggles suspend and restore portable commands, never reinstalling from an old settings file', async ({
  page,
}) => {
  await prepare(page);
  const manifest = catalog({
    ...pkg,
    id: 'study',
    theme: undefined,
    commands: [{ id: 'rate', action: 'rate', label: 'Study speed', value: 1.5 }],
  });
  const dock = page.locator('[data-frametica-tools]');
  const backup = await page.evaluate(async (json) => {
    const { manager } = window.api;
    await manager.addSource(json);
    await manager.install('lab/study');
    return manager.exportSettings();
  }, JSON.stringify(manifest));
  await expect(dock).toHaveCount(1);
  await page.evaluate(() => window.api.prefs.update({ enabled: { 'playback-speed': false } }));
  await expect(dock).toHaveCount(0);
  expect((await item(page, 'lab/study')).status).toBe('blocked');
  await page.evaluate(() => window.api.prefs.update({ enabled: { 'playback-speed': true } }));
  await expect(dock).toHaveCount(1);
  await page.evaluate(async (file) => {
    const { manager } = window.api;
    await manager.uninstall('lab/study');
    await manager.importSettings(file);
  }, backup);
  await expect(dock).toHaveCount(0);
  expect((await item(page, 'lab/study')).installed).toBe(false);
});
