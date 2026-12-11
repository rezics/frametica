import { expect, test } from '@playwright/test';
import { fileURLToPath } from 'node:url';

const resolve = (name) => fileURLToPath(new URL(name, import.meta.url));
const button = (parent, name) => parent.getByRole('button', { name, exact: true });
const youtube = resolve('../dist/frametica.youtube.user.js');

async function mount(page, generic = false) {
  await page.route('**/*', (route) => {
    const request = route.request();
    if (request.resourceType() === 'document') return route.fulfill({ path: resolve('./fixtures/player.html') });
    if (request.url().endsWith('/test-video.webm'))
      return route.fulfill({ path: resolve('./fixtures/test-video.webm') });
    return route.abort();
  });
  await page.addInitScript(() => {
    window.menus = new Map();
    window.GM_registerMenuCommand = (name, action) => {
      window.menus.set(name, action);
      return name;
    };
    window.GM_unregisterMenuCommand = (name) => window.menus.delete(name);
    window.GM_getValue = (key) => JSON.parse(localStorage.getItem(key) ?? 'null');
    window.GM_setValue = (key, value) => localStorage.setItem(key, JSON.stringify(value));
  });
  await page.goto(generic ? 'https://video.frametica.test/' : 'https://www.youtube.com/watch?v=AAAAAAAAAAA');
  await page.addScriptTag({ path: generic ? resolve('../dist/frametica.user.js') : youtube });
  await expect(button(page, 'Capture video frame')).toBeVisible();
}

async function changeLanguage(page, language) {
  const chinese = language === 'zh';
  const menu = chinese ? 'Frametica settings' : 'Frametica 设置';
  await page.evaluate((label) => window.menus.get(label)(), menu);
  const dialog = page.locator('[data-manager]');
  await button(dialog, chinese ? 'Appearance' : '外观与工具栏').click();
  await button(dialog, chinese ? '简体中文' : 'English').click();
  await button(dialog, chinese ? '保存' : 'Save').click();
  await expect(dialog).toHaveCount(0);
}

test('YouTube controls, speed presets and shortcuts follow the interface language without replacing the editor', async ({
  page,
}) => {
  await mount(page);
  await button(page, 'YouTube settings').click();
  await button(page, 'Playback speed').click();
  await button(page, 'Advanced Mode').click();
  await button(page, 'Add speed').click();
  await page.getByRole('spinbutton', { name: 'New playback speed' }).fill('1.37');
  await changeLanguage(page, 'zh');
  const editor = page.getByRole('group', { name: '高级倍速设置' });
  const input = editor.getByRole('spinbutton', { name: '新倍速' });
  await expect(input).toHaveValue('1.37');
  await input.press('Enter');
  await button(editor, '以 1.37× 播放').click();
  await expect(page.locator('video')).toHaveJSProperty('playbackRate', 1.37);
  await expect(button(editor, '删除 1.37×')).toHaveAttribute('title', '删除 1.37×');
  await button(editor, '添加倍速').click();
  await input.fill('1.37');
  await input.press('Enter');
  await expect(editor.getByRole('status')).toHaveText('该倍速已保存。');
  await button(editor, '原生模式').click();
  await expect(button(page, '高级模式')).toBeVisible();
  await button(page, 'YouTube settings').click();
  await button(page, '视频截图').hover();
  await expect(page.locator('.frametica-player-tooltip')).toHaveText('视频截图');
  await button(page, '网页全屏').click();
  await expect(button(page, '退出网页全屏')).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
  await expect(button(page, '网页全屏')).toHaveAttribute('aria-pressed', 'false');
  await page.evaluate(() => window.menus.get('Frametica 设置')());
  const dialog = page.locator('[data-manager]');
  await button(dialog, '快捷键').click();
  await expect(dialog.getByRole('group', { name: '播放或暂停', exact: true })).toBeVisible();
  await expect(dialog.getByRole('group', { name: '跳到 50%', exact: true })).toBeVisible();
  await expect(dialog.getByRole('group', { name: '网页全屏', exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.reload();
  await page.addScriptTag({ path: youtube });
  await expect(button(page, '视频截图')).toBeVisible();
  await changeLanguage(page, 'en');
  await expect(button(page, 'Web fullscreen')).toBeVisible();
  await expect(button(page, 'Capture video frame')).toBeVisible();
});

test('switching languages keeps the YouTube subtitle tab, search and export format intact', async ({ page }) => {
  await mount(page);
  await button(page, 'Show transcript').click();
  await page.getByRole('tab', { name: 'Subtitle', exact: true }).click();
  await page.getByRole('searchbox', { name: 'Search subtitles' }).fill('Third');
  await page.getByRole('combobox', { name: 'Subtitle download format' }).click();
  await page.getByRole('option', { name: 'Plain text (.txt)' }).click();
  await changeLanguage(page, 'zh');
  await expect(page.getByRole('tab', { name: 'Transcript', exact: true })).toBeVisible();
  await expect(page.getByRole('tab', { name: '字幕', exact: true })).toHaveAttribute('aria-selected', 'true');
  const panel = page.getByRole('tabpanel', { name: '字幕' });
  const search = panel.getByRole('searchbox', { name: '搜索字幕' });
  await expect(search).toHaveValue('Third');
  await expect(panel.getByRole('list', { name: '字幕列表' })).toHaveText(/Third line/);
  await expect(panel.getByRole('combobox', { name: '字幕下载格式' })).toHaveText('纯文本 (.txt)');
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async (text) => {
          window.copied = text;
        },
      },
    });
  });
  await button(panel, '复制文本').click();
  await expect(panel.getByRole('status')).toHaveText('字幕已复制。');
  expect(await page.evaluate(() => window.copied)).toContain('Third line.');
  const [download] = await Promise.all([page.waitForEvent('download'), button(panel, '下载字幕').click()]);
  expect(download.suggestedFilename()).toMatch(/\.txt$/);
  await expect(panel.getByRole('status')).toHaveText('已下载 TXT 字幕。');
  await search.fill('missing');
  await expect(panel.getByText('没有匹配的字幕。')).toBeVisible();
  await changeLanguage(page, 'en');
  await expect(page.getByRole('searchbox', { name: 'Search subtitles' })).toHaveValue('missing');
  await expect(page.getByText('Downloaded TXT.')).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'Subtitle download format' })).toHaveText('Plain text (.txt)');
});

