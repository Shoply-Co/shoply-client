const HOME_REVIEW_PAGE_LIMIT = 8;

export function buildHomeReviewPagePath(
  categoryId?: string | null,
  refreshSeed?: string,
  cursor?: string | null
) {
  const params = new URLSearchParams({
    limit: String(HOME_REVIEW_PAGE_LIMIT),
    includeRails: "false"
  });
  if (categoryId) params.set("categoryId", categoryId);
  if (refreshSeed) params.set("refreshSeed", refreshSeed);
  if (cursor) params.set("cursor", cursor);
  return `/home?${params.toString()}`;
}

export function buildHomeSectionPath(
  sectionKey: string,
  categoryId: string | null | undefined,
  refreshSeed: string | undefined,
  excludedReviewIds: string[]
) {
  const params = new URLSearchParams({
    limit: "1",
    includeFeed: "false",
    sectionKey
  });
  if (categoryId) params.set("categoryId", categoryId);
  if (refreshSeed) params.set("refreshSeed", refreshSeed);
  if (excludedReviewIds.length) params.set("excludeItemIds", excludedReviewIds.join(","));
  return `/home?${params.toString()}`;
}
