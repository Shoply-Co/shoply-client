import {
  type RefObject,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState
} from "react";
import type { FlashListRef, ViewToken } from "@shopify/flash-list";
import { AppState, type ViewabilityConfig } from "react-native";
import { getReviewTileMediaDescriptor } from "./review-tile-media";
import type { ReviewSummary } from "./types";

export const reviewTileVideoPreviewViewabilityConfig: ViewabilityConfig = {
  itemVisiblePercentThreshold: 1,
  minimumViewTime: 0
};
export const REVIEW_VIDEO_EXIT_FRAME_RETENTION_MS = 200;

const EMPTY_PREVIEW_IDS: ReadonlySet<string> = new Set<string>();
const EMPTY_REVIEWS: readonly ReviewSummary[] = [];

interface ReviewTileVideoPreviewOptions {
  enabled?: boolean;
  mountEnabled?: boolean;
  initialMountItemCount?: number;
  preserveVisibleRangeWhenEmpty?: boolean;
  reviews?: readonly ReviewSummary[];
  prewarmItemCount?: number;
}

export type ReviewPrewarmDirection = "forward" | "backward";
export type ReviewVideoPlaybackCommand = "pause" | "play" | "keep";
export type ReviewVideoPlayerStatus = "idle" | "loading" | "readyToPlay" | "error";

export function reviewHasPlayablePrimaryVideo(review: ReviewSummary) {
  const primaryMedia = review.media[0];
  const mediaType = getReviewTileMediaDescriptor(review).kind;
  const videoUrl =
    mediaType === "video"
      ? (primaryMedia?.previewVideoUrl ?? primaryMedia?.url ?? review.mediaUrl)
      : undefined;

  return mediaType === "video" && Boolean(videoUrl);
}

export function useReviewTileVideoPreview({
  enabled = true,
  mountEnabled,
  initialMountItemCount = 0,
  preserveVisibleRangeWhenEmpty = false,
  reviews = EMPTY_REVIEWS,
  prewarmItemCount = 0
}: ReviewTileVideoPreviewOptions = {}) {
  const [visibleVideoReviewIds, setVisibleVideoReviewIds] =
    useState<ReadonlySet<string>>(EMPTY_PREVIEW_IDS);
  const [visibleItemRange, setVisibleItemRange] = useState<ReviewItemRange | null>(null);
  const [prewarmDirection, setPrewarmDirectionState] = useState<ReviewPrewarmDirection>("forward");
  const [initialMountActive, setInitialMountActive] = useState(initialMountItemCount > 0);
  const lastVisibleItemRangeRef = useRef<ReviewItemRange | null>(null);
  const [appIsActive, setAppIsActive] = useState(
    AppState.currentState !== "background" && AppState.currentState !== "inactive"
  );
  const playbackEnabled = enabled && appIsActive;
  const previewMountEnabled = (mountEnabled ?? enabled) && appIsActive;
  const activePreviewReviewIds = resolveActiveReviewVideoIds(
    visibleVideoReviewIds,
    playbackEnabled
  );
  const visibleMountedReviewIds = resolveActiveReviewVideoIds(
    visibleVideoReviewIds,
    previewMountEnabled
  );
  const mountedPreviewReviewIds = useMemo(() => {
    const mountedReviewIds = resolveMountedReviewVideoIds(
      reviews,
      visibleMountedReviewIds,
      visibleItemRange,
      prewarmItemCount,
      prewarmDirection,
      previewMountEnabled
    );
    if (!initialMountActive) return mountedReviewIds;
    return mergeReviewVideoIds(
      mountedReviewIds,
      resolveInitialMountedReviewVideoIds(reviews, initialMountItemCount, previewMountEnabled)
    );
  }, [
    initialMountActive,
    initialMountItemCount,
    prewarmItemCount,
    prewarmDirection,
    previewMountEnabled,
    reviews,
    visibleMountedReviewIds,
    visibleItemRange
  ]);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (nextState) => {
      setAppIsActive(nextState === "active");
    });
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    if (enabled && visibleItemRange) setInitialMountActive(false);
  }, [enabled, visibleItemRange]);

  const updatePrewarmDirection = useCallback((nextDirection: ReviewPrewarmDirection) => {
    setPrewarmDirectionState((current) => (current === nextDirection ? current : nextDirection));
  }, []);

  const onViewableItemsChanged = useCallback(
    ({ viewableItems }: { viewableItems: ViewToken<ReviewSummary>[] }) => {
      const nextVisibleReviewIds = viewableVideoReviewIds(viewableItems);
      const nextVisibleItemRange = viewableReviewItemRange(viewableItems);
      const previousVisibleItemRange = lastVisibleItemRangeRef.current;
      if (nextVisibleItemRange) {
        lastVisibleItemRangeRef.current = nextVisibleItemRange;
        if (enabled) setInitialMountActive(false);
        if (previousVisibleItemRange) {
          const nextDirection = reviewPrewarmDirection(
            previousVisibleItemRange,
            nextVisibleItemRange
          );
          updatePrewarmDirection(nextDirection);
        }
      }
      setVisibleVideoReviewIds((current) =>
        sameStringSet(current, nextVisibleReviewIds) ? current : nextVisibleReviewIds
      );
      setVisibleItemRange((current) => {
        if (!nextVisibleItemRange && preserveVisibleRangeWhenEmpty) return current;
        return sameReviewItemRange(current, nextVisibleItemRange) ? current : nextVisibleItemRange;
      });
    },
    [enabled, preserveVisibleRangeWhenEmpty, updatePrewarmDirection]
  );

  const resetViewableItems = useCallback(() => {
    lastVisibleItemRangeRef.current = null;
    setVisibleVideoReviewIds((current) => (current.size ? EMPTY_PREVIEW_IDS : current));
    setVisibleItemRange((current) => (current ? null : current));
    setPrewarmDirectionState((current) => (current === "forward" ? current : "forward"));
    setInitialMountActive(initialMountItemCount > 0);
  }, [initialMountItemCount]);

  return {
    activePreviewReviewIds,
    mountedPreviewReviewIds,
    onViewableItemsChanged,
    resetViewableItems,
    updatePrewarmDirection,
    viewabilityConfig: reviewTileVideoPreviewViewabilityConfig
  };
}

