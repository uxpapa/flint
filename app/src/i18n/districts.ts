import type { District, Lang } from '@/domain/types';

/** Yerevan's administrative districts. English names are the stored keys. */
const NAMES: Record<District, { hy: string; ru: string }> = {
  Ajapnyak: { hy: 'Աջափնյակ', ru: 'Ачапняк' },
  Arabkir: { hy: 'Արաբկիր', ru: 'Арабкир' },
  Avan: { hy: 'Ավան', ru: 'Аван' },
  Davtashen: { hy: 'Դավթաշեն', ru: 'Давташен' },
  Erebuni: { hy: 'Էրեբունի', ru: 'Эребуни' },
  'Kanaker-Zeytun': { hy: 'Քանաքեռ-Զեյթուն', ru: 'Канакер-Зейтун' },
  Kentron: { hy: 'Կենտրոն', ru: 'Кентрон' },
  'Malatia-Sebastia': { hy: 'Մալաթիա-Սեբաստիա', ru: 'Малатия-Себастия' },
  'Nork-Marash': { hy: 'Նորք-Մարաշ', ru: 'Норк-Мараш' },
  'Nor Nork': { hy: 'Նոր Նորք', ru: 'Нор Норк' },
  Nubarashen: { hy: 'Նուբարաշեն', ru: 'Нубарашен' },
  Shengavit: { hy: 'Շենգավիթ', ru: 'Шенгавит' },
};

export function districtName(d: District, lang: Lang): string {
  return lang === 'en' ? d : (NAMES[d]?.[lang] ?? d);
}
