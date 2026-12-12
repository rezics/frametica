import { players, speedCommand, speedPresets } from '@frametica/contracts';
import { Button } from '@frametica/ui/button';
import { Gauge, Plus, X } from 'lucide-react';
import { useState, useSyncExternalStore } from 'react';
import { state, tool } from './tool';
import type { Controls } from './tool';

export const speedChooser = tool(
  {
    id: 'speed-chooser',
    icon: 'gauge',
    group: 'playback',
    label: 'Speed presets',
    description: 'Pick a saved speed, edit presets or use Alt+- and Alt+= to cycle through them.',
    zh: { label: '快捷倍速', description: '快速切换和编辑已保存的倍速，也可以使用 Alt+- 和 Alt+= 循环选择。' },
    dependencies: ['playback-speed'],
    permissions: ['player.control'],
  },
  Gauge,
  ({ ctx, show, current, video }) => {
    const presets = ctx.get(speedPresets);
    const change = ctx.get(speedCommand);
    const service = ctx.get(players);
    const subscribe = (listener: () => void) => presets.watch(listener);
    const error = state<'speed' | 'save' | undefined>(undefined);
    function choose(rate: number) {
      const player = current();
      if (!player) return false;
      try {
        change(player.id, rate);
        error.set(undefined);
        return true;
      } catch {
        error.set('speed');
        show(Chooser);
        return false;
      }
    }
    function cycle(previous: boolean) {
      const rates = presets.list();
      const selected = previous
        ? [...rates].reverse().find((rate) => rate < video.playbackRate)
        : rates.find((rate) => rate > video.playbackRate);
      const rate = selected ?? rates.at(previous ? -1 : 0);
      if (rate !== undefined) choose(rate);
      else show(Chooser);
    }
    function Chooser({ t, close }: Controls) {
      const rates = useSyncExternalStore(subscribe, () => presets.list());
      const active = useSyncExternalStore(service.watch, () => video.playbackRate);
      const failed = error.useValue();
      const [editing, setEditing] = useState(false);
      const [value, setValue] = useState('');
      const [busy, setBusy] = useState(false);
      async function save(action: Promise<void>) {
        setBusy(true);
        error.set(undefined);
        try {
          await action;
          setValue('');
        } catch {
          error.set('save');
        } finally {
          setBusy(false);
        }
      }
      return (
        <>
          <div className="flex items-center justify-between">
            <span className="text-xs text-muted-foreground">
              {t('Current speed', '当前倍速')} <strong className="text-sm text-foreground">{active}×</strong>
            </span>
            <Button type="button" size="sm" variant="ghost" onClick={() => setEditing(!editing)}>
              {editing ? t('Done', '完成') : t('Edit presets', '编辑预设')}
            </Button>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {rates.map((rate) => (
              <Button
                key={rate}
                size="sm"
                type="button"
                variant={rate === active && !editing ? 'default' : 'outline'}
                aria-label={editing ? t('Remove ', '删除 ') + rate + '×' : rate + '×'}
                aria-pressed={editing ? undefined : rate === active}
                disabled={busy}
                onClick={() => {
                  if (editing) void save(presets.remove(rate));
                  else if (choose(rate)) close();
                }}
              >
                <span className="truncate tabular-nums">{rate}×</span>
                {editing && <X size={12} aria-hidden="true" />}
              </Button>
            ))}
          </div>
          {(editing || !rates.length) && (
            <form
              className="flex gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                void save(presets.add(Number(value)));
              }}
            >
              <input
                className="fm-input h-9 min-w-0 flex-1 rounded-lg border border-input bg-background px-3"
                aria-label={t('Custom speed', '自定义倍速')}
                type="number"
                min="0.01"
                step="any"
                placeholder="1.25"
                required
                value={value}
                onChange={(event) => setValue(event.currentTarget.value)}
              />
              <Button type="submit" disabled={busy || !value || rates.includes(Number(value))}>
                <Plus size={15} aria-hidden="true" />
                {t('Add', '添加')}
              </Button>
            </form>
          )}
          {failed && (
            <p className="text-xs text-destructive" role="alert">
              {failed === 'speed'
                ? t('Unsupported playback speed.', '播放器不支持此倍速。')
                : t('Could not save your presets.', '无法保存倍速预设。')}
            </p>
          )}
        </>
      );
    }
    return { open: () => show(Chooser), cycle };
  },
  [
    { id: 'previous', label: 'Previous speed preset', zh: '上一个倍速预设', key: 'Alt+-', run: (c) => c.cycle(true) },
    { id: 'next', label: 'Next speed preset', zh: '下一个倍速预设', key: 'Alt+=', run: (c) => c.cycle(false) },
  ],
  [speedCommand, speedPresets],
);
