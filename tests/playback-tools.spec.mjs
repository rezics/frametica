import { expect, test as base } from '@playwright/test';
import { fileURLToPath } from 'node:url';

const asset = (file) => fileURLToPath(new URL(file, import.meta.url));
const sites = {
  default: 'https://frametica.test/',
  youtube: 'https://www.youtube.com/watch?v=AAAAAAAAAAA',
  bilibili: 'https://www.bilibili.com/video/BV1fa411b7G3/',
};
const test = base.extend({
  checkErrors: [
    async ({ page }, use) => {
      const errors = [];
      page.on('pageerror', (error) => errors.push(error.message));
      page.on('console', (message) => {
        if (message.type() === 'error' && message.text().includes('[Frametica]')) errors.push(message.text());
      });
      await use();
      expect(errors).toEqual([]);
    },
    { auto: true },
  ],
});

const button = (parent, name) => parent.getByRole('button', { name, exact: true });
const dialog = (page, name) => page.getByRole('dialog', { name, exact: true });
const settingsKey = 'frametica:default:settings:v1';

async function mount(page, ids, site = 'default', options = {}) {
  await page.route('**/*', (route) => {
    const request = route.request();
    if (request.resourceType() === 'document') {
      if (site === 'bilibili')
        return route.fulfill({
          contentType: 'text/html',
          body: '<!doctype html><html lang="zh"><body><video id="preview" muted></video><div id="bilibili-player"><div class="bpx-player-container" data-screen="normal"><div class="bpx-player-video-wrap"><video class="main" width="480" src="/test-video.webm" muted></video></div></div></div></body></html>',
        });
      return route.fulfill({ path: asset('./fixtures/player.html') });
    }
    if (request.url().endsWith('test-video.webm'))
      return route.fulfill({ path: asset('./fixtures/test-video.webm'), contentType: 'video/webm' });
    return route.abort();
  });
  await page.goto(sites[site]);
  await page.evaluate(
    ({ ids, site, options }) => {
      window.GM_registerMenuCommand = (name, open) => {
        if (name === 'Frametica settings' || name === 'Frametica 设置') window.openManager = open;
        return name;
      };
      localStorage.setItem(
        'frametica:' + site + ':settings:v1',
        JSON.stringify({ enabled: Object.fromEntries(ids.map((id) => [id, true])), options }),
      );
    },
    { ids, site, options },
  );
  const filename = site === 'default' ? 'frametica' : 'frametica.' + site;
  await page.addScriptTag({ path: asset('../dist/' + filename + '.user.js') });
  await expect(page.locator('html')).toHaveAttribute('data-frametica-active', site);
  return page.locator(site === 'bilibili' ? 'video.main' : 'video');
}
async function manager(page, title = 'Frametica settings') {
  await page.evaluate(() => window.openManager());
  const modal = dialog(page, title);
  await expect(modal).toBeVisible();
  return modal;
}
async function open(page, name, chinese = false) {
  await button(page, chinese ? 'Frametica 工具' : 'Frametica tools').click();
  await button(page, name).click();
  return dialog(page, name);
}
async function mockVideo(video) {
  await video.evaluate((element) => {
    // An explicitly seekable fixture makes very short frame and loop intervals deterministic.
    let time = 2;
    element.pauses = 0;
    Object.defineProperties(element, {
      duration: { value: 120 },
      seekable: { configurable: true, value: { length: 1, start: () => 0, end: () => 120 } },
      paused: { value: true },
      seeking: { value: false },
      currentTime: {
        get: () => time,
        set: (value) => {
          time = value;
        },
      },
      pause: { value: () => element.pauses++ },
    });
  });
}
async function seek(video, seconds) {
  await video.evaluate((element, time) => {
    element.currentTime = time;
    element.dispatchEvent(new Event('timeupdate'));
  }, seconds);
}

test('picture adjustments install on demand, preserve site styles and release them on uninstall', async ({ page }) => {
  const video = await mount(page, []);
  await video.evaluate((element) => element.style.setProperty('filter', 'contrast(0.8)', 'important'));
  let settings = await manager(page);
  await button(settings, 'Plugin library').click();
  await settings.getByRole('searchbox').fill('Picture adjustments');
  await button(settings, 'Picture adjustments').click();
  await button(settings, 'Install').click();
  const review = page.getByRole('dialog', { name: /Install · Picture adjustments/ });
  await button(review, 'Install').click();
  await expect(settings.getByRole('switch', { name: 'Picture adjustments' })).toBeChecked();
  await button(settings, 'Close settings').click();
  const panel = await open(page, 'Picture adjustments');
  await button(panel, 'Mirror horizontally').click();
  await panel.getByRole('slider', { name: 'Brightness' }).press('ArrowRight');
  await expect(video).toHaveCSS('scale', '-1 1');
  await expect(video).toHaveCSS('filter', /contrast\(0.8\).*brightness\(1.01\)/);
  await button(panel, 'Rotate right').click();
  await expect(video).toHaveCSS('rotate', '90deg');
  await button(panel, 'Move to left').click();
  expect((await panel.boundingBox()).x).toBeLessThan(60);
  await page.keyboard.press('Escape');
  await expect(panel).toHaveCount(0);
  await expect(video).toHaveCSS('rotate', '90deg');
  settings = await manager(page);
  await button(settings, 'Installed').click();
  await settings.getByRole('searchbox').fill('Picture adjustments');
  await button(settings, 'Picture adjustments').click();
  await button(settings, 'Uninstall').click();
  await button(dialog(page, 'Picture adjustments'), 'Uninstall').click();
  await expect(video).toHaveCSS('rotate', 'none');
  await expect(video).toHaveCSS('scale', 'none');
  await expect(video).toHaveCSS('filter', 'contrast(0.8)');
  expect(await video.evaluate((element) => element.style.getPropertyPriority('filter'))).toBe('important');
});

