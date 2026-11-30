import AsyncStorage from '@react-native-async-storage/async-storage';
import { getLocales } from 'expo-localization';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { dayOfMonth, monthIndex, today, addDays, weekday } from '@/domain/time';
import { AppError, type District, type Lang } from '@/domain/types';

import { districtName } from './districts';
import { en, type Key } from './en';
import { hy } from './hy';
import { ru } from './ru';

const dicts: Record<Lang, Record<Key, string>> = { en, hy, ru };
export const LANGS: { code: Lang; label: string }[] = [
  { code: 'hy', label: 'Հայերեն' },
  { code: 'ru', label: 'Русский' },
  { code: 'en', label: 'English' },
];

const LANG_KEY = 'dasht.lang';
const MODE_KEY = 'dasht.mode';

export type Mode = 'player' | 'owner';
type Params = Record<string, string | number>;

interface AppState {
  lang: Lang;
  setLang: (l: Lang) => void;
  mode: Mode;
  setMode: (m: Mode) => void;
  t: (key: Key, params?: Params) => string;
}

const Ctx = createContext<AppState | null>(null);

function deviceLang(): Lang {
  try {
    const code = getLocales()[0]?.languageCode;
    if (code === 'ru' || code === 'en' || code === 'hy') return code;
  } catch {
    // fall through to the default
  }
  return 'hy';
}

export function translate(lang: Lang, key: Key, params?: Params): string {
  let s = dicts[lang][key] ?? en[key] ?? key;
  if (params) for (const [k, v] of Object.entries(params)) s = s.split(`{${k}}`).join(String(v));
  return s;
}

export function AppStateProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(deviceLang);
  const [mode, setModeState] = useState<Mode>('player');

  useEffect(() => {
    AsyncStorage.multiGet([LANG_KEY, MODE_KEY])
      .then(([[, l], [, m]]) => {
        if (l === 'hy' || l === 'ru' || l === 'en') setLangState(l);
        if (m === 'owner' || m === 'player') setModeState(m);
      })
      .catch(() => {});
  }, []);

  const setLang = useCallback((l: Lang) => {
    setLangState(l);
    AsyncStorage.setItem(LANG_KEY, l).catch(() => {});
  }, []);
  const setMode = useCallback((m: Mode) => {
    setModeState(m);
    AsyncStorage.setItem(MODE_KEY, m).catch(() => {});
  }, []);

  const value = useMemo<AppState>(
    () => ({ lang, setLang, mode, setMode, t: (key, params) => translate(lang, key, params) }),
    [lang, mode, setLang, setMode],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp(): AppState {
  const v = useContext(Ctx);
  if (!v) throw new Error('AppStateProvider is missing');
  return v;
}

export function useDistrict() {
  const { lang } = useApp();
  return (d: District) => districtName(d, lang);
}

export function useT() {
  return useApp().t;
}

// ── Formatting ───────────────────────────────────────────────────────────

export function money(amd: number): string {
  return `${String(Math.round(amd)).replace(/\B(?=(\d{3})+(?!\d))/g, ',')} ֏`;
}

/** Hooks for dates in the current language: "Thu, 3 Dec", "Today", … */
export function useDates() {
  const { t } = useApp();
  return useMemo(() => {
    const days = t('days_short').split(',');
    const months = t('months_short').split(',');
    const dayName = (date: string) => days[weekday(date)];
    const short = (date: string) => `${dayOfMonth(date)} ${months[monthIndex(date)]}`;
    const full = (date: string) => `${dayName(date)}, ${short(date)}`;
    const relative = (date: string) => {
      const now = today();
      if (date === now) return `${t('today')}, ${short(date)}`;
      if (date === addDays(now, 1)) return `${t('tomorrow')}, ${short(date)}`;
      return full(date);
    };
    return { dayName, short, full, relative, days };
  }, [t]);
}

const ERROR_KEYS: Record<AppError['code'], Key> = {
  slot_taken: 'err_slot_taken',
  closed: 'err_closed',
  in_past: 'err_in_past',
  not_signed_in: 'err_not_signed_in',
  not_allowed: 'err_not_allowed',
  bad_code: 'err_bad_code',
  bad_phone: 'err_bad_phone',
  not_found: 'err_not_found',
  too_late: 'err_too_late',
  unknown: 'err_unknown',
};

export function errorKey(e: unknown): Key {
  return e instanceof AppError ? ERROR_KEYS[e.code] : 'err_unknown';
}
