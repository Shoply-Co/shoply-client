import { useEvent, useEventListener } from "expo";
import { Image } from "expo-image";
import { VideoView, useVideoPlayer } from "expo-video";
import { Image as ImageIcon, Link, Move, Play, ShoppingBag } from "lucide-react-native";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { LayoutChangeEvent, StyleSheet, View } from "react-native";
import { Gesture, GestureDetector, type GestureType } from "react-native-gesture-handler";
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming
} from "react-native-reanimated";
import { ShoplyText, useShoplyTheme } from "@shoply/design-system";
import {
  getReviewButtonStickerDisplaySize,
  isReviewStickerArtwork,
  ReviewStickerArtwork,
  textStickerBackdropColor
} from "@/entities/review";
import {
  DraftDirectPurchaseLink,
  reviewVideoClipDurationSeconds,
  reviewVideoClipStartSeconds
} from "@/features/review-create";
import { formatPlaybackTime } from "@/shared/lib/media";
import { getStickerAccessibilityLabel } from "./model/sticker-accessibility";
import {
  getStickerInteractionGeometry,
  getStickerResizeTargetOrigin,
  getStickerResizeScaleRange,
  nextStickerSize,
  STICKER_RESIZE_TARGET_SIZE,
  type StickerCanvasSize
} from "./model/sticker-resize";

type StickerArtworkVariant = Exclude<
  NonNullable<DraftDirectPurchaseLink["visualVariant"]>,
  "pill" | "emoji"
>;

export interface MediaCanvasTransform {
  scale: number;
  translateXRatio: number;
  translateYRatio: number;
}

interface LinkStickerCanvasProps {
  stickers: DraftDirectPurchaseLink[];
  selectedStickerId: string | null;
  mediaUri?: string | null;
  mediaType?: "image" | "video";
  mediaMuted?: boolean;
  mediaDurationMs?: number | null;
  videoClipStartMs?: number | null;
  videoMaxDurationSeconds?: number;
  videoControlsBottomInset?: number;
  mediaTransform?: MediaCanvasTransform;
  mediaTransformEnabled?: boolean;
  fill?: boolean;
  onSelectSticker: (id: string) => void;
  onEditSticker?: (id: string) => void;
  onChangeSticker?: (id: string, patch: Partial<DraftDirectPurchaseLink>) => void;
  onChangeMediaTransform?: (patch: MediaCanvasTransform) => void;
  onSwipeMedia?: (direction: -1 | 1) => void;
  onVideoDurationChange?: (durationSeconds: number) => void;
  onVideoDimensionsChange?: (width: number, height: number) => void;
  onVideoClipStartChange?: (startSeconds: number) => void;
  onVideoPlaybackStopReady?: (stop: (() => void) | null) => void;
}

type CanvasSize = StickerCanvasSize;

const mediaScaleRange = {
  min: 1,
  max: 3
} as const;
const mediaScaleSettleThreshold = 1.01;
const mediaSwipeDistance = 48;
const mediaSwipeVelocity = 520;
const stickerResizeHandleVisualSize = 14;

function clamp(value: number, min: number, max: number) {
  "worklet";
  return Math.min(max, Math.max(min, value));
}

function ratio(value: number, basis: number) {
  "worklet";
  if (basis <= 0) return 0;
  return Math.min(1, Math.max(0, Number((value / basis).toFixed(6))));
}

function signedRatio(value: number, basis: number) {
  "worklet";
  if (basis <= 0) return 0;
  return Math.min(1, Math.max(-1, Number((value / basis).toFixed(6))));
}

function rounded(value: number) {
  "worklet";
  return Number(value.toFixed(6));
}

function stickerOriginFromCenter(centerRatio: number, canvasLength: number, stickerLength: number) {
  "worklet";
  const maxOffset = Math.max(0, canvasLength - stickerLength);
  return clamp(centerRatio * canvasLength - stickerLength / 2, 0, maxOffset);
}

function stickerCenterRatio(offset: number, stickerLength: number, canvasLength: number) {
  "worklet";
  return ratio(offset + stickerLength / 2, canvasLength);
}

function mediaMaxTranslate(canvasLength: number, scale: number) {
  "worklet";
  if (canvasLength <= 0 || scale <= mediaScaleSettleThreshold) return 0;
  return (canvasLength * (scale - 1)) / 2;
}

function clampMediaTranslate(value: number, canvasLength: number, scale: number) {
  "worklet";
  const maxTranslate = mediaMaxTranslate(canvasLength, scale);
  return clamp(value, -maxTranslate, maxTranslate);
}

function settledMediaScale(scale: number) {
  "worklet";
  return scale <= mediaScaleSettleThreshold
    ? 1
    : clamp(scale, mediaScaleRange.min, mediaScaleRange.max);
}

