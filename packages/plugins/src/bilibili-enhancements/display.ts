import { enhancement, feeds, hide, main, stylesheet, toggle, choice } from './feature';

const siteDisplay = { group: 'display', hosts: [main], permissions: ['page.style'] } as const;

const header = enhancement({
  ...siteDisplay,
  hosts: [main, ...feeds],
  id: 'bilibili-header',
  icon: 'top',
  label: 'Simplify the header',
  description: 'Hide the banner, channel list and trending searches independently.',
  zh: { label: '精简顶栏', description: '按需隐藏顶部横幅、频道导航和搜索热榜。' },
  settings: {
    banner: toggle('Hide banner', '隐藏顶部横幅'),
    channels: toggle('Hide channels', '隐藏频道导航', false),
    trending: toggle('Hide trending searches', '隐藏热搜'),
    download: toggle('Hide app download entry', '隐藏客户端下载入口', false),
  },
  activate({ signal }, options) {
    stylesheet(
      signal,
      hide(
        options.banner && '.bili-header__banner, #banner_link, .bili-banner',
        options.channels && '.bili-header__channel, .bili-header .channel-layout',
        options.trending &&
          ':is(.search-panel,.search-pannel,.nav-search-content) :is(.trending,.trending-container,.hot-search,.hot-list,.search-trending)',
        options.download && '.bili-header .download-entry, .bili-header .download-client-trigger',
      ) +
        (options.banner
          ? `
      #biliMainHeader, .bili-header {min-height:0!important}
      .bili-header .bili-header__bar:not(.slide-down) {position:relative!important;background:var(--bg1,#fff)!important;box-shadow:none!important}
      .bili-header .bili-header__bar :is(.default-entry,.entry-title,.download-entry,.right-entry-text,.right-entry-icon,.trigger-icon,.zhuzhan-icon){color:var(--text1,#18191c)!important;text-shadow:none!important}
    `
          : ''),
    );
  },
});

const home = enhancement({
  ...siteDisplay,
  id: 'bilibili-home',
  icon: 'home',
  label: 'Simplify the home feed',
  description: 'Keep the video grid and choose which home page modules to display.',
  zh: { label: '首页净化', description: '保留视频列表，按需隐藏轮播、推广、直播和浮动工具。' },
  settings: {
    carousel: toggle('Hide carousel', '隐藏首页轮播'),
    promotions: toggle('Hide promoted cards', '隐藏推广卡片'),
    streams: toggle('Hide live recommendations', '隐藏直播推荐', false),
    sidebar: toggle('Hide floating navigation', '隐藏浮动导航', false),
    duration: toggle('Keep durations visible', '悬停时保留视频时长'),
  },
  activate({ signal }, o) {
    stylesheet(
      signal,
      hide(
        o.carousel &&
          '.recommended-container_floor-aside .recommended-swipe, .bili-feed4 .recommended-swipe, .bili-feed4 .carousel-container',
        o.promotions &&
          '.bili-feed4 .ad-report, .bili-feed4 .feed-card:has(.bili-video-card__info--ad, .bili-video-card__ad-info, .bili-video-card__info--ad-button, a[href*="cm.bilibili.com"]), .bili-feed4 .bili-video-card:has(.bili-video-card__info--ad), .eva-extension-area, .gg-pic',
        o.streams && '.bili-feed4 .feed-card:has(.bili-live-card), .bili-feed4 .bili-live-card',
        o.sidebar && '.bili-feed4 .fixed-sidenav-storage, .bili-feed4 .sidebar, .bili-feed4 .palette-button-wrap',
      ) +
        (o.duration
          ? '.bili-video-card .bili-video-card__stats--duration,.bili-video-card .bili-video-card__stats {opacity:1!important;visibility:visible!important}'
          : ''),
    );
  },
});

const sidebar = enhancement({
  ...siteDisplay,
  id: 'bilibili-recommendations',
  icon: 'side',
  label: 'Clean video sidebar',
  description: 'Hide related videos, livestreams and series promotions without hiding episodes.',
  zh: { label: '播放页侧栏净化', description: '独立隐藏视频推荐、直播推荐和番剧推广，保留选集列表。' },
  settings: {
    related: toggle('Hide related videos', '隐藏相关视频'),
    streams: toggle('Hide suggested live rooms', '隐藏直播推荐'),
    ending: toggle('Hide end-screen recommendations', '隐藏片尾推荐'),
    series: toggle('Hide series sponsorship and reviews', '隐藏番剧承包与点评', false),
  },
  activate({ signal }, o) {
    stylesheet(
      signal,
      hide(
        o.related &&
          '#reco_list, #recom_module, .video-container-v1 .recommend-list-v1, .playlist-container .recommend-list-container, .r-con .rcmd-list',
        o.streams && '#live_recommend_report, #live_recommand_report, .video-container-v1 .pop-live-small-mode',
        o.ending && '.bpx-player-ending-related, .bilibili-player-ending-panel-box-videos',
        o.series && '#review_module, #paybar_module, #sponsor_module',
      ),
    );
  },
});

