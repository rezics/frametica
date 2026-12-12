import { onNextFrame } from '../shared/dom';
import { enhancement, feeds, hide, keywords, main, stylesheet, terms, toggle } from './feature';
import { addCopyButton, replyLink } from './links';

const renderers =
  'bili-comment-thread-renderer, bili-comment-reply-renderer, .reply-item, .sub-reply-item, .reply-wrap[data-id]';
const hosts = [
  'bili-comments',
  'bili-comments-header-renderer',
  'bili-comment-renderer',
  'bili-comment-replies-renderer',
  'bili-comment-user-info',
  'bili-rich-text',
  'bili-comment-action-buttons-renderer',
  'bili-comment-thread-renderer',
  'bili-comment-reply-renderer',
].join(',');
const marker = 'data-frametica-comment-filtered';
const control = '[data-frametica-copy="reply"]';

interface CommentData {
  rpid_str?: string;
  content?: { message?: string };
  member?: { uname?: string };
}

function readComment(node: HTMLElement) {
  const properties = node as HTMLElement & {
    __data?: CommentData;
    _vnode?: { props?: { reply?: CommentData; subReply?: CommentData } };
  };
  const data = properties.__data ?? properties._vnode?.props?.reply ?? properties._vnode?.props?.subReply;
  const root = node.shadowRoot ?? node;
  const id = data?.rpid_str ?? node.dataset.rpid ?? node.dataset.id ?? node.id.replace(/^reply/, '');
  const text =
    data?.content?.message ??
    root.querySelector('.reply-content, .sub-reply-content, .text')?.textContent ??
    root.querySelector('bili-rich-text')?.shadowRoot?.querySelector('#contents')?.textContent;
  const author = data?.member?.uname ?? root.querySelector('.user-name, .sub-user-name')?.textContent;
  return {
    id: /^\d{1,22}$/.test(id) ? id : undefined,
    text: text?.toLowerCase() ?? '',
    author: author?.trim().toLowerCase() ?? '',
  };
}

function owner(node: Element) {
  let candidate: Element = node;
  for (;;) {
    const item = candidate.closest<HTMLElement>(renderers);
    if (item) return item;
    const parent = candidate.getRootNode();
    if (!(parent instanceof ShadowRoot)) return;
    candidate = parent.host;
  }
}

function cleanup(root: ParentNode) {
  root.querySelectorAll(control).forEach((button) => button.remove());
  root.querySelectorAll('[' + marker + ']').forEach((node) => node.removeAttribute(marker));
}

// Observe open comment shadow trees only. Leave the page's custom element and attachShadow APIs untouched.
function comments(
  signal: AbortSignal,
  css: string,
  filter: (data: ReturnType<typeof readComment>) => boolean,
  copy: boolean,
  zh: boolean,
) {
  const roots = new Map<ShadowRoot, HTMLStyleElement>();
  const pending = new Set<Element>();
  const awaitingRoot = new Map<HTMLElement, number>();
  let retry = 0;
  const targets = [hosts, renderers, '.reply-info', '.sub-reply-info', '.reply-action'].join(',');
  // Upgrading a custom element can attach its shadow root without a light-DOM mutation.
  function checkHosts() {
    retry = 0;
    for (const [host, deadline] of awaitingRoot) {
      if (host.shadowRoot || !host.isConnected || performance.now() > deadline) awaitingRoot.delete(host);
      if (host.shadowRoot) visit(host);
    }
    if (awaitingRoot.size) retry = window.setTimeout(checkHosts, 400);
  }
  function visit(node: Element) {
    if (!(node instanceof HTMLElement) || !node.isConnected) return;
    const root = node.shadowRoot;
    if (!root && node.matches(hosts) && !awaitingRoot.has(node)) {
      awaitingRoot.set(node, performance.now() + 8_000);
      if (!retry) retry = window.setTimeout(checkHosts, 120);
    }
    if (root && node.matches(hosts) && !roots.has(root)) {
      const style = document.createElement('style');
      style.textContent = css;
      root.append(style);
      roots.set(root, style);
      observe(root);
      for (const item of root.querySelectorAll(targets)) visit(item);
    }
    if (node.matches(renderers)) node.toggleAttribute(marker, filter(readComment(node)));
    if (
      copy &&
      (node.matches('.reply-info,.sub-reply-info,.reply-action') ||
        (root && node.matches('bili-comment-action-buttons-renderer')))
    ) {
      const item = owner(node);
      const id = item && readComment(item).id;
      if (!id || !item) return;
      const buttons = root?.querySelector('#container, #action-buttons') ?? root ?? node;
      addCopyButton(buttons, 'reply', () => replyLink(item, readComment(item).id ?? id), zh);
    }
  }
  const flush = onNextFrame(() => {
    for (const [root, style] of roots) {
      if (root.host.isConnected) continue;
      style.remove();
      cleanup(root);
      roots.delete(root);
    }
    for (const node of pending) visit(node);
    pending.clear();
  }, signal);
  const observer = new MutationObserver((records) => {
    let removed = false;
    for (const record of records) {
      const parent =
        record.target instanceof ShadowRoot
          ? record.target.host
          : record.target instanceof Element
            ? record.target
            : record.target.parentElement;
      const item = parent && owner(parent);
      if (item) pending.add(item);
      for (const node of record.addedNodes) {
        if (!(node instanceof Element)) continue;
        if (node.matches(targets)) pending.add(node);
        for (const match of node.querySelectorAll(targets)) pending.add(match);
      }
      if (!removed && roots.size)
        removed = Array.from(record.removedNodes).some(
          (node) => node instanceof Element && (node.matches(hosts) || node.querySelector(hosts)),
        );
    }
    if (pending.size || removed) flush();
  });
  function observe(root: Node) {
    observer.observe(root, { subtree: true, childList: true, characterData: true });
  }
  observe(document.body);
  for (const node of document.querySelectorAll(targets)) visit(node);
  signal.addEventListener(
    'abort',
    () => {
      observer.disconnect();
      window.clearTimeout(retry);
      awaitingRoot.clear();
      pending.clear();
      for (const [root, style] of roots) {
        style.remove();
        cleanup(root);
      }
      roots.clear();
      cleanup(document);
    },
    { once: true },
  );
}

