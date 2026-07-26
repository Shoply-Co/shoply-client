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

export interface StickerFrameAnchor {
  xRatio: number;
  yRatio: number;
  widthRatio: number;
  heightRatio: number;
}

export interface StickerDisplaySize {
  width: number;
  height: number;
}

export interface StableMediaFrameInput extends MediaDimensions {
  cacheKey?: string;
  id: string;
  mediaType: "image" | "video";
}

export type StableMediaFrameResolver = (media: StableMediaFrameInput) => MediaFrame;

export interface MediaDisplayDimensionsInput extends MediaDimensions {
  mediaType: "image" | "video";
}

const PORTRAIT_MEDIA_HEIGHT_RATIO = 0.84;
const SQUARE_MEDIA_HEIGHT_RATIO = 0.78;
const LANDSCAPE_MEDIA_HEIGHT_RATIO = 0.56;
const PORTRAIT_ASPECT_RATIO_MAX = 0.9;
const SQUARE_ASPECT_RATIO_MAX = 1.1;
const MATERIAL_ASPECT_RATIO_DRIFT = 0.03;
const STICKER_VIEWPORT_PADDING = 8;
const STICKER_FRAME_FIT_ITERATIONS = 5;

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
    // Review video stickers are authored against the full-screen editor canvas,
    // so media and stickers must keep that same viewport coordinate space here.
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