test('Chinese picture controls follow the Bilibili player and clear when its media changes', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 370 });
  const video = await mount(page, ['video-transform'], 'bilibili');
  const panel = await open(page, '画面调整', true);
  await expect(panel).toBeInViewport({ ratio: 1 });
  expect(await panel.evaluate((element) => element.scrollWidth === element.clientWidth)).toBe(true);
  await expect(page.locator('[data-frametica-modal="playback-tools"]')).toHaveAttribute('data-skin', 'bilibili');
  await button(panel, '垂直镜像').click();
  await panel.getByRole('slider', { name: '缩放' }).press('ArrowRight');
  await expect(video).toHaveCSS('scale', '1.05 -1.05');
  await expect(page.locator('#preview')).toHaveCSS('scale', 'none');
  await button(panel, '还原画面').click();
  await expect(video).toHaveCSS('scale', 'none');
  await button(panel, '向左旋转').click();
  await expect(video).toHaveCSS('rotate', '270deg');
  await page.evaluate(() => {
    history.pushState({}, '', '?p=2');
    document.body.append(document.createElement('div'));
  });
  await expect(panel).toHaveCount(0);
  await expect(video).toHaveCSS('rotate', 'none');
});

test('A–B markers work from the keyboard, loop after dismissal and stop on request', async ({ page }) => {
  const video = await mount(page, ['ab-loop']);
  await mockVideo(video);
  await page.keyboard.press('Alt+[');
  await seek(video, 4);
  await page.keyboard.press('Alt+]');
  await expect(video).toHaveJSProperty('currentTime', 2);
  const panel = await open(page, 'A–B loop');
  await expect(button(panel, 'Stop loop')).toBeVisible();
  await button(panel, 'Close').click();
  await seek(video, 3.99);
  await expect(video).toHaveJSProperty('currentTime', 3.99);
  await seek(video, 4.1);
  await expect(video).toHaveJSProperty('currentTime', 2);
  await open(page, 'A–B loop');
  await button(panel, 'Stop loop').click();
  await seek(video, 5);
  await expect(video).toHaveJSProperty('currentTime', 5);
  await button(panel, 'Set A').click();
  await button(panel, 'Set B').click();
  await expect(panel.getByRole('alert')).toContainText('0.05');
  await button(panel, 'Clear points').click();
  await expect(button(panel, 'Start loop')).toBeDisabled();
});

test('Bilibili lists the installed tools’ keyboard actions in Chinese', async ({ page }) => {
  await mount(page, ['ab-loop', 'frame-step', 'picture-in-picture', 'speed-chooser'], 'bilibili');
  const settings = await manager(page, 'Frametica 设置');
  await button(settings, '快捷键').click();
  for (const label of ['标记循环起点', '下一帧', '开关画中画', '上一个倍速预设']) {
    await expect(settings.getByRole('switch', { name: '启用「' + label + '」快捷键' })).toBeChecked();
  }
});

test('native HTML5 playback repeats a marked interval and switching tools keeps the loop alive', async ({ page }) => {
  const video = await mount(page, ['ab-loop', 'frame-step']);
  // Playwright route.fulfill does not serve byte ranges. A blob URL gives Chrome a seekable resource.
  await video.evaluate(async (element) => {
    element.src = URL.createObjectURL(await (await fetch(element.src)).blob());
    await new Promise((resolve) => element.addEventListener('loadeddata', resolve, { once: true }));
  });
  const panel = await open(page, 'A–B loop');
  await button(panel, 'Set A').click();
  await video.evaluate((element) => {
    element.currentTime = 0.75;
  });
  await expect(video).toHaveJSProperty('seeking', false);
  await button(panel, 'Set B').click();
  await expect(button(panel, 'Stop loop')).toBeVisible();
  await expect(video).toHaveJSProperty('seeking', false);
  await open(page, 'Frame step');
  await expect(panel).toHaveCount(0);
  await video.evaluate(async (element) => {
    element.restarts = 0;
    element.addEventListener('seeking', () => {
      if (element.currentTime < 0.2) element.restarts++;
    });
    await element.play();
  });
  await expect.poll(() => video.evaluate((element) => element.restarts)).toBeGreaterThanOrEqual(1);
  await video.evaluate((element) => element.pause());
  await open(page, 'A–B loop');
  await button(panel, 'Stop loop').click();
  await video.evaluate((element) => URL.revokeObjectURL(element.src));
});

