import type { Feature, ManagerSnapshot, PluginListing, PluginTarget, Preferences, Site } from '@frametica/contracts';
import type { Plugin, startRuntime } from '@frametica/core';
import { errorText, LocalizedError } from '../shared/errors';
import { portableFeature } from './commands';
import { platformTheme, themeFeature } from './themes';
import { newer, packageId } from './source';
import type { Installation, Library, Origin, Package } from './source';

export interface CatalogItem {
  feature: Feature;
  origin: Origin;
  version: string;
  author: string;
  sites: readonly Site[];
  builtin: boolean;
  installed: boolean;
  installation?: Installation;
  available?: Package;
}

const official = { id: 'official', name: 'Frametica' };
const listings = new WeakMap<PluginListing, CatalogItem>();
function samePackage<T extends Package | Installation | undefined>(a: T, b: T) {
  return a === b || JSON.stringify(a) === JSON.stringify(b);
}

export function resolveTarget(catalog: Map<string, CatalogItem>, target: PluginTarget) {
  if (typeof target === 'string') return { id: target, item: catalog.get(target) };
  const { id } = target;
  const item = catalog.get(id);
  const reviewed = listings.get(target);
  // Recheck inside the write queue. A refresh from another tab can reuse an ID and version.
  if (
    !item ||
    !reviewed ||
    item.installed !== reviewed.installed ||
    item.version !== reviewed.version ||
    item.origin.url !== reviewed.origin.url ||
    item.origin.name !== reviewed.origin.name ||
    !samePackage(item.installation, reviewed.installation) ||
    !samePackage(item.available, reviewed.available)
  ) {
    throw new LocalizedError('This plugin changed. Review its details again.', '插件已变更，请重新查看详情并确认。');
  }
  return { id, item };
}

const cache = new WeakMap<Package, Feature>();
function fromPackage(origin: Origin, pkg: Package) {
  let feature = cache.get(pkg);
  if (!feature) {
    feature = pkg.theme
      ? { ...themeFeature(packageId(origin, pkg), pkg.label, pkg.description, pkg.theme), zh: pkg.zh }
      : portableFeature(origin, pkg);
    cache.set(pkg, feature);
  }
  return feature;
}

export function createCatalog(
  site: Site,
  version: string,
  native: readonly Feature[],
  flags: Record<string, unknown>,
  library: Library,
) {
  const items = new Map<string, CatalogItem>();
  for (const feature of native) {
    const { id } = feature;
    if (items.has(id) || id.includes('/')) throw new Error('Duplicate or invalid native plugin: ' + id);
    items.set(id, {
      feature,
      origin: official,
      version,
      author: official.name,
      sites: [site],
      builtin: !feature.optional,
      installed: !feature.optional || typeof flags[id] === 'boolean',
    });
  }
  for (const installation of library.installations) {
    const { origin, pkg } = installation;
    items.set(packageId(origin, pkg), {
      feature: fromPackage(origin, pkg),
      origin,
      author: pkg.author,
      version: pkg.version,
      sites: pkg.sites,
      builtin: false,
      installed: true,
      installation,
    });
  }
  for (const source of library.sources) {
    if (!source.enabled) continue;
    const origin = { id: source.id, name: source.name, url: source.url };
    for (const pkg of source.plugins) {
      const id = packageId(source, pkg);
      const current = items.get(id);
      if (current) {
        // Installed packages stay pinned even if another source reuses the old name.
        if (
          current.origin.url === source.url &&
          !!current.feature.theme === !!pkg.theme &&
          pkg.sites.includes(site) &&
          newer(pkg.version, current.version)
        )
          current.available = pkg;
      } else {
        items.set(id, {
          feature: fromPackage(origin, pkg),
          origin,
          author: pkg.author,
          version: pkg.version,
          sites: pkg.sites,
          builtin: false,
          installed: false,
          available: pkg,
        });
      }
    }
  }
  return items;
}

