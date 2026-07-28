export interface HomeCategoryRailSlotResolution {
  consumedCategoryIds: string[];
  selectedCategoryId: string | null;
  status: "searching" | "selected" | "exhausted";
}

export type HomeCategoryRailSlotResolutions = Readonly<
  Record<number, HomeCategoryRailSlotResolution>
>;

export function homeCategoryRailCandidateIdentity(categoryIds: readonly string[]) {
  return JSON.stringify(categoryIds);
}

export function homeCategoryRailCandidateStartIndex(
  slotIndex: number,
  resolutions: HomeCategoryRailSlotResolutions,
  candidateCount: number
) {
  let candidateIndex = 0;

  for (let previousSlotIndex = 0; previousSlotIndex < slotIndex; previousSlotIndex += 1) {
    const previousResolution = resolutions[previousSlotIndex];
    if (!previousResolution || previousResolution.status === "searching") return null;
    candidateIndex += previousResolution.consumedCategoryIds.length;
  }

  return Math.min(candidateIndex, Math.max(0, candidateCount));
}

export function homeCategoryRailCandidateOffset(resolution?: HomeCategoryRailSlotResolution) {
  if (!resolution) return 0;
  return resolution.status === "selected"
    ? Math.max(0, resolution.consumedCategoryIds.length - 1)
    : resolution.consumedCategoryIds.length;
}

export function homeCategoryRailQueueIsExhausted(
  resolutions: HomeCategoryRailSlotResolutions,
  candidateCount: number
) {
  if (candidateCount <= 0) return true;
  if (Object.values(resolutions).some((resolution) => resolution.status === "searching")) {
    return false;
  }

  const consumedCategoryIds = new Set(
    Object.values(resolutions).flatMap((resolution) => resolution.consumedCategoryIds)
  );
  return consumedCategoryIds.size >= candidateCount;
}

export function homeCategoryRailScheduledSlotCount(
  resolutions: HomeCategoryRailSlotResolutions,
  candidateCount: number
) {
  const normalizedCandidateCount = Math.max(0, candidateCount);
  if (!homeCategoryRailQueueIsExhausted(resolutions, normalizedCandidateCount)) {
    return normalizedCandidateCount;
  }

  return Object.values(resolutions).filter((resolution) => resolution.status === "selected").length;
}

export function withHomeCategoryRailSlotResolution(
  resolutions: HomeCategoryRailSlotResolutions,
  slotIndex: number,
  resolution: HomeCategoryRailSlotResolution
): HomeCategoryRailSlotResolutions {
  const retainedPriorResolutions = Object.fromEntries(
    Object.entries(resolutions).filter(([currentSlotIndex]) => Number(currentSlotIndex) < slotIndex)
  );

  return {
    ...retainedPriorResolutions,
    [slotIndex]: resolution
  };
}

export function homeCategoryRailTailSlotIndexes(
  insertAfterReviewCounts: readonly number[],
  loadedReviewCount: number,
  resolutions: HomeCategoryRailSlotResolutions,
  feedTerminal: boolean
) {
  if (!feedTerminal) return [];

  const firstTailSlotIndex = insertAfterReviewCounts.findIndex(
    (insertAfterReviewCount) => insertAfterReviewCount > loadedReviewCount
  );
  if (firstTailSlotIndex < 0) return [];
  for (let slotIndex = 0; slotIndex < firstTailSlotIndex; slotIndex += 1) {
    if (resolutions[slotIndex]?.status !== "selected") return [];
  }

  const tailSlotIndexes: number[] = [];
  for (
    let slotIndex = firstTailSlotIndex;
    slotIndex < insertAfterReviewCounts.length;
    slotIndex += 1
  ) {
    tailSlotIndexes.push(slotIndex);
    if (resolutions[slotIndex]?.status !== "selected") break;
  }
  return tailSlotIndexes;
}

export function discardDownstreamHomeCategoryRailReviewIds(
  resolvedReviewIdsBySection: Readonly<Record<string, readonly string[]>>,
  slotIndexBySectionId: ReadonlyMap<string, number>,
  changedSlotIndex: number
): Record<string, string[]> {
  return Object.fromEntries(
    Object.entries(resolvedReviewIdsBySection)
      .filter(([sectionId]) => {
        const resolvedSlotIndex = slotIndexBySectionId.get(sectionId);
        return resolvedSlotIndex === undefined || resolvedSlotIndex <= changedSlotIndex;
      })
      .map(([sectionId, reviewIds]) => [sectionId, [...reviewIds]])
  );
}
