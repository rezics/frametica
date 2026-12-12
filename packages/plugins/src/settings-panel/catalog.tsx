import type { FeatureOption, OptionValue, PluginListing, SettingField } from '@frametica/contracts';
import { Button } from '@frametica/ui/button';
import { Select } from '@frametica/ui/select';
import { Switch } from '@frametica/ui/switch';
import {
  ArrowLeft,
  ArrowUpCircle,
  Bookmark,
  Camera,
  Captions,
  Check,
  CheckCircle2,
  ChevronDown,
  CirclePause,
  CircleUserRound,
  Clock3,
  Columns2,
  Download,
  Eraser,
  ExternalLink,
  EyeOff,
  FileDown,
  FileText,
  Film,
  Gauge,
  Hand,
  History,
  House,
  Image,
  Images,
  Info,
  Keyboard,
  Lightbulb,
  Link,
  ListFilter,
  ListVideo,
  Maximize,
  MessageCircle,
  MessageSquareText,
  Monitor,
  MonitorCog,
  MonitorPlay,
  Moon,
  Mouse,
  Newspaper,
  Package,
  Palette,
  PanelBottom,
  PanelRight,
  PanelTop,
  PanelsTopLeft,
  PictureInPicture2,
  Puzzle,
  Radio,
  Repeat,
  Search,
  Share2,
  SkipForward,
  SlidersHorizontal,
  SquarePlay,
  Volume2,
  VolumeX,
  Wrench,
} from 'lucide-react';
import { useId, useLayoutEffect, useRef, useState } from 'react';
import { useManager } from './session';
import type { Translate } from './session';
import { ThemeDetails, ThemeSwatch } from './themes';

type Group = FeatureOption['group'];
export const groupNames: Record<Group, [string, string]> = {
  playback: ['Playback', '播放'],
  display: ['Display', '显示'],
  tools: ['Tools', '工具'],
  danmaku: ['Danmaku', '弹幕'],
  feeds: ['Feeds', '动态'],
  comments: ['Comments', '评论'],
  live: ['Live', '直播'],
  themes: ['Themes', '主题'],
};

const groupIcons = {
  playback: SquarePlay,
  display: Monitor,
  tools: Wrench,
  danmaku: MessageSquareText,
  feeds: Newspaper,
  comments: MessageCircle,
  live: Radio,
  themes: Palette,
};
const icons: Record<NonNullable<FeatureOption['icon']>, typeof Gauge> = {
  gauge: Gauge,
  camera: Camera,
  image: Image,
  captions: Captions,
  share: Share2,
  maximize: Maximize,
  history: History,
  hd: MonitorCog,
  sliders: SlidersHorizontal,
  next: SkipForward,
  screen: MonitorPlay,
  mouse: Mouse,
  touch: Hand,
  pause: CirclePause,
  clock: Clock3,
  controls: PanelBottom,
  list: ListVideo,
  light: Lightbulb,
  top: PanelTop,
  home: House,
  side: PanelRight,
  article: FileText,
  hide: EyeOff,
  moon: Moon,
  user: CircleUserRound,
  search: Search,
  navigation: PanelsTopLeft,
  messages: MessageSquareText,
  message: MessageCircle,
  filter: ListFilter,
  archive: FileDown,
  download: Download,
  panels: Columns2,
  link: Link,
  clean: Eraser,
  volume: Volume2,
  mute: VolumeX,
  bookmark: Bookmark,
  images: Images,
  external: ExternalLink,
  mini: PictureInPicture2,
  keys: Keyboard,
  repeat: Repeat,
  film: Film,
  info: Info,
  puzzle: Puzzle,
};
const accessLabels = new Map<string, [string, string]>([
  ['player.read', ['Read video information', '读取视频信息']],
  ['player.control', ['Control playback', '控制播放']],
  ['player.capture', ['Capture video frames', '截取视频画面']],
  ['downloads', ['Save files', '保存文件']],
  ['clipboard.write', ['Write to clipboard', '写入剪贴板']],
  ['page.style', ['Change page styles', '修改页面样式']],
  ['page.modify', ['Modify page content', '修改页面内容']],
  ['page.read', ['Read page content', '读取页面内容']],
  ['network.bilibili', ['Request Bilibili data', '请求哔哩哔哩数据']],
]);
function describeAccess(permissions: readonly string[] | undefined, t: Translate) {
  return (
    permissions
      ?.map((key) => {
        const pair = accessLabels.get(key);
        return pair ? t(...pair) : key;
      })
      .join(t(', ', '、')) || t('None', '无')
  );
}