export function plan(catalog: Map<string, CatalogItem>, settings: Preferences, site: Site, hostname: string) {
  const plugins: Plugin[] = [];
  const disabled: string[] = [];
  const reasons = new Map<string, string>();
  const zh = settings.appearance.language === 'zh';
  const visiting = new Set<string>();
  function enabled(id: string): boolean {
    const item = catalog.get(id);
    if (!item?.installed || !settings.enabled[id]) return false;
    if (visiting.has(id)) throw new Error('Plugin dependency cycle: ' + id);
    if (!item.sites.includes(site) || (item.feature.hosts && !item.feature.hosts.includes(hostname))) {
      reasons.set(id, (zh ? '适用于 ' : 'Available on ') + (item.feature.hosts ?? item.sites).join(', '));
      return false;
    }
    visiting.add(id);
    const dependency = item.feature.dependencies?.find((dep) => !enabled(dep));
    visiting.delete(id);
    if (!dependency) return true;
    const dep = catalog.get(dependency);
    const label = (zh ? dep?.feature.zh?.label : undefined) ?? dep?.feature.label ?? dependency;
    const action = dep?.installed ? (zh ? '需要启用 ' : 'Requires ') : zh ? '需要安装 ' : 'Requires installation of ';
    reasons.set(id, action + label);
    return false;
  }
  // Keep a disabled provider in the graph while an installed consumer references it.
  // This validates the capability wiring without installing the dependency or running its code.
  const included = new Set<string>();
  function include(id: string) {
    const item = catalog.get(id);
    if (!item || included.has(id)) return;
    included.add(id);
    item.feature.dependencies?.forEach(include);
  }
  for (const [id, item] of catalog) if (item.installed) include(id);
  for (const [id, item] of catalog) {
    if (!included.has(id)) continue;
    const run = enabled(id);
    for (const plugin of item.feature.plugins) {
      plugins.push(plugin);
      if (!run) disabled.push(plugin.id);
    }
  }
  return { plugins, disabled, reasons };
}

export function snapshot(
  site: Site,
  catalog: Map<string, CatalogItem>,
  library: Library,
  reasons: Map<string, string>,
  settings: Preferences,
  runtime: ReturnType<typeof startRuntime> | undefined,
  errors: readonly string[],
  sourceErrors: Map<string, unknown>,
): ManagerSnapshot {
  const plugins: PluginListing[] = [];
  for (const [id, item] of catalog) {
    const { feature, origin, available, installation, builtin, installed, author, version, sites } = item;
    const { plugins: modules, ...metadata } = feature;
    const status = modules.map((plugin) => runtime?.status(plugin));
    const update = available && installed ? available : undefined;
    const listing: PluginListing = {
      ...metadata,
      installed,
      builtin,
      author,
      version,
      sites,
      source: origin.id === 'personal' && settings.appearance.language === 'zh' ? '我的主题' : origin.name,
      sourceId: origin.id,
      status: !sites.includes(site)
        ? 'unsupported'
        : !installed
          ? 'available'
          : !settings.enabled[id]
            ? 'disabled'
            : status.includes('failed')
              ? 'failed'
              : status.every((state) => state === 'active')
                ? 'active'
                : 'blocked',
      reason: reasons.get(id),
      updateVersion: update?.version,
      updatePermissions: update ? fromPackage(origin, update).permissions : undefined,
      canRollback: !!installation?.previous,
    };
    listings.set(listing, item);
    plugins.push(listing);
  }
  const defaultTheme = platformTheme[site];
  return {
    plugins,
    site,
    defaultTheme,
    activeTheme: settings.appearance.skin === 'auto' ? defaultTheme : settings.appearance.skin,
    errors: [...errors],
    sources: [
      { ...official, enabled: true, count: plugins.filter((item) => item.sourceId === official.id).length },
      ...library.sources.map(({ plugins: entries, ...source }) => ({
        ...source,
        count: entries.length,
        error: sourceErrors.has(source.id)
          ? errorText(sourceErrors.get(source.id), settings.appearance.language === 'zh')
          : undefined,
      })),
    ],
  };
}
