import { capability } from '@frametica/core';
import type { Dispose } from '@frametica/core';

export interface Player {
  readonly id: string;
  readonly mediaId: string;
  readonly root: HTMLElement;
  readonly rate: number;
  readonly canCapture: boolean;
  setRate(rate: number): number;
  capture(): Promise<Blob>;
}

export interface PlayerService {
  current(): Player | undefined;
  watch(listener: () => void): Dispose;
}

export const players = capability<PlayerService>('players');

export function requirePlayer(service: PlayerService, id: string): Player {
  const player = service.current();
  if (!player || player.id !== id) throw new Error('The active player changed. Try again.');
  return player;
}

export interface Navigation {
  mediaId(): string | undefined;
  watch(listener: () => void): Dispose;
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
  readonly text?: string;
  enabled?(player: Player): boolean;
  run(player: Player): void | string | Promise<void | string>;
}

export interface ToolbarIndicator {
  readonly id: string;
  readonly label: string;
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

export const speedCommand = capability<(playerId: string, operation: 'up' | 'down' | 'reset') => number>(
  'playback.speed',
);
export const captureCommand = capability<(playerId: string) => Promise<Blob>>('capture.frame');

export interface ThumbnailProvider {
  resolve(mediaId: string, signal: AbortSignal): Promise<URL | undefined>;
}

export interface ThumbnailService {
  current(playerId: string): URL | undefined;
  watch(listener: () => void): Dispose;
}

export const thumbnailProvider = capability<ThumbnailProvider>('thumbnail.provider');
export const thumbnails = capability<ThumbnailService>('thumbnail.current');

export interface FeatureOption {
  readonly id: string;
  readonly label: string;
  readonly defaultEnabled: boolean;
}

export interface Preferences {
  readonly speedStep: number;
  readonly enabled: Readonly<Record<string, boolean>>;
}

export interface PreferencesService {
  readonly features: readonly FeatureOption[];
  get(): Preferences;
  update(preferences: Preferences): Promise<void>;
}

export const preferences = capability<PreferencesService>('preferences');

export interface UserMenu {
  register(label: string, callback: () => void): Dispose;
}

export const userMenu = capability<UserMenu>('user-menu');
