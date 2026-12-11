import { capability } from '@frametica/core';
import type { Dispose } from '@frametica/core';
import type { Appearance, OptionValues, Site } from './manager';
export * from './manager';

export interface Player {
  readonly id: string;
  readonly mediaId: string;
  readonly root: HTMLElement;
  readonly element: HTMLElement;
  readonly rate: number;
  readonly time: number;
  readonly canCapture: boolean;
  setRate(rate: number): number;
  seek(time: number): void;
  linkAt?(time: number): URL;
  capture(): Promise<Blob>;
}

export interface PlayerService {
  current(): Player | undefined;
  watch(this: void, listener: () => void): Dispose;
}

export const players = capability<PlayerService>('players');

export type PlayerViewMode = 'normal' | 'theater' | 'fullscreen' | 'web-fullscreen';

export interface PlayerView {
  mode(): PlayerViewMode;
  watch(listener: () => void): Dispose;
  setWebFullscreen(active: boolean): void;
}

export const playerView = capability<PlayerView>('player.view-mode');
export const toggleWebFullscreen = capability<() => void>('player.toggle-web-fullscreen');

export function requirePlayer(service: PlayerService, id: string): Player {
  const player = service.current();
  if (!player || player.id !== id) throw new Error('The active player changed. Try again.');
  return player;
}

export interface Navigation {
  mediaId(): string | undefined;
  watch(this: void, listener: () => void): Dispose;
}

export const navigation = capability<Navigation>('navigation');

export interface ToolbarLayout {
  readonly edge: 'top' | 'bottom' | 'left' | 'right';
  readonly orientation: 'horizontal' | 'vertical';
  readonly align: 'start' | 'center' | 'end';
}

export interface ToolbarSlot {
  readonly id: string;
  readonly roles: readonly string[];
  readonly layout: ToolbarLayout;
  readonly container: HTMLElement;
  readonly before?: HTMLElement;
  readonly anchor?: string;
}

export interface ToolbarSurface {
  readonly id: string;
  readonly kind: 'native' | 'floating';
  readonly slots: readonly ToolbarSlot[];
}

export interface ToolbarAction {
  readonly id: string;
  readonly label: string;
  readonly zh?: string;
  readonly text?: string;
  icon?(): SVGSVGElement;
  enabled?(player: Player): boolean;
  run(player: Player): void | string | Promise<void | string>;
}

export interface ToolbarIndicator {
  readonly id: string;
  readonly label: string;
  readonly zh?: string;
  value(player: Player): string;
}

export interface ToolbarContribution {
  readonly id: string;
  readonly roles: readonly string[];
  readonly layout?: Partial<ToolbarLayout>;
  readonly anchor?: string;
  readonly controls: readonly (ToolbarAction | ToolbarIndicator)[];
}

export interface ToolbarRegistry {
  addSurfaceProvider(provider: (player: Player) => readonly ToolbarSurface[]): Dispose;
  contribute(contribution: ToolbarContribution): Dispose;
  surfaces(player: Player): readonly ToolbarSurface[];
  contributions(): readonly ToolbarContribution[];
  watch(listener: () => void): Dispose;
  invalidate(): void;
}

export const toolbar = capability<ToolbarRegistry>('toolbar');

export interface ShortcutBinding {
  readonly key: string;
  readonly enabled: boolean;
  readonly defaultKey?: string;
}

export interface ShortcutPreference {
  readonly enabled: boolean;
  readonly bindings: readonly ShortcutBinding[];
}

export type ShortcutPreferences = Readonly<Partial<Record<string, ShortcutPreference>>>;

export interface ShortcutAction {
  readonly id: string;
  readonly label: string;
  readonly zh?: string;
  readonly defaults?: readonly string[];
  readonly native?: boolean;
  readonly repeat?: boolean;
  when?(player: Player, binding: ShortcutBinding): boolean;
  run(player: Player, binding: ShortcutBinding, event: KeyboardEvent): void | Promise<void>;
}