export function LinkStickerCanvas({
  stickers,
  selectedStickerId,
  mediaUri,
  mediaType = "image",
  mediaMuted = true,
  mediaDurationMs,
  videoClipStartMs,
  videoMaxDurationSeconds,
  videoControlsBottomInset = 0,
  mediaTransform,
  mediaTransformEnabled = true,
  fill = false,
  onSelectSticker,
  onEditSticker,
  onChangeSticker,
  onChangeMediaTransform,
  onSwipeMedia,
  onVideoDurationChange,
  onVideoDimensionsChange,
  onVideoClipStartChange,
  onVideoPlaybackStopReady
}: LinkStickerCanvasProps) {
  const theme = useShoplyTheme();
  const [canvasSize, setCanvasSize] = useState<CanvasSize>({ width: 0, height: 0 });
  const mediaScale = useSharedValue(mediaTransform?.scale ?? 1);
  const mediaStartScale = useSharedValue(mediaTransform?.scale ?? 1);
  const mediaTranslateX = useSharedValue(0);
  const mediaTranslateY = useSharedValue(0);
  const mediaStartX = useSharedValue(0);
  const mediaStartY = useSharedValue(0);
  const canTransformMedia = mediaTransformEnabled && mediaType === "image";
  const canGestureMedia = !selectedStickerId;

  const handleLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setCanvasSize({ width, height });
  };

  useEffect(() => {
    const nextScale = canTransformMedia ? settledMediaScale(mediaTransform?.scale ?? 1) : 1;
    mediaScale.value = nextScale;
    mediaStartScale.value = nextScale;
    mediaTranslateX.value = clampMediaTranslate(
      (canTransformMedia ? (mediaTransform?.translateXRatio ?? 0) : 0) * canvasSize.width,
      canvasSize.width,
      nextScale
    );
    mediaTranslateY.value = clampMediaTranslate(
      (canTransformMedia ? (mediaTransform?.translateYRatio ?? 0) : 0) * canvasSize.height,
      canvasSize.height,
      nextScale
    );
  }, [
    canTransformMedia,
    canvasSize.height,
    canvasSize.width,
    mediaScale,
    mediaStartScale,
    mediaTransform?.scale,
    mediaTransform?.translateXRatio,
    mediaTransform?.translateYRatio,
    mediaTranslateX,
    mediaTranslateY,
    mediaUri
  ]);

  const mediaPinch = Gesture.Pinch()
    .enabled(Boolean(mediaUri) && canTransformMedia && canGestureMedia)
    .onStart(() => {
      mediaStartScale.value = mediaScale.value;
    })
    .onUpdate((event) => {
      const nextScale = clamp(
        mediaStartScale.value * event.scale,
        mediaScaleRange.min,
        mediaScaleRange.max
      );
      mediaScale.value = nextScale;
      mediaTranslateX.value = clampMediaTranslate(
        mediaTranslateX.value,
        canvasSize.width,
        nextScale
      );
      mediaTranslateY.value = clampMediaTranslate(
        mediaTranslateY.value,
        canvasSize.height,
        nextScale
      );
    })
    .onEnd(() => {
      const nextScale = settledMediaScale(mediaScale.value);
      const nextTranslateX = clampMediaTranslate(
        mediaTranslateX.value,
        canvasSize.width,
        nextScale
      );
      const nextTranslateY = clampMediaTranslate(
        mediaTranslateY.value,
        canvasSize.height,
        nextScale
      );
      mediaScale.value = withTiming(nextScale, { duration: 80 });
      mediaTranslateX.value = withTiming(nextTranslateX, { duration: 80 });
      mediaTranslateY.value = withTiming(nextTranslateY, { duration: 80 });
      if (!onChangeMediaTransform || canvasSize.width <= 0 || canvasSize.height <= 0) return;
      runOnJS(onChangeMediaTransform)({
        scale: rounded(nextScale),
        translateXRatio: signedRatio(nextTranslateX, canvasSize.width),
        translateYRatio: signedRatio(nextTranslateY, canvasSize.height)
      });
    });

  const mediaPan = Gesture.Pan()
    .enabled(Boolean(mediaUri) && canGestureMedia)
    .onStart(() => {
      mediaStartX.value = mediaTranslateX.value;
      mediaStartY.value = mediaTranslateY.value;
    })
    .onUpdate((event) => {
      if (!canTransformMedia || mediaScale.value <= mediaScaleSettleThreshold) {
        mediaTranslateX.value = 0;
        mediaTranslateY.value = 0;
        return;
      }
      mediaTranslateX.value = clamp(
        mediaStartX.value + event.translationX,
        -mediaMaxTranslate(canvasSize.width, mediaScale.value),
        mediaMaxTranslate(canvasSize.width, mediaScale.value)
      );
      mediaTranslateY.value = clamp(
        mediaStartY.value + event.translationY,
        -mediaMaxTranslate(canvasSize.height, mediaScale.value),
        mediaMaxTranslate(canvasSize.height, mediaScale.value)
      );
    })
    .onEnd((event) => {
      if (
        onSwipeMedia &&
        (!canTransformMedia || mediaScale.value <= mediaScaleSettleThreshold) &&
        (Math.abs(event.translationX) >= mediaSwipeDistance ||
          Math.abs(event.velocityX) >= mediaSwipeVelocity)
      ) {
        runOnJS(onSwipeMedia)(event.translationX < 0 ? 1 : -1);
        return;
      }
      if (!canTransformMedia) return;
      const nextScale = settledMediaScale(mediaScale.value);
      const nextTranslateX = clampMediaTranslate(
        mediaTranslateX.value,
        canvasSize.width,
        nextScale
      );
      const nextTranslateY = clampMediaTranslate(
        mediaTranslateY.value,
        canvasSize.height,
        nextScale
      );
      mediaScale.value = withTiming(nextScale, { duration: 80 });
      mediaTranslateX.value = withTiming(nextTranslateX, { duration: 80 });
      mediaTranslateY.value = withTiming(nextTranslateY, { duration: 80 });
      if (!onChangeMediaTransform || canvasSize.width <= 0 || canvasSize.height <= 0) return;
      runOnJS(onChangeMediaTransform)({
        scale: rounded(nextScale),
        translateXRatio: signedRatio(nextTranslateX, canvasSize.width),
        translateYRatio: signedRatio(nextTranslateY, canvasSize.height)
      });
    });

  const mediaGesture = Gesture.Simultaneous(mediaPan, mediaPinch);
  const mediaAnimatedStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: mediaTranslateX.value },
      { translateY: mediaTranslateY.value },
      { scale: mediaScale.value }
    ]
  }));

  return (
    <View
      onLayout={handleLayout}
      style={[
        styles.canvas,
        fill ? styles.canvasFill : styles.canvasFrame,
        {
          backgroundColor: fill ? "#050507" : theme.semantic.color.surfaceMuted,
          borderColor: fill ? "transparent" : theme.semantic.color.border
        }
      ]}
    >
      {mediaUri ? (
        <GestureDetector gesture={mediaGesture}>
          <Animated.View style={[StyleSheet.absoluteFill, mediaAnimatedStyle]}>
            <MediaSurface
              key={`${mediaType}:${mediaUri}`}
              uri={mediaUri}
              mediaType={mediaType}
              muted={mediaMuted}
              initialDurationSeconds={Math.max(0, (mediaDurationMs ?? 0) / 1000)}
              initialClipStartSeconds={Math.max(0, (videoClipStartMs ?? 0) / 1000)}
              maxDurationSeconds={videoMaxDurationSeconds}
              controlsBottomInset={videoControlsBottomInset}
              blockedMediaGesture={mediaPan}
              onDurationChange={onVideoDurationChange}
              onDimensionsChange={onVideoDimensionsChange}
              onClipStartChange={onVideoClipStartChange}
              onPlaybackStopReady={onVideoPlaybackStopReady}
            />
          </Animated.View>
        </GestureDetector>
      ) : (
        <View style={styles.emptyMedia}>
          <ImageIcon size={28} color={theme.semantic.color.primary} />
          <ShoplyText variant="caption" style={styles.emptyMediaText}>
            미디어를 선택하면 이 위에 스티커를 배치합니다.
          </ShoplyText>
        </View>
      )}
      <View
        pointerEvents="none"
        style={[styles.scrim, { backgroundColor: theme.semantic.color.mediaScrim }]}
      />
      {fill ? null : (
        <View style={[styles.guide, { borderColor: theme.semantic.color.whiteStroke }]} />
      )}
      {stickers.map((sticker) => (
        <DraggableSticker
          key={sticker.id}
          sticker={sticker}
          selected={sticker.id === selectedStickerId}
          canvasSize={canvasSize}
          onSelectSticker={onSelectSticker}
          onEditSticker={onEditSticker}
          onChangeSticker={onChangeSticker}
        />
      ))}
      {fill ? null : (
        <View style={[styles.hint, { backgroundColor: theme.semantic.color.mediaScrimStrong }]}>
          <Move size={13} color="white" />
          <ShoplyText variant="caption" style={styles.hintText}>
            드래그로 이동
          </ShoplyText>
        </View>
      )}
    </View>
  );
}

