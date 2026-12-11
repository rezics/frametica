import type { Feature, Site, Theme } from '@frametica/contracts';
import { definePlugin } from '@frametica/core';
import { registerSkin } from '@frametica/ui/surface';

export const platformTheme = { default: 'theme.neutral', youtube: 'theme.youtube', bilibili: 'theme.bilibili' };

export function themeFeature(id: string, label: string, description: string, theme: Theme): Feature {
  return {
    id,
    label,
    description,
    group: 'themes',
    theme,
    defaultEnabled: true,
    plugins: [
      definePlugin({
        id,
        activate(ctx) {
          ctx.onDispose(registerSkin(id, theme));
        },
      }),
    ],
  };
}

const themes = [
  {
    ...themeFeature('theme.neutral', 'Frametica', 'A quiet neutral layout with a jade accent.', {
      style: 'neutral',
      accent: '#10a68c',
      darkAccent: '#3abfa0',
    }),
    zh: { label: 'Frametica 原色', description: '中性背景与青绿色控件。' },
  },
  {
    ...themeFeature('theme.youtube', 'YouTube', 'Monochrome controls, rounded actions and red highlights.', {
      style: 'youtube',
      accent: '#ff0033',
      darkAccent: '#ff375d',
    }),
    zh: { label: 'YouTube', description: '黑白控件、胶囊按钮，搭配红色强调。' },
  },
  {
    ...themeFeature('theme.bilibili', 'Bilibili', 'Compact controls with Bilibili blue and pink highlights.', {
      style: 'bilibili',
      accent: '#00aeec',
      darkAccent: '#43c8fa',
    }),
    zh: { label: '哔哩哔哩', description: 'B 站蓝与粉色点缀，使用紧凑的小圆角控件。' },
  },
  {
    ...themeFeature('theme.iris', 'Iris', 'A violet color scheme for light and dark surfaces.', {
      style: 'neutral',
      accent: '#7752d6',
      darkAccent: '#b697ff',
    }),
    zh: { label: '鸢尾紫', description: '适合深浅背景的紫色主题。' },
  },
];

export function themeCatalog(site: Site): Feature[] {
  return themes.map((feature) => ({ ...feature, optional: feature.id !== platformTheme[site] }));
}
