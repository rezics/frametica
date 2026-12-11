import type { PluginListing, Theme } from '@frametica/contracts';
import { Button } from '@frametica/ui/button';
import { Check, ChevronRight, MonitorCog } from 'lucide-react';
import { useManager } from './session';

export function ThemeSwatch({ theme }: { theme: Theme }) {
  return (
    <span aria-hidden="true" className="fm-swatch">
      <span style={{ backgroundColor: theme.accent }} />
      <span style={{ backgroundColor: theme.darkAccent }} />
    </span>
  );
}

export function ThemeSelector({ openLibrary }: { openLibrary: () => void }) {
  const { snapshot, draft, saved, edit, busy, t } = useManager();
  const appearance = draft.appearance ?? saved.appearance;
  const themes = snapshot.plugins.filter((plugin) => plugin.installed && plugin.theme);
  const site = themes.find((plugin) => plugin.id === snapshot.defaultTheme);
  const choices = [
    { id: 'auto', label: t('Match site', '跟随站点'), detail: site && t(site.label, site.zh?.label), theme: undefined },
    ...themes.map((plugin) => ({
      id: plugin.id,
      label: t(plugin.label, plugin.zh?.label),
      detail: undefined,
      theme: plugin.theme,
    })),
  ];
  return (
    <div className="fm-block">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="font-semibold">{t('Theme', '主题')}</h3>
        <Button type="button" variant="ghost" size="sm" onClick={openLibrary}>
          {t('Theme library', '主题库')}
          <ChevronRight size={14} aria-hidden="true" />
        </Button>
      </div>
      <div className="fm-themes" role="group" aria-label={t('Theme', '主题')}>
        {choices.map(({ id, label, detail, theme }) => (
          <button
            key={id}
            type="button"
            aria-pressed={appearance.skin === id}
            aria-label={label}
            disabled={busy}
            onClick={() => edit({ appearance: { ...appearance, skin: id } })}
          >
            {theme ? <ThemeSwatch theme={theme} /> : <MonitorCog size={18} aria-hidden="true" />}
            <span className="min-w-0 flex-1">
              {label}
              {detail && <span className="block text-xs text-muted-foreground">{detail}</span>}
            </span>
            {appearance.skin === id && <Check size={15} aria-hidden="true" />}
          </button>
        ))}
      </div>
    </div>
  );
}

export function ThemeDetails({ plugin }: { plugin: PluginListing }) {
  const { snapshot, draft, saved, edit, busy, t } = useManager();
  const appearance = draft.appearance ?? saved.appearance;
  const { theme, installed, id } = plugin;
  if (!theme) return null;
  const selected = appearance.skin === id;
  const matchesSite = snapshot.defaultTheme === id;
  return (
    <div className="fm-block">
      <h4>{t('Theme', '主题')}</h4>
      <div className="fm-row">
        <div className="flex flex-wrap gap-x-4 gap-y-2 text-xs">
          {[
            [t('Light', '浅色'), theme.accent],
            [t('Dark', '深色'), theme.darkAccent],
          ].map(([label, color]) => (
            <span key={label} className="flex items-center gap-2">
              <span className="fm-ink" style={{ backgroundColor: color }} aria-hidden="true" />
              {label} <span className="font-mono text-muted-foreground">{color}</span>
            </span>
          ))}
        </div>
        {installed && (
          <Button
            type="button"
            size="sm"
            disabled={busy}
            variant={selected ? 'outline' : 'default'}
            onClick={() => edit({ appearance: { ...appearance, skin: selected ? 'auto' : id } })}
          >
            {selected
              ? t('Match site', '跟随站点')
              : matchesSite && appearance.skin === 'auto'
                ? t('Always use', '固定使用')
                : t('Apply theme', '应用主题')}
          </Button>
        )}
      </div>
    </div>
  );
}
