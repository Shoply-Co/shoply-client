import en from "./dictionaries/en";
import ja from "./dictionaries/ja";
import ko from "./dictionaries/ko";
import type { Locale } from "./config";
import type { Dictionary } from "./types";

const dictionaries: Record<Locale, Dictionary> = {
  ko,
  en,
  ja
};

export const getDictionary = (locale: Locale) => dictionaries[locale];
