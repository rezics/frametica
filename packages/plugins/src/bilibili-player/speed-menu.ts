import { players, preferences, speedCommand, speedLimits, speedPresets } from '@frametica/contracts';
import { definePlugin } from '@frametica/core';
import { element, onNextFrame } from '../shared/dom';
import { icon } from '../shared/icons';

const styles = `
  [data-frametica-rate-menu] {
    --fm-bili-active: var(--brand_blue, #00aeec);
    max-height: min(42dvh, 360px); min-width: 98px;
    overflow-y: auto; overscroll-behavior: contain; scrollbar-width: thin;
  }
  [data-frametica-speed-display] { font-size: 0 !important; }
  [data-frametica-speed-display]::after { content: attr(data-frametica-speed-display); font-size: 14px; }
  [data-frametica-speeds] { position: relative; list-style: none; color: #fff; font-size: 13px; line-height: 1.35; }
  [data-frametica-speeds]:hover { background: rgba(255,255,255,.12); }
  [data-frametica-speeds] form { display: flex; align-items: center; padding: 4px 6px; }
  [data-frametica-speeds] button {
    display: grid; place-items: center; color: inherit; font: inherit; cursor: pointer;
    border: none; background: transparent; padding: 0; min-width: 23px; height: 32px;
  }
  [data-frametica-speeds] button[aria-pressed] { width: 100%; }
  [data-frametica-speeds] button[aria-pressed=true],
  [data-frametica-speeds] form button:hover { color: var(--fm-bili-active); }
  [data-frametica-speeds] button[aria-pressed]+button { position: absolute; top: 0; right: 0; color:#fffc; }
  [data-frametica-speeds] button[aria-pressed]+button:hover { color: var(--brand_pink,#ff6699); }
  @media (hover: hover) {
    [data-frametica-speeds]:not(:hover,:focus-within) button[aria-pressed]+button { opacity: 0; }
  }
  [data-frametica-speeds] input {
    width: 58px; flex: 1; background: #ffffff1c; color: #fff; font: inherit; text-align: center;
    border: 1px solid transparent; border-radius: 4px; padding: 3px 2px; box-sizing: border-box;
  }
  [data-frametica-speeds] input:focus { border-color: var(--fm-bili-active); outline: 0; }
  [data-frametica-speeds] input::placeholder { color: #fffb; }
  [data-frametica-speeds] [role=status] { display: block; max-width: 104px; white-space: normal; }
`;

function button(label: string, content: string) {
  const node = element('button', content);
  node.type = 'button';
  node.setAttribute('aria-label', label);
  node.title = label;
  return node;
}

