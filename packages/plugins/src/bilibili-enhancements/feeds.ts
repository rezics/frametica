import { enhancement, feeds, hide, keywords, main, numberField, stylesheet, terms, toggle } from './feature';
import { addCopyButton, postId } from './links';

// Infinite lists can append new cards or recycle already rendered nodes. Only revisit the affected cards.
function cards(signal: AbortSignal, selector: string, visit: (card: HTMLElement) => void) {
  const update = new MutationObserver((records) => {
    const pending = new Set<HTMLElement>();
    for (const record of records) {
      const parent = record.target instanceof Element ? record.target : record.target.parentElement;
      for (
        let card = parent?.closest<HTMLElement>(selector);
        card;
        card = card.parentElement?.closest<HTMLElement>(selector)
      )
        pending.add(card);
      for (const node of record.addedNodes) {
        if (!(node instanceof HTMLElement)) continue;
        if (node.matches(selector)) pending.add(node);
        for (const child of node.querySelectorAll<HTMLElement>(selector)) pending.add(child);
      }
    }
    for (const node of pending) if (node.isConnected) visit(node);
  });
  for (const item of document.querySelectorAll<HTMLElement>(selector)) visit(item);
  update.observe(document.body, {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
    attributeFilter: ['data-did', 'data-dynamic-id'],
  });
  signal.addEventListener('abort', () => update.disconnect(), { once: true });
}

const postSelector = '.bili-dyn-list__item, :not(.bili-dyn-list__item) > .bili-dyn-item';
const postFilter = enhancement({
  id: 'bilibili-feed-filter',
  icon: 'filter',
  group: 'feeds',
  hosts: feeds,
  permissions: ['page.read', 'page.style'],
  label: 'Filter posts',
  description: 'Hide posts by author, keyword or type. Enter one term per line or separate with commas.',
  zh: { label: '动态过滤', description: '按作者、关键词与内容类型过滤动态，支持换行和逗号分隔。' },
  settings: {
    words: keywords('Keywords', '过滤关键词'),
    authors: keywords('Creators', '屏蔽作者'),
    reposts: toggle('Hide reposts', '隐藏转发', false),
    lottery: toggle('Hide lotteries', '隐藏抽奖动态'),
    live: toggle('Hide livestream posts', '隐藏直播动态', false),
    shopping: toggle('Hide shopping posts', '隐藏带货动态', false),
  },
  activate({ signal }, o) {
    const words = terms(o.words);
    const authors = terms(o.authors);
    const marker = 'data-frametica-filtered-post';
    stylesheet(signal, hide('[' + marker + ']'));
    cards(signal, postSelector, (card) => {
      const author =
        card
          .querySelector('.bili-dyn-title__text, .bili-dyn-title__name, .user-name')
          ?.textContent.trim()
          .toLowerCase() ?? '';
      const body = card.querySelector('.bili-dyn-content,.bili-dyn-item__body') ?? card;
      const text = body.textContent.toLowerCase();
      const hidden =
        words.some((term) => text.includes(term)) ||
        authors.includes(author) ||
        (o.reposts &&
          Boolean(card.querySelector('.bili-dyn-content__orig,.bili-dyn-content.repost,.dyn-card-forward'))) ||
        (o.live && Boolean(card.querySelector('.bili-dyn-card-live, .dyn-card-live, .bili-dyn-card-live-rcmd'))) ||
        (o.lottery &&
          (text.includes('抽奖') || Boolean(card.querySelector('.bili-dyn-lottery,.dyn-lottery,.dyn-card-lottery')))) ||
        (o.shopping && Boolean(card.querySelector('.dyn-goods,.bili-dyn-card-goods,.dyn-card-goods')));
      card.toggleAttribute(marker, hidden);
    });
    signal.addEventListener(
      'abort',
      () => document.querySelectorAll('[' + marker + ']').forEach((node) => node.removeAttribute(marker)),
      { once: true },
    );
  },
});

