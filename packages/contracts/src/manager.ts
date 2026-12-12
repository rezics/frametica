import { capability } from '@frametica/core';
import type { Dispose, Plugin } from '@frametica/core';

export type OptionValue = boolean | string | number;
export type OptionValues = Readonly<Record<string, OptionValue>>;
export type SettingField = { readonly label: string; readonly zh?: string } & (
  | { type: 'boolean'; default: boolean }
  | { type: 'text'; default: string; placeholder?: string; multiline?: boolean }
  | { type: 'number'; default: number; min: number; max: number; step: number }
  | { type: 'select'; default: string; options: readonly { value: string; label: string; zh?: string }[] }
);

export interface Theme {
  readonly style: 'youtube' | 'bilibili' | 'neutral';
  readonly accent: string;
  readonly darkAccent: string;
}

export interface Appearance {
  readonly skin: string;
  readonly theme: 'system' | 'light' | 'dark';
  readonly language: 'en' | 'zh';
  readonly density: 'comfortable' | 'compact';
  readonly dockSide: 'left' | 'right' | 'hidden';
  readonly toolOrder: readonly string[];
  readonly hiddenTools: readonly string[];
}

export interface FeatureOption {
  readonly id: string;
  readonly icon?:
    | 'gauge'
    | 'camera'
    | 'image'
    | 'captions'
    | 'share'
    | 'maximize'
    | 'history'
    | 'hd'
    | 'sliders'
    | 'next'
    | 'screen'
    | 'mouse'
    | 'touch'
    | 'pause'
    | 'clock'
    | 'controls'
    | 'list'
    | 'light'
    | 'top'
    | 'home'
    | 'side'
    | 'article'
    | 'hide'
    | 'moon'
    | 'user'
    | 'search'
    | 'navigation'
    | 'messages'
    | 'message'
    | 'filter'
    | 'archive'
    | 'download'
    | 'panels'
    | 'link'
    | 'clean'
    | 'volume'
    | 'mute'
    | 'bookmark'
    | 'images'
    | 'external'
    | 'mini'
    | 'keys'
    | 'repeat'
    | 'film'
    | 'info'
    | 'puzzle';
  readonly label: string;
  readonly group: 'playback' | 'display' | 'tools' | 'danmaku' | 'feeds' | 'comments' | 'live' | 'themes';
  readonly theme?: Theme;
  readonly description: string;
  readonly zh?: { label: string; description: string };
  readonly defaultEnabled: boolean;
  readonly settings?: Readonly<Record<string, SettingField>>;
  readonly dependencies?: readonly string[];
  readonly permissions?: readonly string[];
  readonly hosts?: readonly string[];
}

export interface Feature extends FeatureOption {
  readonly plugins: readonly Plugin[];
  /** Available in the local catalog without enabling it on a new installation. */
  readonly optional?: boolean;
  /** Recreate the feature through the runtime when its own inputs change. */
  readonly restartOn?: 'options' | 'options-and-language';
}

export type Site = 'default' | 'youtube' | 'bilibili';

export interface PluginListing extends FeatureOption {
  readonly version: string;
  readonly author: string;
  readonly sites: readonly Site[];
  readonly source: string;
  readonly sourceId: string;
  readonly builtin: boolean;
  readonly installed: boolean;
  readonly status: 'available' | 'active' | 'disabled' | 'blocked' | 'failed' | 'unsupported';
  readonly reason?: string;
  readonly updateVersion?: string;
  readonly updatePermissions?: readonly string[];
  readonly canRollback?: boolean;
}

export interface PluginSource {
  readonly id: string;
  readonly name: string;
  readonly url?: string;
  readonly enabled: boolean;
  readonly count: number;
  readonly lastRefresh?: number;
  readonly error?: string;
}

export interface ManagerSnapshot {
  readonly activeTheme: string;
  readonly defaultTheme: string;
  readonly site: Site;
  readonly plugins: readonly PluginListing[];
  readonly sources: readonly PluginSource[];
  readonly errors: readonly string[];
}

/** Pass the original listing to bind a confirmation to its reviewed contents, or an ID to use the latest state. */
export type PluginTarget = string | PluginListing;

export interface PluginManager {
  get(this: void): ManagerSnapshot;
  watch(this: void, listener: () => void): Dispose;
  saveTheme(label: string, theme: Theme, target?: PluginTarget): Promise<string>;
  addSource(url: string): Promise<void>;
  refreshSource(id: string): Promise<void>;
  enableSource(id: string, enabled: boolean): Promise<void>;
  removeSource(id: string): Promise<void>;
  install(target: PluginTarget): Promise<void>;
  uninstall(target: PluginTarget): Promise<void>;
  update(target: PluginTarget): Promise<void>;
  rollback(target: PluginTarget): Promise<void>;
  exportSettings(): string;
  importSettings(json: string): Promise<void>;
}
export const pluginManager = capability<PluginManager>('plugin-manager');