function sourceLabel(plugin: PluginListing, t: Translate) {
  if (plugin.sourceId === 'personal') return t('My themes · Local', '我的主题 · 本地');
  if (plugin.sourceId === 'official')
    return plugin.builtin
      ? t('Frametica · Built in', 'Frametica · 内置')
      : t('Frametica · Official', 'Frametica · 官方');
  return t('Custom', '自定义') + ' · ' + plugin.source + ' (' + plugin.sourceId + ')';
}
const statuses: Record<PluginListing['status'], [string, string]> = {
  active: ['Active', '运行中'],
  available: ['Available', '可安装'],
  disabled: ['Disabled', '已停用'],
  blocked: ['Inactive here', '当前不可用'],
  failed: ['Failed', '运行失败'],
  unsupported: ['Unsupported', '暂不支持'],
};

function label(plugin: PluginListing, t: Translate) {
  return t(plugin.label, plugin.zh?.label);
}

function Status({ plugin }: { plugin: PluginListing }) {
  const { t, draft, snapshot } = useManager();
  if (plugin.theme && plugin.installed) {
    const chosen = draft.appearance?.skin;
    const active = chosen === 'auto' ? snapshot.defaultTheme : (chosen ?? snapshot.activeTheme);
    return active === plugin.id ? (
      <span className="fm-status" data-state="active">
        {t('Selected', '已选用')}
      </span>
    ) : (
      <span className="fm-status">{t('Installed', '已安装')}</span>
    );
  }
  const change = draft.enabled?.[plugin.id];
  if (change !== undefined)
    return <span className="fm-status">{change ? t('Will enable', '待启用') : t('Will disable', '待停用')}</span>;
  return (
    <span className="fm-status" data-state={plugin.status}>
      {t(...statuses[plugin.status])}
    </span>
  );
}

function Field({
  field,
  value,
  disabled,
  change,
}: {
  field: SettingField;
  value: OptionValue;
  disabled: boolean;
  change: (value: OptionValue) => void;
}) {
  const { t, portal } = useManager();
  const id = useId();
  const text = t(field.label, field.zh);
  return (
    <div className="fm-row">
      <label id={id + '-label'} htmlFor={id}>
        {text}
      </label>
      {field.type === 'boolean' && (
        <Switch id={id} aria-label={text} disabled={disabled} checked={value === true} onCheckedChange={change} />
      )}
      {field.type === 'number' && (
        <input
          id={id}
          type="number"
          value={String(value)}
          className="fm-input w-24"
          disabled={disabled}
          required
          min={field.min}
          max={field.max}
          step={field.step}
          onChange={(event) => change(event.target.value)}
        />
      )}
      {field.type === 'select' && (
        <Select
          id={id}
          labelId={id + '-label'}
          portal={portal}
          value={String(value)}
          disabled={disabled}
          items={field.options.map((option) => ({ value: option.value, label: t(option.label, option.zh) }))}
          onChange={change}
          chevron={<ChevronDown size={14} aria-hidden="true" />}
          check={<Check size={14} aria-hidden="true" />}
        />
      )}
      {field.type === 'text' &&
        (field.multiline ? (
          <textarea
            id={id}
            className="fm-input w-full"
            rows={4}
            value={String(value)}
            disabled={disabled}
            placeholder={field.placeholder}
            onChange={(event) => change(event.target.value)}
          />
        ) : (
          <input
            id={id}
            type="text"
            className="fm-input min-w-0"
            value={String(value)}
            disabled={disabled}
            placeholder={field.placeholder}
            onChange={(event) => change(event.target.value)}
          />
        ))}
    </div>
  );
}

