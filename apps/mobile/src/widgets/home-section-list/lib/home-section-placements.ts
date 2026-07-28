import type { HomeSection } from "@/shared/api/generated/shoply";
import type { CategoryOption } from "@/entities/catalog";
import type { ReviewSummary } from "@/entities/review";

const HOME_REVIEW_PAGE_LIMIT = 36;
const REPEATED_SECTION_MIN_REVIEW_DISTANCE = 8;
const MONTHLY_CATEGORY_FIRST_POSITION = 20;
export const HOME_REVIEW_RAIL_MIN_ITEMS = 2;

export interface HomeSectionPlacement {
  id: string;
  insertAfterReviewCount: number;
  section: HomeSection;
}

export interface MonthlyCategoryRail {
  reviews: ReviewSummary[];
  section: HomeSection;
}

export interface HomeReviewRailExclusionScope {
  sectionId: string;
  feedPrefixReviewCount: number;
  carryResolvedReviewIdsForward?: boolean;
}

interface MonthlyCategoryRailOptions {
  categories: CategoryOption[];
  loadedReviews: ReviewSummary[];
  preferredSubcategoryIds?: readonly string[];
  selectedCategoryId?: string | null;
  serverSection?: HomeSection;
  serverSectionReviews?: ReviewSummary[];
}

export function createMonthlyCategoryRails({
  categories,
  loadedReviews,
  preferredSubcategoryIds = [],
  selectedCategoryId,
  serverSection,
  serverSectionReviews = []
}: MonthlyCategoryRailOptions): MonthlyCategoryRail[] {
  const scopedCategories = sortMonthlyRailCategoriesByPreference(
    monthlyRailCategories(categories, selectedCategoryId),
    preferredSubcategoryIds
  );
  const fallbackCategoryId = serverSection?.context?.categoryId;
  const fallbackCategoryName = serverSection?.context?.categoryName;
  const eligibleCategories =
    scopedCategories.length || !fallbackCategoryId
      ? scopedCategories
      : [
          {
            id: fallbackCategoryId,
            name: fallbackCategoryName ?? "카테고리",
            slug: fallbackCategoryId
          }
        ];
  const eligibleCategoryIds = new Set(eligibleCategories.map((category) => category.id));
  const reviewsByCategoryId = new Map<string, ReviewSummary[]>();
  const seenReviewIdsByCategoryId = new Map<string, Set<string>>();

  for (const review of [...serverSectionReviews, ...loadedReviews]) {
    if (!review.categoryId || !eligibleCategoryIds.has(review.categoryId)) continue;
    const seenReviewIds = seenReviewIdsByCategoryId.get(review.categoryId) ?? new Set<string>();
    if (seenReviewIds.has(review.id)) continue;
    seenReviewIds.add(review.id);
    seenReviewIdsByCategoryId.set(review.categoryId, seenReviewIds);
    const categoryReviews = reviewsByCategoryId.get(review.categoryId) ?? [];
    categoryReviews.push(review);
    reviewsByCategoryId.set(review.categoryId, categoryReviews);
  }

  const preferredCategoryId = serverSection?.context?.categoryId;
  const firstPosition = Math.max(
    0,
    serverSection?.insertAfterReviewCount ?? MONTHLY_CATEGORY_FIRST_POSITION
  );

  return eligibleCategories.map((category, index) => ({
    reviews: reviewsByCategoryId.get(category.id) ?? [],
    section: {
      key: "monthly-category",
      title: serverSection?.title ?? "이번 달의 발견",
      subtitle: `${category.name}에서 반응이 모인 리뷰`,
      source:
        category.id === preferredCategoryId && serverSection ? serverSection.source : "category",
      layout: "horizontal",
      insertAfterReviewCount: firstPosition + index * HOME_REVIEW_PAGE_LIMIT,
      state: category.id === preferredCategoryId && serverSection ? serverSection.state : "ready",
      context: {
        categoryId: category.id,
        categoryName: category.name
      },
      items: []
    }
  }));
}

export function createHomeSectionPlacements(
  sections: HomeSection[],
  loadedReviewCount: number
): HomeSectionPlacement[] {
  const positionedSections = sections
    .filter(
      (section): section is HomeSection & { insertAfterReviewCount: number } =>
        typeof section.insertAfterReviewCount === "number" && section.insertAfterReviewCount >= 0
    )
    .sort((left, right) => left.insertAfterReviewCount - right.insertAfterReviewCount);

  const placements = positionedSections
    .filter((section) => section.insertAfterReviewCount <= loadedReviewCount)
    .map((section) => ({
      id: placementId(section, 0),
      insertAfterReviewCount: section.insertAfterReviewCount,
      section
    }));
  const sponsorSection = positionedSections.find((section) => section.key === "sponsor-slot");
  if (!sponsorSection) return placements;

  const reservedPositions = positionedSections.map((section) => section.insertAfterReviewCount);
  let repeatIndex = 1;
  let nextPosition = sponsorSection.insertAfterReviewCount + HOME_REVIEW_PAGE_LIMIT;

  while (nextPosition <= loadedReviewCount) {
    nextPosition = moveAfterNearbyInitialSection(nextPosition, reservedPositions);
    if (nextPosition > loadedReviewCount) break;

    placements.push({
      id: placementId(sponsorSection, repeatIndex),
      insertAfterReviewCount: nextPosition,
      section: sponsorSection
    });
    repeatIndex += 1;
    nextPosition += HOME_REVIEW_PAGE_LIMIT;
  }

  return placements.sort(
    (left, right) => left.insertAfterReviewCount - right.insertAfterReviewCount
  );
}