function MediaSurface({
  uri,
  mediaType,
  muted,
  initialDurationSeconds,
  initialClipStartSeconds,
  maxDurationSeconds,
  controlsBottomInset,
  blockedMediaGesture,
  onDurationChange,
  onDimensionsChange,
  onClipStartChange,
  onPlaybackStopReady
}: {
  uri: string;
  mediaType: "image" | "video";
  muted: boolean;
  initialDurationSeconds: number;
  initialClipStartSeconds: number;
  maxDurationSeconds?: number;
  controlsBottomInset: number;
  blockedMediaGesture: GestureType;
  onDurationChange?: (durationSeconds: number) => void;
  onDimensionsChange?: (width: number, height: number) => void;
  onClipStartChange?: (startSeconds: number) => void;
  onPlaybackStopReady?: (stop: (() => void) | null) => void;
}) {
  if (mediaType === "video") {
    return (
      <VideoSurface
        uri={uri}
        muted={muted}
        initialDurationSeconds={initialDurationSeconds}
        initialClipStartSeconds={initialClipStartSeconds}
        maxDurationSeconds={maxDurationSeconds}
        controlsBottomInset={controlsBottomInset}
        blockedMediaGesture={blockedMediaGesture}
        onDurationChange={onDurationChange}
        onDimensionsChange={onDimensionsChange}
        onClipStartChange={onClipStartChange}
        onPlaybackStopReady={onPlaybackStopReady}
      />
    );
  }

  return <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="cover" />;
}

function VideoSurface({
  uri,
  muted,
  initialDurationSeconds,
  initialClipStartSeconds,
  maxDurationSeconds,
  controlsBottomInset,
  blockedMediaGesture,
  onDurationChange,
  onDimensionsChange,
  onClipStartChange,
  onPlaybackStopReady
}: {
  uri: string;
  muted: boolean;
  initialDurationSeconds: number;
  initialClipStartSeconds: number;
  maxDurationSeconds?: number;
  controlsBottomInset: number;
  blockedMediaGesture: GestureType;
  onDurationChange?: (durationSeconds: number) => void;
  onDimensionsChange?: (width: number, height: number) => void;
  onClipStartChange?: (startSeconds: number) => void;
  onPlaybackStopReady?: (stop: (() => void) | null) => void;
}) {
  const [currentTime, setCurrentTime] = useState(initialClipStartSeconds);
  const [sourceDuration, setSourceDuration] = useState(initialDurationSeconds);
  const [clipStart, setClipStart] = useState(initialClipStartSeconds);
  const wasPlayingBeforeSelectionRef = useRef(true);
  const displayDimensionsRequestedRef = useRef(false);
  const player = useVideoPlayer(uri, (nextPlayer) => {
    nextPlayer.loop = false;
    nextPlayer.muted = muted;
    nextPlayer.timeUpdateEventInterval = 0.1;
    nextPlayer.currentTime = initialClipStartSeconds;
    nextPlayer.play();
  });
  const { status } = useEvent(player, "statusChange", { status: player.status });
  const reportVideoDimensions = useCallback(
    (width?: number, height?: number) => {
      const normalizedWidth = Number(width);
      const normalizedHeight = Number(height);
      if (
        !Number.isFinite(normalizedWidth) ||
        !Number.isFinite(normalizedHeight) ||
        normalizedWidth <= 0 ||
        normalizedHeight <= 0
      ) {
        return;
      }
      onDimensionsChange?.(Math.round(normalizedWidth), Math.round(normalizedHeight));
    },
    [onDimensionsChange]
  );
  const normalizedClipStart = reviewVideoClipStartSeconds(clipStart, sourceDuration);
  const clipDuration = Math.min(
    reviewVideoClipDurationSeconds(sourceDuration, normalizedClipStart),
    maxDurationSeconds ?? Number.POSITIVE_INFINITY
  );

  const stopPlayback = useCallback(() => {
    player.muted = true;
    player.pause();
  }, [player]);

  useLayoutEffect(() => {
    onPlaybackStopReady?.(stopPlayback);
    return () => {
      stopPlayback();
      onPlaybackStopReady?.(null);
    };
  }, [onPlaybackStopReady, stopPlayback]);

  useEventListener(player, "timeUpdate", ({ currentTime: nextCurrentTime }) => {
    const nextSourceDuration = Math.max(0, player.duration);
    if (nextSourceDuration > 0) {
      setSourceDuration((current) =>
        Math.abs(current - nextSourceDuration) < 0.01 ? current : nextSourceDuration
      );
    }

    const activeDuration = nextSourceDuration || sourceDuration;
    const nextClipStart = reviewVideoClipStartSeconds(clipStart, activeDuration);
    const nextClipDuration = Math.min(
      reviewVideoClipDurationSeconds(activeDuration, nextClipStart),
      maxDurationSeconds ?? Number.POSITIVE_INFINITY
    );
    const nextClipEnd = nextClipStart + nextClipDuration;
    if (
      nextClipDuration > 0 &&
      (nextCurrentTime < nextClipStart - 0.04 || nextCurrentTime >= nextClipEnd - 0.04)
    ) {
      player.currentTime = nextClipStart;
      setCurrentTime(nextClipStart);
      player.play();
      return;
    }

    setCurrentTime(Math.max(0, nextCurrentTime));
  });

  useEventListener(player, "playToEnd", () => {
    player.currentTime = normalizedClipStart;
    setCurrentTime(normalizedClipStart);
    player.play();
  });

  useEffect(() => {
    player.muted = muted;
  }, [muted, player]);

  useEffect(() => {
    if (sourceDuration > 0) onDurationChange?.(sourceDuration);
  }, [onDurationChange, sourceDuration]);

  useEffect(() => {
    if (status !== "readyToPlay" || displayDimensionsRequestedRef.current) return;
    displayDimensionsRequestedRef.current = true;
    let cancelled = false;

    const reportTrackDimensions = () => {
      reportVideoDimensions(player.videoTrack?.size.width, player.videoTrack?.size.height);
    };

    void player
      .generateThumbnailsAsync(0, { maxWidth: 720 })
      .then(([thumbnail]) => {
        if (cancelled) return;
        if (thumbnail) {
          reportVideoDimensions(thumbnail.width, thumbnail.height);
        } else {
          reportTrackDimensions();
        }
      })
      .catch(() => {
        if (!cancelled) reportTrackDimensions();
      });

    return () => {
      cancelled = true;
    };
  }, [player, reportVideoDimensions, status]);

  useEffect(() => {
    const nextStart = reviewVideoClipStartSeconds(initialClipStartSeconds, sourceDuration);
    if (Math.abs(nextStart - clipStart) < 0.01) return;
    setClipStart(nextStart);
    player.currentTime = nextStart;
    setCurrentTime(nextStart);
  }, [clipStart, initialClipStartSeconds, player, sourceDuration]);

  const selectClipStart = useCallback(
    (nextStart: number) => {
      const normalized = reviewVideoClipStartSeconds(nextStart, sourceDuration);
      setClipStart(normalized);
      player.currentTime = normalized;
      setCurrentTime(normalized);
      onClipStartChange?.(normalized);
    },
    [onClipStartChange, player, sourceDuration]
  );

  const startSelecting = useCallback(() => {
    wasPlayingBeforeSelectionRef.current = player.playing;
    player.pause();
  }, [player]);

  const finishSelecting = useCallback(() => {
    if (wasPlayingBeforeSelectionRef.current) player.play();
  }, [player]);

  return (
    <View style={StyleSheet.absoluteFill}>
      <VideoView
        player={player}
        style={StyleSheet.absoluteFill}
        contentFit="cover"
        nativeControls={false}
      />
      <EditorVideoClipSelector
        currentTime={currentTime}
        sourceDuration={sourceDuration}
        clipStart={normalizedClipStart}
        clipDuration={clipDuration}
        bottomInset={controlsBottomInset}
        blockedMediaGesture={blockedMediaGesture}
        onSelectStart={selectClipStart}
        onSelectionStart={startSelecting}
        onSelectionEnd={finishSelecting}
      />
    </View>
  );
}

