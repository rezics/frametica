import { expect, test as base } from '@playwright/test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../dist/frametica.bilibili.user.js', import.meta.url));
const origin = 'https://www.bilibili.com';
const original = 'https://i0.hdslb.com/bfs/face/Ab12.jpg';
const header =
  '<div class="left-entry"><div class="left-entry-main"><div class="left-entry__item"><a href="/">Original</a></div></div></div>' +
  '<div class="center-search-container"><form id="nav-searchform"><div class="nav-search-content"><input class="nav-search-input" style="width:350px;height:32px"></div></form><div class="search-panel"></div></div>' +
  '<div class="right-entry"><div class="right-entry__main">' +
  '<div class="right-entry__item vip-entry">Premium</div><div class="right-entry__item message-entry">Native messages</div>' +
  '<div class="right-entry__item header-avatar-wrap"><a href="#profile"><img alt="Profile" width="44" height="44" src="' +
  original +
  '@96w_96h.webp"></a></div>' +
  '</div></div>';

const test = base.extend({
  checkErrors: [
    async ({ page }, use) => {
      const errors = [];
      page.on('pageerror', (error) => errors.push(error.message));
      page.on('console', (message) => {
        if (['error', 'warning'].includes(message.type()) && message.text().includes('[Frametica]'))
          errors.push(message.text());
      });
      await use();
      expect(errors).toEqual([]);
    },
    { auto: true },
  ],
});

async function setup(page, features, language = 'zh') {
  await page.route('**/*', (route) => {
    if (route.request().resourceType() === 'document')
      return route.fulfill({
        contentType: 'text/html',
        body:
          '<!doctype html><html><head><meta charset="utf-8"></head><body><header class="bili-header">' +
          header +
          '</header>' +
          '<input id="other"><img width="44" height="44" src="https://example.com/bfs/face/abc.jpg" alt="External"></body></html>',
      });
    if (route.request().resourceType() === 'image')
      return route.fulfill({
        contentType: 'image/svg+xml',
        body: '<svg width="48" height="48" xmlns="http://www.w3.org/2000/svg"><rect fill="black" width="48" height="48"/></svg>',
      });
    return route.abort();
  });
  await page.goto(origin);
  await page.evaluate(
    ({ options, lang }) => {
      window.settings = {
        options,
        appearance: { language: lang },
        enabled: Object.fromEntries(Object.keys(options).map((id) => [id, true])),
      };
      window.GM_getValue = () => window.settings;
      window.GM_setValue = (_key, settings) => {
        window.settings = settings;
      };
      window.GM_registerMenuCommand = (_name, handler) => {
        window.openManager = handler;
        return 1;
      };
      window.nativeSearch = 0;
      window.opened = [];
      window.open = (...args) => window.opened.push(args);
      document.querySelector('form').addEventListener('submit', (e) => {
        e.preventDefault();
        window.nativeSearch += 1;
      });
    },
    { options: features, lang: language },
  );
  await page.addScriptTag({ path: script });
  await page.waitForFunction(() => !!window.openManager);
}

const button = (page, name) => page.getByRole('button', { name, exact: true });

test('Custom navigation preserves account and native search, handles header replacement and fully detaches', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 840 });
  await setup(page, { 'bilibili-navbar': { vip: true } });
  const nav = page.getByRole('navigation', { name: '快捷导航' });
  const menu = page.getByRole('navigation', { name: '更多站内入口' });
  const input = page.locator('.nav-search-input');
  await expect(nav.getByRole('link')).toHaveText(['首页', '稍后再看']);
  await expect(nav.getByText('稍后再看')).toHaveAttribute('href', origin + '/watchlater/list');
  await expect(page.getByText('Original')).toBeHidden();
  await expect(page.getByText('Premium')).toBeHidden();
  await expect(page.getByText('Native messages')).toBeVisible();
  await expect(page.getByAltText('Profile')).toBeVisible();
  await input.fill('test');
  await input.press('Enter');
  expect(await page.evaluate(() => window.nativeSearch)).toBe(1);
  await button(nav, '更多').click();
  await expect(menu.getByText('历史')).toHaveAttribute('href', origin + '/history');
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
  await expect(button(nav, '更多')).toBeFocused();
  await button(nav, '更多').click();
  await page.locator('.bili-header').evaluate((el, html) => {
    el.innerHTML = html;
  }, header);
  await expect(menu).toHaveCount(0);
  await expect(nav).toHaveCount(1);
  await nav.evaluate((el) => el.remove());
  await expect(nav).toHaveCount(1);
  await page.setViewportSize({ width: 990, height: 840 });
  await expect(nav.getByRole('link')).toHaveCount(0);
  await button(nav, '快捷导航').click();
  await expect(menu.getByText('稍后再看')).toBeVisible();
  await input.click();
  await expect(menu).toHaveCount(0);
  await page.evaluate(() => window.openManager());
  await button(page, '自定义导航栏').click();
  await page.getByRole('switch', { name: '自定义导航栏' }).click();
  await button(page, '保存').click();
  await expect(nav).toHaveCount(0);
  await expect(page.getByText('Original')).toBeVisible();
  await expect(page.getByText('Premium')).toBeVisible();
});

