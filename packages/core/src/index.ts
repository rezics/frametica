declare const valueType: unique symbol;

export interface Capability<T> {
  readonly key: symbol;
  readonly name: string;
  readonly [valueType]?: T;
}

export function capability<T>(name: string): Capability<T> {
  return { key: Symbol(name), name };
}

export type Dispose = () => void;

export interface PluginContext {
  readonly signal: AbortSignal;
  get<T>(token: Capability<T>): T;
  provide<T>(token: Capability<T>, value: T): void;
  onDispose(dispose: Dispose): void;
}

export interface Plugin {
  readonly id: string;
  readonly requires?: readonly Capability<unknown>[];
  readonly provides?: readonly Capability<unknown>[];
  activate(context: PluginContext): void;
}

export function definePlugin(plugin: Plugin): Plugin {
  return plugin;
}

function sortPlugins(plugins: readonly Plugin[]) {
  const providers = new Map<symbol, Plugin>();
  const ids = new Set<string>();
  for (const plugin of plugins) {
    if (ids.has(plugin.id)) throw new Error(`Duplicate plugin ${plugin.id}`);
    ids.add(plugin.id);
    for (const token of plugin.provides ?? []) {
      if (providers.has(token.key)) throw new Error(`Multiple providers for ${token.name}`);
      providers.set(token.key, plugin);
    }
  }

  const sorted = new Map<Plugin, Plugin[]>();
  const visiting = new Set<Plugin>();
  function visit(plugin: Plugin) {
    if (sorted.has(plugin)) return;
    if (visiting.has(plugin)) throw new Error(`Plugin dependency cycle at ${plugin.id}`);
    visiting.add(plugin);
    const dependencies = (plugin.requires ?? []).map((token) => {
      const provider = providers.get(token.key);
      if (!provider) throw new Error(`${plugin.id} requires ${token.name}`);
      visit(provider);
      return provider;
    });
    visiting.delete(plugin);
    sorted.set(plugin, dependencies);
  }
  plugins.forEach(visit);
  return { ids, sorted };
}

export interface RuntimeIssue {
  readonly id: string;
  readonly phase: 'activate' | 'dispose';
  readonly error: unknown;
}

