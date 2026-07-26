const VIDEO_FILE_URL_PATTERN = /\.(mp4|m4v|mov|webm|m3u8)(?:[?#&]|$)/i;
const IMAGE_FILE_URL_PATTERN = /\.(avif|gif|heic|jpe?g|png|webp)(?:[?#&]|$)/i;
const VIDEO_PATH_PATTERN = /\/video\//i;
const IMAGE_PATH_PATTERN = /\/image\//i;
const DATA_VIDEO_PATTERN = /^data:video\//i;
const DATA_IMAGE_PATTERN = /^data:image\//i;

export function firstNonEmptyString(...values: Array<string | null | undefined>) {
  return values.find((value): value is string => Boolean(value?.trim()));
}

export function isLikelyVideoUrl(value?: string | null) {
  if (!value || DATA_IMAGE_PATTERN.test(value) || IMAGE_FILE_URL_PATTERN.test(value)) return false;
  return (
    DATA_VIDEO_PATTERN.test(value) ||
    VIDEO_FILE_URL_PATTERN.test(value) ||
    VIDEO_PATH_PATTERN.test(value)
  );
}

export function isLikelyImageUrl(value?: string | null) {
  if (!value || DATA_VIDEO_PATTERN.test(value) || VIDEO_FILE_URL_PATTERN.test(value)) return false;
  return (
    DATA_IMAGE_PATTERN.test(value) ||
    IMAGE_FILE_URL_PATTERN.test(value) ||
    IMAGE_PATH_PATTERN.test(value)
  );
}
