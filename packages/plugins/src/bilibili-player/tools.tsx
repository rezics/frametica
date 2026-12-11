import { players, playerView, preferences, shortcuts, toggleWebFullscreen } from '@frametica/contracts';
import type { Player } from '@frametica/contracts';
import { definePlugin } from '@frametica/core';
import { Button } from '@frametica/ui/button';
import { toolsPanel } from '@frametica/ui/tools';
import { createModal, Viewer } from '@frametica/ui/viewer';
import type { ModalMount } from '@frametica/ui/viewer';
import { Copy, FileVideo, Maximize, X } from 'lucide-react';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { createShareCard } from '../shared/share-card';
import { currentRoute, localMedia, resolveMedia, timedLink } from './media';
import type { BilibiliMedia, MediaRoute } from './media';

export const bilibiliWebFullscreen = definePlugin({
  id: 'bilibili-web-fullscreen',
  requires: [playerView, shortcuts, toolsPanel],
  provides: [toggleWebFullscreen],
  activate(ctx) {
    const view = ctx.get(playerView);
    let entered = false;
    function toggle() {
      if (view.mode() === 'fullscreen') return;
      entered = view.mode() !== 'web-fullscreen';
      view.setWebFullscreen(entered);
    }
    ctx.provide(toggleWebFullscreen, toggle);
    ctx.onDispose(
      ctx.get(shortcuts).register({
        id: 'player.toggle-web-fullscreen',
        label: 'Web fullscreen',
        zh: '网页全屏',
        defaults: ['w', 'escape'],
        when: (_player, binding) =>
          binding.defaultKey === 'escape' ? view.mode() === 'web-fullscreen' : view.mode() !== 'fullscreen',
        run: toggle,
      }),
    );
    ctx.onDispose(
      ctx.get(toolsPanel).add({
        id: 'web-fullscreen',
        label: 'Web fullscreen',
        zh: '网页全屏',
        icon: <Maximize size={17} aria-hidden="true" />,
        open: toggle,
      }),
    );
    ctx.onDispose(
      view.watch(() => {
        if (view.mode() !== 'web-fullscreen') entered = false;
      }),
    );
    ctx.onDispose(() => {
      if (entered) view.setWebFullscreen(false);
    });
  },
});

function displayTitle(data: BilibiliMedia) {
  const title =
    data.title || document.querySelector('h1.video-title, .room-title, h1')?.textContent?.trim() || document.title;
  return data.partTitle ? [title, data.partTitle].join(' · ') : title;
}

function clock(value: number) {
  if (!Number.isFinite(value) || value < 0) return;
  const hours = Math.floor(value / 3600);
  const minutes = Math.floor(value / 60) % 60;
  const seconds = Math.floor(value) % 60;
  return (hours ? [hours, minutes, seconds] : [minutes, seconds]).map((n) => String(n).padStart(2, '0')).join(':');
}

export const bilibiliShareCard = createShareCard('bilibili', { name: 'bilibili', accent: '#00aeec' }, (player) => {
  const route = currentRoute();
  if (!route || player.mediaId !== route.mediaId) return;
  const data = localMedia(route);
  return {
    title: displayTitle(data),
    channel: data.owner || document.querySelector('.up-name,.username')?.textContent?.trim() || '',
    live: Boolean(route.live),
    avatar: data.avatar?.href,
    views: data.views,
    likes: data.likes,
    duration: player.element instanceof HTMLVideoElement ? clock(player.element.duration) : undefined,
    link: route.url.href.replace(/^https:\/\/(?:www\.)?/, ''),
  };
});