function PackageActions({ plugin, installedNow }: { plugin: PluginListing; installedNow: () => void }) {
  const { manager, busy, t, confirm, draft } = useManager();
  const { id, version, updateVersion, installed, builtin, canRollback } = plugin;
  if (builtin || (!installed && plugin.status === 'unsupported')) return null;
  const changed =
    draft.options?.[id] !== undefined ||
    draft.enabled?.[id] !== undefined ||
    draft.appearance?.skin === id ||
    Object.keys(draft.shortcuts ?? {}).some((key) => key.startsWith(id + '/'));
  const review = (update: boolean) => {
    const action = update ? t('Update', '更新') : t('Install', '安装');
    const permissions = (update ? plugin.updatePermissions : undefined) ?? plugin.permissions;
    confirm({
      title: action + ' · ' + label(plugin, t),
      description: [
        sourceLabel(plugin, t) + ' · ' + (update ? version + ' → ' + updateVersion : version),
        t('Access', '权限') + ' · ' + describeAccess(permissions, t),
        ...(permissions?.length ? [permissions.join(', ')] : []),
        ...(plugin.hosts?.length ? [plugin.hosts.join(', ')] : []),
      ].join('\n'),
      action,
      run: async () => {
        if (update) return manager.update(plugin);
        await manager.install(plugin);
        installedNow();
      },
    });
  };
  return (
    <div className="my-4 flex flex-wrap items-center gap-2">
      {!installed && (
        <Button type="button" disabled={busy} onClick={() => review(false)}>
          {t('Install', '安装')}
        </Button>
      )}
      {updateVersion && (
        <Button type="button" disabled={busy || changed} onClick={() => review(true)}>
          <ArrowUpCircle size={15} aria-hidden="true" />
          {t('Update to ', '更新至 ')}
          {updateVersion}
        </Button>
      )}
      {canRollback && (
        <Button
          type="button"
          variant="outline"
          disabled={busy || changed}
          onClick={() =>
            confirm({
              title: label(plugin, t),
              description: t(
                'Restore the previous version, command settings and shortcuts?',
                '恢复上一版本及当时的指令设置与快捷键？',
              ),
              action: t('Roll back', '回退'),
              run: () => manager.rollback(plugin),
            })
          }
        >
          {t('Roll back', '回退')}
        </Button>
      )}
      {installed && (
        <Button
          type="button"
          variant="outline"
          disabled={busy || changed}
          onClick={() =>
            confirm({
              title: label(plugin, t),
              description: t('Remove this plugin from the current script?', '从当前脚本卸载此插件？'),
              action: t('Uninstall', '卸载'),
              run: () => manager.uninstall(plugin),
            })
          }
        >
          {t('Uninstall', '卸载')}
        </Button>
      )}
      {changed && (
        <p className="w-full text-xs text-muted-foreground">{t('Save your changes first.', '请先保存更改。')}</p>
      )}
    </div>
  );
}

