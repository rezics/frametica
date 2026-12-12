import { players } from '@frametica/contracts';
import {
  choice,
  enhancement,
  hide,
  keywords,
  main,
  numberField,
  stylesheet,
  terms,
  toggle,
  videoElement,
  watchPlayer,
  whenReady,
} from './feature';

const controls = enhancement({
  id: 'bilibili-danmaku',
  icon: 'messages',
  hosts: [main],
  group: 'danmaku',
  label: 'Danmaku defaults',
  description: 'Set the initial bullet comments switch, opacity and list expansion for each video.',
  zh: { label: '弹幕默认状态', description: '设置初始弹幕开关、透明度、特殊弹幕显示和列表展开方式。' },
  permissions: ['player.control', 'page.style'],
  requires: [players],
  settings: {
    mode: choice('Initial state', '初始弹幕状态', [
      ['off', 'Off', '关闭'],
      ['on', 'On', '开启'],
      ['site', 'Site default', '跟随网站'],
    ]),
    opacity: numberField('Opacity (%)', '弹幕不透明度 (%)', 100, 0, 100, 5),
    special: toggle('Hide advanced and scripted danmaku', '隐藏高级弹幕与 BAS 弹幕', false),
    expand: toggle('Expand the danmaku list', '展开弹幕列表', false),
  },
  activate(ctx, o) {
    stylesheet(
      ctx.signal,
      [
        o.special &&
          hide(
            '.bpx-player-bas-dm-wrap,.bpx-player-adv-dm-wrap,.bilibili-player-video-bas-danmaku,.bilibili-player-video-adv-danmaku',
          ),
        o.opacity !== 100 &&
          '.bpx-player-row-dm-wrap,.bilibili-player-video-danmaku {opacity:' + o.opacity / 100 + '!important}',
      ]
        .filter(Boolean)
        .join(''),
    );
    watchPlayer(ctx, (player, signal) => {
      if (o.mode !== 'site')
        whenReady(signal, () => {
          const input = player.root.querySelector<HTMLInputElement>(
            '.bpx-player-dm-switch input[type="checkbox"], .bilibili-player-video-danmaku-switch input',
          );
          if (!input || input.disabled) return false;
          if (input.checked !== (o.mode === 'on') || input.indeterminate) {
            input.indeterminate = false;
            input.checked = o.mode === 'on';
            input.dispatchEvent(new Event('change', { bubbles: true }));
          }
          return true;
        });
      if (o.expand)
        whenReady(signal, () => {
          const panel = document.querySelector(
            '.bpx-player-dm-wrap .bui-collapse-wrap, .bui-collapse-wrap:has(.bui-collapse-header)',
          );
          if (!panel) return false;
          const button = panel.querySelector<HTMLElement>('.bui-collapse-header');
          if (!button || (!panel.closest('.bpx-player-dm-wrap') && !button.textContent.includes('弹幕'))) return false;
          if (panel.classList.contains('bui-collapse-wrap-folded') || button.getAttribute('aria-expanded') === 'false')
            button.click();
          return true;
        });
    });
  },
});

const rendered = '.bili-danmaku-x-dm, .bili-dm, .b-danmaku';
const matched = 'data-frametica-dm-time';
const blocked = 'data-frametica-dm-hidden';

function seekTarget(text: string) {
  const parts = text.match(/(?:^|[^\d:：])(?:(\d{1,2})[:：])?([0-5]?\d)[:：]([0-5]\d)(?![\d:：])/);
  if (parts) return Number(parts[1] ?? 0) * 3600 + Number(parts[2]) * 60 + Number(parts[3]);
}

