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

export function startRuntime(plugins: readonly Plugin[], initiallyDisabled: Iterable<string> = []) {
  const { ids, sorted } = sortPlugins(plugins);
  const active = new Map<Plugin, Dispose>();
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

  function reconcile() {
    const target = new Set<Plugin>();
    for (const [plugin, dependencies] of sorted) {
      if (!disabled.has(plugin.id) && dependencies.every((item) => target.has(item))) {
        target.add(plugin);
      }
    }

    for (const plugin of [...sorted.keys()].reverse()) {
      const dispose = active.get(plugin);
      if (dispose && !target.has(plugin)) {
        active.delete(plugin);
        dispose();
      }
    }
    for (const plugin of target) {
      if (!active.has(plugin)) activate(plugin);
    }
  }

  function dispose() {
    disposed = true;
    const errors: unknown[] = [];
    for (const plugin of [...sorted.keys()].reverse()) {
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
    setEnabled(changes: Readonly<Record<string, boolean>>) {
      if (disposed) throw new Error('Plugin runtime is disposed');
      const next = new Set(disabled);
      for (const [id, enabled] of Object.entries(changes)) {
        if (!ids.has(id)) throw new Error(`Unknown plugin ${id}`);
        if (enabled) next.delete(id);
        else next.add(id);
      }
      const previous = disabled;
      disabled = next;
      try {
        reconcile();
      } catch (error) {
        disabled = previous;
        try {
          reconcile();
        } catch (rollbackError) {
          throw new AggregateError([error, rollbackError], 'Could not restore plugin configuration', {
            cause: rollbackError,
          });
        }
        throw error;
      }
    },
  };
}

export function notifications() {
  const listeners = new Set<() => void>();
  return {
    watch(this: void, listener: () => void): Dispose {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    emit(this: void) {
      for (const listener of [...listeners]) listener();
    },
  };
}