function Detail({ plugin, back, installedNow }: { plugin: PluginListing; back: () => void; installedNow: () => void }) {
  const { snapshot, saved, settings, draft, edit, busy, t } = useManager();
  const { id, installed, author, permissions, hosts, sites, dependencies, reason } = plugin;
  const enabled = draft.enabled?.[id] ?? saved.enabled[id] ?? plugin.defaultEnabled;
  const options = settings.options(id);
  const fields = Object.entries(plugin.settings ?? {});
  const name = label(plugin, t);
  const Icon = plugin.icon ? icons[plugin.icon] : groupIcons[plugin.group];
  const siteLabels = { default: 'HTML5', youtube: 'YouTube', bilibili: t('Bilibili', '哔哩哔哩') };
  const none = t('None', '无');
  return (
    <article className="fm-detail" aria-label={name}>
      <button type="button" className="fm-back" onClick={back}>
        <ArrowLeft size={15} aria-hidden="true" />
        {t('Back to list', '返回列表')}
      </button>
      <div className="flex items-center gap-3">
        <div className="fm-plugin-mark">
          {plugin.theme ? <ThemeSwatch theme={plugin.theme} /> : <Icon size={22} aria-hidden="true" />}
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="text-lg leading-tight font-semibold tracking-tight">{name}</h3>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 text-xs text-muted-foreground">
            <Status plugin={plugin} />
            <span>v{plugin.version}</span>
          </div>
        </div>
        {installed && !plugin.theme && (
          <Switch
            disabled={busy || plugin.status === 'unsupported'}
            checked={enabled}
            aria-label={name}
            onCheckedChange={(checked) => edit({ enabled: { ...draft.enabled, [id]: checked } })}
          />
        )}
      </div>
      <p className="mt-4 text-sm text-muted-foreground">{t(plugin.description, plugin.zh?.description)}</p>
      {reason && <p className="mt-2 text-sm text-destructive">{reason}</p>}
      <PackageActions plugin={plugin} installedNow={installedNow} />
      <ThemeDetails plugin={plugin} />
      {fields.length > 0 && (
        <div className="fm-block">
          <h4>{installed ? t('Settings', '设置') : t('Default settings', '默认设置')}</h4>
          {fields.map(([key, field]) => (
            <Field
              key={key}
              field={field}
              value={draft.options?.[id]?.[key] ?? options[key] ?? field.default}
              disabled={busy || !enabled || !installed}
              change={(value) =>
                edit({ options: { ...draft.options, [id]: { ...draft.options?.[id], [key]: value } } })
              }
            />
          ))}
        </div>
      )}
      <div className="fm-block">
        <h4>{t('Details', '详细信息')}</h4>
        <dl className="fm-facts">
          <dt>{t('Source', '来源')}</dt>
          <dd>{sourceLabel(plugin, t)}</dd>
          <dt>{t('Author', '作者')}</dt>
          <dd>{author}</dd>
          <dt>{t('Sites', '适用站点')}</dt>
          <dd>{sites.map((site) => siteLabels[site]).join(' · ')}</dd>
          {hosts?.length ? (
            <>
              <dt>{t('Domains', '域名')}</dt>
              <dd>{hosts.join(', ')}</dd>
            </>
          ) : null}
          <dt>{t('Access', '权限')}</dt>
          <dd>{describeAccess(permissions, t)}</dd>
          <dt>{t('Dependencies', '依赖')}</dt>
          <dd>
            {dependencies
              ?.map((dep) => {
                const item = snapshot.plugins.find((other) => other.id === dep);
                return item ? label(item, t) : dep;
              })
              .join(', ') || none}
          </dd>
          <dt>{t('Plugin ID', '插件 ID')}</dt>
          <dd className="font-mono">{id}</dd>
        </dl>
      </div>
    </article>
  );
}

function Filter({
  name,
  value,
  items,
  onChange,
}: {
  name: string;
  value: string;
  items: { value: string; label: string }[];
  onChange: (value: string) => void;
}) {
  const { portal } = useManager();
  const id = useId();
  return (
    <div className="fm-filter">
      <span className="sr-only" id={id + '-label'}>
        {name}
      </span>
      <Select
        compact
        id={id}
        labelId={id + '-label'}
        value={value}
        items={items}
        onChange={onChange}
        portal={portal}
        chevron={<ChevronDown size={14} aria-hidden="true" />}
        check={<Check size={14} aria-hidden="true" />}
      />
    </div>
  );
}