export const bilibiliVideoInfo = definePlugin({
  id: 'bilibili-video-info',
  requires: [players, preferences, toolsPanel],
  activate(ctx) {
    const service = ctx.get(players);
    const settings = ctx.get(preferences);
    const modal = createModal('video-info');
    let openPlayer: Player | undefined;
    function VideoInfo({ player, route, ...mount }: ModalMount & { player: Player; route: MediaRoute }) {
      const zh = useSyncExternalStore(settings.watch, settings.get).appearance.language === 'zh';
      const [info, setInfo] = useState(() => localMedia(route));
      const [status, setStatus] = useState('');
      useEffect(() => {
        const request = new AbortController();
        void resolveMedia(player, request.signal).then(
          (data) => {
            if (!request.signal.aborted) setInfo(data);
          },
          () => {
            // Basic links remain available even without the optional online metadata.
          },
        );
        return () => request.abort();
      }, [player]);
      const title = displayTitle(info);
      const clean = route.url.href;
      const rows = [
        { label: zh ? '视频标题' : 'Video title', value: title },
        { label: zh ? '视频链接' : 'Video link', value: clean },
        {
          label: zh ? '带时间戳的链接' : 'Timestamped link',
          value: route.live ? undefined : timedLink(route, player.time).href,
        },
        { label: 'BV', value: info.bvid },
        { label: 'AV', value: info.aid ? 'av' + info.aid : undefined },
        { label: 'CID', value: info.cid },
        { label: zh ? 'UP 主' : 'Uploader', value: info.owner },
      ];
      async function copy(label: string, value: string) {
        try {
          await navigator.clipboard.writeText(value);
          setStatus(zh ? '已复制' + label + '。' : label + ' copied.');
        } catch {
          setStatus(zh ? '复制失败，可以选择文本后手动复制。' : 'Could not copy. Select the text to copy it manually.');
        }
      }
      return (
        <Viewer
          {...mount}
          zh={zh}
          title={zh ? '视频信息' : 'Video details'}
          closeIcon={<X size={20} aria-hidden="true" />}
        >
          <dl className="min-h-0 divide-y divide-border overflow-auto px-5">
            {rows.map(
              ({ label, value }) =>
                value && (
                  <div
                    key={label}
                    className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1 py-3 sm:grid-cols-[138px_minmax(0,1fr)_auto]"
                  >
                    <dt className="text-xs font-medium text-muted-foreground">{label}</dt>
                    <dd className="contents">
                      <span className="col-start-1 row-start-2 select-text [overflow-wrap:anywhere] sm:col-start-2 sm:row-start-1">
                        {value}
                      </span>
                      <Button
                        type="button"
                        size="icon-sm"
                        variant="ghost"
                        className="col-start-2 row-span-2 row-start-1 sm:col-start-3 sm:row-span-1"
                        aria-label={(zh ? '复制' : 'Copy ') + label}
                        onClick={() => void copy(label, value)}
                      >
                        <Copy size={16} aria-hidden="true" />
                      </Button>
                    </dd>
                  </div>
                ),
            )}
          </dl>
          <footer className="flex shrink-0 flex-wrap items-center justify-end gap-3 border-t border-border px-5 py-3">
            <p role="status" className="mr-auto text-sm text-muted-foreground">
              {status}
            </p>
            <Button type="button" onClick={() => void copy(zh ? '标题与链接' : 'Title and link', title + '\n' + clean)}>
              <Copy size={16} aria-hidden="true" />
              {zh ? '复制标题与链接' : 'Copy title and link'}
            </Button>
          </footer>
        </Viewer>
      );
    }
    ctx.onDispose(
      service.watch(() => {
        const current = service.current();
        if (openPlayer && (current?.mediaId !== openPlayer.mediaId || current.id !== openPlayer.id)) {
          openPlayer = undefined;
          modal.dispose();
        }
      }),
    );
    ctx.onDispose(modal.dispose);
    ctx.onDispose(
      ctx.get(toolsPanel).add({
        id: 'video-info',
        label: 'Video details',
        zh: '视频信息与链接',
        icon: <FileVideo size={17} aria-hidden="true" />,
        open() {
          const player = service.current();
          const route = currentRoute();
          if (!player || !route || route.mediaId !== player.mediaId) return;
          openPlayer = player;
          modal.open((mount) => <VideoInfo {...mount} player={player} route={route} />);
        },
      }),
    );
  },
});
