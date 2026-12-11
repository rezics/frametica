import { pluginManager, preferences } from '@frametica/contracts';
import type {
  Feature,
  ManagerSnapshot,
  PluginManager,
  Preferences,
  PreferencesService,
  Site,
} from '@frametica/contracts';
import { definePlugin, notifications, startRuntime } from '@frametica/core';
import type { Plugin } from '@frametica/core';
import { setAppearance } from '@frametica/ui/surface';
import { normalizePreferences, record } from '../preferences';
import { createCatalog, plan, snapshot } from './catalog';
import { platformTheme, themeCatalog } from './themes';
import { loadSource, packageId, readLibrary } from './source';
import type { Library, Source } from './source';

interface Config {
  site: Site;
  version: string;
  services: readonly Plugin[];
  features: readonly Feature[];
  stored: unknown;
  write(this: void, value: Preferences & { library: Library }): Promise<void>;
}

function message(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

export function startPlatform({ site, version, services, features, stored, write }: Config) {
  const native = [...features, ...themeCatalog(site)];
  const errors: string[] = [];
  const sourceErrors = new Map<string, string>();
  const report = (error: string) => {
    if (errors.length >= 30) errors.shift();
    errors.push(error.slice(0, 400));
    console.warn('[Frametica]', error);
  };
  function state(input: unknown, library: Library) {
    const catalog = createCatalog(site, version, native, record(record(input).enabled), library);
    const installed = [...catalog.values()].filter((item) => item.installed).map((item) => item.feature);
    const settings = normalizePreferences(input, site, installed);
    const { plugins, disabled, reasons } = plan(catalog, settings, site, location.hostname);
    return { catalog, settings, plugins, disabled, reasons, library };
  }

  let current = state(stored, readLibrary(record(stored).library, site, report));
  let currentSnapshot: ManagerSnapshot;
  const changed = notifications();
  const managerChanged = notifications();
  const notify = () => {
    currentSnapshot = snapshot(
      site,
      current.catalog,
      current.library,
      current.reasons,
      current.settings,
      runtime,
      errors,
      sourceErrors,
    );
    managerChanged.emit();
  };
  let pending = Promise.resolve();
  type Change = { settings?: Partial<Preferences>; library?: Library; check?: string };
  function commit(edit: () => Change) {
    const task = pending.then(async () => {
      const patch = edit();
      const previous = current;
      const next = state({ ...previous.settings, ...patch.settings }, patch.library ?? previous.library);
      // Write first: a rejected GM_setValue must never clear a live gallery or close a tool.
      try {
        await write({ ...next.settings, library: next.library });
      } catch (error) {
        throw new Error(
          previous.settings.appearance.language === 'zh' ? '设置保存失败。' : 'Could not save settings.',
          { cause: error },
        );
      }
      current = next;
      try {
        runtime.replace([...base, ...next.plugins], next.disabled);
        if (
          patch.check &&
          next.catalog.get(patch.check)?.feature.plugins.some((plugin) => runtime.status(plugin) === 'failed')
        ) {
          throw new Error('Could not start ' + patch.check);
        }
      } catch (error) {
        current = previous;
        runtime.replace([...base, ...previous.plugins], previous.disabled);
        await write({ ...previous.settings, library: previous.library });
        notify();
        throw error;
      }
      setAppearance(next.settings.appearance, platformTheme[site]);
      try {
        changed.emit();
      } catch (error) {
        report(message(error));
      }
      notify();
    });
    pending = task.catch(() => {});
    return task;
  }

  const prefs: PreferencesService = {
    get: () => current.settings,
    watch: changed.watch,
    options: (id) => current.settings.options[id] ?? {},
    setOptions(id, values) {
      return prefs.update(({ options }) => ({ options: { ...options, [id]: { ...options[id], ...values } } }));
    },
    update(patch) {
      return commit(() => {
        const edits = typeof patch === 'function' ? patch(current.settings) : patch;
        // Installation is a separate operation. Stale edits may reference removed plugins.
        const enabled = { ...current.settings.enabled };
        for (const [id, value] of Object.entries(edits.enabled ?? {})) {
          if (Object.hasOwn(enabled, id)) enabled[id] = value;
        }
        return { settings: { ...edits, enabled } };
      });
    },
  };

  const source = (id: string) => {
    const result = current.library.sources.find((item) => item.id === id);
    if (!result) throw new Error('Unknown source: ' + id);
    return result;
  };
  const editSource = (id: string, replace: (item: Source) => Source | undefined) =>
    commit(() => {
      const before = source(id);
      const next = replace(before);
      const sources = current.library.sources.flatMap((s) => (s === before ? (next ? [next] : []) : [s]));
      sourceErrors.delete(id);
      return { library: { ...current.library, sources } };
    });
  const upgrade = (id: string, rollback: boolean) =>
    commit(() => {
      const item = current.catalog.get(id);
      const found = item?.installation;
      const pkg = rollback ? found?.previous : item?.available;
      if (!found || !pkg) throw new Error('No matching version.');
      const installations = current.library.installations.map((entry) =>
        entry === found
          ? {
              ...found,
              pkg,
              previous: rollback ? undefined : found.pkg,
            }
          : entry,
      );
      return { library: { ...current.library, installations }, check: id };
    });

  const manager: PluginManager = {
    get: () => currentSnapshot,
    watch: managerChanged.watch,
    async addSource(input) {
      const next = await loadSource(input);
      await commit(() => {
        const { sources, installations } = current.library;
        if (sources.length >= 24) throw new Error('Too many sources.');
        if (sources.some((entry) => entry.id === next.id || (next.url && entry.url === next.url)))
          throw new Error('This source already exists.');
        if (installations.some(({ origin }) => origin.id === next.id && origin.url !== next.url))
          throw new Error('Source ID belongs to an installed plugin.');
        return { library: { installations, sources: [...sources, next] } };
      });
    },
    async refreshSource(id) {
      const old = source(id);
      if (!old.url) throw new Error('Only HTTPS sources can be refreshed.');
      try {
        const next = await loadSource(old.url);
        if (next.id !== old.id) throw new Error('Source ID changed.');
        await editSource(id, (entry) => {
          if (entry !== old) throw new Error('Source changed during refresh.');
          return { ...next, enabled: old.enabled };
        });
      } catch (error) {
        sourceErrors.set(id, message(error));
        notify();
        throw error;
      }
    },
    enableSource: (id, enabled) => editSource(id, (item) => ({ ...item, enabled })),
    removeSource: (id) => editSource(id, () => undefined),
    install: (id) =>
      commit(() => {
        const item = current.catalog.get(id);
        if (!item || item.installed || !item.sites.includes(site)) throw new Error('Plugin unavailable.');
        const library = current.library;
        const installations = item.available
          ? [...library.installations, { origin: item.origin, pkg: item.available }]
          : library.installations;
        return {
          settings: { enabled: { ...current.settings.enabled, [id]: true } },
          library: { ...library, installations },
          check: id,
        };
      }),
    uninstall: (id) =>
      commit(() => {
        const item = current.catalog.get(id);
        if (!item?.installed || item.builtin) throw new Error('Cannot remove this plugin.');
        const installations = current.library.installations.filter(
          (entry) => packageId(entry.origin, entry.pkg) !== id,
        );
        const enabled = { ...current.settings.enabled };
        delete enabled[id];
        const shortcuts = { ...current.settings.shortcuts };
        for (const command of item.installation?.pkg.commands ?? []) delete shortcuts[id + '/' + command.id];
        return { settings: { enabled, shortcuts }, library: { ...current.library, installations } };
      }),
    update: (id) => upgrade(id, false),
    rollback: (id) => upgrade(id, true),
    exportSettings: () =>
      JSON.stringify({ format: 'frametica.settings.v1', site, settings: current.settings }, null, 2),
    importSettings: (json) =>
      commit(() => {
        const input = record(JSON.parse(json));
        const settings = record(input.settings);
        if (
          input.format !== 'frametica.settings.v1' ||
          input.site !== site ||
          !settings.enabled ||
          !settings.options ||
          !settings.appearance
        )
          throw new Error('Choose a Frametica settings backup for this edition.');
        const normalized = normalizePreferences(
          settings,
          site,
          [...current.catalog.values()].filter((item) => item.installed).map((item) => item.feature),
        );
        const enabled = { ...current.settings.enabled };
        for (const id of Object.keys(enabled)) {
          if (Object.hasOwn(record(settings.enabled), id)) enabled[id] = normalized.enabled[id]!;
        }
        return { settings: { ...normalized, enabled } };
      }),
  };
  const base = [
    ...services,
    definePlugin({
      id: 'plugin-platform',
      provides: [preferences, pluginManager],
      activate(ctx) {
        ctx.provide(preferences, prefs);
        ctx.provide(pluginManager, manager);
      },
    }),
  ];
  setAppearance(current.settings.appearance, platformTheme[site]);
  const runtime = startRuntime([...base, ...current.plugins], current.disabled, ({ id, phase, error }) =>
    report(id + ' · ' + phase + ' · ' + message(error)),
  );
  notify();
  return { manager, prefs, dispose: runtime.dispose };
}
