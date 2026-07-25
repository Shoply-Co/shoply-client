export class ReviewMediaPreparationCancelledError extends Error {
  constructor() {
    super("Review media preparation was cancelled");
    this.name = "ReviewMediaPreparationCancelledError";
  }
}

export async function prepareReviewMediaSequentially<TMedia, TUpload>(
  mediaItems: readonly TMedia[],
  prepare: (mediaItem: TMedia, index: number) => Promise<TUpload>,
  isCurrent: () => boolean
) {
  const prepared: Array<{ mediaItem: TMedia; uploadMedia: TUpload }> = [];

  for (const [index, mediaItem] of mediaItems.entries()) {
    if (!isCurrent()) throw new ReviewMediaPreparationCancelledError();
    const uploadMedia = await prepare(mediaItem, index);
    if (!isCurrent()) throw new ReviewMediaPreparationCancelledError();
    prepared.push({ mediaItem, uploadMedia });
  }

  return prepared;
}
