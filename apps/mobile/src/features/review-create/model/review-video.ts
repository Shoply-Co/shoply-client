export const REVIEW_VIDEO_MAX_DURATION_SECONDS = 30;
export const REVIEW_VIDEO_MAX_DURATION_MS = REVIEW_VIDEO_MAX_DURATION_SECONDS * 1000;
export const REVIEW_VIDEO_SOURCE_MAX_DURATION_SECONDS = 90;
export const REVIEW_VIDEO_SOURCE_MAX_DURATION_MS = REVIEW_VIDEO_SOURCE_MAX_DURATION_SECONDS * 1000;

export function reviewVideoClipStartSeconds(
  startSeconds: number | null | undefined,
  durationSeconds?: number | null
) {
  const numericStart = Number(startSeconds ?? 0);
  const requested = Number.isFinite(numericStart) ? Math.max(0, numericStart) : 0;
  if (!Number.isFinite(durationSeconds) || !durationSeconds || durationSeconds <= 0) {
    return requested;
  }

  return Math.min(requested, Math.max(0, durationSeconds - REVIEW_VIDEO_MAX_DURATION_SECONDS));
}

export function reviewVideoClipDurationSeconds(
  durationSeconds?: number | null,
  startSeconds?: number | null
) {
  if (!Number.isFinite(durationSeconds) || !durationSeconds || durationSeconds <= 0) {
    return REVIEW_VIDEO_MAX_DURATION_SECONDS;
  }

  const start = reviewVideoClipStartSeconds(startSeconds, durationSeconds);
  return Math.min(
    Math.max(0, durationSeconds - start),
    REVIEW_VIDEO_MAX_DURATION_SECONDS
  );
}

export function reviewVideoSourceDurationAllowed(durationMs?: number | null) {
  return (
    !Number.isFinite(durationMs) ||
    !durationMs ||
    durationMs <= REVIEW_VIDEO_SOURCE_MAX_DURATION_MS
  );
}
