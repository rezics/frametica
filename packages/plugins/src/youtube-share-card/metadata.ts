import type { Player } from '@frametica/contracts';
import { embeddedYouTubeData, youtubePageWindow } from '../shared/youtube-page';

interface PlayerResponse {
  videoDetails?: {
    videoId?: string;
    title?: string;
    author?: string;
    channelId?: string;
    lengthSeconds?: string;
    viewCount?: string;
    isLive?: boolean;
  };
  microformat?: {
    playerMicroformatRenderer?: {
      ownerChannelName?: string;
      publishDate?: string;
      uploadDate?: string;
      liveBroadcastDetails?: { isLiveNow?: boolean };
    };
  };
}

export interface ShareCardDetails {
  title: string;
  channel: string;
  channelPath?: string;
  date?: string;
  avatar?: string;
  duration?: string;
  live: boolean;
  views?: string;
  likes?: string;
  link: string;
}

function durationLabel(value: number) {
  if (!Number.isFinite(value) || value <= 0) return undefined;
  const seconds = Math.floor(value);
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds / 60) % 60;
  const clock = [minutes, seconds % 60].map((part) => String(part).padStart(2, '0')).join(':');
  return hours ? `${hours}:${clock}` : clock;
}

export function readShareCardDetails(player: Player): ShareCardDetails | undefined {
  const page = youtubePageWindow() as Window & { ytInitialPlayerResponse?: PlayerResponse };
  const native = page.document.getElementById('movie_player') as
    | (HTMLElement & { getPlayerResponse?(): PlayerResponse })
    | null;
  let current: PlayerResponse | undefined;
  try {
    current = native?.getPlayerResponse?.();
  } catch {
    // YouTube can replace the player while it loads the next video.
  }
  const [active, initial] = [current, page.ytInitialPlayerResponse].map((response) =>
    response?.videoDetails?.videoId === player.mediaId ? response : undefined,
  );
  const details = active?.videoDetails ?? initial?.videoDetails;
  const format = active?.microformat?.playerMicroformatRenderer ?? initial?.microformat?.playerMicroformatRenderer;
  const watch = player.root.closest('ytd-watch-flexy, ytd-watch-grid');
  const metadata = watch?.getAttribute('video-id') === player.mediaId ? watch : undefined;
  const text = (selector: string) => metadata?.querySelector(selector)?.textContent?.trim();
  const title = details?.title?.trim() || text('ytd-watch-metadata h1');
  if (!title) return undefined;

  const channel = details?.author?.trim() || format?.ownerChannelName?.trim() || text('#owner #channel-name') || '';
  const channelId = details?.channelId;
  const channelHandle = metadata?.querySelector('#owner #channel-name a')?.getAttribute('href');
  const channelPath =
    channelId && /^UC[\w-]{22}$/.test(channelId) ? `/channel/${channelId}` : channelHandle?.match(/^\/@[^/?#]+$/)?.[0];
  const avatar = metadata?.querySelector<HTMLImageElement>('#owner #avatar img');
  const duration = Number(details?.lengthSeconds) || player.root.querySelector('video')?.duration || 0;
  const views = details?.viewCount;
  const likeText = text(
    'like-button-view-model .yt-spec-button-shape-next__button-text-content, #segmented-like-button .yt-spec-button-shape-next__button-text-content',
  );
  const likeLabel = metadata
    ?.querySelector('like-button-view-model button, #segmented-like-button button')
    ?.getAttribute('aria-label');
  const likeCount =
    likeText && /^\p{Nd}/u.test(likeText) ? likeText : likeLabel?.match(/\p{Nd}+(?:[.,’٬\p{Zs}]\p{Nd}+)*/u)?.[0];
  return {
    title,
    channel,
    channelPath,
    date: text('#info-strings') || /^(\d{4}-\d{2}-\d{2})/.exec(format?.publishDate ?? format?.uploadDate ?? '')?.[1],
    avatar: avatar?.currentSrc || avatar?.src,
    duration: durationLabel(duration),
    live: details?.isLive === true || format?.liveBroadcastDetails?.isLiveNow === true,
    views: views && /^\d+$/.test(views) ? Intl.NumberFormat(navigator.language).format(Number(views)) : undefined,
    likes: likeCount,
    link: `youtu.be/${player.mediaId}`,
  };
}

type BannerSources = { url?: string; width?: number }[];
interface ChannelData {
  header?: {
    pageHeaderRenderer?: {
      content?: {
        pageHeaderViewModel?: { banner?: { imageBannerViewModel?: { image?: { sources?: BannerSources } } } };
      };
    };
    c4TabbedHeaderRenderer?: { banner?: { thumbnails?: BannerSources } };
  };
}

export async function readChannelBanner(channelPath: string, signal: AbortSignal) {
  const response = await fetch(channelPath, { signal, mode: 'same-origin' });
  if (!response.ok) return undefined;
  const header = embeddedYouTubeData<ChannelData>(await response.text(), 'ytInitialData')?.header;
  const modern = header?.pageHeaderRenderer?.content?.pageHeaderViewModel?.banner?.imageBannerViewModel?.image;
  const sources = modern?.sources ?? header?.c4TabbedHeaderRenderer?.banner?.thumbnails ?? [];
  const ordered = [...sources].sort((a, b) => (a.width ?? 0) - (b.width ?? 0));
  const source = ordered.find(({ width }) => (width ?? 0) >= 1200) ?? ordered.at(-1);
  return source?.url?.startsWith('https://') ? source.url : undefined;
}