export function getMediaDisplayDimensions(
  media: MediaDisplayDimensionsInput,
  measuredDimensions?: MediaDimensions
): MediaDimensions {
  const storedIsValid = hasValidMediaDimensions(media);
  const measuredIsValid = hasValidMediaDimensions(measuredDimensions);

  if (measuredIsValid) {
    const measured = {
      width: Number(measuredDimensions?.width),
      height: Number(measuredDimensions?.height)
    };
    if (!storedIsValid || hasMaterialAspectRatioDrift(media, measured)) {
      return measured;
    }
  }

  if (storedIsValid) {
    return { width: Number(media.width), height: Number(media.height) };
  }

  if (measuredIsValid) {
    return {
      width: Number(measuredDimensions?.width),
      height: Number(measuredDimensions?.height)
    };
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

  const mediaAspectRatio = mediaWidth / mediaHeight;
  const preferredHeightRatio =
    mediaAspectRatio < PORTRAIT_ASPECT_RATIO_MAX
      ? PORTRAIT_MEDIA_HEIGHT_RATIO
      : mediaAspectRatio <= SQUARE_ASPECT_RATIO_MAX
        ? SQUARE_MEDIA_HEIGHT_RATIO
        : LANDSCAPE_MEDIA_HEIGHT_RATIO;
  const preferredHeight = viewport.height * preferredHeightRatio;
  const scale = Math.max(viewport.width / mediaWidth, preferredHeight / mediaHeight);
  const width = mediaWidth * scale;
  const height = mediaHeight * scale;

  return {
    height,
    left: (viewport.width - width) / 2,
    top: (viewport.height - height) / 2,
    width
  };
}

export function fitMediaFrameToStickerBounds(
  frame: MediaFrame,
  viewport: MediaViewport,
  stickers: readonly StickerFrameAnchor[],
  viewportPadding = STICKER_VIEWPORT_PADDING
): MediaFrame {
  const stickerBounds = normalizedStickerBounds(stickers);
  if (
    !stickerBounds ||
    !hasValidMediaDimensions(frame) ||
    !hasValidMediaDimensions(viewport)
  ) {
    return frame;
  }

  const horizontalPadding = clampedViewportPadding(viewportPadding, viewport.width);
  const verticalPadding = clampedViewportPadding(viewportPadding, viewport.height);
  const availableWidth = viewport.width - horizontalPadding * 2;
  const availableHeight = viewport.height - verticalPadding * 2;
  const stickerWidth = frame.width * (stickerBounds.right - stickerBounds.left);
  const stickerHeight = frame.height * (stickerBounds.bottom - stickerBounds.top);
  const scale = Math.min(
    1,
    availableWidth / Math.max(1, stickerWidth),
    availableHeight / Math.max(1, stickerHeight)
  );
  const width = frame.width * scale;
  const height = frame.height * scale;

  return {
    width,
    height,
    left: fittedFrameOffset({
      frameLength: width,
      viewportLength: viewport.width,
      minimumRatio: stickerBounds.left,
      maximumRatio: stickerBounds.right,
      padding: horizontalPadding
    }),
    top: fittedFrameOffset({
      frameLength: height,
      viewportLength: viewport.height,
      minimumRatio: stickerBounds.top,
      maximumRatio: stickerBounds.bottom,
      padding: verticalPadding
    })
  };
}

export function fitMediaFrameToRenderedStickerBounds<TSticker extends StickerFrameAnchor>(
  frame: MediaFrame,
  viewport: MediaViewport,
  stickers: readonly TSticker[],
  getDisplaySize: (sticker: TSticker, frame: MediaFrame) => StickerDisplaySize
) {
  let fittedFrame = frame;

  for (let iteration = 0; iteration < STICKER_FRAME_FIT_ITERATIONS; iteration += 1) {
    const renderedStickerAnchors = stickers.map((sticker) => {
      const displaySize = getDisplaySize(sticker, fittedFrame);

      return {
        xRatio: sticker.xRatio,
        yRatio: sticker.yRatio,
        widthRatio: displaySize.width / fittedFrame.width,
        heightRatio: displaySize.height / fittedFrame.height
      };
    });
    const nextFrame = fitMediaFrameToStickerBounds(
      fittedFrame,
      viewport,
      renderedStickerAnchors
    );

    if (mediaFramesAreEqual(nextFrame, fittedFrame)) return nextFrame;
    fittedFrame = nextFrame;
  }

  return fittedFrame;
}

function mediaFramesAreEqual(left: MediaFrame, right: MediaFrame) {
  return (
    Math.abs(left.width - right.width) < 0.0001 &&
    Math.abs(left.height - right.height) < 0.0001 &&
    Math.abs(left.left - right.left) < 0.0001 &&
    Math.abs(left.top - right.top) < 0.0001
  );
}

function normalizedStickerBounds(stickers: readonly StickerFrameAnchor[]) {
  if (!stickers.length) return null;

  return stickers.reduce<{
    left: number;
    right: number;
    top: number;
    bottom: number;
  } | null>((bounds, sticker) => {
    const width = clampedStickerRatio(sticker.widthRatio);
    const height = clampedStickerRatio(sticker.heightRatio);
    const left = stickerOriginRatio(sticker.xRatio, width);
    const top = stickerOriginRatio(sticker.yRatio, height);
    const nextBounds = {
      left,
      right: left + width,
      top,
      bottom: top + height
    };

    if (!bounds) return nextBounds;
    return {
      left: Math.min(bounds.left, nextBounds.left),
      right: Math.max(bounds.right, nextBounds.right),
      top: Math.min(bounds.top, nextBounds.top),
      bottom: Math.max(bounds.bottom, nextBounds.bottom)
    };
  }, null);
}

function fittedFrameOffset({
  frameLength,
  viewportLength,
  minimumRatio,
  maximumRatio,
  padding
}: {
  frameLength: number;
  viewportLength: number;
  minimumRatio: number;
  maximumRatio: number;
  padding: number;
}) {
  const preferredOffset = (viewportLength - frameLength) / 2;
  const minimumOffset = padding - minimumRatio * frameLength;
  const maximumOffset = viewportLength - padding - maximumRatio * frameLength;

  if (minimumOffset > maximumOffset) return (minimumOffset + maximumOffset) / 2;
  return Math.min(maximumOffset, Math.max(minimumOffset, preferredOffset));
}

function clampedViewportPadding(padding: number, viewportLength: number) {
  const safePadding = Number.isFinite(padding) ? Math.max(0, padding) : 0;
  return Math.min(safePadding, Math.max(0, (viewportLength - 1) / 2));
}

function stickerOriginRatio(centerRatio: number, sizeRatio: number) {
  const safeCenterRatio = Number.isFinite(centerRatio) ? centerRatio : 0.5;
  return Math.min(1 - sizeRatio, Math.max(0, safeCenterRatio - sizeRatio / 2));
}

function clampedStickerRatio(value: number) {
  if (!Number.isFinite(value)) return 0.04;
  return Math.min(1, Math.max(0.04, value));
}

function hasMaterialAspectRatioDrift(stored: MediaDimensions, measured: MediaDimensions) {
  const storedAspectRatio = Number(stored.width) / Number(stored.height);
  const measuredAspectRatio = Number(measured.width) / Number(measured.height);
  return (
    Math.abs(storedAspectRatio - measuredAspectRatio) / measuredAspectRatio >
    MATERIAL_ASPECT_RATIO_DRIFT
  );
}

function hasValidMediaDimensions(media?: MediaDimensions) {
  const width = Number(media?.width);
  const height = Number(media?.height);

  return Number.isFinite(width) && Number.isFinite(height) && width > 0 && height > 0;
}