export function useReviewTileViewabilityRefresh<T>(
  listRef: RefObject<FlashListRef<T> | null>,
  dataIdentity: string,
  resetViewableItems: () => void
) {
  const previousDataIdentityRef = useRef<string | null>(null);

  useLayoutEffect(() => {
    const previousDataIdentity = previousDataIdentityRef.current;
    previousDataIdentityRef.current = dataIdentity;
    // FlashList can suppress viewability callbacks when a replacement dataset
    // occupies the same indices. An append keeps the current viewport intact,
    // so resetting it would needlessly pause and reload visible videos.
    if (
      previousDataIdentity === null ||
      !reviewTileDatasetKeepsExistingPrefix(previousDataIdentity, dataIdentity)
    ) {
      resetViewableItems();
    }
    const frame = requestAnimationFrame(() => {
      listRef.current?.recomputeViewableItems();
    });
    return () => cancelAnimationFrame(frame);
  }, [dataIdentity, listRef, resetViewableItems]);
}

export function reviewTileDatasetKeepsExistingPrefix(
  previousDataIdentity: string,
  nextDataIdentity: string
) {
  if (previousDataIdentity === nextDataIdentity) return true;
  const previousEntries = parseReviewTileDatasetIdentity(previousDataIdentity);
  const nextEntries = parseReviewTileDatasetIdentity(nextDataIdentity);
  if (!previousEntries || !nextEntries || previousEntries.length > nextEntries.length) {
    return false;
  }
  return previousEntries.every((entry, index) => entry === nextEntries[index]);
}

export function viewableVideoReviewIds(
  viewableItems: Array<Pick<ViewToken<ReviewSummary>, "index" | "isViewable" | "item">>
) {
  const reviewIds = [...viewableItems]
    .filter((token) => token.isViewable && reviewHasPlayablePrimaryVideo(token.item))
    .sort((left, right) => (left.index ?? 0) - (right.index ?? 0))
    .map((token) => token.item.id);

  return reviewIds.length ? new Set(reviewIds) : EMPTY_PREVIEW_IDS;
}

export function resolveActiveReviewVideoIds(
  visibleVideoReviewIds: ReadonlySet<string>,
  enabled: boolean
) {
  return enabled && visibleVideoReviewIds.size ? visibleVideoReviewIds : EMPTY_PREVIEW_IDS;
}

export interface ReviewItemRange {
  first: number;
  last: number;
}

