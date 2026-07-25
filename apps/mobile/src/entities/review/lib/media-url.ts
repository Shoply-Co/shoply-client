const VIDEO_FILE_URL_PATTERN = /\.(mp4|m4v|mov|webm|m3u8)(?:[?#]|$)/i;
const IMAGE_FILE_URL_PATTERN = /\.(avif|gif|heic|jpe?g|png|webp)(?:[?#]|$)/i;
const VIDEO_PATH_PATTERN = /\/video\//i;
const IMAGE_PATH_PATTERN = /\/image\//i;

export function firstNonEmptyString(...values: Array<string | null | undefined>) {
  return values.find((value): value is string => Boolean(value?.trim()));
}

export function isLikelyVideoUrl(value?: string | null) {
  if (!value || IMAGE_FILE_URL_PATTERN.test(value)) return false;
  return VIDEO_FILE_URL_PATTERN.test(value) || VIDEO_PATH_PATTERN.test(value);
}

export function isLikelyImageUrl(value?: string | null) {
  if (!value || VIDEO_FILE_URL_PATTERN.test(value)) return false;
  return IMAGE_FILE_URL_PATTERN.test(value) || IMAGE_PATH_PATTERN.test(value);
}
