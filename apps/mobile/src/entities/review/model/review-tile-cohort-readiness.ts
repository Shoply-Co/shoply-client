import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppState } from "react-native";
import { getReviewTileMediaDescriptor } from "./review-tile-media";
import type { ReviewSummary } from "./types";

export const REVIEW_TILE_COHORT_TIMEOUT_MS = 1_800;

export interface ReviewTileCohort {
  key: string;
  reviewIds: string[];
}

export interface ReviewTileCohortReadinessState {
  key: string;
  reviewIds: ReadonlySet<string>;
  terminalReviewIds: ReadonlySet<string>;
  timedOut: boolean;
}

interface ReviewTileCohortReadinessOptions {
  enabled: boolean;
  initialItemCount: number;
  reviews: readonly ReviewSummary[];
  timeoutMs?: number;
}

export function createReviewTileCohort(
  reviews: readonly ReviewSummary[],
  initialItemCount: number
): ReviewTileCohort {
  const initialReviews = reviews.slice(0, Math.max(0, Math.floor(initialItemCount)));
  return {
    key: JSON.stringify(
      initialReviews.map((review) => [review.id, getReviewTileMediaDescriptor(review).identity])
    ),
    reviewIds: initialReviews.map((review) => review.id)
  };
}

export function createReviewTileCohortReadinessState(
  cohort: ReviewTileCohort
): ReviewTileCohortReadinessState {
  return {
    key: cohort.key,
    reviewIds: new Set(cohort.reviewIds),
    terminalReviewIds: new Set(),
    timedOut: false
  };
}

export function markReviewTileCohortItemTerminal(
  state: ReviewTileCohortReadinessState,
  reviewId: string
): ReviewTileCohortReadinessState {
  if (!state.reviewIds.has(reviewId) || state.terminalReviewIds.has(reviewId)) return state;
  return {
    ...state,
    terminalReviewIds: new Set([...state.terminalReviewIds, reviewId])
  };
}

export function markReviewTileCohortTimedOut(
  state: ReviewTileCohortReadinessState
): ReviewTileCohortReadinessState {
  return state.timedOut ? state : { ...state, timedOut: true };
}

export function isReviewTileCohortTerminal(state: ReviewTileCohortReadinessState) {
  return (
    state.timedOut ||
    state.reviewIds.size === 0 ||
    state.terminalReviewIds.size === state.reviewIds.size
  );
}

export function useReviewTileCohortReadiness({
  enabled,
  initialItemCount,
  reviews,
  timeoutMs = REVIEW_TILE_COHORT_TIMEOUT_MS
}: ReviewTileCohortReadinessOptions) {
  const cohort = useMemo(
    () => createReviewTileCohort(reviews, initialItemCount),
    [initialItemCount, reviews]
  );
  const [readinessState, setReadinessState] = useState<ReviewTileCohortReadinessState>(() =>
    createReviewTileCohortReadinessState(cohort)
  );
  const [appIsActive, setAppIsActive] = useState(
    AppState.currentState !== "background" && AppState.currentState !== "inactive"
  );
  const timeoutBudgetRef = useRef({
    cohortKey: cohort.key,
    remainingMs: Math.max(0, timeoutMs)
  });
  const activeState =
    readinessState.key === cohort.key
      ? readinessState
      : createReviewTileCohortReadinessState(cohort);
  const cohortKey = cohort.key;
  const hasMediaCohort = cohort.reviewIds.length > 0;
  const cohortTerminal = isReviewTileCohortTerminal(activeState);
  const preparing = enabled && hasMediaCohort && !cohortTerminal;

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (nextState) => {
      setAppIsActive(nextState === "active");
    });
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    setReadinessState((current) =>
      current.key === cohort.key ? current : createReviewTileCohortReadinessState(cohort)
    );
  }, [cohort]);

  useEffect(() => {
    timeoutBudgetRef.current = {
      cohortKey,
      remainingMs: Math.max(0, timeoutMs)
    };
  }, [cohortKey, timeoutMs]);

  useEffect(() => {
    if (!preparing || !appIsActive) return;

    const remainingMs =
      timeoutBudgetRef.current.cohortKey === cohortKey
        ? timeoutBudgetRef.current.remainingMs
        : Math.max(0, timeoutMs);
    const startedAt = Date.now();
    const timeout = setTimeout(() => {
      setReadinessState((current) => {
        if (current.key !== cohortKey) return current;
        return markReviewTileCohortTimedOut(current);
      });
    }, remainingMs);
    return () => {
      clearTimeout(timeout);
      timeoutBudgetRef.current = {
        cohortKey,
        remainingMs: remainingReviewTileCohortTimeout(remainingMs, Date.now() - startedAt)
      };
    };
  }, [appIsActive, cohortKey, preparing, timeoutMs]);

  const markReviewMediaTerminal = useCallback(
    (reviewId: string) => {
      setReadinessState((current) => {
        const currentState =
          current.key === cohort.key ? current : createReviewTileCohortReadinessState(cohort);
        const nextState = markReviewTileCohortItemTerminal(currentState, reviewId);
        return nextState === currentState ? current : nextState;
      });
    },
    [cohort]
  );

  return {
    cohortReviewIds: cohort.reviewIds,
    markReviewMediaTerminal,
    preparing,
    revealed: !hasMediaCohort || cohortTerminal
  };
}

export function remainingReviewTileCohortTimeout(remainingMs: number, elapsedMs: number) {
  return Math.max(0, remainingMs - Math.max(0, elapsedMs));
}