export function startRuntime(
  plugins: readonly Plugin[],
  initiallyDisabled: Iterable<string> = [],
  report?: (issue: RuntimeIssue) => void,
) {
  let graph = sortPlugins(plugins);
  const active = new Map<Plugin, Dispose>();
  const failed = new Map<Plugin, unknown>();
  const services = new Map<symbol, unknown>();
  let disabled = new Set(initiallyDisabled);
  let disposed = false;

  function activate(plugin: Plugin) {
    const controller = new AbortController();
    const cleanups: Dispose[] = [];
    const provided = new Set<symbol>();
    const dispose = () => {
      controller.abort();
      const errors: unknown[] = [];
      for (const cleanup of cleanups.reverse()) {
        try {
          cleanup();
        } catch (error) {
          errors.push(error);
        }
      }
      for (const key of provided) services.delete(key);
      if (errors.length) throw new AggregateError(errors, `Could not clean up ${plugin.id}`);
    };
    try {
      plugin.activate({
        signal: controller.signal,
        get<T>(token: Capability<T>): T {
          if (!plugin.requires?.some(({ key }) => key === token.key) || !services.has(token.key)) {
            throw new Error(`${plugin.id} cannot resolve ${token.name}`);
          }
          return services.get(token.key) as T;
        },
        provide(token, value) {
          if (!plugin.provides?.some(({ key }) => key === token.key) || provided.has(token.key)) {
            throw new Error(`${plugin.id} cannot register ${token.name}`);
          }
          services.set(token.key, value);
          provided.add(token.key);
        },
        onDispose: (cleanup) => cleanups.push(cleanup),
      });
      if (provided.size !== (plugin.provides?.length ?? 0)) {
        throw new Error(`${plugin.id} did not register all declared capabilities`);
      }
    } catch (error) {
      try {
        dispose();
      } catch (cleanupError) {
        throw new AggregateError([error, cleanupError], `Could not activate ${plugin.id}`, { cause: cleanupError });
      }
      throw error;
    }
    active.set(plugin, dispose);
  }

  function reconcile(next = graph, disabledIds = disabled, restart = new Set<string>()) {
    const target = new Set<Plugin>();
    const keep = new Set<Plugin>();
    for (const [plugin, dependencies] of next.sorted) {
      if (!disabledIds.has(plugin.id) && dependencies.every((item) => target.has(item))) {
        target.add(plugin);
        // An unchanged consumer may hold references to a replaced provider.
        if (!restart.has(plugin.id) && active.has(plugin) && dependencies.every((item) => keep.has(item)))
          keep.add(plugin);
      }
    }

    for (const plugin of [...graph.sorted.keys()].reverse()) {
      if (!target.has(plugin) || restart.has(plugin.id)) failed.delete(plugin);
      const dispose = active.get(plugin);
      if (dispose && !keep.has(plugin)) {
        active.delete(plugin);
        try {
          dispose();
        } catch (error) {
          if (!report) throw error;
          report({ id: plugin.id, phase: 'dispose', error });
        }
      }
    }
    graph = next;
    disabled = disabledIds;
    for (const plugin of target) {
      if (active.has(plugin) || failed.has(plugin) || !graph.sorted.get(plugin)?.every((item) => active.has(item)))
        continue;
      try {
        activate(plugin);
      } catch (error) {
        if (!report) throw error;
        failed.set(plugin, error);
        report({ id: plugin.id, phase: 'activate', error });
      }
    }
  }

  function transition(next: typeof graph, disabledIds: Set<string>, restart?: Set<string>) {
    if (disposed) throw new Error('Plugin runtime is disposed');
    const previous = graph;
    const previousDisabled = disabled;
    try {
      reconcile(next, disabledIds, restart);
    } catch (error) {
      try {
        reconcile(previous, previousDisabled);
      } catch (rollbackError) {
        throw new AggregateError([error, rollbackError], 'Could not restore plugin configuration', {
          cause: rollbackError,
        });
      }
      throw error;
    }
  }

  function dispose() {
    disposed = true;
    const errors: unknown[] = [];
    for (const plugin of [...graph.sorted.keys()].reverse()) {
      const cleanup = active.get(plugin);
      active.delete(plugin);
      try {
        cleanup?.();
      } catch (error) {
        errors.push(error);
      }
    }
    if (errors.length) throw new AggregateError(errors, 'Could not dispose all plugins');
  }

  try {
    reconcile();
  } catch (error) {
    try {
      dispose();
    } catch (cleanupError) {
      throw new AggregateError([error, cleanupError], 'Could not start Frametica', { cause: cleanupError });
    }
    throw error;
  }

  return {
    dispose,
    status(plugin: Plugin) {
      if (failed.has(plugin)) return 'failed';
      if (active.has(plugin)) return 'active';
      return disabled.has(plugin.id) ? 'disabled' : 'blocked';
    },
    replace(next: readonly Plugin[], disabledIds: Iterable<string> = [], restart: Iterable<string> = []) {
      transition(sortPlugins(next), new Set(disabledIds), new Set(restart));
    },
    setEnabled(changes: Readonly<Record<string, boolean>>) {
      if (disposed) throw new Error('Plugin runtime is disposed');
      const next = new Set(disabled);
      for (const [id, enabled] of Object.entries(changes)) {
        if (!graph.ids.has(id)) throw new Error(`Unknown plugin ${id}`);
        if (enabled) next.delete(id);
        else next.add(id);
      }
      transition(graph, next);
    },
  };
}

export function notifications(
  onError: (error: unknown) => void = (error) => console.warn('[Frametica] Listener failed', error),
) {
  const listeners = new Set<() => void>();
  return {
    watch(this: void, listener: () => void): Dispose {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    emit(this: void) {
      for (const listener of [...listeners]) {
        if (!listeners.has(listener)) continue;
        try {
          listener();
        } catch (error) {
          onError(error);
        }
      }
    },
  };
}
