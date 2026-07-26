export function prepareReviewMediaForDirectUpload<TMedia, TUpload>(
  mediaItems: readonly TMedia[],
  toUploadMedia: (mediaItem: TMedia, index: number) => TUpload
) {
  return mediaItems.map((mediaItem, index) => ({
    mediaItem,
    uploadMedia: toUploadMedia(mediaItem, index)
  }));
}
