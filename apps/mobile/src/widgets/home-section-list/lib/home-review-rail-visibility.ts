export interface HomeReviewRailVisibilityEntry {
  id: string;
  index: number;
  mediaHeight: number;
  mediaOffset?: number;
}

export interface HomeReviewRailItemLayout {
  y: number;
  height: number;
}

export interface VisibleHomeReviewRailIdsOptions {
  entries: readonly HomeReviewRailVisibilityEntry[];
  getLayout: (index: number) => HomeReviewRailItemLayout | undefined;
  absoluteScrollOffset: number;
  firstItemOffset: number;
  viewportHeight: number;
  itemVisiblePercentThreshold?: number;
}

export function visibleHomeReviewRailIds({
  entries,
  getLayout,
  absoluteScrollOffset,
  firstItemOffset,
  viewportHeight,
  itemVisiblePercentThreshold = 1
}: VisibleHomeReviewRailIdsOptions) {
  const visibleIds = new Set<string>();
  if (viewportHeight <= 0) return visibleIds;

  const adjustedOffset = absoluteScrollOffset - firstItemOffset;
  const viewportEnd = adjustedOffset + viewportHeight;

  for (const entry of entries) {
    const layout = getLayout(entry.index);
    if (!layout || entry.mediaHeight <= 0) continue;

    const bandStart = layout.y + Math.max(0, entry.mediaOffset ?? 0);
    const bandEnd = bandStart + entry.mediaHeight;
    const visibleHeight = Math.min(bandEnd, viewportEnd) - Math.max(bandStart, adjustedOffset);

    if (
      visibleHeight > 0 &&
      visibleHeight * 100 >= entry.mediaHeight * itemVisiblePercentThreshold
    ) {
      visibleIds.add(entry.id);
    }
  }

  return visibleIds;
}
