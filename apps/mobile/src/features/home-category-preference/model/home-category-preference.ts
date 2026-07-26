import { createMMKV, type MMKV } from "react-native-mmkv";

const HOME_CATEGORY_STORAGE_ID = "shoply-home-preferences";
const SELECTED_CATEGORY_KEY = "selected-category-id";
const DEFAULT_HOME_CATEGORY_ID = "recommended";

let storage: MMKV | null | undefined;

export function readHomeCategoryPreference() {
  try {
    return normalizeHomeCategoryPreference(homeCategoryStorage()?.getString(SELECTED_CATEGORY_KEY));
  } catch {
    return DEFAULT_HOME_CATEGORY_ID;
  }
}

export function writeHomeCategoryPreference(categoryId: string) {
  const normalizedCategoryId = normalizeHomeCategoryPreference(categoryId);
  try {
    homeCategoryStorage()?.set(SELECTED_CATEGORY_KEY, normalizedCategoryId);
  } catch {
    // A preference write must not block home navigation when native storage is unavailable.
  }
  return normalizedCategoryId;
}

export function normalizeHomeCategoryPreference(categoryId?: string | null) {
  const normalizedCategoryId = categoryId?.trim();
  return normalizedCategoryId || DEFAULT_HOME_CATEGORY_ID;
}

export function resolveAvailableHomeCategoryPreference(
  categoryId: string | null | undefined,
  availableCategoryIds: readonly string[]
) {
  const normalizedCategoryId = normalizeHomeCategoryPreference(categoryId);
  if (
    normalizedCategoryId === DEFAULT_HOME_CATEGORY_ID ||
    availableCategoryIds.includes(normalizedCategoryId)
  ) {
    return normalizedCategoryId;
  }
  return DEFAULT_HOME_CATEGORY_ID;
}

function homeCategoryStorage() {
  if (storage !== undefined) return storage;
  try {
    storage = createMMKV({ id: HOME_CATEGORY_STORAGE_ID });
  } catch {
    storage = null;
  }
  return storage;
}