test('frame step pauses first, respects the saved fps and clamps to the video bounds', async ({ page }) => {
  const video = await mount(page, ['frame-step'], 'default', { 'frame-step': { frameRate: 25 } });
  await mockVideo(video);
  const panel = await open(page, 'Frame step');
  await button(panel, 'Next').click();
  await expect(video).toHaveJSProperty('pauses', 1);
  await expect(video).toHaveJSProperty('currentTime', 2.04);
  await panel.getByRole('combobox', { name: 'Frame rate' }).selectOption('50');
  await expect
    .poll(() =>
      page.evaluate((key) => JSON.parse(localStorage.getItem(key)).options['frame-step'].frameRate, settingsKey),
    )
    .toBe(50);
  await button(panel, 'Previous').click();
  await expect(video).toHaveJSProperty('currentTime', 2.02);
  await button(panel, 'Close').click();
  await seek(video, 0.001);
  await page.keyboard.press('Alt+,');
  await expect(video).toHaveJSProperty('currentTime', 0);
  await seek(video, 119.99);
  await page.keyboard.press('Alt+.');
  await expect(video).toHaveJSProperty('currentTime', 120);
  await video.evaluate((element) => Object.defineProperty(element, 'seekable', { value: { length: 0 } }));
  await page.keyboard.press('Alt+,');
  await expect(panel.getByRole('alert')).toContainText('cannot be stepped');
  await expect(video).toHaveJSProperty('currentTime', 120);
});

test('sleep timer survives dismissal, allows cancellation and never pauses another player', async ({ page }) => {
  await page.clock.install();
  const video = await mount(page, ['sleep-timer']);
  await mockVideo(video);
  const panel = await open(page, 'Sleep timer');
  await panel.getByLabel('Minutes').fill('1');
  await button(panel, 'Start').click();
  await expect(button(panel, 'Cancel timer')).toBeVisible();
  await button(panel, 'Cancel timer').click();
  await page.clock.fastForward(61000);
  await expect(video).toHaveJSProperty('pauses', 0);
  await button(panel, 'Start').click();
  await button(panel, 'Close').click();
  await page.clock.fastForward(61000);
  await expect(video).toHaveJSProperty('pauses', 1);
  await open(page, 'Sleep timer');
  await panel.getByLabel('Minutes').fill('1');
  await button(panel, 'Start').click();
  await video.evaluate((element) => {
    const next = element.cloneNode(true);
    next.id = 'another';
    element.after(next);
    next.dispatchEvent(new Event('play'));
  });
  await expect(panel).toHaveCount(0);
  await page.clock.fastForward(61000);
  await expect(video.first()).toHaveJSProperty('pauses', 1);
});

test('picture-in-picture delegates to the browser, exits on navigation and handles unavailable players', async ({
  page,
}) => {
  const video = await mount(page, ['picture-in-picture']);
  await video.evaluate((element) => {
    let active = null;
    Object.defineProperties(document, {
      pictureInPictureEnabled: { value: true },
      pictureInPictureElement: { get: () => active },
      exitPictureInPicture: {
        value: async () => {
          active = null;
          element.dispatchEvent(new Event('leavepictureinpicture'));
        },
      },
    });
    element.requestPictureInPicture = async () => {
      active = element;
    };
  });
  const active = () => page.evaluate(() => Boolean(document.pictureInPictureElement));
  await open(page, 'Picture-in-picture');
  await expect.poll(active).toBe(true);
  await open(page, 'Picture-in-picture');
  await expect.poll(active).toBe(false);
  await open(page, 'Picture-in-picture');
  await expect.poll(active).toBe(true);
  await video.evaluate((element) => {
    const next = element.cloneNode(true);
    next.disablePictureInPicture = true;
    element.replaceWith(next);
  });
  await expect.poll(active).toBe(false);
  const panel = await open(page, 'Picture-in-picture');
  await expect(panel.getByRole('alert')).toContainText('unavailable');
});

test('YouTube preset edits and shortcuts share the same speed service', async ({ page }) => {
  const video = await mount(page, ['speed-chooser'], 'youtube');
  const panel = await open(page, 'Speed presets');
  await button(panel, 'Edit presets').click();
  await panel.getByLabel('Custom speed').fill('1.3');
  await button(panel, 'Add').click();
  await expect(button(panel, 'Remove 1.3×')).toBeVisible();
  await button(panel, 'Done').click();
  await button(panel, '1.3×').click();
  await expect(panel).toHaveCount(0);
  await expect(video).toHaveJSProperty('playbackRate', 1.3);
  await page.keyboard.press('Alt+-');
  await expect(video).toHaveJSProperty('playbackRate', 1.25);
  await page.keyboard.press('Alt+=');
  await expect(video).toHaveJSProperty('playbackRate', 1.3);
  await open(page, 'Speed presets');
  await button(panel, 'Edit presets').click();
  await button(panel, 'Remove 1.3×').click();
  await expect(button(panel, 'Remove 1.3×')).toHaveCount(0);
});
