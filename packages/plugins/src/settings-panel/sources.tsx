import type { PluginSource, ScriptInfo } from '@frametica/contracts';
import { Button } from '@frametica/ui/button';
import { Switch } from '@frametica/ui/switch';
import { Download, FileJson, Globe, Package, RefreshCw, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { downloadBlob } from '../shared/download';
import { useManager } from './session';

function Source({ source, browse }: { source: PluginSource; browse: (id: string) => void }) {
  const { manager, t, confirm, perform, busy } = useManager();
  const { id, name, url, enabled, count, lastRefresh, error } = source;
  const official = id === 'official';
  const Icon = official ? Package : url ? Globe : FileJson;
  return (
    <div className="fm-row">
      <Icon size={18} aria-hidden="true" />
      <div className="min-w-24 flex-1">
        <h3 className="font-medium">{name}</h3>
        <div className="mt-1 text-xs text-muted-foreground">
          {id} · {t(count === 1 ? '1 plugin' : count + ' plugins', count + ' 个插件')} ·{' '}
          {url ?? (official ? t('Bundled', '随脚本发布') : t('Local', '本地'))}
          {lastRefresh && (
            <div>
              {t('Last refreshed', '上次刷新')} · {new Date(lastRefresh).toLocaleString()}
            </div>
          )}
        </div>
        {error && <p className="mt-1 text-xs text-destructive">{error}</p>}
      </div>
      <div className="flex items-center gap-1">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={busy || !enabled}
          aria-label={t('Browse ', '浏览 ') + name}
          onClick={() => browse(id)}
        >
          {t('Browse', '浏览')}
        </Button>
        {url && (
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            disabled={busy || !enabled}
            aria-label={t('Refresh ', '刷新 ') + name}
            onClick={() => perform(() => manager.refreshSource(id), t('Source refreshed.', '订阅源已刷新。'))}
          >
            <RefreshCw size={15} aria-hidden="true" />
          </Button>
        )}
        {!official && (
          <>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              disabled={busy}
              aria-label={t('Remove ', '移除 ') + name}
              onClick={() =>
                confirm({
                  title: t('Remove source', '移除订阅源') + ' · ' + name,
                  description: t(
                    'Installed plugins will stay available, but will no longer receive updates from this source.',
                    '已安装的插件仍然可用，但将不再从此源获取更新。',
                  ),
                  action: t('Remove', '移除'),
                  run: () => manager.removeSource(id),
                })
              }
            >
              <Trash2 size={15} aria-hidden="true" />
            </Button>
            <Switch
              aria-label={t('Enable ', '启用 ') + name}
              checked={enabled}
              disabled={busy}
              onCheckedChange={(next) => perform(() => manager.enableSource(id, next))}
            />
          </>
        )}
      </div>
    </div>
  );
}

function JsonInput({ label, read, maxBytes }: { label: string; read: (contents: string) => void; maxBytes?: number }) {
  const { t, perform, busy } = useManager();
  return (
    <label className="fm-file">
      <FileJson size={15} aria-hidden="true" />
      {label}
      <input
        type="file"
        disabled={busy}
        accept=".json,application/json"
        className="sr-only"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (!file) return;
          perform(async () => {
            if (maxBytes && file.size > maxBytes)
              throw new Error(t('Source exceeds 512 KiB.', '订阅源不能超过 512 KiB。'));
            const json = await file.text();
            if (!json.trimStart().startsWith('{')) throw new Error(t('Expected a JSON object.', '请提供 JSON 对象。'));
            read(json);
          });
        }}
      />
    </label>
  );
}

