import { useEffect, useRef, useState } from "react";

export const REVIEW_LIST_FILTER_SKELETON_MINIMUM_MS = 160;

interface ReviewListFilterSkeletonOptions {
  ready?: boolean;
  minimumDurationMs?: number;
}

interface ReviewListFilterTransitionRevealDelayInput {
  framesCommitted: boolean;
  ready: boolean;
  elapsedMs: number;
  minimumDurationMs?: number;
}

export function isReviewListFilterTransitionPending(revealedKey: string, nextKey: string) {
  return revealedKey !== nextKey;
}

export function reviewListFilterTransitionRevealDelay({
  framesCommitted,
  ready,
  elapsedMs,
  minimumDurationMs = REVIEW_LIST_FILTER_SKELETON_MINIMUM_MS
}: ReviewListFilterTransitionRevealDelayInput) {
  if (!framesCommitted || !ready) return null;
  return Math.max(0, Math.max(0, minimumDurationMs) - Math.max(0, elapsedMs));
}

export function useReviewListFilterSkeleton(
  transitionKey: string,
  {
    ready = true,
    minimumDurationMs = REVIEW_LIST_FILTER_SKELETON_MINIMUM_MS
  }: ReviewListFilterSkeletonOptions = {}
) {
  const [revealedKey, setRevealedKey] = useState(transitionKey);
  const [committedTransition, setCommittedTransition] = useState<{
    generation: number;
    key: string;
  } | null>(null);
  const generationRef = useRef(0);
  const transitionRef = useRef<{
    generation: number;
    key: string;
    startedAt: number;
  } | null>(null);
  const transitioning = isReviewListFilterTransitionPending(revealedKey, transitionKey);

  useEffect(() => {
    if (!transitioning) return;

    const generation = generationRef.current + 1;
    generationRef.current = generation;
    transitionRef.current = {
      generation,
      key: transitionKey,
      startedAt: Date.now()
    };
    setCommittedTransition(null);

    let committedFrame: number | null = null;
    const commitFrame = requestAnimationFrame(() => {
      committedFrame = requestAnimationFrame(() => {
        setCommittedTransition({ generation, key: transitionKey });
      });
    });

    return () => {
      cancelAnimationFrame(commitFrame);
      if (committedFrame !== null) cancelAnimationFrame(committedFrame);
    };
  }, [transitionKey, transitioning]);

  useEffect(() => {
    if (!transitioning) return;

    const activeTransition = transitionRef.current;
    const framesCommitted =
      activeTransition?.key === transitionKey &&
      committedTransition?.key === transitionKey &&
      activeTransition.generation === committedTransition.generation;
    const revealDelay = reviewListFilterTransitionRevealDelay({
      elapsedMs: activeTransition ? Date.now() - activeTransition.startedAt : 0,
      framesCommitted,
      minimumDurationMs,
      ready
    });
    if (revealDelay === null || !activeTransition) return;

    const timeout = setTimeout(() => {
      const latestTransition = transitionRef.current;
      if (
        latestTransition?.key === transitionKey &&
        latestTransition.generation === activeTransition.generation
      ) {
        setRevealedKey(transitionKey);
      }
    }, revealDelay);
    return () => clearTimeout(timeout);
  }, [committedTransition, minimumDurationMs, ready, transitionKey, transitioning]);

  return transitioning;
}