function EditorVideoClipSelector({
  currentTime,
  sourceDuration,
  clipStart,
  clipDuration,
  bottomInset,
  blockedMediaGesture,
  onSelectStart,
  onSelectionStart,
  onSelectionEnd
}: {
  currentTime: number;
  sourceDuration: number;
  clipStart: number;
  clipDuration: number;
  bottomInset: number;
  blockedMediaGesture: GestureType;
  onSelectStart: (startSeconds: number) => void;
  onSelectionStart: () => void;
  onSelectionEnd: () => void;
}) {
  const theme = useShoplyTheme();
  const [trackWidth, setTrackWidth] = useState(0);
  const maxClipStart = Math.max(0, sourceDuration - clipDuration);
  const clipEnd = Math.min(sourceDuration, clipStart + clipDuration);
  const selectionLeft = sourceDuration > 0 ? clamp(clipStart / sourceDuration, 0, 1) : 0;
  const selectionWidth = sourceDuration > 0 ? clamp(clipDuration / sourceDuration, 0, 1) : 1;
  const playhead = sourceDuration > 0 ? clamp(currentTime / sourceDuration, 0, 1) : 0;
  const selectFromX = useCallback(
    (locationX: number) => {
      if (trackWidth <= 0) return;
      const touchedTime = clamp(locationX / trackWidth, 0, 1) * sourceDuration;
      onSelectStart(clamp(touchedTime - clipDuration / 2, 0, maxClipStart));
    },
    [clipDuration, maxClipStart, onSelectStart, sourceDuration, trackWidth]
  );
  const selectionGesture = useMemo(
    () =>
      Gesture.Pan()
        .minDistance(0)
        .blocksExternalGesture(blockedMediaGesture)
        .runOnJS(true)
        .onStart((event) => {
          onSelectionStart();
          selectFromX(event.x);
        })
        .onUpdate((event) => {
          selectFromX(event.x);
        })
        .onFinalize(() => {
          onSelectionEnd();
        }),
    [blockedMediaGesture, onSelectionEnd, onSelectionStart, selectFromX]
  );

  return (
    <View
      pointerEvents="box-none"
      style={[styles.videoSeekOverlay, { bottom: Math.max(10, bottomInset + 10) }]}
    >
      <View style={styles.videoSeekMeta}>
        <ShoplyText variant="caption" style={styles.videoSeekLabel}>
          {formatPlaybackTime(clipStart)}–{formatPlaybackTime(clipEnd)} 선택
        </ShoplyText>
        <ShoplyText variant="caption" style={styles.videoSeekLabel}>
          원본 {formatPlaybackTime(sourceDuration)} · {Math.round(clipDuration)}초 저장
        </ShoplyText>
      </View>
      <GestureDetector gesture={selectionGesture}>
        <View
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel="등록할 영상 구간"
          accessibilityValue={{
            min: 0,
            max: Math.max(0, Math.round(maxClipStart)),
            now: Math.max(0, Math.round(clipStart)),
            text: `${formatPlaybackTime(clipStart)}부터 ${formatPlaybackTime(clipEnd)}까지`
          }}
          accessibilityActions={[
            { name: "decrement", label: "선택 구간 5초 앞당기기" },
            { name: "increment", label: "선택 구간 5초 늦추기" }
          ]}
          onAccessibilityAction={(event) => {
            if (sourceDuration <= 0) return;
            const offset = event.nativeEvent.actionName === "increment" ? 5 : -5;
            onSelectStart(clipStart + offset);
          }}
          onLayout={(event) => {
            const nextWidth = event.nativeEvent.layout.width;
            setTrackWidth((current) => (current === nextWidth ? current : nextWidth));
          }}
          style={styles.videoSeekTouchTarget}
        >
          <View style={styles.videoSeekTrack}>
            <View
              style={[
                styles.videoClipSelection,
                {
                  backgroundColor: theme.semantic.color.primary,
                  left: `${selectionLeft * 100}%`,
                  width: `${selectionWidth * 100}%`
                }
              ]}
            />
            <View
              style={[
                styles.videoPlayhead,
                {
                  backgroundColor: "#FFFFFF",
                  left: `${playhead * 100}%`
                }
              ]}
            />
          </View>
        </View>
      </GestureDetector>
    </View>
  );
}