export function homeSectionCategoryId(section: HomeSection, fallbackCategoryId?: string | null) {
  return section.context?.categoryId ?? fallbackCategoryId ?? null;
}

export function homeSectionPlacementId(section: HomeSection) {
  return placementId(section, 0);
}

export function eligibleHomeReviewRailReviews(
  reviews: ReviewSummary[],
  excludedReviewIds: readonly string[],
  minimumItemCount = HOME_REVIEW_RAIL_MIN_ITEMS
) {
  const excludedIds = new Set(excludedReviewIds);
  const seenIds = new Set<string>();
  const eligibleReviews = reviews.filter((review) => {
    if (excludedIds.has(review.id) || seenIds.has(review.id)) return false;
    seenIds.add(review.id);
    return true;
  });
  return eligibleReviews.length >= Math.max(1, minimumItemCount) ? eligibleReviews : [];
}

export function createHomeReviewRailExclusions(
  feedReviewIds: readonly string[],
  orderedScopes: readonly HomeReviewRailExclusionScope[],
  resolvedReviewIdsBySection: Readonly<Record<string, readonly string[]>>
) {
  const priorRailReviewIds = new Set<string>();
  return orderedScopes.reduce<Record<string, string[]>>((exclusions, scope) => {
    const feedPrefixReviewCount = Math.max(0, scope.feedPrefixReviewCount);
    const excludedReviewIds = new Set(feedReviewIds.slice(0, feedPrefixReviewCount));
    for (const reviewId of priorRailReviewIds) {
      excludedReviewIds.add(reviewId);
    }
    exclusions[scope.sectionId] = [...excludedReviewIds];

    if (scope.carryResolvedReviewIdsForward) {
      for (const reviewId of resolvedReviewIdsBySection[scope.sectionId] ?? []) {
        priorRailReviewIds.add(reviewId);
      }
    }
    return exclusions;
  }, {});
}

function moveAfterNearbyInitialSection(position: number, reservedPositions: number[]) {
  let nextPosition = position;
  let nearbyPosition = reservedPositions.find(
    (reservedPosition) =>
      Math.abs(reservedPosition - nextPosition) < REPEATED_SECTION_MIN_REVIEW_DISTANCE
  );

  while (nearbyPosition !== undefined) {
    nextPosition = nearbyPosition + REPEATED_SECTION_MIN_REVIEW_DISTANCE;
    nearbyPosition = reservedPositions.find(
      (reservedPosition) =>
        Math.abs(reservedPosition - nextPosition) < REPEATED_SECTION_MIN_REVIEW_DISTANCE
    );
  }

  return nextPosition;
}

function placementId(section: HomeSection, repeatIndex: number) {
  const placementScope =
    section.key === "monthly-category"
      ? `slot-${section.insertAfterReviewCount ?? "unpositioned"}`
      : (section.context?.categoryId ?? "all");
  const repeatSuffix = repeatIndex ? `-repeat-${repeatIndex}` : "";
  return `home-section-${section.key}-${placementScope}${repeatSuffix}`;
}

function monthlyRailCategories(categories: CategoryOption[], selectedCategoryId?: string | null) {
  if (selectedCategoryId) {
    const selectedCategory = categories.find((category) => category.id === selectedCategoryId);
    if (!selectedCategory) return [];
    return selectedCategory.children?.length ? selectedCategory.children : [selectedCategory];
  }

  return categories.flatMap((category) =>
    category.children?.length ? category.children : [category]
  );
}

function sortMonthlyRailCategoriesByPreference(
  categories: CategoryOption[],
  preferredSubcategoryIds: readonly string[]
) {
  const eligibleCategoryIds = new Set(categories.map((category) => category.id));
  const preferenceRankByCategoryId = new Map<string, number>();

  for (const categoryId of preferredSubcategoryIds) {
    if (
      !categoryId.trim() ||
      !eligibleCategoryIds.has(categoryId) ||
      preferenceRankByCategoryId.has(categoryId)
    ) {
      continue;
    }
    preferenceRankByCategoryId.set(categoryId, preferenceRankByCategoryId.size);
  }

  if (!preferenceRankByCategoryId.size) return categories;

  return categories
    .map((category, canonicalIndex) => ({
      canonicalIndex,
      category,
      preferenceRank: preferenceRankByCategoryId.get(category.id)
    }))
    .sort((left, right) => {
      if (left.preferenceRank === undefined && right.preferenceRank === undefined) {
        return left.canonicalIndex - right.canonicalIndex;
      }
      if (left.preferenceRank === undefined) return 1;
      if (right.preferenceRank === undefined) return -1;
      return (
        left.preferenceRank - right.preferenceRank || left.canonicalIndex - right.canonicalIndex
      );
    })
    .map(({ category }) => category);
}