test('the fallback subtitle tabs and missing transcript notice use Chinese while source track names stay intact', async ({
  page,
}) => {
  await mount(page);
  await changeLanguage(page, 'zh');
  await page.locator('#transcript').evaluate((opener) => {
    opener.disabled = true;
  });
  await button(page, 'Frametica 工具').click();
  await button(page, '查看字幕').click();
  await expect(page.getByRole('alert')).toHaveText('YouTube 未提供此视频的文字稿。');
  await page.evaluate(() => {
    const panel = document.querySelector('#native-transcript-panel');
    panel.querySelector('[role="tablist"]').remove();
    panel.setAttribute('target-id', 'PAmodern_transcript_view');
    panel.hidden = false;
    panel.setAttribute('visibility', 'ENGAGEMENT_PANEL_VISIBILITY_EXPANDED');
    document.querySelector('#movie_player').getPlayerResponse = () => ({
      videoDetails: { videoId: 'AAAAAAAAAAA' },
      captions: {
        playerCaptionsTracklistRenderer: {
          captionTracks: [{ languageCode: 'en', baseUrl: '/api/timedtext', name: { simpleText: 'English (US)' } }],
        },
      },
    });
  });
  const bar = page.getByRole('tablist', { name: '字幕与文字稿' });
  await expect(bar.getByRole('tab', { name: '文字稿' })).toBeVisible();
  await bar.getByRole('tab', { name: '字幕', exact: true }).click();
  await expect(page.getByText('请选择字幕语言。')).toBeVisible();
  await page.getByRole('combobox', { name: '字幕语言' }).click();
  await expect(page.getByRole('option', { name: 'English (US)' })).toBeVisible();
});

test('the generic HTML5 toolbar follows language changes without reloading the video', async ({ page }) => {
  await mount(page, true);
  await changeLanguage(page, 'zh');
  await expect(button(page, '视频截图')).toBeVisible();
  await expect(button(page, 'Frametica 设置')).toBeVisible();
  await button(page, '提高倍速').click();
  await expect(page.locator('video')).toHaveJSProperty('playbackRate', 1.25);
  await changeLanguage(page, 'en');
  await expect(button(page, 'Increase speed')).toBeVisible();
  await expect(page.locator('video')).toHaveJSProperty('playbackRate', 1.25);
});
