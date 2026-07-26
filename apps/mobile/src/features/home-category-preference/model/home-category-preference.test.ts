import { describe, expect, it, vi } from "vitest";

vi.mock("react-native-mmkv", () => ({
  createMMKV: () => ({
    getString: () => undefined,
    set: () => undefined
  })
}));

import {
  normalizeHomeCategoryPreference,
  resolveAvailableHomeCategoryPreference
} from "./home-category-preference";

describe("home category preference", () => {
  it("keeps a stored category id", () => {
    expect(normalizeHomeCategoryPreference("category-beauty")).toBe("category-beauty");
  });

  it("falls back to the recommended tab for an empty value", () => {
    expect(normalizeHomeCategoryPreference("   ")).toBe("recommended");
    expect(normalizeHomeCategoryPreference()).toBe("recommended");
  });

  it("cleans up a stored category that no longer exists", () => {
    expect(
      resolveAvailableHomeCategoryPreference("category-removed", [
        "category-beauty",
        "category-fashion"
      ])
    ).toBe("recommended");
    expect(resolveAvailableHomeCategoryPreference("category-beauty", ["category-beauty"])).toBe(
      "category-beauty"
    );
  });
});
