export type VideoViewportDirection = "forward" | "backward";

const DEFAULT_VISIBLE_RATIO = 0.01;

export function resolveViewportDirection(
  previousOffset: number,
  nextOffset: number,
  currentDirection: VideoViewportDirection,
  minimumDelta = 0.5
): VideoViewportDirection {
  const delta = nextOffset - previousOffset;
  if (!Number.isFinite(delta) || Math.abs(delta) < minimumDelta) return currentDirection;
  return delta > 0 ? "forward" : "backward";
}

export function resolveVisiblePageIndexes(
  offset: number,
  pageSize: number,
  itemCount: number,
  minimumVisibleRatio = DEFAULT_VISIBLE_RATIO
) {
  const visibleIndexes = new Set<number>();
  if (!Number.isFinite(offset) || !Number.isFinite(pageSize) || pageSize <= 0 || itemCount <= 0) {
    return visibleIndexes;
  }

  const normalizedItemCount = Math.max(0, Math.floor(itemCount));
  const maximumOffset = Math.max(0, pageSize * (normalizedItemCount - 1));
  const normalizedOffset = Math.min(maximumOffset, Math.max(0, offset));
  const viewportEnd = normalizedOffset + pageSize;
  const firstCandidate = Math.max(0, Math.floor(normalizedOffset / pageSize));
  const lastCandidate = Math.min(
    normalizedItemCount - 1,
    Math.floor(Math.max(normalizedOffset, viewportEnd - Number.EPSILON) / pageSize)
  );
  const normalizedMinimumRatio = Math.min(1, Math.max(0, minimumVisibleRatio));

  for (let index = firstCandidate; index <= lastCandidate; index += 1) {
    const itemStart = index * pageSize;
    const itemEnd = itemStart + pageSize;
    const intersection = Math.max(
      0,
      Math.min(itemEnd, viewportEnd) - Math.max(itemStart, normalizedOffset)
    );
    if (intersection / pageSize + Number.EPSILON >= normalizedMinimumRatio) {
      visibleIndexes.add(index);
    }
  }

  return visibleIndexes;
}

export function resolveDirectionalViewportResidency({
  itemIds,
  visibleItemIds,
  direction,
  prewarmItemCount = 1
}: {
  itemIds: readonly string[];
  visibleItemIds: ReadonlySet<string>;
  direction: VideoViewportDirection;
  prewarmItemCount?: number;
}) {
  const itemIndexById = new Map(itemIds.map((id, index) => [id, index]));
  const visibleIds = new Set([...visibleItemIds].filter((itemId) => itemIndexById.has(itemId)));
  const mountedIds = new Set(visibleIds);
  if (!visibleIds.size || prewarmItemCount <= 0) {
    return { visibleIds, mountedIds };
  }

  const visibleIndexes = [...visibleIds].flatMap((itemId) => {
    const index = itemIndexById.get(itemId);
    return index === undefined ? [] : [index];
  });
  const normalizedPrewarmCount = Math.max(0, Math.floor(prewarmItemCount));
  const firstVisibleIndex = Math.min(...visibleIndexes);
  const lastVisibleIndex = Math.max(...visibleIndexes);

  for (let distance = 1; distance <= normalizedPrewarmCount; distance += 1) {
    const prewarmIndex =
      direction === "forward" ? lastVisibleIndex + distance : firstVisibleIndex - distance;
    const prewarmId = itemIds[prewarmIndex];
    if (prewarmId) mountedIds.add(prewarmId);
  }

  return { visibleIds, mountedIds };
}

export function equalStringSets(left: ReadonlySet<string>, right: ReadonlySet<string>) {
  return left.size === right.size && [...left].every((value) => right.has(value));
}
