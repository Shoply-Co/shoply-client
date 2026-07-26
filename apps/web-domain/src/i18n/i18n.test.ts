import { describe, expect, it } from "vitest";

import { defaultLocale, locales } from "./config";
import { getDictionary } from "./get-dictionary";
import { getLocaleFromPathname, isLocaleHomePath, resolveLocale } from "./routing";

describe("Shoply web locales", () => {
  it.each(locales)("loads the %s dictionary with complete shared sections", async (locale) => {
    const dictionary = await getDictionary(locale);

    expect(dictionary.metadata.title).toContain("Shoply");
    expect(dictionary.story.steps).toHaveLength(3);
    expect(dictionary.flow.words).toHaveLength(5);
    expect(dictionary.flow.play).toBeTruthy();
    expect(dictionary.flow.pause).toBeTruthy();
  });

  it("honors Accept-Language quality weights", () => {
    expect(resolveLocale("en;q=0.1, ja;q=1.0, ko;q=0.6")).toBe("ja");
    expect(resolveLocale("fr-FR, en-US;q=0.8")).toBe("en");
  });

  it("falls back to the default locale when no supported language is accepted", () => {
    expect(resolveLocale("fr-FR, de;q=0.8")).toBe(defaultLocale);
    expect(resolveLocale("en;q=0")).toBe(defaultLocale);
  });

  it("resolves static locale routes without treating nested paths as home pages", () => {
    expect(getLocaleFromPathname("/ja")).toBe("ja");
    expect(getLocaleFromPathname("/en/unknown")).toBe("en");
    expect(getLocaleFromPathname("/unknown")).toBe(defaultLocale);
    expect(isLocaleHomePath("/ko")).toBe(true);
    expect(isLocaleHomePath("/ko/")).toBe(true);
    expect(isLocaleHomePath("/ko/unknown")).toBe(false);
  });
});