const postLayout = enhancement({
  id: 'bilibili-feed-layout',
  icon: 'panels',
  group: 'feeds',
  hosts: feeds,
  permissions: ['page.style'],
  label: 'Feed layout',
  description: 'Show long posts in full and customize the feed columns and sidebar.',
  zh: { label: '动态排版', description: '完整显示长动态、调整正文宽度，隐藏热门话题、直播卡片与评论预览。' },
  settings: {
    expand: toggle('Expand long posts', '展开长动态'),
    width: numberField('Feed width (px)', '正文宽度（像素）', 640, 480, 1080, 20),
    preview: toggle('Hide comment previews', '隐藏评论预览'),
    hot: toggle('Hide trending and notices', '隐藏热搜和公告'),
    streams: toggle('Hide live sidebar', '隐藏正在直播', false),
    sticky: toggle('Pin sidebars', '固定侧栏', false),
  },
  activate({ signal }, o) {
    stylesheet(
      signal,
      [
        hide(
          o.preview && '.bili-dyn-item__interaction',
          o.streams && '.bili-dyn-home--member .bili-dyn-live-users',
          o.hot && '.bili-dyn-search-trendings,.bili-dyn-banner',
          o.expand &&
            '.bili-rich-text__content.folded ~ .bili-rich-text__action, .dyn-card-opus__summary.folded .dyn-card-opus__summary__action',
        ),
        `@media(min-width:1100px){.bili-dyn-home--member main, .bili-dyn-home--member .bili-dyn-home--member__main {width:min(${o.width}px,calc(100vw - 535px))!important}}`,
        o.sticky && '.bili-dyn-home--member aside {position:sticky!important;top:76px!important;align-self:flex-start}',
        o.expand &&
          '.bili-rich-text__content.folded, .dyn-card-opus__summary.folded .bili-ellipsis, .bili-dyn-card-video__title {max-height:none!important;height:auto!important;white-space:normal!important;-webkit-line-clamp:unset!important;display:block!important}',
      ]
        .filter(Boolean)
        .join(''),
    );
  },
});

const postActions = enhancement({
  id: 'bilibili-feed-actions',
  icon: 'share',
  localized: true,
  group: 'feeds',
  hosts: feeds,
  permissions: ['page.read', 'page.modify', 'clipboard.write'],
  label: 'Post actions',
  description: 'Copy post links from the action row and select text without opening details.',
  zh: { label: '动态操作', description: '在动态下方复制链接，点正文不再跳转详情，按 Ctrl 或 ⌘ 可正常跳转。' },
  settings: {
    copy: toggle('Add a copy link action', '显示复制链接'),
    text: toggle('Select text without opening details', '点击正文不跳转详情'),
  },
  activate({ signal }, o, zh) {
    if (o.copy) {
      cards(signal, postSelector, (post) => {
        const actions = post.querySelector('.bili-dyn-item__footer,.bili-dyn-item__action,.bili-dyn-actions');
        if (!actions) return;
        const id = postId(post);
        if (!id) return;
        addCopyButton(actions, 'post', () => 'https://t.bilibili.com/' + (postId(post) ?? id), zh);
      });
      signal.addEventListener(
        'abort',
        () => document.querySelectorAll('[data-frametica-copy="post"]').forEach((btn) => btn.remove()),
        { once: true },
      );
    }
    if (o.text) {
      stylesheet(
        signal,
        '.bili-dyn-item .bili-rich-text__content, .bili-dyn-item .dyn-card-opus__summary {cursor:text!important;user-select:text!important}',
      );
      document.addEventListener(
        'click',
        (event) => {
          const target = event.target;
          if (
            !(target instanceof Element) ||
            event.ctrlKey ||
            event.metaKey ||
            target.closest('a,button,img,video,[role="button"]')
          )
            return;
          if (target.closest('.bili-dyn-item .bili-rich-text__content, .bili-dyn-item .dyn-card-opus__summary'))
            event.stopPropagation();
        },
        { capture: true, signal },
      );
    }
  },
});

const videoFilter = enhancement({
  id: 'bilibili-video-filter',
  icon: 'hide',
  group: 'display',
  hosts: [main],
  permissions: ['page.read', 'page.style'],
  label: 'Filter recommendations',
  description: 'Hide homepage and sidebar videos by title or creator. Separate terms with commas or line breaks.',
  zh: { label: '过滤推荐视频', description: '按标题关键词或 UP 主名称隐藏首页和播放页推荐，支持换行与逗号分隔。' },
  settings: {
    titles: keywords('Title keywords', '标题关键词'),
    authors: keywords('Creators', '屏蔽 UP 主'),
  },
  activate({ signal }, o) {
    const titles = terms(o.titles);
    const authors = terms(o.authors);
    if (!titles.length && !authors.length) return;
    const marker = 'data-frametica-filtered-video';
    stylesheet(signal, hide('[' + marker + ']'));
    cards(signal, '.feed-card, .bili-video-card, .video-page-card-small, #reco_list .video-page-card', (card) => {
      const title =
        card.querySelector('.bili-video-card__info--tit,.title,.video-title')?.textContent.toLowerCase() ?? '';
      const author =
        card
          .querySelector('.bili-video-card__info--author,.upname .name,.upname,.up-name')
          ?.textContent.trim()
          .toLowerCase() ?? '';
      card.toggleAttribute(marker, titles.some((word) => title.includes(word)) || authors.includes(author));
    });
    signal.addEventListener(
      'abort',
      () => document.querySelectorAll('[' + marker + ']').forEach((node) => node.removeAttribute(marker)),
      { once: true },
    );
  },
});

export const feedFeatures = [postFilter, postLayout, postActions, videoFilter];