function DraggableSticker({
  sticker,
  selected,
  canvasSize,
  onSelectSticker,
  onEditSticker,
  onChangeSticker
}: {
  sticker: DraftDirectPurchaseLink;
  selected: boolean;
  canvasSize: CanvasSize;
  onSelectSticker: (id: string) => void;
  onEditSticker?: (id: string) => void;
  onChangeSticker?: (id: string, patch: Partial<DraftDirectPurchaseLink>) => void;
}) {
  const theme = useShoplyTheme();
  const isHotspot = sticker.stickerType === "hotspot_dot";
  const isFloatingText = sticker.stickerType === "text";
  const isButton = sticker.stickerType === "button";
  const isAsset = sticker.stickerType === "asset_cutout";
  const isEmoji = sticker.visualVariant === "emoji" || Boolean(sticker.emoji);
  const hasImageAsset = Boolean(sticker.assetUri);
  const isMedia =
    sticker.stickerType === "uploaded_image" || sticker.stickerType === "uploaded_video";
  const isPresetSticker = (isAsset || isButton || isFloatingText) && !sticker.assetUri && !isEmoji;
  const isArtSticker =
    isPresetSticker &&
    isReviewStickerArtwork({
      stickerType: sticker.stickerType,
      visualVariant: sticker.visualVariant,
      emoji: sticker.emoji
    });
  const isTextSticker = isFloatingText && isPresetSticker && !isArtSticker;
  const isButtonSticker = isButton && isPresetSticker && !isArtSticker;
  // Text uses an explicit font-size editor and is authored into image media.
  // Keep its box and font coupled through that supported path instead of free resizing.
  const supportsCornerResize = !isHotspot && !isFloatingText;
  const showSecondaryLabel =
    !isHotspot && !sticker.assetUri && !isTextSticker && !isEmoji && !isArtSticker;
  const textStickerColor = sticker.textColor ?? "#FFFFFF";
  const stickerForegroundColor = isButtonSticker
    ? theme.semantic.color.textInverse
    : theme.component.sticker.buttonText;
  const resizeHandleColor =
    hasImageAsset || isArtSticker || isEmoji
      ? theme.semantic.color.whiteStroke
      : stickerForegroundColor;
  const stickerBackgroundColor =
    isArtSticker || isMedia || isEmoji || hasImageAsset
      ? "transparent"
      : isButtonSticker
        ? theme.semantic.color.primary
        : isTextSticker
          ? textStickerBackdropColor(textStickerColor)
          : theme.component.sticker.buttonBackground;
  const stickerBorderColor = (() => {
    if (isTextSticker) return "transparent";
    if (selected) {
      if (hasImageAsset) return theme.component.sticker.uploadedStroke;
      if (isButtonSticker) return theme.semantic.color.whiteStroke;
      return theme.semantic.color.primary;
    }
    if (hasImageAsset) return theme.component.sticker.uploadedStroke;
    if (isArtSticker || isEmoji) return "transparent";
    return theme.component.sticker.uploadedStroke;
  })();
  const StickerIcon =
    sticker.stickerType === "uploaded_video"
      ? Play
      : isMedia
        ? ImageIcon
        : isAsset
          ? ShoppingBag
          : Link;
  const buttonDisplaySize = isButtonSticker
    ? getReviewButtonStickerDisplaySize({
        frameWidth: canvasSize.width,
        frameHeight: canvasSize.height,
        widthRatio: sticker.widthRatio,
        heightRatio: sticker.heightRatio,
        label: sticker.label
      })
    : null;
  const stickerWidth = isHotspot
    ? 42
    : (buttonDisplaySize?.width ?? Math.max(1, canvasSize.width * sticker.widthRatio));
  const stickerHeight = isHotspot
    ? 42
    : (buttonDisplaySize?.height ?? Math.max(1, canvasSize.height * sticker.heightRatio));
  const textFontSize = stickerTextFontSize(
    stickerHeight,
    canvasSize.width,
    sticker.textScale,
    sticker.fontSizePx
  );
  const emojiFontSize = Math.max(1, Math.min(stickerWidth, stickerHeight) * 0.82);
  const buttonContentScale = isButtonSticker ? Math.min(1, stickerHeight / 44) : 1;
  const maxWidthRatio = isButtonSticker || isTextSticker ? 0.9 : 0.72;
  const maxHeightRatio = isTextSticker ? 0.34 : isButtonSticker ? 0.18 : 0.36;
  const resizeBounds = stickerResizeBounds(sticker, {
    maxWidthRatio,
    maxHeightRatio
  });
  const resizeScaleRange = getStickerResizeScaleRange({
    currentWidthRatio: sticker.widthRatio,
    currentHeightRatio: sticker.heightRatio,
    initialWidthRatio: sticker.editorInitialWidthRatio ?? sticker.widthRatio,
    initialHeightRatio: sticker.editorInitialHeightRatio ?? sticker.heightRatio,
    maxWidthRatio: resizeBounds.maxWidthRatio,
    maxHeightRatio: resizeBounds.maxHeightRatio
  });
  const minResizeScale = resizeScaleRange.minScale;
  const maxResizeScale = resizeScaleRange.maxScale;
  const resizeHandleVisible = selected && supportsCornerResize;
  const stickerX = stickerOriginFromCenter(sticker.xRatio, canvasSize.width, stickerWidth);
  const stickerY = stickerOriginFromCenter(sticker.yRatio, canvasSize.height, stickerHeight);
  const interactionGeometry = getStickerInteractionGeometry({
    canvasSize,
    visualX: stickerX,
    visualY: stickerY,
    visualWidth: stickerWidth,
    visualHeight: stickerHeight
  });
  const accessibilityLabel = getStickerAccessibilityLabel({
    label: sticker.label,
    emoji: sticker.emoji,
    kind:
      hasImageAsset || isMedia
        ? "media"
        : isArtSticker
          ? "art"
          : isFloatingText
            ? "text"
            : isHotspot
              ? "hotspot"
              : "link",
    selected
  });
  const activateSticker = () => {
    onSelectSticker(sticker.id);
    if (isFloatingText && onEditSticker) onEditSticker(sticker.id);
  };
  const maxX = Math.max(0, canvasSize.width - stickerWidth);
  const maxY = Math.max(0, canvasSize.height - stickerHeight);
  const x = useSharedValue(stickerX);
  const y = useSharedValue(stickerY);
  const startX = useSharedValue(0);
  const startY = useSharedValue(0);
  const scale = useSharedValue(1);
  const resizeScale = useSharedValue(1);
  const resizing = useSharedValue(false);
  const entryScale = useSharedValue(1);
  const entryOpacity = useSharedValue(0);

  useEffect(() => {
    x.value = stickerOriginFromCenter(sticker.xRatio, canvasSize.width, stickerWidth);
    y.value = stickerOriginFromCenter(sticker.yRatio, canvasSize.height, stickerHeight);
  }, [
    canvasSize.height,
    canvasSize.width,
    sticker.xRatio,
    sticker.yRatio,
    stickerHeight,
    stickerWidth,
    x,
    y
  ]);

  useEffect(() => {
    entryOpacity.value = withTiming(1, { duration: 120 });
  }, [entryOpacity, entryScale]);

  useEffect(() => {
    scale.value = withTiming(1, { duration: 60 });
  }, [scale, selected]);

  const panGesture = Gesture.Pan()
    .enabled(canvasSize.width > 0 && canvasSize.height > 0)
    .maxPointers(1)
    .shouldCancelWhenOutside(false)
    .onBegin(() => {
      startX.value = x.value;
      startY.value = y.value;
      runOnJS(onSelectSticker)(sticker.id);
    })
    .onUpdate((event) => {
      x.value = clamp(startX.value + event.translationX, 0, maxX);
      y.value = clamp(startY.value + event.translationY, 0, maxY);
    })
    .onEnd((_event, success) => {
      if (!success) return;
      if (!onChangeSticker || canvasSize.width <= 0 || canvasSize.height <= 0) return;
      runOnJS(onChangeSticker)(sticker.id, {
        xRatio: stickerCenterRatio(x.value, stickerWidth, canvasSize.width),
        yRatio: stickerCenterRatio(y.value, stickerHeight, canvasSize.height)
      });
    })
    .onFinalize((_event, success) => {
      if (!success) {
        x.value = startX.value;
        y.value = startY.value;
        if (!resizing.value) resizeScale.value = 1;
      }
    });

  const pinchGesture = Gesture.Pinch()
    .enabled(supportsCornerResize && canvasSize.width > 0 && canvasSize.height > 0)
    .onBegin(() => {
      resizing.value = true;
      resizeScale.value = 1;
      runOnJS(onSelectSticker)(sticker.id);
    })
    .onUpdate((event) => {
      resizeScale.value = clamp(event.scale, minResizeScale, maxResizeScale);
    })
    .onEnd((_event, success) => {
      if (!success) return;
      if (!onChangeSticker || canvasSize.width <= 0 || canvasSize.height <= 0) return;
      const nextSize = nextStickerSize({
        canvasSize,
        resizeScale: resizeScale.value,
        currentWidthRatio: sticker.widthRatio,
        currentHeightRatio: sticker.heightRatio,
        minWidthRatio: resizeScaleRange.minWidthRatio,
        minHeightRatio: resizeScaleRange.minHeightRatio,
        maxWidthRatio: resizeBounds.maxWidthRatio,
        maxHeightRatio: resizeBounds.maxHeightRatio,
        currentX: x.value,
        currentY: y.value,
        currentWidth: stickerWidth,
        currentHeight: stickerHeight
      });
      x.value = nextSize.x;
      y.value = nextSize.y;
      runOnJS(onChangeSticker)(sticker.id, {
        xRatio: stickerCenterRatio(nextSize.x, nextSize.width, canvasSize.width),
        yRatio: stickerCenterRatio(nextSize.y, nextSize.height, canvasSize.height),
        widthRatio: ratio(nextSize.widthRatio, 1),
        heightRatio: ratio(nextSize.heightRatio, 1)
      });
    })
    .onFinalize(() => {
      resizeScale.value = 1;
      resizing.value = false;
    });

  const handleResizeGesture = Gesture.Pan()
    .enabled(resizeHandleVisible && canvasSize.width > 0 && canvasSize.height > 0)
    .maxPointers(1)
    .shouldCancelWhenOutside(false)
    .blocksExternalGesture(pinchGesture)
    .onBegin(() => {
      resizing.value = true;
      resizeScale.value = 1;
      runOnJS(onSelectSticker)(sticker.id);
    })
    .onUpdate((event) => {
      const resizeBasis = Math.max(1, Math.max(stickerWidth, stickerHeight));
      resizeScale.value = clamp(
        1 + (event.translationX + event.translationY) / resizeBasis,
        minResizeScale,
        maxResizeScale
      );
    })
    .onEnd((_event, success) => {
      if (!success) return;
      if (!onChangeSticker || canvasSize.width <= 0 || canvasSize.height <= 0) return;
      const nextSize = nextStickerSize({
        canvasSize,
        resizeScale: resizeScale.value,
        currentWidthRatio: sticker.widthRatio,
        currentHeightRatio: sticker.heightRatio,
        minWidthRatio: resizeScaleRange.minWidthRatio,
        minHeightRatio: resizeScaleRange.minHeightRatio,
        maxWidthRatio: resizeBounds.maxWidthRatio,
        maxHeightRatio: resizeBounds.maxHeightRatio,
        currentX: x.value,
        currentY: y.value,
        currentWidth: stickerWidth,
        currentHeight: stickerHeight
      });
      x.value = nextSize.x;
      y.value = nextSize.y;
      runOnJS(onChangeSticker)(sticker.id, {
        xRatio: stickerCenterRatio(nextSize.x, nextSize.width, canvasSize.width),
        yRatio: stickerCenterRatio(nextSize.y, nextSize.height, canvasSize.height),
        widthRatio: ratio(nextSize.widthRatio, 1),
        heightRatio: ratio(nextSize.heightRatio, 1)
      });
    })
    .onFinalize(() => {
      resizeScale.value = 1;
      resizing.value = false;
    });

  const tapGesture = Gesture.Tap()
    .maxDistance(8)
    .onEnd((_event, success) => {
      if (!success) return;
      runOnJS(onSelectSticker)(sticker.id);
      if (isFloatingText && onEditSticker) {
        runOnJS(onEditSticker)(sticker.id);
      }
    });

  const gesture = Gesture.Race(pinchGesture, panGesture, tapGesture);

  const interactionAnimatedStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: x.value - interactionGeometry.visualOffsetX },
      { translateY: y.value - interactionGeometry.visualOffsetY }
    ],
    opacity: entryOpacity.value
  }));
  const visualAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value * resizeScale.value * entryScale.value }]
  }));
  const resizeHandleTargetAnimatedStyle = useAnimatedStyle(() => {
    const cornerX = x.value + stickerWidth / 2 + (stickerWidth * resizeScale.value) / 2;
    const cornerY = y.value + stickerHeight / 2 + (stickerHeight * resizeScale.value) / 2;
    const target = getStickerResizeTargetOrigin({
      canvasSize,
      cornerX,
      cornerY,
      targetWidth: interactionGeometry.resizeTargetWidth,
      targetHeight: interactionGeometry.resizeTargetHeight
    });

    return {
      opacity: entryOpacity.value,
      transform: [{ translateX: target.x }, { translateY: target.y }]
    };
  });
  const resizeHandleGlyphAnimatedStyle = useAnimatedStyle(() => {
    const cornerX = x.value + stickerWidth / 2 + (stickerWidth * resizeScale.value) / 2;
    const cornerY = y.value + stickerHeight / 2 + (stickerHeight * resizeScale.value) / 2;
    const target = getStickerResizeTargetOrigin({
      canvasSize,
      cornerX,
      cornerY,
      targetWidth: interactionGeometry.resizeTargetWidth,
      targetHeight: interactionGeometry.resizeTargetHeight
    });

    return {
      transform: [
        {
          translateX: clamp(
            cornerX - target.x - stickerResizeHandleVisualSize,
            0,
            Math.max(0, interactionGeometry.resizeTargetWidth - stickerResizeHandleVisualSize)
          )
        },
        {
          translateY: clamp(
            cornerY - target.y - stickerResizeHandleVisualSize,
            0,
            Math.max(0, interactionGeometry.resizeTargetHeight - stickerResizeHandleVisualSize)
          )
        }
      ]
    };
  });

  return (
    <>
      <GestureDetector gesture={gesture}>
        <Animated.View
          accessible
          accessibilityActions={[
            {
              name: "activate",
              label: isFloatingText ? "텍스트 편집" : "스티커 선택"
            }
          ]}
          accessibilityHint={
            isFloatingText
              ? "두 번 탭해 텍스트를 편집하거나 한 손가락으로 이동할 수 있어요."
              : supportsCornerResize
                ? "두 번 탭해 선택하고, 한 손가락으로 이동하거나 두 손가락으로 크기를 조절할 수 있어요."
                : "두 번 탭해 선택하거나 한 손가락으로 이동할 수 있어요."
          }
          accessibilityLabel={accessibilityLabel}
          accessibilityRole="button"
          accessibilityState={{ selected }}
          onAccessibilityAction={(event) => {
            if (event.nativeEvent.actionName === "activate") activateSticker();
          }}
          onAccessibilityTap={activateSticker}
          style={[
            styles.stickerInteractionTarget,
            {
              width: interactionGeometry.width,
              height: interactionGeometry.height,
              zIndex: selected ? 2 : 1
            },
            interactionAnimatedStyle
          ]}
        >
          <Animated.View
            pointerEvents="none"
            style={[
              styles.sticker,
              isHotspot ? styles.hotspotSticker : null,
              isMedia ? styles.mediaSticker : null,
              hasImageAsset ? styles.imageAssetSticker : null,
              hasImageAsset ? styles.imageAssetStickerClean : null,
              isTextSticker ? styles.textSticker : null,
              isEmoji ? styles.emojiSticker : null,
              isArtSticker ? styles.artSticker : null,
              {
                left: interactionGeometry.visualOffsetX,
                top: interactionGeometry.visualOffsetY,
                width: stickerWidth,
                height: stickerHeight,
                backgroundColor: stickerBackgroundColor,
                borderColor: stickerBorderColor
              },
              selected ? theme.semantic.shadow.subtle : null,
              visualAnimatedStyle
            ]}
          >
            {sticker.assetUri ? (
              <>
                <Image
                  source={{ uri: sticker.assetUri }}
                  style={styles.imageAsset}
                  contentFit="contain"
                />
                {sticker.label.trim() ? (
                  <View pointerEvents="none" style={styles.stickerLabelOverlay}>
                    <ShoplyText
                      variant="labelMd"
                      adjustsFontSizeToFit
                      minimumFontScale={0.56}
                      numberOfLines={1}
                      style={styles.imageAssetLabel}
                    >
                      {sticker.label.trim()}
                    </ShoplyText>
                  </View>
                ) : null}
              </>
            ) : (
              <View
                pointerEvents="none"
                style={[
                  styles.stickerContent,
                  isButtonSticker
                    ? {
                        gap: 7 * buttonContentScale,
                        paddingHorizontal: 8 * buttonContentScale
                      }
                    : null,
                  isTextSticker ? styles.textStickerContent : null,
                  isArtSticker ? styles.artStickerContentFrame : null,
                  isEmoji ? styles.emojiStickerContent : null
                ]}
              >
                {isEmoji ? (
                  <ShoplyText
                    variant="titleLg"
                    numberOfLines={1}
                    style={{ fontSize: emojiFontSize, lineHeight: emojiFontSize * 1.08 }}
                  >
                    {sticker.emoji ?? sticker.label}
                  </ShoplyText>
                ) : isArtSticker ? (
                  <ReviewStickerArtwork
                    variant={(sticker.visualVariant ?? "burst") as StickerArtworkVariant}
                    label={sticker.label}
                  />
                ) : isTextSticker ? (
                  <ShoplyText
                    variant="titleMd"
                    ellipsizeMode="tail"
                    style={[
                      styles.textStickerLabel,
                      {
                        color: textStickerColor,
                        fontSize: textFontSize,
                        lineHeight: textFontSize * 1.12
                      }
                    ]}
                    numberOfLines={1}
                  >
                    {sticker.label}
                  </ShoplyText>
                ) : (
                  <StickerIcon size={16 * buttonContentScale} color={stickerForegroundColor} />
                )}
                {showSecondaryLabel ? (
                  <ShoplyText
                    variant="labelMd"
                    adjustsFontSizeToFit
                    minimumFontScale={0.4}
                    style={[
                      styles.stickerInlineLabel,
                      {
                        color: stickerForegroundColor,
                        fontSize: 14 * buttonContentScale,
                        lineHeight: 20 * buttonContentScale
                      }
                    ]}
                    numberOfLines={1}
                  >
                    {sticker.label}
                  </ShoplyText>
                ) : null}
              </View>
            )}
          </Animated.View>
        </Animated.View>
      </GestureDetector>
      {resizeHandleVisible ? (
        <GestureDetector gesture={handleResizeGesture}>
          <Animated.View
            accessible={false}
            style={[
              styles.resizeHandleTarget,
              {
                height: interactionGeometry.resizeTargetHeight,
                width: interactionGeometry.resizeTargetWidth
              },
              resizeHandleTargetAnimatedStyle
            ]}
          >
            <Animated.View
              style={[
                styles.resizeHandle,
                { borderColor: resizeHandleColor },
                resizeHandleGlyphAnimatedStyle
              ]}
            />
          </Animated.View>
        </GestureDetector>
      ) : null}
    </>
  );
}

