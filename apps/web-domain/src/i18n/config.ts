export const locales = ["ko", "en", "ja"] as const;

export type Locale = (typeof locales)[number];

export const defaultLocale: Locale = "ko";

export const hasLocale = (value: string): value is Locale =>
  locales.some((locale) => locale === value);

export const localeLabels: Record<Locale, string> = {
  ko: "KR",
  en: "EN",
  ja: "JP"
};
