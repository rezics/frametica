import type { Player } from '@frametica/contracts';
import type { ShareCardDetails } from '../shared/share-card/image';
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
      viewCount?: string;
      likeCount?: string;
      publishDate?: string;
      uploadDate?: string;
      liveBroadcastDetails?: { isLiveNow?: boolean };
    };
  };
}

interface Reel extends HTMLElement {
  data?: { command?: { reelWatchEndpoint?: { videoId?: string } } };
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
  const native = page.document.getElementById(player.root.id) as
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
  const short = player.root.id === 'shorts-player';
  const reel = native?.closest<Reel>('ytd-reel-video-renderer');
  const container = short ? reel : player.root.closest('ytd-watch-flexy, ytd-watch-grid');
  // The player and the overlay can switch to the next Short at different times.
  const containerId =
    container?.getAttribute('video-id') ??
    reel?.data?.command?.reelWatchEndpoint?.videoId ??
    (short ? current?.videoDetails?.videoId : undefined);
  const metadata = containerId === player.mediaId ? container : undefined;
  const text = (selector: string) => metadata?.querySelector(selector)?.textContent?.trim();
  const title =
    details?.title?.trim() ||
    text(short ? 'yt-shorts-video-title-view-model h1, #video-title' : 'ytd-watch-metadata h1');
  if (!title) return undefined;

  const owner = short ? 'yt-reel-channel-bar-view-model' : '#owner';
  const channel =
    details?.author?.trim() ||
    format?.ownerChannelName?.trim() ||
    text(short ? `${owner} a[href^="/@"]` : '#owner #channel-name') ||
    '';
  const channelId = details?.channelId;
  const channelHandle = metadata
    ?.querySelector(`${owner} a[href^="/@"]`)
    ?.getAttribute('href')
    ?.replace(/\/shorts\/?$/, '');
  const channelPath =
    channelId && /^UC[\w-]{22}$/.test(channelId) ? `/channel/${channelId}` : channelHandle?.match(/^\/@[^/?#]+$/)?.[0];
  const avatar = metadata?.querySelector<HTMLImageElement>(short ? `${owner} img` : '#owner #avatar img');
  const duration = Number(details?.lengthSeconds) || player.root.querySelector('video')?.duration || 0;
  const views = details?.viewCount ?? format?.viewCount;
  const likeText = text(
    'like-button-view-model [role="text"], like-button-view-model .yt-spec-button-shape-next__button-text-content, #segmented-like-button .yt-spec-button-shape-next__button-text-content',
  );
  const likeLabel = metadata
    ?.querySelector('like-button-view-model button, #segmented-like-button button')
    ?.getAttribute('aria-label');
  const likeCount =
    likeText && /^\p{Nd}/u.test(likeText)
      ? likeText
      : (format?.likeCount ?? likeLabel?.match(/\p{Nd}+(?:[.,’٬\p{Zs}]\p{Nd}+)*/u)?.[0]);
  return {
    title,
    channel,
    banner: channelPath ? (signal) => readChannelBanner(channelPath, signal) : undefined,
    date: text('#info-strings') || /^(\d{4}-\d{2}-\d{2})/.exec(format?.publishDate ?? format?.uploadDate ?? '')?.[1],
    avatar: avatar?.currentSrc || avatar?.src,
    duration: durationLabel(duration),
    live: details?.isLive === true || format?.liveBroadcastDetails?.isLiveNow === true,
    views: views && /^\d+$/.test(views) ? Intl.NumberFormat(navigator.language).format(Number(views)) : undefined,
    likes: likeCount,
    portrait: short,
    link: short ? `youtube.com/shorts/${player.mediaId}` : `youtu.be/${player.mediaId}`,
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

async function readChannelBanner(channelPath: string, signal: AbortSignal) {
  const response = await fetch(channelPath, { signal, mode: 'same-origin' });
  if (!response.ok) return undefined;
  const header = embeddedYouTubeData<ChannelData>(await response.text(), 'ytInitialData')?.header;
  const modern = header?.pageHeaderRenderer?.content?.pageHeaderViewModel?.banner?.imageBannerViewModel?.image;
  const sources = modern?.sources ?? header?.c4TabbedHeaderRenderer?.banner?.thumbnails ?? [];
  const ordered = [...sources].sort((a, b) => (a.width ?? 0) - (b.width ?? 0));
  const source = ordered.find(({ width }) => (width ?? 0) >= 1200) ?? ordered.at(-1);
  return source?.url?.startsWith('https://') ? source.url : undefined;
}