const commentOptions = enhancement({
  id: 'bilibili-comments',
  icon: 'message',
  localized: true,
  hosts: [main, ...feeds],
  group: 'comments',
  label: 'Comment tools',
  description: 'Filter comments, copy reply links, simplify badges and remove search highlights.',
  zh: {
    label: '评论区增强',
    description: '按作者或关键词过滤评论，复制评论链接，隐藏勋章和搜索高亮。列表支持换行和逗号分隔。',
  },
  permissions: ['page.read', 'page.modify', 'page.style', 'clipboard.write'],
  settings: {
    copy: toggle('Copy reply links', '添加复制评论链接'),
    search: toggle('Disable search links', '禁用评论区搜索词'),
    badges: toggle('Hide levels, badges and decorations', '隐藏用户等级、粉丝勋章和装饰'),
    notices: toggle('Hide event notices', '隐藏活动公告'),
    words: keywords('Hide replies containing', '过滤关键词'),
    authors: keywords('Muted authors', '屏蔽作者'),
  },
  activate({ signal }, o, zh) {
    const termsToSkip = terms(o.words);
    const muted = terms(o.authors);
    const search = '.jump-link.search-word, .icon.search-word, .search-word, a[href*="search.bilibili.com"]';
    const css = hide(
      '[' + marker + ']',
      o.badges &&
        'bili-comment-user-medal, bili-comment-user-sailing-card, #user-level, .reply-item :is(.user-level, .fan-badge, .user-sailing, .sailing)',
      o.notices && 'bili-comments-notice, .reply-notice, .comment-notice',
    );
    stylesheet(
      signal,
      css +
        (o.search
          ? `.reply-item :is(${search}){color:inherit!important;text-decoration:none!important;cursor:text!important}`
          : ''),
    );
    if (o.search) {
      document.addEventListener(
        'click',
        (event) => {
          const path = event.composedPath();
          if (
            path.some((node) => node instanceof Element && node.matches(renderers)) &&
            path.some((node) => node instanceof Element && node.matches(search))
          ) {
            event.preventDefault();
            event.stopImmediatePropagation();
          }
        },
        { signal, capture: true },
      );
    }
    comments(
      signal,
      css +
        (o.search
          ? `:host(bili-rich-text) :is(${search}) {color:inherit!important;text-decoration:none!important;cursor:text!important}`
          : ''),
      (data) => muted.includes(data.author) || termsToSkip.some((term) => data.text.includes(term)),
      o.copy,
      zh,
    );
  },
});

export const commentFeatures = [commentOptions];
