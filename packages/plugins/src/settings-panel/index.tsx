import { openSettings, preferences, scriptInfo, shortcuts, userMenu } from '@frametica/contracts';
import type {
  FeatureOption,
  PreferencesService,
  ScriptInfo,
  ShortcutPreferences,
  ShortcutRegistry,
} from '@frametica/contracts';
import { definePlugin } from '@frametica/core';
import { Button } from '@frametica/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@frametica/ui/dialog';
import { Select } from '@frametica/ui/select';
import { Switch } from '@frametica/ui/switch';
import { createModal } from '@frametica/ui/viewer';
import { Box, Check, ChevronDown, Info, Keyboard, Maximize, Play, Settings as SettingsIcon, X } from 'lucide-react';
import { useRef, useState, useSyncExternalStore } from 'react';
import type { FormEvent } from 'react';
import { ShortcutSettings } from './shortcuts';

type Section = FeatureOption['group'] | 'shortcuts' | 'about';
const sections = [
  { id: 'playback', label: 'Playback', Icon: Play },
  { id: 'display', label: 'Display', Icon: Maximize },
  { id: 'tools', label: 'Tools', Icon: Box },
  { id: 'shortcuts', label: 'Shortcuts', Icon: Keyboard },
] as const;

const inputStyle =
  'h-9 rounded-lg border border-input bg-background px-2.5 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50';
const speedPanels = [
  { value: 'native', label: 'YouTube native' },
  { value: 'advanced', label: 'Advanced' },
] as const;

