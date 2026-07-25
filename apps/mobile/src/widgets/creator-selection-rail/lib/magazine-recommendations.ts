export function keepRecommendationsWithMagazine<
  T extends { latestMagazine?: unknown | null }
>(items: T[], requireMagazine: boolean) {
  return requireMagazine ? items.filter((item) => Boolean(item.latestMagazine)) : items;
}
