import type { ShortcutAction, ShortcutBinding, ShortcutPreference, ShortcutPreferences } from '@frametica/contracts';
import { Button } from '@frametica/ui/button';
import { Switch } from '@frametica/ui/switch';
import { Plus, Search, Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { KeyboardEvent } from 'react';
import { defaultShortcuts, shortcutKey, shortcutLabel } from '../shortcuts/keys';
import { useManager } from './session';

export function ShortcutSettings({
  actions: registry,
  values,
  disabled,
  onChange,
}: {
  actions: readonly ShortcutAction[];
  values: ShortcutPreferences;
  disabled: boolean;
  onChange: (id: string, value: ShortcutPreference | undefined) => void;
}) {
  const { t, snapshot } = useManager();
  const actions = registry.map((action) => ({ ...action, label: t(action.label, action.zh) }));
  const [query, setQuery] = useState('');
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
          const key = shortcutLabel(conflict.key);
          setError({
            id: action.id,
            message: t(`${key} is already assigned to ${other.label}.`, `${key} 已分配给「${other.label}」。`),
          });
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
      const label = shortcutLabel(key);
      setError({
        id: action.id,
        message: t(`${label} is already listed for ${action.label}.`, `「${action.label}」已使用 ${label}。`),
      });
      return;
    }
    const bindings = [...current.bindings];
    bindings[index] = { ...bindings[index], key, enabled: bindings[index]?.enabled ?? true };
    if (update(action, { ...current, bindings })) setRecording(undefined);
  }

  const needle = query.trim().toLocaleLowerCase();
  const visible = actions.filter(
    (action) =>
      !needle ||
      [action.label, ...preference(action).bindings.map((binding) => shortcutLabel(binding.key))]
        .join(' ')
        .toLocaleLowerCase()
        .includes(needle),
  );
  const groups = [
    { name: 'Frametica', actions: visible.filter((action) => !action.native) },
    {
      name: { youtube: 'YouTube', default: 'HTML5', bilibili: t('Bilibili', '哔哩哔哩') }[snapshot.site],
      actions: visible.filter((action) => action.native),
    },
  ];

  return (
    <div className="space-y-5">
      {actions.length > 0 && (
        <label className="fm-search mx-0">
          <Search size={15} aria-hidden="true" />
          <input
            type="search"
            aria-label={t('Search shortcuts', '搜索快捷键')}
            placeholder={t('Search shortcuts', '搜索快捷键')}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
      )}
      {!visible.length && (
        <p className="text-sm text-muted-foreground">
          {actions.length
            ? t('No matching shortcuts.', '没有匹配的快捷键。')
            : t('No active plugins provide shortcuts.', '已启用的插件没有提供快捷键。')}
        </p>
      )}
      {groups
        .filter((group) => group.actions.length)
        .map((group) => (
          <div key={group.name}>
            <h3 className="mb-2 text-sm font-semibold text-muted-foreground">{group.name}</h3>
            <div className="divide-y divide-border">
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
                        aria-label={t(`Enable shortcuts for ${action.label}`, `启用「${action.label}」快捷键`)}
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
                              aria-label={t('Change ', '修改 ') + label}
                              disabled={disabled}
                              onClick={() => setRecording(recording === id ? undefined : id)}
                              onBlur={() => setRecording((previous) => (previous === id ? undefined : previous))}
                              onKeyDown={(event) => recordKey(event, action, index)}
                            >
                              {recording === id ? t('Press a key…', '请按键…') : label}
                            </Button>
                            <Switch
                              aria-label={t('Enable ', '启用 ') + label}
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
                              aria-label={t('Remove ', '删除 ') + label}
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
                        {recording === addId ? t('Press a key…', '请按键…') : t('Add key', '添加按键')}
                      </Button>
                      {values[action.id] && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={disabled}
                          onClick={() => update(action, undefined)}
                        >
                          {t('Reset', '重置')}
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