function stickerTextFontSize(
  stickerHeight: number,
  canvasWidth: number,
  textScale = 1,
  fontSizePx?: number
) {
  const canonicalScale = Math.max(0.01, canvasWidth / 360);
  const requested = fontSizePx ? fontSizePx * canonicalScale : stickerHeight * 0.58 * textScale;
  return Math.max(18 * canonicalScale, Math.min(72 * canonicalScale, requested));
}

function stickerResizeBounds(
  sticker: DraftDirectPurchaseLink,
  fallback: { maxWidthRatio: number; maxHeightRatio: number }
) {
  "worklet";
  if (
    sticker.assetUri ||
    sticker.stickerType === "uploaded_image" ||
    sticker.stickerType === "uploaded_video"
  ) {
    return { maxWidthRatio: 0.95, maxHeightRatio: 0.82 };
  }
  if (sticker.visualVariant === "emoji" || sticker.emoji) {
    return { maxWidthRatio: 0.62, maxHeightRatio: 0.48 };
  }
  if (
    sticker.stickerType === "asset_cutout" ||
    (sticker.visualVariant && sticker.visualVariant !== "pill")
  ) {
    return { maxWidthRatio: 0.86, maxHeightRatio: 0.52 };
  }
  return fallback;
}

const styles = StyleSheet.create({
  canvas: {
    overflow: "hidden"
  },
  canvasFrame: {
    aspectRatio: 4 / 5,
    borderRadius: 20,
    borderWidth: 1
  },
  canvasFill: {
    borderRadius: 0,
    borderWidth: 0,
    flex: 1
  },
  emptyMedia: {
    alignItems: "center",
    bottom: 0,
    gap: 8,
    justifyContent: "center",
    left: 0,
    padding: 24,
    position: "absolute",
    right: 0,
    top: 0
  },
  emptyMediaText: {
    color: "rgba(255, 255, 255, 0.72)",
    textAlign: "center"
  },
  scrim: {
    bottom: 0,
    left: 0,
    opacity: 0.16,
    position: "absolute",
    right: 0,
    top: 0
  },
  guide: {
    borderStyle: "dashed",
    borderWidth: 1,
    bottom: 34,
    left: 22,
    opacity: 0.74,
    position: "absolute",
    right: 22,
    top: 34
  },
  stickerInteractionTarget: {
    left: 0,
    overflow: "visible",
    position: "absolute",
    top: 0
  },
  sticker: {
    alignItems: "center",
    borderRadius: 999,
    borderWidth: 0,
    justifyContent: "center",
    left: 0,
    minHeight: 0,
    overflow: "hidden",
    position: "absolute",
    top: 0
  },
  stickerContent: {
    alignItems: "center",
    bottom: 0,
    flexDirection: "row",
    gap: 7,
    justifyContent: "center",
    left: 0,
    paddingHorizontal: 8,
    position: "absolute",
    right: 0,
    top: 0
  },
  stickerInlineLabel: {
    flexShrink: 1,
    minWidth: 0,
    textAlign: "center",
    textAlignVertical: "center"
  },
  hotspotSticker: {
    borderRadius: 999,
    paddingHorizontal: 0
  },
  mediaSticker: {
    borderRadius: 14
  },
  imageAsset: {
    bottom: 0,
    borderRadius: 10,
    left: 0,
    position: "absolute",
    right: 0,
    top: 0
  },
  imageAssetLabel: {
    backgroundColor: "rgba(5, 5, 7, 0.46)",
    borderRadius: 999,
    color: "#FFFFFF",
    fontWeight: "800",
    maxWidth: "86%",
    minWidth: 32,
    overflow: "hidden",
    paddingHorizontal: 7,
    paddingVertical: 3,
    textAlign: "center",
    textShadowColor: "rgba(0, 0, 0, 0.34)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2
  },
  imageAssetSticker: {
    borderRadius: 10,
    borderWidth: 2,
    overflow: "hidden",
    paddingHorizontal: 0
  },
  imageAssetStickerClean: {
    borderColor: "transparent",
    borderWidth: 0
  },
  textSticker: {
    borderRadius: 10,
    borderWidth: 0,
    overflow: "visible",
    paddingHorizontal: 0
  },
  textStickerContent: {
    paddingHorizontal: 10
  },
  textStickerLabel: {
    fontWeight: "800",
    maxWidth: "100%",
    textAlign: "center",
    textAlignVertical: "center",
    textShadowColor: "rgba(0, 0, 0, 0.48)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3
  },
  emojiSticker: {
    borderRadius: 18,
    paddingHorizontal: 0
  },
  artSticker: {
    backgroundColor: "transparent",
    borderColor: "transparent",
    borderRadius: 0,
    borderWidth: 0,
    overflow: "visible",
    paddingHorizontal: 0
  },
  artStickerContentFrame: {
    paddingHorizontal: 0
  },
  emojiStickerContent: {
    paddingHorizontal: 0
  },
  stickerLabelOverlay: {
    alignItems: "center",
    bottom: 0,
    justifyContent: "center",
    left: 0,
    paddingHorizontal: 6,
    position: "absolute",
    right: 0,
    top: 0,
    zIndex: 2
  },
  resizeHandle: {
    backgroundColor: "transparent",
    borderBottomWidth: 2,
    borderBottomRightRadius: 3,
    borderRightWidth: 2,
    height: stickerResizeHandleVisualSize,
    left: 0,
    position: "absolute",
    top: 0,
    width: stickerResizeHandleVisualSize
  },
  resizeHandleTarget: {
    height: STICKER_RESIZE_TARGET_SIZE,
    left: 0,
    position: "absolute",
    top: 0,
    width: STICKER_RESIZE_TARGET_SIZE,
    zIndex: 3
  },
  videoSeekOverlay: {
    left: 12,
    position: "absolute",
    right: 12,
    zIndex: 8
  },
  videoSeekMeta: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 1
  },
  videoSeekLabel: {
    color: "#FFFFFF",
    fontVariant: ["tabular-nums"],
    textShadowColor: "rgba(0, 0, 0, 0.65)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2
  },
  videoSeekTouchTarget: {
    height: 30,
    justifyContent: "center"
  },
  videoSeekTrack: {
    backgroundColor: "rgba(255, 255, 255, 0.4)",
    borderRadius: 4,
    height: 8,
    overflow: "hidden",
    position: "relative"
  },
  videoClipSelection: {
    borderRadius: 4,
    bottom: 0,
    position: "absolute",
    top: 0
  },
  videoPlayhead: {
    bottom: 0,
    marginLeft: -1,
    position: "absolute",
    top: 0,
    width: 2
  },
  hint: {
    alignItems: "center",
    borderRadius: 999,
    flexDirection: "row",
    gap: 5,
    left: 12,
    minHeight: 28,
    paddingHorizontal: 10,
    position: "absolute",
    top: 12
  },
  hintText: {
    color: "white"
  }
});
