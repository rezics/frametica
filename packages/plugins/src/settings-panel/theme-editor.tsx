import type { PluginListing, Theme } from '@frametica/contracts';
import { Button } from '@frametica/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@frametica/ui/dialog';
import { previewAppearance } from '@frametica/ui/surface';
import { Check, Moon, Pencil, Plus, RotateCcw, Sun } from 'lucide-react';
import { useId, useLayoutEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';
import { errorText, LocalizedError } from '../shared/errors';
import { useManager } from './session';

interface Props {
  base: Theme;
  plugin?: PluginListing;
}

type Accent = 'accent' | 'darkAccent';
type Mode = 'light' | 'dark';

function hex(raw: string) {
  const digits = raw.trim().replace(/^#/, '');
  return /^[0-9a-f]{6}$/i.test(digits) ? '#' + digits.toLowerCase() : undefined;
}

export function ThemeEditor({ base, plugin }: Props) {
  const { t, busy } = useManager();
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const Icon = plugin ? Pencil : Plus;
  return (
    <>
      <Button
        type="button"
        ref={trigger}
        variant={plugin ? 'outline' : 'ghost'}
        size="sm"
        disabled={busy}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        <Icon size={14} aria-hidden="true" />
        {plugin ? t('Edit theme', '编辑主题') : t('New theme', '新建主题')}
      </Button>
      {open && (
        <Dialog
          open
          onOpenChange={(next) => {
            if (!busy) setOpen(next);
          }}
        >
          <ThemeForm base={base} plugin={plugin} trigger={trigger} close={() => setOpen(false)} />
        </Dialog>
      )}
    </>
  );
}

function ThemeForm({
  base,
  plugin,
  trigger,
  close,
}: Props & { trigger: RefObject<HTMLButtonElement | null>; close: () => void }) {
  const { portal, t, manager, draft, saved, edit, perform, busy } = useManager();
  const original = useRef(plugin).current;
  const appearance = draft.appearance ?? saved.appearance;
  const [name, setName] = useState(plugin?.label ?? '');
  const [theme, setTheme] = useState(base);
  // Partial HEX input never reaches the shared preview or the native color picker.
  const [typing, setTyping] = useState<Partial<Record<Accent, string>>>({});
  const [mode, setMode] = useState<Mode>(() => (getComputedStyle(portal).colorScheme === 'dark' ? 'dark' : 'light'));
  const [error, setError] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const id = useId();
  const label = name.trim();
  const invalidName = /[\u202a-\u202e\u2066-\u2069]/u.test(name);
  const invalidColor = Object.values(typing).some((raw) => raw !== undefined && !hex(raw));
  const changed =
    !plugin ||
    label !== plugin.label ||
    theme.style !== base.style ||
    theme.accent !== base.accent ||
    theme.darkAccent !== base.darkAccent;
  const canSave = changed && !!label && !invalidName && !invalidColor && !busy;
  const styles = [
    ['neutral', t('Neutral', '中性')],
    ['youtube', 'YouTube'],
    ['bilibili', t('Bilibili', '哔哩哔哩')],
  ] as const;
  const colors = [
    ['accent', 'light', t('Light accent', '浅色强调色'), t('Pick light accent', '选取浅色强调色')],
    ['darkAccent', 'dark', t('Dark accent', '深色强调色'), t('Pick dark accent', '选取深色强调色')],
  ] as const;

  useLayoutEffect(() => previewAppearance(theme, { ...appearance, theme: mode }), [theme, mode, appearance]);

  function change(key: Accent, value: string) {
    setError('');
    setTyping((current) => ({ ...current, [key]: value }));
    const color = hex(value);
    if (color) setTheme((current) => ({ ...current, [key]: color }));
  }

  function submit() {
    if (!canSave) return;
    perform(
      async () => {
        try {
          const skin = await manager.saveTheme(label, theme, original);
          if (!plugin) edit({ appearance: { ...appearance, skin } });
          close();
        } catch (failure) {
          setError(
            failure instanceof LocalizedError
              ? errorText(failure, appearance.language === 'zh')
              : t('Could not save this theme. Try again.', '主题保存失败，请重试。'),
          );
          throw failure;
        }
      },
      plugin
        ? t('Theme updated locally.', '已更新本地主题。')
        : t('Theme saved locally. Save settings to apply it.', '主题已保存到本地。保存设置后应用。'),
    );
  }

  return (
    <DialogContent
      portal={portal}
      initialFocus={input}
      finalFocus={trigger}
      lang={appearance.language}
      data-theme-editor=""
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <DialogTitle className="text-lg font-semibold tracking-tight">
            {plugin ? t('Edit theme', '编辑主题') : t('New theme', '新建主题')}
          </DialogTitle>
          <div className="fm-choice" role="group" aria-label={t('Preview mode', '预览模式')}>
            {(
              [
                ['light', Sun, t('Light', '浅色')],
                ['dark', Moon, t('Dark', '深色')],
              ] as const
            ).map(([value, Icon, text]) => (
              <button
                key={value}
                type="button"
                aria-pressed={value === mode}
                disabled={busy}
                onClick={() => setMode(value)}
              >
                <Icon size={14} aria-hidden="true" />
                {text}
              </button>
            ))}
          </div>
        </div>
        <DialogDescription className="mt-2 text-xs text-muted-foreground">
          {plugin
            ? t('Saving updates this theme on this device.', '保存后将直接更新本机的此主题。')
            : t('Preview changes here. New themes are saved on this device.', '调整时实时预览，新建主题保存在本机。')}
        </DialogDescription>
        <label className="fm-editor-field">
          <span>{t('Theme name', '主题名称')}</span>
          <input
            ref={input}
            type="text"
            className="fm-input"
            required
            maxLength={80}
            autoComplete="off"
            placeholder={t('My theme', '我的主题')}
            disabled={busy}
            value={name}
            aria-invalid={invalidName}
            aria-describedby={invalidName ? id + 'error' : undefined}
            onChange={(event) => {
              setName(event.target.value);
              setError('');
            }}
          />
        </label>
        <fieldset className="fm-editor-field">
          <legend>{t('Interface style', '界面风格')}</legend>
          <div className="fm-editor-styles">
            {styles.map(([style, text]) => (
              <button
                type="button"
                key={style}
                data-style={style}
                disabled={busy}
                aria-pressed={theme.style === style}
                onClick={() => {
                  setTheme({ ...theme, style });
                  setError('');
                }}
              >
                <span className="fm-editor-sample" aria-hidden="true">
                  <span />
                  <span />
                  <span />
                </span>
                <span className="inline-flex items-center gap-1">
                  {theme.style === style && <Check size={13} aria-hidden="true" />}
                  {text}
                </span>
              </button>
            ))}
          </div>
        </fieldset>
        <div className="fm-editor-colors">
          {colors.map(([key, variant, text, pick]) => {
            const raw = typing[key] ?? theme[key];
            const invalid = !hex(raw);
            return (
              <div key={key} className="fm-editor-field">
                <label htmlFor={id + key}>{text}</label>
                <div className="fm-editor-color" data-invalid={invalid || undefined}>
                  <input
                    type="color"
                    aria-label={pick}
                    disabled={busy}
                    value={theme[key]}
                    onFocus={() => setMode(variant)}
                    onChange={(event) => change(key, event.target.value)}
                  />
                  <input
                    type="text"
                    id={id + key}
                    value={raw}
                    spellCheck={false}
                    autoComplete="off"
                    aria-invalid={invalid}
                    aria-describedby={invalid ? id + 'error' : undefined}
                    disabled={busy}
                    onFocus={() => setMode(variant)}
                    onChange={(event) => change(key, event.target.value)}
                    onBlur={() => {
                      if (!invalid) setTyping((current) => ({ ...current, [key]: undefined }));
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
        {(error || invalidName || invalidColor) && (
          <p role="alert" id={id + 'error'} className="mt-2 text-xs text-destructive">
            {invalidName
              ? t('Remove the direction control characters from the name.', '请移除名称中的文字方向控制字符。')
              : invalidColor
                ? t('Use a six-digit hex color such as #10a68c.', '请输入六位十六进制色值，如 #10a68c。')
                : error}
          </p>
        )}
        <div className="fm-editor-footer">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="mr-auto"
            disabled={busy}
            onClick={() => {
              setTheme(base);
              setTyping({});
              setName(plugin?.label ?? '');
              setError('');
            }}
          >
            <RotateCcw size={14} aria-hidden="true" />
            {t('Reset', '重置')}
          </Button>
          <Button type="button" variant="outline" disabled={busy} onClick={close}>
            {t('Cancel', '取消')}
          </Button>
          <Button type="submit" disabled={!canSave}>
            {plugin ? t('Save theme', '保存主题') : t('Create theme', '创建主题')}
          </Button>
        </div>
      </form>
    </DialogContent>
  );
}