test('Menu mode preserves left entries and only accepts named HTTPS Bilibili destinations', async ({ page }) => {
  await setup(
    page,
    {
      'bilibili-navbar': {
        layout: 'menu',
        newTab: true,
        links: [
          '创作中心、稍后再看',
          'My profile https://space.bilibili.com/123',
          'My favorites /myfav/',
          'creator',
          '__proto__',
          'Code javascript:alert(1)',
          'External https://www.bilibili.com.fake.example/',
          'Credentials https://a:b@www.bilibili.com/',
          'HTTP http://www.bilibili.com',
          'Foreign //evil.example',
        ].join('\n'),
      },
    },
    'en',
  );
  await expect(page.getByText('Original')).toBeVisible();
  await button(page, 'Quick navigation').click();
  const menu = page.getByRole('navigation', { name: 'More destinations' });
  const links = menu.getByRole('link');
  await expect(links).toHaveText(['Creator center', 'Watch later', 'My profile', 'My favorites']);
  await expect(links.nth(2)).toHaveAttribute('href', 'https://space.bilibili.com/123');
  await expect(links.last()).toHaveAttribute('href', origin + '/myfav/');
  await expect(links.last()).toHaveAttribute('target', '_blank');
  await expect(links.last()).toHaveAttribute('rel', 'noopener noreferrer');
});

test('Exact IDs get direct links without stealing normal searches, composition or unrelated inputs', async ({
  page,
}) => {
  await setup(page, { 'bilibili-direct-search': {} });
  const input = page.locator('.nav-search-input');
  const hint = page.locator('[data-frametica-direct-search]');
  for (const [text, url] of [
    ['bv1xx411c7mD', origin + '/video/BV1xx411c7mD'],
    ['av170001', origin + '/video/av170001'],
    [' UID： 123 ', 'https://space.bilibili.com/123'],
    ['ep123', origin + '/bangumi/play/ep123'],
    ['ss123', origin + '/bangumi/play/ss123'],
    ['md123', origin + '/bangumi/media/md123'],
    ['cv456', origin + '/read/cv456'],
    ['au789', origin + '/audio/au789'],
    ['am321', origin + '/audio/am321'],
    ['live 456', 'https://live.bilibili.com/456'],
  ]) {
    await input.fill(text);
    await expect(hint).toHaveAttribute('href', url);
  }
  await input.press('Escape');
  await expect(hint).toHaveCount(0);
  for (const text of ['123', 'uid-5', 'cv0', 'av1 abc', 'BV1short', 'BV1xx411c7m0', 'cv42?url=https://example.com']) {
    await input.fill(text);
    await expect(hint).toHaveCount(0);
  }
  await input.fill('av170001');
  await input.press('Enter');
  expect(await page.evaluate(() => window.nativeSearch)).toBe(1);
  await input.dispatchEvent('compositionstart');
  await expect(hint).toHaveCount(0);
  await input.press('Alt+Enter');
  expect(await page.evaluate(() => window.opened)).toEqual([]);
  await input.dispatchEvent('compositionend');
  await input.press('Alt+Enter');
  await page.locator('#other').fill('av42');
  await page.locator('#other').press('Alt+Enter');
  expect(await page.evaluate(() => window.opened)).toEqual([
    [origin + '/video/av170001', '_blank', 'noopener,noreferrer'],
  ]);
});

test('Direct link only mode uses the compact hint on small fields and leaves Enter alone', async ({ page }) => {
  await setup(page, { 'bilibili-direct-search': { action: 'hint', newTab: false } });
  const input = page.locator('.nav-search-input');
  await input.evaluate((el) => {
    el.style.width = '128px';
  });
  await input.fill('ep42');
  const hint = page.getByRole('link', { name: '直达 剧集 ep42' });
  await expect(hint).toHaveText('↗');
  await input.press('Enter');
  expect(await page.evaluate(() => window.nativeSearch)).toBe(1);
  await hint.click();
  await expect(page).toHaveURL(origin + '/bangumi/play/ep42');
});

test('Optional Enter mode respects selected native suggestions and uses the chosen tab', async ({ page }) => {
  await setup(page, { 'bilibili-direct-search': { action: 'enter', newTab: false } });
  const input = page.locator('.nav-search-input');
  await input.fill('cv42');
  await input.evaluate((el) => el.setAttribute('aria-activedescendant', 'suggestion'));
  await input.press('Enter');
  expect(await page.evaluate(() => window.nativeSearch)).toBe(1);
  await input.evaluate((el) => el.removeAttribute('aria-activedescendant'));
  await input.press('Enter');
  await expect(page).toHaveURL(origin + '/read/cv42');
});

test('Avatar preview requests an original only for a Bilibili face, leaving normal profile clicks intact', async ({
  page,
}) => {
  await setup(page, { 'bilibili-avatar': { delay: 0, size: 240 } });
  const preview = page.locator('[data-frametica-avatar-preview]');
  const profile = page.getByAltText('Profile');
  await profile.hover();
  await expect(preview).toHaveAttribute('src', original);
  await expect(preview).toHaveCSS('width', '240px');
  await page.keyboard.press('Escape');
  await expect(preview).toHaveCount(0);
  await page.getByAltText('External').hover();
  await expect(preview).toHaveCount(0);
  await profile.hover();
  await expect(preview).toBeVisible();
  await page.locator('#other').hover();
  await expect(preview).toHaveCount(0);
  await profile.click({ modifiers: ['Alt'] });
  expect(await page.evaluate(() => window.opened)).toEqual([[original, '_blank', 'noopener,noreferrer']]);
  await profile.click();
  await expect(page).toHaveURL(origin + '/#profile');
});