export function viewableReviewItemRange(
  viewableItems: Array<Pick<ViewToken<ReviewSummary>, "index" | "isViewable">>
) {
  const indexes = viewableItems.flatMap((token) =>
    token.isViewable && token.index !== null ? [token.index] : []
  );
  if (!indexes.length) return null;
  return {
    first: Math.min(...indexes),
    last: Math.max(...indexes)
  } satisfies ReviewItemRange;
}

export function resolveMountedReviewVideoIds(
  reviews: readonly ReviewSummary[],
  activeReviewIds: ReadonlySet<string>,
  visibleItemRange: ReviewItemRange | null,
  prewarmItemCount: number,
  prewarmDirection: ReviewPrewarmDirection,
  enabled: boolean
) {
  if (!enabled) return EMPTY_PREVIEW_IDS;
  const mountedReviewIds = new Set(activeReviewIds);
  if (!visibleItemRange || prewarmItemCount <= 0 || !reviews.length) {
    return mountedReviewIds.size ? mountedReviewIds : EMPTY_PREVIEW_IDS;
  }

  const normalizedPrewarmItemCount = Math.max(0, Math.floor(prewarmItemCount));
  const first =
    prewarmDirection === "forward"
      ? visibleItemRange.last + 1
      : Math.max(0, visibleItemRange.first - normalizedPrewarmItemCount);
  const last =
    prewarmDirection === "forward"
      ? Math.min(reviews.length - 1, visibleItemRange.last + normalizedPrewarmItemCount)
      : visibleItemRange.first - 1;
  for (let index = first; index <= last; index += 1) {
    const review = reviews[index];
    if (review && reviewHasPlayablePrimaryVideo(review)) {
      mountedReviewIds.add(review.id);
    }
  }
  return mountedReviewIds.size ? mountedReviewIds : EMPTY_PREVIEW_IDS;
}

export function resolveInitialMountedReviewVideoIds(
  reviews: readonly ReviewSummary[],
  initialItemCount: number,
  enabled: boolean
) {
  if (!enabled || initialItemCount <= 0) return EMPTY_PREVIEW_IDS;
  const reviewIds = reviews
    .slice(0, Math.max(0, Math.floor(initialItemCount)))
    .filter(reviewHasPlayablePrimaryVideo)
    .map((review) => review.id);
  return reviewIds.length ? new Set(reviewIds) : EMPTY_PREVIEW_IDS;
}

function reviewPrewarmDirection(
  previous: ReviewItemRange,
  next: ReviewItemRange
): ReviewPrewarmDirection {
  if (next.first < previous.first || next.last < previous.last) return "backward";
  return "forward";
}

export function shouldMountReviewTileVideoPlayer(mounted: boolean, previewFailed: boolean) {
  return mounted && !previewFailed;
}

export function resolveReviewVideoPlayerResidency(mounted: boolean, retainedMounted: boolean) {
  return {
    shouldMount: mounted || retainedMounted,
    shouldScheduleRelease: !mounted && retainedMounted
  };
}

export function reviewVideoSourceUris(preferredUri?: string | null, fallbackUri?: string | null) {
  return [
    ...new Set(
      [preferredUri, fallbackUri].filter((value): value is string => Boolean(value?.trim()))
    )
  ];
}

export function resolveReviewVideoPlaybackCommand(
  active: boolean,
  firstFrameReady: boolean,
  status: ReviewVideoPlayerStatus
): ReviewVideoPlaybackCommand {
  if (!active || !firstFrameReady) return "pause";
  return status === "readyToPlay" ? "play" : "keep";
}

function sameStringSet(left: ReadonlySet<string>, right: ReadonlySet<string>) {
  return left.size === right.size && [...left].every((value) => right.has(value));
}

function mergeReviewVideoIds(left: ReadonlySet<string>, right: ReadonlySet<string>) {
  if (!right.size) return left;
  if (!left.size) return right;
  return new Set([...left, ...right]);
}

function sameReviewItemRange(left: ReviewItemRange | null, right: ReviewItemRange | null) {
  return left?.first === right?.first && left?.last === right?.last;
}

function parseReviewTileDatasetIdentity(dataIdentity: string) {
  try {
    const entries: unknown = JSON.parse(dataIdentity);
    return Array.isArray(entries) ? entries.map((entry) => JSON.stringify(entry)) : null;
  } catch {
    return null;
  }
}
