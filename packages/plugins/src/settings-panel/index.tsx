import { openSettings, pluginManager, preferences, scriptInfo, shortcuts, userMenu } from '@frametica/contracts';
import type {
  FeatureOption,
  OptionValue,
  PluginManager,
  PreferencesService,
  ScriptInfo,
  ShortcutRegistry,
} from '@frametica/contracts';
import { definePlugin } from '@frametica/core';
import { Button } from '@frametica/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@frametica/ui/dialog';
import { previewAppearance } from '@frametica/ui/surface';
import { toolsPanel } from '@frametica/ui/tools';
import type { ToolRegistry } from '@frametica/ui/tools';
import { createModal } from '@frametica/ui/viewer';
import type { ModalMount } from '@frametica/ui/viewer';
import {
  ArrowDownToLine,
  Boxes,
  DatabaseBackup,
  Info,
  Keyboard,
  Library,
  LoaderCircle,
  Menu,
  Palette,
  Rss,
  X,
} from 'lucide-react';
import { Fragment, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { errorText } from '../shared/errors';
import { AppearanceSettings } from './appearance';
import { Catalog, groupNames } from './catalog';
import { About, Backup, Sources } from './sources';
import { ManagerContext } from './session';
import type { Draft, Operation, Translate } from './session';
import { ShortcutSettings } from './shortcuts';

const sections = [
  { id: 'installed', en: 'Installed', zh: '已安装', Icon: Boxes },
  { id: 'library', en: 'Plugin library', zh: '插件库', Icon: Library },
  { id: 'updates', en: 'Updates', zh: '可用更新', Icon: ArrowDownToLine },
  { id: 'sources', en: 'Sources', zh: '订阅源', Icon: Rss },
  { id: 'shortcuts', en: 'Shortcuts', zh: '快捷键', Icon: Keyboard },
  { id: 'appearance', en: 'Appearance', zh: '外观与工具栏', Icon: Palette },
  { id: 'backup', en: 'Backup', zh: '导入与导出', Icon: DatabaseBackup },
  { id: 'about', en: 'About', zh: '关于', Icon: Info },
] as const;
type Section = (typeof sections)[number]['id'];
type Group = FeatureOption['group'];

interface Props extends ModalMount {
  settings: PreferencesService;
  shortcutRegistry: ShortcutRegistry;
  manager: PluginManager;
  tools: ToolRegistry;
  info: ScriptInfo;
}

function Settings({ settings, shortcutRegistry, manager, tools, info, portal, close }: Props) {
  const saved = useSyncExternalStore(settings.watch, settings.get);
  const snapshot = useSyncExternalStore(manager.watch, manager.get);
  const actions = useSyncExternalStore(shortcutRegistry.watch, shortcutRegistry.list);
  const [section, setSection] = useState<Section>('installed');
  const [group, setGroup] = useState<Group>();
  const [source, setSource] = useState<string>();
  const [navOpen, setNavOpen] = useState(false);
  const [draft, setDraft] = useState<Draft>({});
  const baseline = useRef(saved.appearance);
  // Another tab can change the saved appearance while this editor has unsaved fields.
  useLayoutEffect(() => {
    const before = baseline.current;
    baseline.current = saved.appearance;
    if (before === saved.appearance) return;
    setDraft((previous) => {
      const edited = previous.appearance;
      if (!edited) return previous;
      const changes = (Object.keys(edited) as (keyof typeof edited)[])
        .filter((key) => JSON.stringify(edited[key]) !== JSON.stringify(before[key]))
        .map((key) => [key, edited[key]] as const);
      const appearance = { ...saved.appearance, ...Object.fromEntries(changes) };
      const next = { ...previous };
      if (JSON.stringify(appearance) === JSON.stringify(saved.appearance)) delete next.appearance;
      else next.appearance = appearance;
      return next;
    });
  }, [saved.appearance]);
  const [busy, setBusy] = useState(false);
  const [confirmation, confirm] = useState<Operation>();
  const [message, setMessage] = useState<{ text: string; error?: boolean }>();
  const initialFocus = useRef<HTMLButtonElement>(null);
  const navTrigger = useRef<HTMLButtonElement>(null);
  const nav = useRef<HTMLElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const dirty = Object.keys(draft).length > 0;
  const language = (draft.appearance ?? saved.appearance).language;
  const t: Translate = (en, zh) => (language === 'zh' && zh ? zh : en);
  const current = sections.find((item) => item.id === section) ?? sections[0];
  const installed = snapshot.plugins.filter((plugin) => plugin.installed);
  const updates = installed.filter((plugin) => plugin.updateVersion).length;
  const groups = (Object.keys(groupNames) as Group[]).filter((key) => installed.some((plugin) => plugin.group === key));
  const preview = installed.find((plugin) => plugin.id === draft.appearance?.skin)?.theme;
  useLayoutEffect(() => {
    if (draft.appearance) return previewAppearance(preview, draft.appearance);
  }, [preview, draft.appearance]);

  useEffect(() => {
    if (navOpen) nav.current?.querySelector<HTMLButtonElement>('[aria-current]')?.focus();
  }, [navOpen]);

  function closeNav() {
    setNavOpen(false);
    if (navOpen) navTrigger.current?.focus();
  }

  function navigate(next: Section, category?: Group, origin?: string) {
    closeNav();
    setSection(next);
    setGroup(category);
    setSource(origin);
    setMessage(undefined);
  }

  function edit(patch: Draft) {
    setDraft((previous) => {
      const next = { ...previous, ...patch };
      if (patch.enabled) {
        const changes = Object.entries(patch.enabled).filter(([id, enabled]) => {
          const original = saved.enabled[id] ?? installed.find((plugin) => plugin.id === id)?.defaultEnabled;
          return enabled !== original;
        });
        if (changes.length) next.enabled = Object.fromEntries(changes);
        else delete next.enabled;
      }
      if (patch.appearance && JSON.stringify(patch.appearance) === JSON.stringify(saved.appearance)) {
        delete next.appearance;
      }
      if (patch.options) {
        const options: Record<string, Record<string, OptionValue>> = {};
        for (const [id, values] of Object.entries(patch.options)) {
          const edits = Object.entries(values).filter(([key, value]) => {
            const original = saved.options[id]?.[key];
            return typeof original === 'number' ? String(original) !== String(value) : original !== value;
          });
          if (edits.length) options[id] = Object.fromEntries(edits);
        }
        if (Object.keys(options).length) next.options = options;
        else delete next.options;
      }
      if (patch.shortcuts) {
        const changes = Object.entries(patch.shortcuts).filter(
          ([id, value]) => JSON.stringify(saved.shortcuts[id]) !== JSON.stringify(value),
        );
        if (changes.length) next.shortcuts = Object.fromEntries(changes);
        else delete next.shortcuts;
      }
      return next;
    });
    setMessage(undefined);
  }

  function perform(run: () => Promise<void>, success?: string) {
    if (busy) return;
    setBusy(true);
    setMessage(undefined);
    confirm(undefined);
    void Promise.resolve()
      .then(run)
      .then(() => {
        if (success) setMessage({ text: success });
      })
      .catch((error: unknown) => {
        setMessage({
          text: errorText(error, language === 'zh'),
          error: true,
        });
      })
      .finally(() => setBusy(false));
  }

  function save() {
    perform(async () => {
      const options: Record<string, Record<string, OptionValue>> = {};
      for (const [id, patch] of Object.entries(draft.options ?? {})) {
        const plugin = installed.find((item) => item.id === id);
        if (!plugin) continue;
        const valid: Record<string, OptionValue> = {};
        for (const [key, value] of Object.entries(patch)) {
          const field = plugin.settings?.[key];
          if (!field) continue;
          if (field.type === 'number') {
            const n = Number(value);
            if (value === '' || !Number.isFinite(n) || n < field.min || n > field.max) {
              throw new Error(
                t(plugin.label, plugin.zh?.label) +
                  ' · ' +
                  t(field.label, field.zh) +
                  ' (' +
                  field.min +
                  ' – ' +
                  field.max +
                  ')',
              );
            }
            valid[key] = n;
          } else valid[key] = value;
        }
        options[id] = valid;
      }
      await settings.update((current) => {
        const next = { ...current.options };
        for (const [id, patch] of Object.entries(options)) next[id] = { ...current.options[id], ...patch };
        return {
          ...(draft.appearance ? { appearance: draft.appearance } : {}),
          ...(draft.options ? { options: next } : {}),
          ...(draft.enabled ? { enabled: { ...current.enabled, ...draft.enabled } } : {}),
          ...(draft.shortcuts ? { shortcuts: { ...current.shortcuts, ...draft.shortcuts } } : {}),
        };
      });
      close();
    });
  }

  const title = t(current.en, current.zh);
  const site = { default: 'HTML5', youtube: 'YouTube', bilibili: t('Bilibili', '哔哩哔哩') }[snapshot.site];
  return (
    <ManagerContext.Provider
      value={{ manager, snapshot, settings, saved, draft, edit, busy, perform, confirm, t, portal }}
    >
      <Dialog
        open
        onOpenChange={(open) => {
          if (open || busy) return;
          if (navOpen && navTrigger.current?.offsetWidth) closeNav();
          else close();
        }}
      >
        <DialogContent
          portal={portal}
          initialFocus={() => (navTrigger.current?.offsetWidth ? navTrigger.current : initialFocus.current)}
          finalFocus={false}
          lang={language}
          data-manager=""
        >
          <div className="fm-manager">
            <nav
              ref={nav}
              id="fm-navigation"
              data-open={navOpen || undefined}
              aria-label={t('Settings sections', '设置导航')}
              className="fm-nav"
            >
              <div className="fm-brand">
                <span className="fm-mark">
                  <svg width="18" height="18" viewBox="-24 -2 104 104" fill="currentColor" aria-hidden="true">
                    <path
                      transform="skewX(-11)"
                      d="M0 100V27C0 9 10 0 28 0H83L77 20H34Q25 20 25 30V41H65L59 62H25V100Z"
                    />
                  </svg>
                </span>
                Frametica
              </div>
              {sections.map(({ id, en, zh, Icon }) => (
                <Fragment key={id}>
                  {id === 'shortcuts' && <hr />}
                  <button
                    type="button"
                    className="fm-nav-item"
                    data-section={id}
                    ref={id === 'installed' ? initialFocus : undefined}
                    aria-current={section === id && (!group || id !== 'installed') ? 'page' : undefined}
                    onClick={() => navigate(id)}
                  >
                    <Icon size={16} aria-hidden="true" />
                    {t(en, zh)}
                    {id === 'updates' && updates > 0 && (
                      <span className="fm-count" aria-hidden="true">
                        {updates}
                      </span>
                    )}
                  </button>
                  {id === 'installed' &&
                    groups.map((key) => (
                      <button
                        type="button"
                        key={key}
                        className="fm-nav-item fm-nav-group"
                        aria-current={section === 'installed' && group === key ? 'page' : undefined}
                        onClick={() => navigate(id, key)}
                      >
                        {t(...groupNames[key])}
                      </button>
                    ))}
                </Fragment>
              ))}
            </nav>
            <div className="flex min-h-0 min-w-0 flex-col">
              <header className="fm-header">
                <DialogTitle className="sr-only">{t('Frametica settings', 'Frametica 设置')}</DialogTitle>
                <DialogDescription className="sr-only">
                  {t('Manage plugins, shortcuts and preferences.', '管理插件、快捷键与界面偏好。')}
                </DialogDescription>
                <Button
                  type="button"
                  ref={navTrigger}
                  size="icon-sm"
                  variant="ghost"
                  className="fm-nav-trigger"
                  aria-label={t('Settings sections', '设置导航')}
                  aria-expanded={navOpen}
                  aria-controls="fm-navigation"
                  onClick={() => (navOpen ? closeNav() : setNavOpen(true))}
                >
                  <Menu size={17} aria-hidden="true" />
                </Button>
                <h2 className="text-lg font-semibold tracking-tight">
                  {group && section === 'installed' ? t(...groupNames[group]) : title}
                </h2>
                <span className="fm-site">{site}</span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={t('Close settings', '关闭设置')}
                  onClick={close}
                  disabled={busy}
                >
                  <X size={17} aria-hidden="true" />
                </Button>
              </header>
              {section === 'installed' || section === 'library' || section === 'updates' ? (
                <Catalog key={section + '-' + group + '-' + source} section={section} group={group} source={source} />
              ) : (
                <div className="fm-page" key={section}>
                  {section === 'sources' && <Sources browse={(id) => navigate('library', undefined, id)} />}
                  {section === 'shortcuts' && (
                    <ShortcutSettings
                      actions={actions}
                      values={{ ...saved.shortcuts, ...draft.shortcuts }}
                      disabled={busy}
                      onChange={(id, value) => edit({ shortcuts: { ...draft.shortcuts, [id]: value } })}
                    />
                  )}
                  {section === 'appearance' && (
                    <AppearanceSettings registry={tools} openLibrary={() => navigate('library', 'themes')} />
                  )}
                  {section === 'backup' && <Backup />}
                  {section === 'about' && <About info={info} />}
                </div>
              )}
              {(dirty || message || busy || section === 'about') && (
                <footer className="fm-footer">
                  {busy && (
                    <LoaderCircle
                      size={16}
                      aria-hidden="true"
                      className="shrink-0 animate-spin motion-reduce:animate-none"
                    />
                  )}
                  <p
                    role={message?.error ? 'alert' : 'status'}
                    className={message?.error ? 'text-destructive' : 'text-muted-foreground'}
                  >
                    {busy
                      ? t('Working…', '处理中…')
                      : (message?.text ?? (dirty ? t('Unsaved changes', '有尚未保存的更改') : ''))}
                  </p>
                  {dirty ? (
                    <>
                      <Button type="button" variant="outline" onClick={close} disabled={busy}>
                        {t('Cancel', '取消')}
                      </Button>
                      <Button type="button" onClick={save} disabled={busy}>
                        {t('Save', '保存')}
                      </Button>
                    </>
                  ) : (
                    section === 'about' && (
                      <Button type="button" variant="outline" onClick={close} disabled={busy}>
                        {t('Close', '关闭')}
                      </Button>
                    )
                  )}
                </footer>
              )}
            </div>
          </div>
          {confirmation && (
            <Dialog
              open
              onOpenChange={(open) => {
                if (!open) confirm(undefined);
              }}
            >
              <DialogContent portal={portal} data-confirm="" initialFocus={cancelRef}>
                <DialogTitle className="text-lg font-semibold">{confirmation.title}</DialogTitle>
                <DialogDescription className="my-3 text-sm whitespace-pre-line text-muted-foreground">
                  {confirmation.description}
                </DialogDescription>
                <div className="mt-3 flex justify-end gap-2">
                  <Button type="button" ref={cancelRef} variant="outline" onClick={() => confirm(undefined)}>
                    {t('Cancel', '取消')}
                  </Button>
                  <Button type="button" onClick={() => perform(confirmation.run, t('Done.', '操作完成。'))}>
                    {confirmation.action}
                  </Button>
                </div>
              </DialogContent>
            </Dialog>
          )}
        </DialogContent>
      </Dialog>
    </ManagerContext.Provider>
  );
}

export const settingsPanel = definePlugin({
  id: 'settings-panel',
  requires: [preferences, userMenu, scriptInfo, shortcuts, pluginManager, toolsPanel],
  provides: [openSettings],
  activate(ctx) {
    const settings = ctx.get(preferences);
    const shortcutRegistry = ctx.get(shortcuts);
    const info = ctx.get(scriptInfo);
    const manager = ctx.get(pluginManager);
    const tools = ctx.get(toolsPanel);
    const view = createModal('settings');
    const open = () =>
      view.open((mount) => (
        <Settings
          settings={settings}
          shortcutRegistry={shortcutRegistry}
          manager={manager}
          tools={tools}
          info={info}
          {...mount}
        />
      ));
    ctx.onDispose(view.dispose);
    const menu = ctx.get(userMenu);
    const menuTitle = () => (settings.get().appearance.language === 'zh' ? 'Frametica 设置' : 'Frametica settings');
    let title = menuTitle();
    let unregister = menu.register(title, open);
    ctx.onDispose(() => unregister());
    ctx.onDispose(
      settings.watch(() => {
        const next = menuTitle();
        if (title === next) return;
        unregister();
        title = next;
        unregister = menu.register(title, open);
      }),
    );
    ctx.provide(openSettings, open);
  },
});
