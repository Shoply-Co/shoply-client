export interface ReviewMediaReadinessItem {
  mediaType: "image" | "video";
  stickerCount: number;
}

export function isReviewMediaReadyForDetails(items: ReviewMediaReadinessItem[]) {
  return items.length > 0 && items.some((item) => item.stickerCount > 0);
}