const reading = enhancement({
  ...siteDisplay,
  id: 'bilibili-video-layout',
  icon: 'article',
  label: 'Video details and episodes',
  description: 'Expand descriptions and episode titles, and simplify the action row.',
  zh: { label: '视频简介与选集', description: '展开视频简介，完整显示分 P 和选集标题，按需精简视频操作栏。' },
  settings: {
    description: toggle('Expand video description', '展开视频简介'),
    titles: toggle('Wrap episode titles', '完整显示选集标题'),
    notes: toggle('Hide notes', '隐藏记笔记', false),
    share: toggle('Hide site share button', '隐藏站点分享按钮', false),
    comments: toggle('Hide the comment section', '隐藏评论区', false),
  },
  activate({ signal }, o) {
    const rules = [
      hide(
        o.notes && '.video-toolbar-container .video-note',
        o.share && '.video-toolbar-container .video-share-wrap, .video-toolbar-v1 .share-wrap',
        o.comments && '#commentapp, .video-container-v1 #comment, .video-container-v1 bili-comments',
      ),
      o.description &&
        `
        :is(.video-desc,.video-desc-v1,.video-desc-container) :is(.basic-desc-info,.desc-info-text,.desc-info,.desc-info-desc-module,.desc-info-text-con,.basic-desc-info-text){
          max-height:none!important;height:auto!important;-webkit-line-clamp:unset!important;white-space:pre-wrap!important;overflow:visible!important
        }
        :is(.video-desc,.video-desc-v1,.video-desc-container) :is(.toggle-btn,[report-id="abstract_spread"]){display:none!important}
      `,
      o.titles &&
        `
        :is(.video-pod,.multi-page-v1,.base-video-sections-v1) :is(.title,.part,.part-title,.episode-title,.stat-title,.video-pod__item,.clickitem,.simple-base-item,.single-p){
          height:auto!important;white-space:normal!important;overflow-wrap:anywhere!important;-webkit-line-clamp:unset!important
        }
      `,
    ];
    stylesheet(signal, rules.filter(Boolean).join(''));
  },
});

const popups = enhancement({
  ...siteDisplay,
  id: 'bilibili-player-popups',
  icon: 'hide',
  label: 'Hide player pop-ups',
  description: 'Remove prompts and interactive cards while keeping playback controls accessible.',
  zh: { label: '隐藏播放器弹窗', description: '按类型关闭一键三连提示、投票、评分、预约与视频卡片。' },
  settings: {
    follow: toggle('Like and follow prompts', '点赞、三连与关注引导'),
    polls: toggle('Polls and scores', '投票和评分'),
    cards: toggle('Related video cards', '关联视频卡片'),
    promos: toggle('Promotions and reminders', '推广、预约与活动'),
    title: toggle('Top title overlay', '顶部视频标题层', false),
  },
  activate({ signal }, o) {
    const selectors = [
      o.follow &&
        '.bpx-player-popup-follow, .bpx-player-popup-three, .bpx-player-popup-cyc, .bili-danmaku-x-guide, .bili-guide',
      o.polls &&
        '.bpx-player-popup-vote, .bpx-player-score, .bpx-player-qoeFeedback, .bili-danmaku-x-vote, .bili-danmaku-x-score, .bili-vote, .bili-score',
      o.cards && '.bpx-player-link, .bili-link, .bili-danmaku-x-link',
      o.promos &&
        '.bpx-player-reserve, .bpx-player-cmtime, .bpx-player-skipcard, .bili-danmaku-x-reserve, .bili-danmaku-x-cmtime, .bili-reserve, .bili-cmtime',
      o.title && '.bpx-player-top-wrap, .bilibili-player-video-top',
    ].filter(Boolean);
    if (selectors.length)
      stylesheet(
        signal,
        hide(
          `:is(#bilibili-player, #bilibiliPlayer, .bpx-player-container, .bpx-player-primary-area) :is(${selectors.join(',')})`,
        ),
      );
  },
});

const theme = enhancement({
  ...siteDisplay,
  hosts: [main, ...feeds],
  id: 'bilibili-theme',
  icon: 'moon',
  label: 'Reading theme',
  description: 'Darken the page and switch to slimmer scrollbars without altering video colors.',
  zh: { label: '深色阅读主题', description: '调整网页背景、正文与滚动条，保留视频、封面和图片原色。' },
  settings: {
    mode: choice('Dark appearance', '深色外观', [
      ['system', 'Follow system', '跟随系统'],
      ['always', 'Always', '始终'],
      ['never', 'Never', '关闭'],
    ]),
    slim: toggle('Slim scrollbars', '使用细滚动条'),
  },
  activate({ signal }, o) {
    const dark = `
      html:root, body {
        color-scheme:dark;
        --bg1:#16181d!important;--bg2:#20242b!important;--bg3:#282d36!important;--bg1_float:#20242b!important;
        --text1:#e5e9f0!important;--text2:#b8bfcc!important;--text3:#99a3b5!important;--line_regular:#343a45!important;--line_light:#292e37!important;
        background-color:var(--bg1)!important;color:var(--text1)!important
      }
      .bili-header__bar.slide-down, .bili-dyn-home--member, .bili-dyn-list__item, .bili-dyn-item,
      .video-container-v1, .bili-feed4, .video-pod, .bpx-player-sending-area, .video-toolbar-container, #commentapp {
        background-color:var(--bg1)!important;color:var(--text1)!important
      }
      .video-title, .bili-video-card__info--tit a, .bili-dyn-content__orig__desc, .bili-dyn-title__text {color:var(--text1)!important}
    `;
    stylesheet(
      signal,
      [
        o.mode === 'always' && dark,
        o.mode === 'system' && `@media (prefers-color-scheme:dark) { ${dark} }`,
        o.slim &&
          'html, .video-pod, .bui-collapse-body {scrollbar-width:thin} ::-webkit-scrollbar {width:7px;height:7px} ::-webkit-scrollbar-thumb {border-radius:6px;background:rgba(128,128,128,.45)}',
      ]
        .filter(Boolean)
        .join(''),
    );
  },
});

export const displayFeatures = [header, home, sidebar, reading, popups, theme];