export function Catalog({
  section,
  group,
  source,
}: {
  section: 'installed' | 'library' | 'updates';
  group?: Group;
  source?: string;
}) {
  const { snapshot, t } = useManager();
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<string>();
  const catalog = useRef<HTMLDivElement>(null);
  const returnTo = useRef<HTMLButtonElement | null>(null);
  const [category, setCategory] = useState<string>(group ?? '');
  const [origin, setOrigin] = useState(source ?? '');
  const [onlyNew, setOnlyNew] = useState(section === 'library' && !group && !source);
  const { plugins } = snapshot;
  const origins = new Map(plugins.map((plugin) => [plugin.sourceId, plugin.source]));
  const groups = (Object.keys(groupNames) as Group[]).filter((key) => plugins.some((item) => item.group === key));
  const scoped = plugins.filter(
    (plugin) => (!category || plugin.group === category) && (!origin || plugin.sourceId === origin),
  );
  const hasNew = scoped.some((plugin) => plugin.status === 'available');
  const search = query.trim().toLocaleLowerCase();
  const filtered = scoped.filter((plugin) => {
    if (section === 'installed' && !plugin.installed) return false;
    if (section === 'updates' && !plugin.updateVersion) return false;
    if (section === 'library' && onlyNew && hasNew && plugin.installed) return false;
    return (
      !search ||
      [
        plugin.id,
        plugin.label,
        plugin.zh?.label,
        plugin.description,
        plugin.zh?.description,
        plugin.author,
        plugin.source,
        plugin.sourceId,
        ...Object.values(plugin.settings ?? {}).flatMap((field) => [field.label, field.zh]),
        ...groupNames[plugin.group],
      ]
        .join(' ')
        .toLocaleLowerCase()
        .includes(search)
    );
  });
  const active = filtered.find((plugin) => plugin.id === selected) ?? filtered[0];
  const opened = selected && active?.id === selected ? 'open' : undefined;
  useLayoutEffect(() => {
    // On narrow screens the list and detail replace each other.
    const back = catalog.current?.querySelector<HTMLButtonElement>('.fm-back');
    if (opened && back?.offsetWidth) back.focus({ preventScroll: true });
    else {
      if (!opened) returnTo.current?.focus({ preventScroll: true });
      returnTo.current = null;
    }
  }, [opened, selected]);
  if (section === 'updates' && !snapshot.plugins.some((plugin) => plugin.updateVersion)) {
    return (
      <div className="fm-empty">
        <CheckCircle2 size={28} aria-hidden="true" />
        <h3>{t('No available updates', '暂无可用更新')}</h3>
        <p>{t('Refresh online sources to check for new releases.', '刷新在线订阅源以检查新版本。')}</p>
      </div>
    );
  }
  return (
    <div className="fm-catalog" ref={catalog} data-detail={opened}>
      <div className="fm-catalog-list">
        <label className="fm-search">
          <Search size={15} aria-hidden="true" />
          <input
            type="search"
            aria-label={t('Search plugins', '搜索插件')}
            placeholder={t('Search plugins', '搜索插件')}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setSelected(undefined);
            }}
          />
        </label>
        {section === 'library' && (
          <div className="mx-3.5 mb-3 flex flex-wrap items-center gap-2 text-xs">
            <Filter
              name={t('Category', '分类')}
              value={category}
              items={[
                { value: '', label: t('All categories', '全部分类') },
                ...groups.map((key) => ({ value: key, label: t(...groupNames[key]) })),
              ]}
              onChange={(value) => {
                setCategory(value);
                setSelected(undefined);
              }}
            />
            {origins.size > 1 && (
              <Filter
                name={t('Source', '订阅源')}
                value={origin}
                items={[
                  { value: '', label: t('All sources', '全部订阅源') },
                  ...[...origins].map(([value, label]) => ({
                    value,
                    label: value === 'official' ? 'Frametica' : label + ' · ' + value,
                  })),
                ]}
                onChange={(value) => {
                  setOrigin(value);
                  setSelected(undefined);
                }}
              />
            )}
            <label className="flex items-center gap-2 text-xs text-muted-foreground">
              <input
                type="checkbox"
                disabled={!hasNew}
                checked={onlyNew && hasNew}
                onChange={(event) => {
                  setOnlyNew(event.target.checked);
                  setSelected(undefined);
                }}
              />
              {t('Not installed', '仅未安装')}
            </label>
          </div>
        )}
        <div className="fm-results">
          {filtered.map((plugin) => {
            const Icon = plugin.icon ? icons[plugin.icon] : groupIcons[plugin.group];
            const name = label(plugin, t);
            return (
              <button
                key={plugin.id}
                type="button"
                className="fm-result"
                data-plugin={plugin.id}
                aria-label={name}
                aria-pressed={active === plugin}
                onClick={(event) => {
                  returnTo.current = event.currentTarget;
                  setSelected(plugin.id);
                }}
              >
                {plugin.theme ? <ThemeSwatch theme={plugin.theme} /> : <Icon size={17} aria-hidden="true" />}
                <span className="grid min-w-0 gap-0.5">
                  <span className="font-medium">{name}</span>
                  {plugin.status === 'available' ? (
                    <span className="text-xs text-muted-foreground">{t(...groupNames[plugin.group])}</span>
                  ) : (
                    <Status plugin={plugin} />
                  )}
                </span>
                {plugin.updateVersion && <ArrowUpCircle size={15} aria-label={t('Update available', '有可用更新')} />}
              </button>
            );
          })}
          {!active && (
            <p className="mx-2 mt-3 text-sm text-muted-foreground" role="status">
              {t('No matching plugins.', '没有匹配的插件。')}
            </p>
          )}
        </div>
      </div>
      {active ? (
        <Detail
          key={active.id}
          plugin={active}
          back={() => setSelected(undefined)}
          installedNow={() => {
            setOnlyNew(false);
            setSelected(active.id);
          }}
        />
      ) : (
        <div className="fm-empty" aria-hidden="true">
          <Package size={28} />
        </div>
      )}
    </div>
  );
}