export interface ShortcutRegistry {
  register(action: ShortcutAction): Dispose;
  list(this: void): readonly ShortcutAction[];
  watch(this: void, listener: () => void): Dispose;
}

export const shortcuts = capability<ShortcutRegistry>('shortcuts');

export const speedLimits = { min: 0.25, max: 4 } as const;
export type SpeedOperation = 'up' | 'down' | 'reset' | number;
export const speedCommand = capability<(playerId: string, operation: SpeedOperation) => number>('playback.speed');
export const captureCommand = capability<(playerId: string) => Promise<Blob>>('capture.frame');
export interface CapturedFrame {
  readonly id: number;
  readonly time: number;
  readonly blob: Blob;
  readonly filename: string;
  readonly mediaId: string;
  readonly playerId: string;
  readonly link?: URL;
}

export const frameGallery = capability<{
  capture(playerId: string): Promise<void>;
  frames(this: void): readonly CapturedFrame[];
  watch(this: void, listener: () => void): Dispose;
  remove(id: number): void;
  clear(this: void): void;
  canJump(frame: CapturedFrame): boolean;
  jump(frame: CapturedFrame): void;
}>('capture.gallery');
export const speedPresets = capability<{
  list(): readonly number[];
  add(rate: number): Promise<void>;
  remove(rate: number): Promise<void>;
  watch(listener: () => void): Dispose;
}>('playback.speed-presets');

export interface ThumbnailProvider {
  resolve(mediaId: string, signal: AbortSignal): Promise<URL | undefined>;
}

export interface ThumbnailService {
  current(playerId: string): URL | undefined;
  state(playerId: string): ThumbnailState;
  retry(playerId: string): void;
  watch(listener: () => void): Dispose;
}

export type ThumbnailState = { status: 'idle' | 'loading' | 'unavailable' } | { status: 'ready'; url: URL };

export const thumbnailProvider = capability<ThumbnailProvider>('thumbnail.provider');
export const thumbnails = capability<ThumbnailService>('thumbnail.current');

export interface Preferences {
  readonly appearance: Appearance;
  readonly options: Readonly<Record<string, OptionValues>>;
  readonly speedPresets: readonly number[];
  readonly enabled: Readonly<Record<string, boolean>>;
  readonly shortcuts: ShortcutPreferences;
}

export interface PreferencesService {
  get(this: void): Preferences;
  options(id: string): OptionValues;
  setOptions(id: string, values: OptionValues): Promise<void>;
  update(preferences: Partial<Preferences> | ((current: Preferences) => Partial<Preferences>)): Promise<void>;
  watch(this: void, listener: () => void): Dispose;
}

export const preferences = capability<PreferencesService>('preferences');

export interface UserMenu {
  register(label: string, callback: () => void): Dispose;
}

export const userMenu = capability<UserMenu>('user-menu');

export interface ScriptInfo {
  readonly site: Site;
  readonly name: string;
  readonly version: string;
}

export const scriptInfo = capability<ScriptInfo>('userscript.info');

export const openSettings = capability<() => void>('settings.open');

export interface CaptionCue {
  readonly startMs: number;
  readonly endMs?: number;
  readonly text: string;
}

export const captionProvider = capability<{
  read(player: Player, signal: AbortSignal): Promise<readonly CaptionCue[]>;
}>('caption-provider');

export interface CaptionTranscript {
  readonly cues: readonly CaptionCue[];
  exportVtt(): { blob: Blob; filename: string };
}

export type CaptionFormat = 'vtt' | 'srt' | 'txt';

export const readCaptions =
  capability<(playerId: string, signal: AbortSignal) => Promise<CaptionTranscript>>('captions.read');

export const managedDownload = capability<(url: URL, filename: string) => Promise<boolean>>('userscript.download');

export const exportCaptions = capability<
  (
    playerId: string,
    signal: AbortSignal,
  ) => Promise<{
    blob: Blob;
    filename: string;
  }>
>('captions.export');
