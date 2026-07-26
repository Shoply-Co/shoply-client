import { defaultLocale, hasLocale, type Locale } from "./config";

export const resolveLocale = (acceptedLanguage = ""): Locale => {
  const preferredLocale = acceptedLanguage
    .toLowerCase()
    .split(",")
    .map((candidate, index) => {
      const [tag, ...parameters] = candidate.trim().split(";");
      const language = tag?.split("-")[0] ?? "";
      const qualityParameter = parameters.find((parameter) => parameter.trim().startsWith("q="));
      const quality = qualityParameter ? Number.parseFloat(qualityParameter.trim().slice(2)) : 1;

      return {
        index,
        language,
        quality: Number.isFinite(quality) ? quality : 0
      };
    })
    .filter(({ language, quality }) => quality > 0 && hasLocale(language))
    .sort((left, right) => right.quality - left.quality || left.index - right.index)
    .at(0)?.language;

  return preferredLocale && hasLocale(preferredLocale) ? preferredLocale : defaultLocale;
};

export const getLocaleFromPathname = (pathname: string): Locale => {
  const localeSegment = pathname.split("/").filter(Boolean)[0] ?? "";
  return hasLocale(localeSegment) ? localeSegment : defaultLocale;
};

export const isLocaleHomePath = (pathname: string): boolean => {
  const segments = pathname.split("/").filter(Boolean);
  return segments.length === 1 && hasLocale(segments[0] ?? "");
};
