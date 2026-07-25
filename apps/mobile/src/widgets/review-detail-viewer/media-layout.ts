export interface MediaDimensions {
  width?: number | null;
  height?: number | null;
}

export interface MediaViewport {
  width: number;
  height: number;
}

export interface MediaFrame {
  width: number;
  height: number;
  left: number;
  top: number;
}

export interface StableMediaFrameInput extends MediaDimensions {
  cacheKey?: string;
  id: string;
  mediaType: "image" | "video";
}

export type StableMediaFrameResolver = (media: StableMediaFrameInput) => MediaFrame;

export interface VideoBackdropMedia {
  url: string;
  previewUrl?: string | null;
  thumbnailUrl?: string | null;
}

export interface MediaDisplayDimensionsInput extends MediaDimensions {
  mediaType: "image" | "video";
}

const VIDEO_URL_PATTERN = /\.(?:m3u8|m4v|mov|mp4|webm)(?:[?#]|$)|\/video\//i;

export function createStableMediaFrameResolver(viewport: MediaViewport): StableMediaFrameResolver {
  const fullBleedVideoFrame = getFullBleedVideoFrame(viewport);
  const framesByMediaId = new Map<
    string,
    {
      sourceWidth: number;
      sourceHeight: number;
      mediaType: StableMediaFrameInput["mediaType"];
      frame: MediaFrame;
    }
  >();

  return (media) => {
    if (media.mediaType === "video") return fullBleedVideoFrame;

    const frameKey = media.cacheKey ?? media.id;
    const cachedFrame = framesByMediaId.get(frameKey);
    if (!hasValidMediaDimensions(media)) {
      return cachedFrame?.mediaType === media.mediaType
        ? cachedFrame.frame
        : getImmersiveMediaFrame(undefined, viewport);
    }

    const sourceWidth = Number(media.width);
    const sourceHeight = Number(media.height);
    if (
      cachedFrame?.sourceWidth === sourceWidth &&
      cachedFrame.sourceHeight === sourceHeight &&
      cachedFrame.mediaType === media.mediaType
    ) {
      return cachedFrame.frame;
    }

    const frame = getImmersiveMediaFrame(media, viewport);
    framesByMediaId.set(frameKey, {
      sourceWidth,
      sourceHeight,
      mediaType: media.mediaType,
      frame
    });
    return frame;
  };
}

export function getFullBleedVideoFrame(viewport: MediaViewport): MediaFrame {
  return {
    height: viewport.height,
    left: 0,
    top: 0,
    width: viewport.width
  };
}

export function getVideoBackdropUrl(media: VideoBackdropMedia) {
  if (media.thumbnailUrl && media.thumbnailUrl !== media.url) return media.thumbnailUrl;
  if (
    media.previewUrl &&
    media.previewUrl !== media.url &&
    !VIDEO_URL_PATTERN.test(media.previewUrl)
  ) {
    return media.previewUrl;
  }
  return undefined;
}

export function getMediaDisplayDimensions(
  media: MediaDisplayDimensionsInput,
  measuredVideoDimensions?: MediaDimensions
): MediaDimensions {
  if (media.mediaType === "video" && hasValidMediaDimensions(measuredVideoDimensions)) {
    return {
      width: Number(measuredVideoDimensions?.width),
      height: Number(measuredVideoDimensions?.height)
    };
  }

  if (hasValidMediaDimensions(media)) {
    return { width: Number(media.width), height: Number(media.height) };
  }

  return { width: undefined, height: undefined };
}

export function getImmersiveMediaFrame(
  media: MediaDimensions | undefined,
  viewport: MediaViewport
): MediaFrame {
  const mediaWidth = Number(media?.width);
  const mediaHeight = Number(media?.height);
  if (!hasValidMediaDimensions({ width: mediaWidth, height: mediaHeight })) {
    return {
      height: viewport.height,
      left: 0,
      top: 0,
      width: viewport.width
    };
  }

  const scale = Math.min(viewport.width / mediaWidth, viewport.height / mediaHeight);
  const width = mediaWidth * scale;
  const height = mediaHeight * scale;

  return {
    height,
    left: (viewport.width - width) / 2,
    top: (viewport.height - height) / 2,
    width
  };
}

function hasValidMediaDimensions(media?: MediaDimensions) {
  const width = Number(media?.width);
  const height = Number(media?.height);

  return Number.isFinite(width) && Number.isFinite(height) && width > 0 && height > 0;
}