export function Sources({ browse }: { browse: (id: string) => void }) {
  const { snapshot, manager, busy, t, perform } = useManager();
  const [input, setInput] = useState('');
  return (
    <>
      <div className="fm-block">
        <h3>{t('Add source', '添加订阅源')}</h3>
        <p className="mb-3 text-sm text-muted-foreground">
          {t(
            'Use an HTTPS URL with CORS enabled or open a Frametica JSON file. Sources can list themes and player commands. Adding one only reads its catalog.',
            '粘贴允许跨域访问的 HTTPS 地址，或打开 Frametica JSON 文件。订阅源支持主题和播放器指令。添加时只读取目录。',
          )}
        </p>
        <textarea
          className="fm-input w-full font-mono"
          aria-label={t('Source URL or JSON', '订阅源地址或 JSON')}
          placeholder="https://example.org/index.json"
          rows={3}
          value={input}
          onChange={(event) => setInput(event.target.value)}
          disabled={busy}
          spellCheck={false}
        />
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
          <JsonInput label={t('Open file', '打开文件')} read={setInput} maxBytes={512 * 1024} />
          <Button
            type="button"
            size="sm"
            disabled={busy || !input.trim()}
            onClick={() =>
              perform(
                async () => {
                  await manager.addSource(input.trim());
                  setInput('');
                },
                t('Source added.', '已添加订阅源。'),
              )
            }
          >
            {t('Add source', '添加订阅源')}
          </Button>
        </div>
      </div>
      <div className="fm-block">
        <h3>{t('Subscriptions', '已订阅')}</h3>
        {snapshot.sources.map((source) => (
          <Source key={source.id} source={source} browse={browse} />
        ))}
      </div>
    </>
  );
}

export function Backup() {
  const { t, manager, snapshot, draft, busy, confirm } = useManager();
  const dirty = Object.keys(draft).length > 0;
  return (
    <>
      <div className="fm-block">
        <h3>{t('Export settings', '导出设置')}</h3>
        <p className="mb-4 text-sm text-muted-foreground">
          {t(
            'Back up saved options, shortcuts and appearance for this script. Plugins and sources are excluded.',
            '备份此脚本已保存的插件设置、快捷键和外观，不包含插件与订阅源。',
          )}
        </p>
        <Button
          type="button"
          variant="outline"
          disabled={busy}
          onClick={() => {
            downloadBlob(
              new Blob([manager.exportSettings()], { type: 'application/json' }),
              'frametica-' + snapshot.site + '-settings.json',
            );
          }}
        >
          <Download size={15} aria-hidden="true" />
          {t('Export JSON', '导出 JSON')}
        </Button>
      </div>
      <div className="fm-block">
        <h3>{t('Import settings', '导入设置')}</h3>
        {dirty ? (
          <p className="text-sm text-muted-foreground">
            {t('Save your changes before importing.', '导入之前请先保存更改。')}
          </p>
        ) : (
          <JsonInput
            label={t('Choose backup file', '选择备份文件')}
            read={(contents) =>
              confirm({
                title: t('Import settings', '导入设置'),
                description: t(
                  'This will replace the saved settings for this script.',
                  '此操作将替换当前脚本已保存的设置。',
                ),
                action: t('Import', '导入'),
                run: () => manager.importSettings(contents),
              })
            }
          />
        )}
      </div>
    </>
  );
}

export function About({ info }: { info: ScriptInfo }) {
  const { snapshot, t } = useManager();
  const diagnostics = [
    ...new Set([
      ...snapshot.errors,
      ...snapshot.plugins.flatMap((plugin) =>
        plugin.status === 'failed' && plugin.reason ? [plugin.label + ' · ' + plugin.reason] : [],
      ),
    ]),
  ];
  return (
    <>
      <div className="fm-block">
        <h3>Frametica</h3>
        <dl className="fm-facts">
          <dt>{t('Script', '脚本')}</dt>
          <dd>{info.name}</dd>
          <dt>{t('Running version', '当前版本')}</dt>
          <dd>{info.version}</dd>
          <dt>{t('License', '许可证')}</dt>
          <dd>AGPL-3.0-only</dd>
          <dt>{t('Repository', '项目仓库')}</dt>
          <dd>
            <a
              href="https://github.com/rezics/frametica"
              target="_blank"
              rel="noreferrer"
              className="text-primary underline underline-offset-2"
            >
              rezics/frametica
            </a>
          </dd>
        </dl>
      </div>
      <div className="fm-block">
        <h3>{t('Diagnostics', '诊断')}</h3>
        {diagnostics.length ? (
          diagnostics.map((problem) => (
            <p key={problem} className="my-2 text-sm text-destructive">
              {problem}
            </p>
          ))
        ) : (
          <p className="text-sm text-muted-foreground">{t('No plugin errors reported.', '未发现插件错误。')}</p>
        )}
      </div>
    </>
  );
}
