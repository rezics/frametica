import type { Appearance } from '@frametica/contracts';
import { Button } from '@frametica/ui/button';
import { Switch } from '@frametica/ui/switch';
import { orderedTools } from '@frametica/ui/tools';
import type { ToolRegistry } from '@frametica/ui/tools';
import { ChevronDown, ChevronUp, GripVertical } from 'lucide-react';
import { useRef, useSyncExternalStore } from 'react';
import { useManager } from './session';
import { ThemeSelector } from './themes';

function Choice<T extends string>({
  label,
  options,
  value,
  change,
}: {
  label: string;
  options: Record<T, string>;
  value: T;
  change: (selected: T) => void;
}) {
  const { busy } = useManager();
  return (
    <div className="fm-row">
      <span>{label}</span>
      <div className="fm-choice" role="group" aria-label={label}>
        {(Object.keys(options) as T[]).map((key) => (
          <button key={key} type="button" aria-pressed={value === key} disabled={busy} onClick={() => change(key)}>
            {options[key]}
          </button>
        ))}
      </div>
    </div>
  );
}

export function AppearanceSettings({ registry, openLibrary }: { registry: ToolRegistry; openLibrary: () => void }) {
  const { t, draft, saved, edit, busy, snapshot } = useManager();
  const appearance = draft.appearance ?? saved.appearance;
  const widgets = useSyncExternalStore(registry.watch, registry.get);
  const tools = orderedTools(widgets, appearance.toolOrder);
  const dragging = useRef<string | null>(null);

  function change(patch: Partial<Appearance>) {
    edit({ appearance: { ...appearance, ...patch } });
  }
  function move(id: string, to: number) {
    const order = tools.map((widget) => widget.id);
    const from = order.indexOf(id);
    if (busy || from === to || from < 0 || to < 0 || to >= order.length) return;
    order.splice(from, 1);
    order.splice(to, 0, id);
    change({ toolOrder: [...new Set([...order, ...appearance.toolOrder])] });
  }

  return (
    <>
      <ThemeSelector openLibrary={openLibrary} />
      <div className="fm-block">
        <h3>{t('Interface', '界面')}</h3>
        <Choice
          label={t('Language', '语言')}
          value={appearance.language}
          options={{ en: 'English', zh: '简体中文' }}
          change={(language) => change({ language })}
        />
        <Choice
          label={t('Color mode', '明暗模式')}
          value={appearance.theme}
          options={{ system: t('Automatic', '自动'), light: t('Light', '浅色'), dark: t('Dark', '深色') }}
          change={(theme) => change({ theme })}
        />
        <Choice
          label={t('Density', '密度')}
          value={appearance.density}
          options={{ comfortable: t('Comfortable', '舒适'), compact: t('Compact', '紧凑') }}
          change={(density) => change({ density })}
        />
      </div>
      {(tools.length > 0 || snapshot.site !== 'default' || appearance.dockSide === 'hidden') && (
        <div className="fm-block">
          <h3>{t('Quick tools', '快捷工具栏')}</h3>
          <Choice
            label={t('Position', '位置')}
            value={appearance.dockSide}
            options={{ left: t('Left', '左侧'), right: t('Right', '右侧'), hidden: t('Hidden', '隐藏') }}
            change={(dockSide) => change({ dockSide })}
          />
          {tools.map(({ id, label, zh, icon }, index) => {
            const name = t(label, zh);
            return (
              <div
                key={id}
                className="fm-row"
                role="group"
                aria-label={name}
                onDragOver={(event) => {
                  if (dragging.current) event.preventDefault();
                }}
                onDrop={(event) => {
                  event.preventDefault();
                  if (dragging.current) move(dragging.current, index);
                }}
              >
                <span
                  draggable={!busy}
                  aria-hidden="true"
                  className="cursor-grab text-muted-foreground"
                  onDragStart={(event) => {
                    event.dataTransfer.effectAllowed = 'move';
                    event.dataTransfer.setData('text/plain', id);
                    dragging.current = id;
                  }}
                  onDragEnd={() => {
                    dragging.current = null;
                  }}
                >
                  <GripVertical size={16} />
                </span>
                {icon}
                <span className="min-w-20 flex-1">{name}</span>
                <div className="flex items-center gap-1">
                  <Button
                    type="button"
                    size="icon-sm"
                    variant="ghost"
                    disabled={busy || index === 0}
                    onClick={() => move(id, index - 1)}
                    aria-label={t('Move up ', '上移 ') + name}
                  >
                    <ChevronUp size={16} aria-hidden="true" />
                  </Button>
                  <Button
                    type="button"
                    size="icon-sm"
                    variant="ghost"
                    disabled={busy || index === tools.length - 1}
                    onClick={() => move(id, index + 1)}
                    aria-label={t('Move down ', '下移 ') + name}
                  >
                    <ChevronDown size={16} aria-hidden="true" />
                  </Button>
                  <Switch
                    disabled={busy}
                    aria-label={t('Show ', '显示 ') + name}
                    checked={!appearance.hiddenTools.includes(id)}
                    onCheckedChange={(next) =>
                      change({
                        hiddenTools: next
                          ? appearance.hiddenTools.filter((key) => key !== id)
                          : [...appearance.hiddenTools, id],
                      })
                    }
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}
