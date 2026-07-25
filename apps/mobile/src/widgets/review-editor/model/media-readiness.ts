export interface ReviewMediaReadinessItem {
  mediaType: "image" | "video";
  stickerCount: number;
}

export function isReviewMediaReadyForDetails(items: ReviewMediaReadinessItem[]) {
  return (
    items.some((item) => item.mediaType === "image") &&
    items.every((item) => item.stickerCount > 0)
  );
}