const filter = enhancement({
  id: 'bilibili-danmaku-filter',
  icon: 'filter',
  hosts: [main],
  group: 'danmaku',
  label: 'Filter and jump from danmaku',
  description: 'Click timestamps in on-screen comments to seek. Filter keywords and duplicates in DOM rendering mode.',
  zh: {
    label: '弹幕过滤与空降',
    description: '点击屏幕弹幕中的时间戳跳转。支持关键词过滤和重复弹幕去重，适用于 DOM 渲染模式。',
  },
  permissions: ['player.control', 'page.read', 'page.style'],
  requires: [players],
  settings: {
    jump: toggle('Jump from timestamps', '启用时间戳空降'),
    words: keywords('Muted terms (one per line)', '过滤关键词（每行一个）'),
    seconds: numberField('Suppress repeats for (seconds, 0 disables)', '去重间隔（秒，0 关闭）', 5, 0, 60),
  },
  activate(ctx, o) {
    const skip = terms(o.words);
    stylesheet(
      ctx.signal,
      '[' +
        matched +
        '] {cursor:pointer!important;pointer-events:auto!important;text-decoration:underline!important;text-underline-offset:3px} [' +
        blocked +
        ']{visibility:hidden!important;pointer-events:none!important}',
    );
    watchPlayer(ctx, (player, signal) => {
      const seen = new Map<string, { time: number; item: WeakRef<Element> }>();
      const video = videoElement(player);
      const update = (item: Element) => {
        const text = item.textContent.trim().toLowerCase();
        const target = o.jump ? seekTarget(text) : undefined;
        if (target !== undefined && (!video || !Number.isFinite(video.duration) || target <= video.duration))
          item.setAttribute(matched, String(target));
        else item.removeAttribute(matched);
        const now = performance.now();
        const previous = seen.get(text);
        const hidden =
          skip.some((word) => text.includes(word)) ||
          Boolean(o.seconds && previous && previous.item.deref() !== item && now - previous.time < o.seconds * 1000);
        item.toggleAttribute(blocked, hidden);
        if (o.seconds && !hidden && text) {
          seen.delete(text);
          if (seen.size >= 512) seen.delete(seen.keys().next().value ?? '');
          seen.set(text, { time: now, item: new WeakRef(item) });
        }
      };
      const monitor = new MutationObserver((records) => {
        const pending = new Set<Element>();
        for (const record of records) {
          const target = record.target instanceof Element ? record.target : record.target.parentElement;
          const parent = target?.closest(rendered);
          if (parent) pending.add(parent);
          for (const node of record.addedNodes) {
            if (!(node instanceof Element)) continue;
            if (node.matches(rendered)) pending.add(node);
            for (const child of node.querySelectorAll(rendered)) pending.add(child);
          }
        }
        for (const node of pending) if (node.isConnected) update(node);
      });
      for (const item of player.root.querySelectorAll(rendered)) update(item);
      monitor.observe(player.root, { childList: true, subtree: true, characterData: true });
      if (o.jump)
        player.root.addEventListener(
          'click',
          (event) => {
            if (!(event.target instanceof Element)) return;
            const item = event.target.closest('[' + matched + ']');
            if (!item || !item.matches(rendered)) return;
            const seconds = seekTarget(item.textContent);
            if (seconds === undefined || item.getAttribute(matched) !== String(seconds)) return;
            event.preventDefault();
            event.stopImmediatePropagation();
            player.seek(seconds);
          },
          { capture: true, signal },
        );
      player.element.addEventListener('seeking', () => seen.clear(), { signal });
      signal.addEventListener(
        'abort',
        () => {
          monitor.disconnect();
          for (const item of player.root.querySelectorAll(rendered)) {
            item.removeAttribute(matched);
            item.removeAttribute(blocked);
          }
        },
        { once: true },
      );
    });
  },
});

export const danmakuFeatures = [controls, filter];

interface RequestOptions {
  method: 'GET';
  url: string;
  responseType: 'arraybuffer';
  timeout: number;
  anonymous: true;
  onload(result: { status: number; response: ArrayBuffer }): void;
  onerror(): void;
  ontimeout(): void;
  onabort(): void;
}
declare const GM_xmlhttpRequest: ((options: RequestOptions) => { abort(): void }) | undefined;

async function readArchive(cid: string, signal: AbortSignal) {
  if (!/^\d+$/.test(cid)) throw new Error('Invalid video part.');
  const url = 'https://api.bilibili.com/x/v1/dm/list.so?oid=' + cid;
  const request = new AbortController();
  const stop = () => request.abort();
  signal.throwIfAborted();
  signal.addEventListener('abort', stop, { once: true });
  const timer = window.setTimeout(stop, 12_000);
  try {
    const response = await fetch(url, { signal: request.signal, credentials: 'omit', redirect: 'error' }).catch(
      (error: unknown) => {
        if (request.signal.aborted || typeof GM_xmlhttpRequest !== 'function') throw error;
        // The XML endpoint does not consistently return cross-origin response headers.
        const get = GM_xmlhttpRequest;
        return new Promise<Response>((resolve, reject) => {
          const fail = () => reject(new Error('Danmaku unavailable.'));
          const task = get({
            method: 'GET',
            url,
            responseType: 'arraybuffer',
            timeout: 10_000,
            anonymous: true,
            onload({ status, response: body }) {
              if (status !== 200) return fail();
              resolve(new Response(body));
            },
            onerror: fail,
            ontimeout: fail,
            onabort: fail,
          });
          request.signal.addEventListener(
            'abort',
            () => {
              task.abort();
              fail();
            },
            { once: true },
          );
        });
      },
    );
    if (!response.ok) throw new Error('Danmaku unavailable.');
    const bytes = await response.arrayBuffer();
    if (bytes.byteLength > 12_000_000) throw new Error('Danmaku list is too large.');
    const buffer = new TextDecoder().decode(bytes);
    if (buffer.trimStart().startsWith('<')) return buffer;
    const stream = new Response(bytes).body;
    if (!stream) throw new Error('Missing danmaku response.');
    let total = 0;
    const decompressed = stream.pipeThrough(new DecompressionStream('deflate-raw'), { signal: request.signal });
    return await new Response(
      decompressed.pipeThrough(
        new TransformStream<Uint8Array, Uint8Array>({
          transform(chunk, controller) {
            total += chunk.byteLength;
            if (total > 12_000_000) throw new Error('Danmaku list is too large.');
            controller.enqueue(chunk);
          },
        }),
      ),
    ).text();
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', stop);
  }
}

