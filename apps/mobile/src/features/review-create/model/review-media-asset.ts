export interface ReviewMediaAssetMetadataInput {
  type?: "image" | "video" | "livePhoto" | "pairedVideo" | null;
  uri: string;
  fileName?: string | null;
  mimeType?: string | null;
  duration?: number | null;
}

export interface ReviewMediaAssetUploadMetadata {
  mediaType: "image" | "video";
  fileName: string;
  mimeType: string;
}

const VIDEO_EXTENSIONS = new Set(["3g2", "3gp", "m4v", "mov", "mp4", "webm"]);
const IMAGE_EXTENSIONS = new Set(["gif", "heic", "heif", "jpeg", "jpg", "png", "webp"]);
const GENERIC_BINARY_MIME_TYPES = new Set([
  "application/octet-stream",
  "binary/octet-stream",
  "application/x-empty"
]);

export function resolveReviewMediaAssetUploadMetadata(
  asset: ReviewMediaAssetMetadataInput,
  fallbackBaseName: string
): ReviewMediaAssetUploadMetadata {
  const declaredMimeType = normalizeMimeType(asset.mimeType);
  const normalizedMimeType =
    declaredMimeType && !GENERIC_BINARY_MIME_TYPES.has(declaredMimeType)
      ? declaredMimeType
      : null;
  const extension = fileExtension(asset.fileName) ?? fileExtension(asset.uri);
  const mediaType = resolveMediaType(asset, normalizedMimeType, extension);
  const mimeType = normalizedMimeType ?? inferMimeType(mediaType, extension);
  const fallbackExtension = extensionForMimeType(mimeType, mediaType);

  return {
    mediaType,
    fileName: resolveUploadFileName(asset.fileName, fallbackBaseName, fallbackExtension),
    mimeType
  };
}

function resolveMediaType(
  asset: ReviewMediaAssetMetadataInput,
  mimeType: string | null,
  extension: string | null
): "image" | "video" {
  if (mimeType?.startsWith("video/")) return "video";
  if (mimeType?.startsWith("image/")) return "image";
  if (asset.type === "video" || asset.type === "pairedVideo") return "video";
  if (asset.type === "image" || asset.type === "livePhoto") return "image";
  if (extension && VIDEO_EXTENSIONS.has(extension)) return "video";
  if (extension && IMAGE_EXTENSIONS.has(extension)) return "image";
  if (typeof asset.duration === "number" && asset.duration > 0) return "video";
  return "image";
}

function inferMimeType(mediaType: "image" | "video", extension: string | null) {
  if (mediaType === "video") {
    if (extension === "mov") return "video/quicktime";
    if (extension === "webm") return "video/webm";
    if (extension === "3gp") return "video/3gpp";
    if (extension === "3g2") return "video/3gpp2";
    if (extension === "m4v") return "video/x-m4v";
    return "video/mp4";
  }

  if (extension === "png") return "image/png";
  if (extension === "webp") return "image/webp";
  if (extension === "gif") return "image/gif";
  if (extension === "heic") return "image/heic";
  if (extension === "heif") return "image/heif";
  return "image/jpeg";
}

function extensionForMimeType(mimeType: string, mediaType: "image" | "video") {
  const extension = {
    "image/gif": "gif",
    "image/heic": "heic",
    "image/heic-sequence": "heic",
    "image/heif": "heif",
    "image/heif-sequence": "heif",
    "image/jpeg": "jpg",
    "image/jpg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
    "video/3gpp": "3gp",
    "video/3gpp2": "3g2",
    "video/mp4": "mp4",
    "video/quicktime": "mov",
    "video/webm": "webm",
    "video/x-m4v": "m4v"
  }[mimeType];
  return extension ?? (mediaType === "video" ? "mp4" : "jpg");
}

function fileExtension(value?: string | null) {
  if (!value) return null;
  const withoutQuery = value.split(/[?#]/, 1)[0] ?? value;
  const match = withoutQuery.toLowerCase().match(/\.([a-z0-9]+)$/);
  return match?.[1] ?? null;
}

function normalizeMimeType(value?: string | null) {
  return value?.split(";", 1)[0]?.trim().toLowerCase() || null;
}

function resolveUploadFileName(
  value: string | null | undefined,
  fallbackBaseName: string,
  extension: string
) {
  const selectedName = value?.trim();
  const nameWithExtension = selectedName
    ? fileExtension(selectedName)
      ? selectedName
      : `${selectedName}.${extension}`
    : `${fallbackBaseName}.${extension}`;

  if (nameWithExtension.length <= 255) return nameWithExtension;

  const suffix = `.${fileExtension(nameWithExtension) ?? extension}`;
  return `${nameWithExtension.slice(0, Math.max(1, 255 - suffix.length))}${suffix}`;
}
