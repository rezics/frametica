import { expect, test } from '@playwright/test';
import { capability, startRuntime } from '../packages/core/src/index.ts';

test('orders capability providers, and restarts only the affected dependency branch', () => {
  const command = capability('command');
  const events = [];
  const runtime = startRuntime([
    {
      id: 'button',
      requires: [command],
      activate(ctx) {
        events.push(ctx.get(command)());
        ctx.onDispose(() => events.push('button cleaned'));
      },
    },
    {
      id: 'toolbar',
      activate(ctx) {
        events.push('toolbar started');
        ctx.onDispose(() => events.push('toolbar cleaned'));
      },
    },
    {
      id: 'feature',
      provides: [command],
      activate(ctx) {
        events.push('feature started');
        ctx.provide(command, () => 'button started');
        ctx.onDispose(() => events.push('feature cleaned'));
      },
    },
  ]);
  runtime.setEnabled({ feature: false });
  runtime.setEnabled({ feature: true });
  runtime.dispose();
  expect(events).toEqual([
    'feature started',
    'button started',
    'toolbar started',
    'button cleaned',
    'feature cleaned',
    'feature started',
    'button started',
    'toolbar cleaned',
    'button cleaned',
    'feature cleaned',
  ]);
});

test('cleans up failed activation and restores the last configuration', () => {
  const service = capability('service');
  const failedCleanups = [];
  const runtime = startRuntime(
    [
      {
        id: 'provider',
        provides: [service],
        activate(ctx) {
          ctx.provide(service, 'available');
        },
      },
      {
        id: 'broken',
        requires: [service],
        activate(ctx) {
          expect(ctx.get(service)).toBe('available');
          ctx.onDispose(() => failedCleanups.push('cleaned'));
          throw new Error('activation failed');
        },
      },
    ],
    ['broken'],
  );
  expect(() => runtime.setEnabled({ broken: true })).toThrow('activation failed');
  expect(failedCleanups).toEqual(['cleaned']);
  expect(() => runtime.setEnabled({ provider: false })).not.toThrow();
  runtime.dispose();
});

test('reports missing, duplicate and cyclic capabilities before activation', () => {
  const a = capability('a');
  const b = capability('b');
  const first = { id: 'first', provides: [a], requires: [b], activate() {} };
  const second = { id: 'second', provides: [b], requires: [a], activate() {} };
  expect(() => startRuntime([first])).toThrow('first requires b');
  expect(() => startRuntime([first, { ...first, id: 'duplicate' }])).toThrow('Multiple providers for a');
  expect(() => startRuntime([first, second])).toThrow('Plugin dependency cycle');
});