export const bilibiliSpeedMenu = definePlugin({
  id: 'bilibili-speed-menu',
  requires: [players, speedCommand, speedPresets, preferences],
  activate(ctx) {
    const service = ctx.get(players);
    const settings = ctx.get(preferences);
    const apply = ctx.get(speedCommand);
    const presets = ctx.get(speedPresets);
    const style = element('style', styles);
    document.head.append(style);

    const extras = element('li');
    extras.dataset.frameticaSpeeds = '';
    const form = element('form');
    const input = element('input');
    input.type = 'number';
    input.required = true;
    input.min = String(speedLimits.min);
    input.max = String(speedLimits.max);
    input.step = '0.01';
    input.placeholder = '1.2';
    const add = button('Add speed', '');
    add.append(icon('plus', 16));
    add.type = 'submit';
    form.append(input, add);
    const status = element('span');
    status.setAttribute('role', 'status');
    extras.append(form, status);
    for (const event of ['click', 'keydown', 'keyup']) extras.addEventListener(event, (e) => e.stopPropagation());
    const chinese = () => settings.get().appearance.language === 'zh';
    let menu: HTMLElement | undefined;
    let display: HTMLElement | undefined;
    let rows: HTMLLIElement[] = [];
    let root: HTMLElement | undefined;
    let pending = false;
    let native = new Set<number>();
    let signature = '';
    async function persist(rate: number, remove: boolean) {
      if (pending) return;
      if (!remove && (native.has(rate) || presets.list().includes(rate))) {
        status.textContent = chinese() ? '已存在此倍速。' : 'Already listed.';
        return;
      }
      pending = true;
      add.disabled = true;
      try {
        if (remove) await presets.remove(rate);
        else await presets.add(rate);
        input.value = '';
        status.textContent = '';
      } catch {
        status.textContent = chinese() ? '保存失败。' : 'Could not save.';
      } finally {
        pending = false;
        add.disabled = false;
      }
    }
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      void persist(input.valueAsNumber, false);
    });

    function row(rate: number) {
      const entry = element('li');
      entry.dataset.frameticaSpeeds = '';
      entry.addEventListener('click', (e) => e.stopPropagation());
      const value = String(rate) + '×';
      const select = button(
        (chinese() ? '切换到 ' : 'Play at ') + value,
        (Number.isInteger(rate) ? rate.toFixed(1) : String(rate)) + 'x',
      );
      select.dataset.frameticaRate = String(rate);
      select.addEventListener('click', () => {
        const current = service.current();
        if (!current) return;
        try {
          apply(current.id, rate);
          status.textContent = '';
        } catch {
          status.textContent = chinese() ? '不支持此倍速。' : 'Unsupported speed.';
        }
      });
      const remove = button((chinese() ? '移除 ' : 'Remove ') + value, '');
      remove.append(icon('x', 13));
      remove.addEventListener('click', () => void persist(rate, true));
      entry.append(select, remove);
      return entry;
    }

    function detach() {
      extras.remove();
      for (const entry of rows) entry.remove();
      rows = [];
      display?.removeAttribute('data-frametica-speed-display');
      display = undefined;
      menu?.removeAttribute('data-frametica-rate-menu');
      menu = undefined;
    }

    function refresh() {
      const player = service.current();
      if (player?.root !== root) {
        observer.disconnect();
        root = player?.root;
        if (root) observer.observe(root, { childList: true, subtree: true });
      }
      const next =
        root?.querySelector<HTMLElement>(
          '.bpx-player-ctrl-playbackrate-menu, .bilibili-player-video-btn-speed-menu, .squirtle-speed-select-list',
        ) ?? undefined;
      if (menu !== next) {
        detach();
        menu = next;
      }
      if (!menu || !player) return;
      const items = [...menu.children]
        .filter((item) => !item.hasAttribute('data-frametica-speeds'))
        .map((node) => ({
          node,
          rate: Number.parseFloat(node.getAttribute('data-value') || node.textContent?.trim() || ''),
        }))
        .filter((item) => Number.isFinite(item.rate));
      native = new Set(items.map((item) => item.rate));
      const descending = (items[0]?.rate ?? 2) > (items.at(-1)?.rate ?? 1);
      const rates = presets
        .list()
        .filter((rate) => rate >= speedLimits.min && rate <= speedLimits.max && !native.has(rate))
        .sort((a, b) => (descending ? b - a : a - b));
      const key = JSON.stringify([rates, [...native], chinese()]);
      if (signature !== key || extras.parentElement !== menu || rows.some((item) => item.parentElement !== menu)) {
        signature = key;
        menu.querySelectorAll(':scope > [data-frametica-speeds]').forEach((node) => node.remove());
        input.setAttribute('aria-label', chinese() ? '新倍速' : 'New playback speed');
        add.title = chinese() ? '添加倍速' : 'Add speed';
        add.setAttribute('aria-label', add.title);
        menu.dataset.frameticaRateMenu = '';
        menu.prepend(extras);
        const container = menu;
        rows = rates.map((rate) => {
          const entry = row(rate);
          const next = items.find((item) => (descending ? item.rate < rate : item.rate > rate));
          container.insertBefore(entry, next?.node ?? null);
          return entry;
        });
      }
      for (const item of menu.querySelectorAll<HTMLElement>('[data-frametica-rate]')) {
        const state = String(Number(item.dataset.frameticaRate) === player.rate);
        if (item.getAttribute('aria-pressed') !== state) item.setAttribute('aria-pressed', state);
      }
      const name =
        root?.querySelector<HTMLElement>(
          '.bpx-player-ctrl-playbackrate-result, .bilibili-player-video-btn-speed-name, .squirtle-speed-select-result',
        ) ?? undefined;
      if (display !== name) {
        display?.removeAttribute('data-frametica-speed-display');
        display = name;
      }
      if (display) {
        const nativeRate = Number.parseFloat(display.textContent.trim()) || 1;
        if (nativeRate === player.rate) display.removeAttribute('data-frametica-speed-display');
        else if (display.dataset.frameticaSpeedDisplay !== String(player.rate) + 'x')
          display.dataset.frameticaSpeedDisplay = String(player.rate) + 'x';
      }
    }
    const schedule = onNextFrame(refresh, ctx.signal);
    const observer = new MutationObserver((records) => {
      if (!menu?.isConnected || records.some(({ target }) => menu?.contains(target) || display?.contains(target)))
        schedule();
    });
    ctx.onDispose(service.watch(schedule));
    ctx.onDispose(presets.watch(schedule));
    ctx.onDispose(() => {
      observer.disconnect();
      detach();
      style.remove();
    });
    refresh();
  },
});
