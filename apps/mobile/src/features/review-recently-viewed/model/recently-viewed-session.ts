import { useMemo, useSyncExternalStore } from "react";
import type { ReviewSummary } from "@/entities/review";

const MAX_RECENTLY_VIEWED_REVIEWS = 100;
const EMPTY_ENTRIES: readonly RecentlyViewedReviewEntry[] = [];

export interface RecentlyViewedReviewEntry {
  review: ReviewSummary;
  viewedAt: string;
}

interface RecentlyViewedSessionSnapshot {
  viewerUserId: string | null;
  entries: readonly RecentlyViewedReviewEntry[];
}

type RecentlyViewedReviewCommit = (
  viewerUserId: string,
  entries: readonly RecentlyViewedReviewEntry[]
) => void;

let snapshot: RecentlyViewedSessionSnapshot = {
  viewerUserId: null,
  entries: EMPTY_ENTRIES
};
const listeners = new Set<() => void>();

export function markReviewRecentlyViewed(
  viewerUserId: string,
  review: ReviewSummary,
  viewedAt = new Date().toISOString()
) {
  markReviewsRecentlyViewed(viewerUserId, [{ review, viewedAt }]);
}

export function markReviewsRecentlyViewed(
  viewerUserId: string,
  viewedEntries: readonly RecentlyViewedReviewEntry[]
) {
  if (!viewedEntries.length) return;
  const currentEntries = snapshot.viewerUserId === viewerUserId ? snapshot.entries : EMPTY_ENTRIES;
  const entries = mergeRecentlyViewedReviews(currentEntries, viewedEntries);
  snapshot = { viewerUserId, entries };
  emitChange();
}

export function createRecentlyViewedReviewBuffer(
  commit: RecentlyViewedReviewCommit = markReviewsRecentlyViewed
) {
  let viewerUserId: string | null = null;
  let entries: readonly RecentlyViewedReviewEntry[] = EMPTY_ENTRIES;
  let lastStagedReviewKey: string | null = null;

  return {
    stage(nextViewerUserId: string, review: ReviewSummary, viewedAt = new Date().toISOString()) {
      if (viewerUserId !== nextViewerUserId) {
        viewerUserId = nextViewerUserId;
        entries = EMPTY_ENTRIES;
        lastStagedReviewKey = null;
      }

      const reviewKey = `${nextViewerUserId}:${review.id}`;
      if (lastStagedReviewKey === reviewKey) return;

      lastStagedReviewKey = reviewKey;
      entries = upsertRecentlyViewedReview(entries, review, viewedAt);
    },
    flush() {
      if (!viewerUserId || !entries.length) return;

      const stagedViewerUserId = viewerUserId;
      const stagedEntries = entries;
      viewerUserId = null;
      entries = EMPTY_ENTRIES;
      lastStagedReviewKey = null;
      commit(stagedViewerUserId, stagedEntries);
    }
  };
}

export function resetRecentlyViewedReviewSession(viewerUserId?: string) {
  if (viewerUserId && snapshot.viewerUserId !== viewerUserId) return;
  if (!snapshot.viewerUserId && snapshot.entries.length === 0) return;
  snapshot = { viewerUserId: null, entries: EMPTY_ENTRIES };
  emitChange();
}

export function useRecentlyViewedReviewEntries(viewerUserId?: string | null) {
  const current = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  return viewerUserId && current.viewerUserId === viewerUserId ? current.entries : EMPTY_ENTRIES;
}

export function useRecentlyViewedReviews(viewerUserId?: string | null) {
  const entries = useRecentlyViewedReviewEntries(viewerUserId);
  return useMemo(
    () =>
      entries.map(({ review, viewedAt }) => ({
        ...review,
        activityAt: viewedAt
      })),
    [entries]
  );
}

export function useRecentlyViewedReviewIds(viewerUserId?: string | null) {
  const entries = useRecentlyViewedReviewEntries(viewerUserId);
  return useMemo(() => new Set(entries.map(({ review }) => review.id)), [entries]);
}

export function upsertRecentlyViewedReview(
  entries: readonly RecentlyViewedReviewEntry[],
  review: ReviewSummary,
  viewedAt: string
): readonly RecentlyViewedReviewEntry[] {
  return [
    {
      review: {
        ...review,
        activityAt: viewedAt
      },
      viewedAt
    },
    ...entries.filter((entry) => entry.review.id !== review.id)
  ].slice(0, MAX_RECENTLY_VIEWED_REVIEWS);
}

function mergeRecentlyViewedReviews(
  currentEntries: readonly RecentlyViewedReviewEntry[],
  viewedEntries: readonly RecentlyViewedReviewEntry[]
) {
  return viewedEntries.reduceRight(
    (entries, entry) => upsertRecentlyViewedReview(entries, entry.review, entry.viewedAt),
    currentEntries
  );
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function getSnapshot() {
  return snapshot;
}

function emitChange() {
  for (const listener of listeners) listener();
}
