import type { ShortcutAction, ShortcutBinding, ShortcutPreference, ShortcutPreferences } from '@frametica/contracts';
import { Button } from '@frametica/ui/button';
import { Switch } from '@frametica/ui/switch';
import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { KeyboardEvent } from 'react';
import { defaultShortcuts, shortcutKey, shortcutLabel } from '../shortcuts/keys';

export function ShortcutSettings({
  actions,
  values,
  disabled,
  onChange,
}: {
  actions: readonly ShortcutAction[];
  values: ShortcutPreferences;
  disabled: boolean;
  onChange: (id: string, value: ShortcutPreference | undefined) => void;
}) {
  const [recording, setRecording] = useState<string>();
  const [error, setError] = useState<{ id: string; message: string }>();
  const preference = (action: ShortcutAction) => values[action.id] ?? defaultShortcuts(action);

  function update(action: ShortcutAction, value: ShortcutPreference | undefined) {
    const next = value ?? defaultShortcuts(action);
    const keys = next.bindings.filter((binding) => binding.enabled).map((binding) => binding.key);
    if (next.enabled) {
      for (const other of actions) {
        if (other.id === action.id) continue;
        const current = preference(other);
        const conflict =
          current.enabled && current.bindings.find((binding) => binding.enabled && keys.includes(binding.key));
        if (conflict) {
          setError({ id: action.id, message: `${shortcutLabel(conflict.key)} is already assigned to ${other.label}.` });
          return false;
        }
      }
    }
    setError(undefined);
    onChange(action.id, value);
    return true;
  }

  function recordKey(event: KeyboardEvent<HTMLButtonElement>, action: ShortcutAction, index: number) {
    if (recording !== `${action.id}:${index}` || event.key === 'Tab') return;
    event.preventDefault();
    event.stopPropagation();
    if (event.repeat) return;
    const key = shortcutKey(event.nativeEvent);
    if (!key) return;
    const current = preference(action);
    if (current.bindings.some((binding, position) => position !== index && binding.key === key)) {
      setError({ id: action.id, message: `${shortcutLabel(key)} is already listed for ${action.label}.` });
      return;
    }
    const bindings = [...current.bindings];
    bindings[index] = { ...bindings[index], key, enabled: bindings[index]?.enabled ?? true };
    if (update(action, { ...current, bindings })) setRecording(undefined);
  }

  const groups = [
    { name: 'Frametica', actions: actions.filter((action) => !action.native) },
    { name: 'YouTube', actions: actions.filter((action) => action.native) },
  ];

  return (
    <div className="space-y-5">
      {groups
        .filter((group) => group.actions.length)
        .map((group) => (
          <div key={group.name}>
            <h3 className="mb-2 text-sm font-semibold text-muted-foreground">{group.name}</h3>
            <div className="divide-y divide-border rounded-xl border border-border px-3 sm:px-4">
              {group.actions.map((action) => {
                const current = preference(action);
                const setBindings = (bindings: readonly ShortcutBinding[]) => update(action, { ...current, bindings });
                const addIndex = current.bindings.length;
                const addId = `${action.id}:${addIndex}`;
                return (
                  <div key={action.id} role="group" aria-label={action.label} className="space-y-2 py-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium">{action.label}</span>
                      <Switch
                        aria-label={`Enable shortcuts for ${action.label}`}
                        checked={current.enabled}
                        disabled={disabled}
                        onCheckedChange={(enabled) => update(action, { ...current, enabled })}
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {current.bindings.map((binding, index) => {
                        const id = `${action.id}:${index}`;
                        const label = shortcutLabel(binding.key);
                        return (
                          <div key={id} className="flex items-center gap-1 rounded-lg border border-border p-0.5">
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="font-mono"
                              aria-label={`Change ${label}`}
                              disabled={disabled}
                              onClick={() => setRecording(recording === id ? undefined : id)}
                              onBlur={() => setRecording((previous) => (previous === id ? undefined : previous))}
                              onKeyDown={(event) => recordKey(event, action, index)}
                            >
                              {recording === id ? 'Press a key…' : label}
                            </Button>
                            <Switch
                              aria-label={`Enable ${label}`}
                              checked={binding.enabled}
                              disabled={disabled}
                              onCheckedChange={(enabled) =>
                                setBindings(
                                  current.bindings.map((item, position) =>
                                    position === index ? { ...item, enabled } : item,
                                  ),
                                )
                              }
                            />
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="size-7"
                              aria-label={`Remove ${label}`}
                              disabled={disabled}
                              onClick={() => setBindings(current.bindings.filter((_, position) => position !== index))}
                            >
                              <Trash2 size={13} aria-hidden="true" />
                            </Button>
                          </div>
                        );
                      })}
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={disabled}
                        onClick={() => setRecording(recording === addId ? undefined : addId)}
                        onBlur={() => setRecording((previous) => (previous === addId ? undefined : previous))}
                        onKeyDown={(event) => recordKey(event, action, addIndex)}
                      >
                        <Plus size={14} aria-hidden="true" />
                        {recording === addId ? 'Press a key…' : 'Add key'}
                      </Button>
                      {values[action.id] && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={disabled}
                          onClick={() => update(action, undefined)}
                        >
                          Reset
                        </Button>
                      )}
                    </div>
                    {error?.id === action.id && (
                      <p role="alert" className="text-xs text-destructive">
                        {error.message}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ))}
    </div>
  );
}