function Settings({
  settings,
  shortcutRegistry,
  info,
  portal,
  close,
}: {
  settings: PreferencesService;
  shortcutRegistry: ShortcutRegistry;
  info: ScriptInfo;
  portal: HTMLElement;
  close: () => void;
}) {
  const saved = useSyncExternalStore(settings.watch, settings.get);
  const actions = useSyncExternalStore(shortcutRegistry.watch, shortcutRegistry.list);
  const [section, setSection] = useState<Section>('playback');
  const [enabled, setEnabled] = useState<Record<string, boolean>>({});
  const [panel, setPanel] = useState<'native' | 'advanced'>();
  const [step, setStep] = useState<string>();
  const [shortcutEdits, setShortcutEdits] = useState<ShortcutPreferences>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const initialFocus = useRef<HTMLButtonElement>(null);
  const visibleSections = sections.filter(
    ({ id }) => id === 'playback' || id === 'shortcuts' || settings.features.some((item) => item.group === id),
  );
  const featuresInSection = settings.features.filter((item) => item.group === section);
  const speedEnabled = enabled['playback-speed'] ?? saved.enabled['playback-speed'];
  const readOnly =
    section === 'about' &&
    Object.keys(enabled).length === 0 &&
    Object.keys(shortcutEdits).length === 0 &&
    panel === undefined &&
    step === undefined;

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const speedStep = step === undefined ? undefined : Number(step);
    if (speedStep !== undefined && (!Number.isFinite(speedStep) || speedStep < 0.05 || speedStep > 1)) {
      setSection('playback');
      setError('Enter a speed step from 0.05 to 1.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await settings.update((current) => ({
        ...(panel ? { speedPanel: panel } : {}),
        ...(speedStep !== undefined ? { speedStep } : {}),
        enabled: { ...current.enabled, ...enabled },
        shortcuts: { ...current.shortcuts, ...shortcutEdits },
      }));
      close();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not save settings.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !saving) close();
      }}
    >
      <DialogContent portal={portal} initialFocus={initialFocus} finalFocus={false}>
        <header className="flex shrink-0 items-center gap-3.5 border-b border-border px-5 py-4 sm:px-7 sm:py-5">
          <span className="grid size-10 place-items-center rounded-lg bg-accent text-accent-foreground">
            <SettingsIcon size={20} aria-hidden="true" />
          </span>
          <DialogTitle className="flex-1 text-xl font-semibold tracking-tight">Frametica settings</DialogTitle>
          <DialogDescription className="sr-only">
            Manage playback, display, shortcuts, and video tools.
          </DialogDescription>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Close settings"
            onClick={close}
            disabled={saving}
          >
            <X size={17} aria-hidden="true" />
          </Button>
        </header>
        <form
          className="flex min-h-0 flex-1 flex-col"
          onSubmit={(event) => {
            void save(event);
          }}
        >
          <div className="flex min-h-0 flex-1 flex-col sm:flex-row">
            <nav
              aria-label="Settings sections"
              className="flex shrink-0 gap-1 overflow-x-auto border-b border-border bg-muted/50 p-2 sm:w-[186px] sm:flex-col sm:border-r sm:border-b-0 sm:p-4"
            >
              {visibleSections.map(({ id, label, Icon }) => (
                <Button
                  key={id}
                  type="button"
                  variant="ghost"
                  ref={id === 'playback' ? initialFocus : undefined}
                  className="justify-start px-3 text-muted-foreground aria-[current=true]:bg-accent aria-[current=true]:text-accent-foreground"
                  aria-current={section === id ? 'true' : undefined}
                  onClick={() => setSection(id)}
                >
                  <Icon size={16} aria-hidden="true" />
                  {label}
                </Button>
              ))}
              <Button
                type="button"
                variant="ghost"
                className="justify-start px-3 text-muted-foreground aria-[current=true]:bg-accent aria-[current=true]:text-accent-foreground sm:mt-auto"
                aria-current={section === 'about' ? 'true' : undefined}
                onClick={() => setSection('about')}
              >
                <Info size={16} aria-hidden="true" />
                About
              </Button>
            </nav>
            <section
              className="min-h-0 min-w-0 flex-1 overflow-auto px-5 py-5 sm:min-h-[min(330px,calc(100dvh-200px))] sm:px-7 sm:py-6"
              aria-labelledby="fm-settings-section"
            >
              <h2 id="fm-settings-section" className="mb-4 text-xl font-semibold tracking-tight">
                {section === 'about' ? 'About' : sections.find(({ id }) => id === section)?.label}
              </h2>
              {section === 'about' ? (
                <dl className="divide-y divide-border rounded-xl border border-border px-4">
                  <div className="flex items-center justify-between gap-3 py-4">
                    <dt className="font-medium">Script</dt>
                    <dd>{info.name}</dd>
                  </div>
                  <div className="flex items-center justify-between gap-3 py-4">
                    <dt className="font-medium">Running version</dt>
                    <dd className="rounded-md bg-accent px-2 py-1 font-mono text-accent-foreground">{info.version}</dd>
                  </div>
                </dl>
              ) : section === 'shortcuts' ? (
                <ShortcutSettings
                  actions={actions}
                  values={{ ...saved.shortcuts, ...shortcutEdits }}
                  disabled={saving}
                  onChange={(id, value) => setShortcutEdits((previous) => ({ ...previous, [id]: value }))}
                />
              ) : (
                <div className="divide-y divide-border rounded-xl border border-border px-4">
                  {featuresInSection.map((feature) => (
                    <div key={feature.id} className="flex items-center justify-between gap-4 py-4">
                      <div>
                        <label className="font-medium" htmlFor={`fm-${feature.id}`}>
                          {feature.label}
                        </label>
                        <p className="mt-1 text-xs text-muted-foreground" id={`fm-help-${feature.id}`}>
                          {feature.description}
                        </p>
                      </div>
                      <Switch
                        id={`fm-${feature.id}`}
                        aria-label={feature.label}
                        aria-describedby={`fm-help-${feature.id}`}
                        checked={enabled[feature.id] ?? saved.enabled[feature.id] ?? feature.defaultEnabled}
                        onCheckedChange={(checked) =>
                          setEnabled((previous) => ({ ...previous, [feature.id]: checked }))
                        }
                        disabled={saving}
                      />
                    </div>
                  ))}
                  {section === 'playback' &&
                    (settings.showSpeedPanelSetting ? (
                      <div className="flex flex-wrap items-center justify-between gap-3 py-4">
                        <div>
                          <label className="font-medium" htmlFor="fm-speed-panel" id="fm-speed-panel-label">
                            Default playback speed panel
                          </label>
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            Choose what opens from YouTube’s speed menu.
                          </p>
                        </div>
                        <Select
                          id="fm-speed-panel"
                          labelId="fm-speed-panel-label"
                          items={speedPanels}
                          portal={portal}
                          disabled={saving || speedEnabled === false}
                          value={panel ?? saved.speedPanel}
                          onChange={setPanel}
                          chevron={<ChevronDown size={15} aria-hidden="true" />}
                          check={<Check size={15} aria-hidden="true" />}
                        />
                      </div>
                    ) : (
                      <div className="flex items-center justify-between gap-3 py-3">
                        <div>
                          <label className="font-medium" htmlFor="fm-speed-step">
                            Speed step
                          </label>
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            Change applied by the plus and minus buttons.
                          </p>
                        </div>
                        <input
                          id="fm-speed-step"
                          type="number"
                          min="0.05"
                          max="1"
                          step="0.01"
                          required
                          className={`${inputStyle} w-[76px]`}
                          value={step ?? saved.speedStep}
                          onChange={(event) => setStep(event.target.value)}
                          disabled={saving || speedEnabled === false}
                        />
                      </div>
                    ))}
                </div>
              )}
            </section>
          </div>
          <footer className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-border bg-background px-5 py-3.5 sm:px-7 sm:py-4">
            {error && (
              <p role="alert" className="mr-auto text-xs text-destructive">
                {error}
              </p>
            )}
            <Button type="button" variant="outline" onClick={close} disabled={saving}>
              {readOnly ? 'Close' : 'Cancel'}
            </Button>
            {!readOnly && (
              <Button type="submit" disabled={saving}>
                {saving ? 'Saving…' : 'Save'}
              </Button>
            )}
          </footer>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export const settingsPanel = definePlugin({
  id: 'settings-panel',
  requires: [preferences, userMenu, scriptInfo, shortcuts],
  provides: [openSettings],
  activate(ctx) {
    const settings = ctx.get(preferences);
    const shortcutRegistry = ctx.get(shortcuts);
    const info = ctx.get(scriptInfo);
    const view = createModal('settings');
    const open = () =>
      view.open((mount) => <Settings settings={settings} shortcutRegistry={shortcutRegistry} info={info} {...mount} />);
    ctx.onDispose(view.dispose);
    ctx.onDispose(ctx.get(userMenu).register('Frametica settings', open));
    ctx.provide(openSettings, open);
  },
});
