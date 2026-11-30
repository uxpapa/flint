import '@/global.css';

import { useColorScheme } from 'react-native';

/** Volt: the one loud colour. Always paired with near-black ink. */
export const Brand = { volt: '#D7FF3E', ink: '#0A0A0A' } as const;

const dark = {
  bg: '#0A0A0A',
  surface: '#161616',
  sunken: '#222222',
  ink: '#FFFFFF',
  muted: '#9C9C9C',
  line: '#2C2C2C',
  /** Fill of the main action and the selected state. */
  primary: Brand.volt as string,
  primaryInk: Brand.ink as string,
  good: Brand.volt as string,
  goodSoft: '#232D07',
  danger: '#FF6B5E',
  dangerSoft: '#34140F',
  warn: '#FFB84D',
  warnSoft: '#33240A',
  info: '#8FB8FF',
  infoSoft: '#12223D',
};

const light: typeof dark = {
  bg: '#FFFFFF',
  surface: '#F4F4F4',
  sunken: '#E8E8E8',
  ink: '#0A0A0A',
  muted: '#666666',
  line: '#DCDCDC',
  primary: '#0A0A0A',
  primaryInk: '#FFFFFF',
  good: '#0B6B3A',
  goodSoft: '#E2F4E8',
  danger: '#B3261E',
  dangerSoft: '#FCE9E7',
  warn: '#8A4B00',
  warnSoft: '#FFF0D9',
  info: '#1D55B5',
  infoSoft: '#E6EEFB',
};

export const Colors = { light, dark };
export type Palette = typeof dark;

export function usePalette(): Palette {
  return useColorScheme() === 'dark' ? dark : light;
}

export const Space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 36 } as const;
export const Radius = { sm: 10, md: 14, lg: 22, pill: 999 } as const;
/** Minimum touch target, per WCAG 2.5.8 / platform guidelines. */
export const Touch = 44;
export const MaxWidth = 560;

/** Extra-condensed display face covering Armenian, Cyrillic and Latin. Loaded in the root layout. */
export const Display = { black: 'DashtDisplay-Black', bold: 'DashtDisplay-Bold' } as const;
export const DisplayFonts = {
  [Display.black]: require('../../assets/fonts/DashtDisplay-Black.ttf'),
  [Display.bold]: require('../../assets/fonts/DashtDisplay-Bold.ttf'),
};
