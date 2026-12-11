import { expect, test } from '@playwright/test';
import { capability, notifications, startRuntime } from '../packages/core/src/index.ts';

test('a failed or disposed listener cannot interrupt another plugin', () => {
  const events = [];
  const signal = notifications((error) => events.push(error.message));
  signal.watch(() => {
    dispose();
    throw new Error('failed');
  });
  const dispose = signal.watch(() => events.push('stale'));
  signal.watch(() => events.push('live'));
  signal.emit();
  expect(events).toEqual(['failed', 'live']);
});

test('configuration changes restart the provider and its consumers once', () => {
  const key = capability('config');
  const log = [];
  let value = 1;
  const graph = [
    {
      id: 'independent',
      activate() {
        log.push('independent');
      },
    },
    {
      id: 'provider',
      provides: [key],
      activate(ctx) {
        ctx.provide(key, value);
        ctx.onDispose(() => log.push('stop provider'));
      },
    },
    {
      id: 'consumer',
      requires: [key],
      activate(ctx) {
        log.push(ctx.get(key));
        ctx.onDispose(() => log.push('stop consumer'));
      },
    },
  ];
  const runtime = startRuntime(graph);
  value = 2;
  runtime.replace(graph, [], ['provider']);
  expect(log).toEqual(['independent', 1, 'stop consumer', 'stop provider', 2]);
  runtime.dispose();
});

test('hot replacement cleans old dependencies, preserves unrelated state and rolls back failed upgrades', () => {
  const api = capability('api');
  const events = [];
  const provider = (version) => ({
    id: 'service',
    provides: [api],
    activate(ctx) {
      ctx.provide(api, version);
      ctx.onDispose(() => events.push('stop ' + version));
      if (version === 3) throw new Error('bad release');
    },
  });
  const consumer = {
    id: 'consumer',
    requires: [api],
    activate(ctx) {
      const value = ctx.get(api);
      events.push('read ' + value);
      ctx.onDispose(() => events.push('disconnect ' + value));
    },
  };
  const manager = {
    id: 'manager',
    activate() {
      events.push('manager');
    },
  };
  const runtime = startRuntime([manager, provider(1), consumer]);
  runtime.replace([manager, consumer, provider(2)]);
  expect(() => runtime.replace([manager, consumer])).toThrow('requires api');
  expect(() => runtime.replace([manager, consumer, provider(3)])).toThrow('bad release');
  expect(runtime.status(consumer)).toBe('active');
  runtime.replace([manager]);
  runtime.dispose();
  expect(events).toEqual([
    'manager',
    'read 1',
    'disconnect 1',
    'stop 1',
    'read 2',
    'disconnect 2',
    'stop 2',
    'stop 3',
    'read 2',
    'disconnect 2',
    'stop 2',
  ]);
});

test('isolates a broken plugin, blocks its dependents and allows retrying without restarting the manager', () => {
  const service = capability('service');
  let fail = true;
  const provider = {
    id: 'provider',
    provides: [service],
    activate(ctx) {
      if (fail) throw new Error('failed');
      ctx.provide(service, 1);
    },
  };
  const client = {
    id: 'client',
    requires: [service],
    activate(ctx) {
      expect(ctx.get(service)).toBe(1);
    },
  };
  const manager = {
    id: 'manager',
    activate(ctx) {
      ctx.onDispose(() => {
        throw new Error('cleanup failed');
      });
    },
  };
  const errors = [];
  const runtime = startRuntime([provider, client, manager], [], ({ id, phase }) => errors.push([id, phase]));
  expect(runtime.status(manager)).toBe('active');
  expect(runtime.status(provider)).toBe('failed');
  expect(runtime.status(client)).toBe('blocked');
  runtime.setEnabled({ provider: false });
  fail = false;
  runtime.setEnabled({ provider: true });
  expect(runtime.status(client)).toBe('active');
  runtime.replace([provider, client]);
  expect(errors).toEqual([
    ['provider', 'activate'],
    ['manager', 'dispose'],
  ]);
  runtime.dispose();
});
