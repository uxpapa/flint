import '@/global.css';

import { Platform, useColorScheme } from 'react-native';

const light = {
  bg: '#F5F7F3',
  surface: '#FFFFFF',
  sunken: '#ECEFEA',
  ink: '#101613',
  muted: '#5A675F',
  line: '#DDE3DC',
  primary: '#0B7A43',
  primaryInk: '#FFFFFF',
  primarySoft: '#E1F3E8',
  accent: '#C6F432',
  accentInk: '#1B2A07',
  danger: '#B93226',
  dangerSoft: '#FBE9E6',
  warn: '#8A5200',
  warnSoft: '#FFF1D6',
  info: '#1F5FBF',
  infoSoft: '#E5EEFB',
};

const dark: typeof light = {
  bg: '#0B100D',
  surface: '#151C18',
  sunken: '#1D2621',
  ink: '#EEF3EF',
  muted: '#9BA9A1',
  line: '#27322C',
  primary: '#3CC47E',
  primaryInk: '#052413',
  primarySoft: '#12301F',
  accent: '#C6F432',
  accentInk: '#1B2A07',
  danger: '#FF8377',
  dangerSoft: '#3A1714',
  warn: '#F2B450',
  warnSoft: '#372809',
  info: '#8DB8FF',
  infoSoft: '#14243F',
};

export const Colors = { light, dark };
export type Palette = typeof light;

export function usePalette(): Palette {
  return useColorScheme() === 'dark' ? dark : light;
}

export const Space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
export const Radius = { sm: 8, md: 12, lg: 16, pill: 999 } as const;
/** Minimum touch target, per WCAG 2.5.8 / platform guidelines. */
export const Touch = 44;
export const MaxWidth = 560;

export const Font = Platform.select({
  web: 'var(--font-display)',
  default: undefined,
});