export interface BulletComment {
  time: number;
  mode: number;
  color: number;
  text: string;
}

export async function getDanmaku(cid: string, signal: AbortSignal) {
  const xml = await readArchive(cid, signal);
  signal.throwIfAborted();
  if (xml.length > 12_000_000 || /<!DOCTYPE/i.test(xml)) throw new Error('Invalid danmaku response.');
  const document = new DOMParser().parseFromString(xml, 'application/xml');
  if (document.documentElement.nodeName !== 'i' || document.querySelector('parsererror'))
    throw new Error('Invalid danmaku XML.');
  const entries: BulletComment[] = [];
  for (const item of document.querySelectorAll('i > d[p]')) {
    const [seconds, mode, , color] = (item.getAttribute('p') ?? '').split(',');
    const time = Number(seconds);
    if (!seconds || !Number.isFinite(time) || time < 0 || !item.textContent.trim()) continue;
    entries.push({
      time,
      mode: Number(mode) || 1,
      color: Number.isInteger(Number(color)) ? Number(color) & 0xffffff : 0xffffff,
      text: item.textContent,
    });
  }
  entries.sort((a, b) => a.time - b.time);
  return { xml, entries };
}

export function timestamp(seconds: number) {
  const rounded = Math.floor(seconds);
  return [Math.floor(rounded / 3600), Math.floor(rounded / 60) % 60, rounded % 60]
    .map((value) => String(value).padStart(2, '0'))
    .join(':');
}

function assTime(seconds: number) {
  const units = Math.round(seconds * 100);
  return timestamp(units / 100) + '.' + String(units % 100).padStart(2, '0');
}

// Use separate rows for scrolling and fixed comments and keep motion speed constant.
export function toAss(entries: readonly BulletComment[]) {
  const rows = new Map<string, number[]>();
  const lines = [
    '[Script Info]',
    'ScriptType: v4.00+',
    'PlayResX: 1920',
    'PlayResY: 1080',
    '',
    '[V4+ Styles]',
    'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
    'Style: Danmaku,Microsoft YaHei,40,&H00FFFFFF,&H00FFFFFF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,1.5,0,7,0,0,0,1',
    '',
    '[Events]',
    'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
  ];
  for (const item of entries) {
    const fixed = item.mode === 4 || item.mode === 5;
    const laneKey = fixed ? String(item.mode) : 'slide';
    const available = rows.get(laneKey) ?? Array<number>(fixed ? 3 : 15).fill(0);
    rows.set(laneKey, available);
    const row = available.indexOf(Math.min(...available));
    const width = Math.max(40, Array.from(item.text).length * 40);
    const duration = fixed ? 4 : (1920 + width) / 280;
    available[row] = item.time + (fixed ? duration : (width + 40) / 280);
    const y = fixed ? (item.mode === 4 ? 1030 - row * 50 : row * 50) : 155 + row * 50;
    const position = fixed ? '\\an8\\pos(960,' + y + ')' : '\\move(1920,' + y + ',-' + width + ',' + y + ')';
    const rgb = item.color.toString(16).padStart(6, '0');
    const bgr = rgb.slice(4) + rgb.slice(2, 4) + rgb.slice(0, 2);
    const text = item.text.replaceAll('\\', '＼').replaceAll('{', '｛').replaceAll('}', '｝').replace(/\s+/g, ' ');
    lines.push(
      'Dialogue: 0,' +
        assTime(item.time) +
        ',' +
        assTime(item.time + duration) +
        ',Danmaku,,0,0,0,,{' +
        position +
        '\\c&H' +
        bgr +
        '&}' +
        text,
    );
  }
  return lines.join('\r\n');
}
