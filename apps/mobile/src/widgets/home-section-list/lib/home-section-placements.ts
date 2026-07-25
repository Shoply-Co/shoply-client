import type { HomeSection } from "@/shared/api/generated/shoply";
import type { CategoryOption } from "@/entities/catalog";
import type { ReviewSummary } from "@/entities/review";

const HOME_REVIEW_PAGE_LIMIT = 36;
const REPEATED_SECTION_MIN_REVIEW_DISTANCE = 8;
const MONTHLY_CATEGORY_FIRST_POSITION = 20;

export interface HomeSectionPlacement {
  id: string;
  insertAfterReviewCount: number;
  section: HomeSection;
}

export interface MonthlyCategoryRail {
  reviews: ReviewSummary[];
  section: HomeSection;
}

interface MonthlyCategoryRailOptions {
  categories: CategoryOption[];
  loadedReviews: ReviewSummary[];
  selectedCategoryId?: string | null;
  serverSection?: HomeSection;
  serverSectionReviews?: ReviewSummary[];
}

export function createMonthlyCategoryRails({
  categories,
  loadedReviews,
  selectedCategoryId,
  serverSection,
  serverSectionReviews = []
}: MonthlyCategoryRailOptions): MonthlyCategoryRail[] {
  const scopedCategories = monthlyRailCategories(categories, selectedCategoryId);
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
  const firstSeenCategoryOrder = new Map<string, number>();

  for (const review of [...serverSectionReviews, ...loadedReviews]) {
    if (!review.categoryId || !eligibleCategoryIds.has(review.categoryId)) continue;
    if (!firstSeenCategoryOrder.has(review.categoryId)) {
      firstSeenCategoryOrder.set(review.categoryId, firstSeenCategoryOrder.size);
    }
    const seenReviewIds = seenReviewIdsByCategoryId.get(review.categoryId) ?? new Set<string>();
    if (seenReviewIds.has(review.id)) continue;
    seenReviewIds.add(review.id);
    seenReviewIdsByCategoryId.set(review.categoryId, seenReviewIds);
    const categoryReviews = reviewsByCategoryId.get(review.categoryId) ?? [];
    categoryReviews.push(review);
    reviewsByCategoryId.set(review.categoryId, categoryReviews);
  }

  const preferredCategoryId = serverSection?.context?.categoryId;
  const orderedCategories = eligibleCategories
    .filter((category) => (reviewsByCategoryId.get(category.id)?.length ?? 0) > 0)
    .sort((left, right) => {
      if (left.id === preferredCategoryId) return -1;
      if (right.id === preferredCategoryId) return 1;
      return (
        (firstSeenCategoryOrder.get(left.id) ?? Number.MAX_SAFE_INTEGER) -
        (firstSeenCategoryOrder.get(right.id) ?? Number.MAX_SAFE_INTEGER)
      );
    });
  const firstPosition = Math.max(
    0,
    serverSection?.insertAfterReviewCount ?? MONTHLY_CATEGORY_FIRST_POSITION
  );

  return orderedCategories.map((category, index) => ({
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
  const categoryId = section.context?.categoryId ?? "all";
  const repeatSuffix = repeatIndex ? `-repeat-${repeatIndex}` : "";
  return `home-section-${section.key}-${categoryId}${repeatSuffix}`;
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
