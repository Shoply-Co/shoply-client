import { Image as ExpoImage } from "expo-image";
import { VideoView, useVideoPlayer } from "expo-video";
import { useEvent, useEventListener } from "expo";
import { ImageIcon, Images, Play } from "lucide-react-native";
import {
  Component,
  memo,
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState
} from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { ShoplyText, useShoplyTheme } from "@shoply/design-system";
import { formatWon } from "@/shared/lib/money";
import { getReviewTileMediaDescriptor } from "../model/review-tile-media";
import {
  resolveReviewVideoPlaybackCommand,
  reviewVideoSourceUris,
  shouldMountReviewTileVideoPlayer
} from "../model/video-preview";
import { ReviewSummary } from "../model/types";
import { DisclosureBadge } from "./disclosure-badge";
import { PurchaseVerificationBadge } from "./purchase-verification-badge";

interface ReviewTileProps {
  review: ReviewSummary;
  columns: 2 | 3;
  viewerUserId?: string | null;
  videoPreviewActive?: boolean;
  videoPreviewMounted?: boolean;
  onPress?: () => void;
}

export function ReviewTile({
  review,
  columns,
  viewerUserId,
  videoPreviewActive = false,
  videoPreviewMounted = videoPreviewActive,
  onPress
}: ReviewTileProps) {
  const theme = useShoplyTheme();
  const showText = columns === 2;
  const primaryMedia = review.media[0];
  const mediaDescriptor = getReviewTileMediaDescriptor(review);
  const mediaType = mediaDescriptor.kind;
  const imageUrl = mediaDescriptor.imageUrl;
  const detailVideoUrl = mediaType === "video" ? (primaryMedia?.url ?? review.mediaUrl) : undefined;
  const videoUrl =
    mediaType === "video" ? (primaryMedia?.previewVideoUrl ?? detailVideoUrl) : undefined;
  const shouldRenderVideoTile = mediaType === "video" && Boolean(videoUrl);
  const viewerIsAuthor = Boolean(viewerUserId && review.authorId === viewerUserId);
  const showOwnerVerificationStatus =
    viewerIsAuthor && review.purchaseVerifiedStatus !== "verified";

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${review.productName} 리뷰 보기`}
      onPress={onPress}
      style={({ pressed }) => [
        styles.wrap,
        {
          opacity: pressed ? 0.82 : 1,
          margin: columns === 2 ? 4 : 1.5
        }
      ]}
    >
      <View
        style={[
          styles.mediaWrap,
          {
            borderRadius: columns === 2 ? theme.semantic.radius.sm : 4,
            backgroundColor: theme.semantic.color.surfaceMuted
          }
        ]}
      >
        {shouldRenderVideoTile && videoUrl ? (
          <ReviewVideoTileSurface
            key={mediaDescriptor.identity}
            uri={videoUrl}
            fallbackUri={detailVideoUrl}
            mediaIdentity={mediaDescriptor.identity}
            active={videoPreviewActive}
            mounted={videoPreviewMounted}
          />
        ) : imageUrl ? (
          <ExpoImage
            source={{ uri: imageUrl }}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
            cachePolicy="memory-disk"
            recyclingKey={mediaDescriptor.identity}
            enableLiveTextInteraction={false}
          />
        ) : (
          <View style={styles.mediaFallback}>
            <ImageIcon size={22} color={theme.semantic.color.textMuted} />
            <ShoplyText variant="caption" color="textMuted" align="center" numberOfLines={2}>
              {review.productName}
            </ShoplyText>
          </View>
        )}
        <View style={styles.topSignals}>
          {mediaType === "video" ? (
            <View style={styles.signal}>
              <Play size={13} color="white" fill="white" />
            </View>
          ) : null}
          {review.media.length > 1 ? (
            <View style={styles.signalWide}>
              <Images size={13} color="white" />
              <ShoplyText variant="caption" style={styles.signalText}>
                {review.media.length}
              </ShoplyText>
            </View>
          ) : null}
        </View>
        {showOwnerVerificationStatus ? (
          <PurchaseVerificationBadge
            status={review.purchaseVerifiedStatus}
            viewerIsAuthor
            inverse
            style={styles.ownerVerificationBadge}
          />
        ) : null}
      </View>
      {showText ? (
        <View style={styles.textBlock}>
          <ShoplyText variant="labelMd" numberOfLines={1}>
            {review.productName}
          </ShoplyText>
          <View style={styles.metaLine}>
            <View style={styles.purchaseMeta}>
              {review.price > 0 ? (
                <ShoplyText
                  variant="caption"
                  color="textMuted"
                  numberOfLines={1}
                  style={styles.purchaseText}
                >
                  구매 당시 {formatWon(review.price)}
                </ShoplyText>
              ) : review.brandName ? (
                <ShoplyText
                  variant="caption"
                  color="textMuted"
                  numberOfLines={1}
                  style={styles.purchaseText}
                >
                  {review.brandName}
                </ShoplyText>
              ) : null}
              {review.purchaseVerifiedStatus === "verified" ? (
                <PurchaseVerificationBadge status={review.purchaseVerifiedStatus} />
              ) : null}
            </View>
            <DisclosureBadge state={review.disclosureState} compact />
          </View>
        </View>
      ) : null}
    </Pressable>
  );
}

export const ReviewVideoTileSurface = memo(function ReviewVideoTileSurface({
  uri,
  fallbackUri,
  mediaIdentity,
  active,
  mounted
}: {
  uri: string;
  fallbackUri?: string | null;
  mediaIdentity: string;
  active: boolean;
  mounted: boolean;
}) {
  const sourceUris = useMemo(() => reviewVideoSourceUris(uri, fallbackUri), [fallbackUri, uri]);
  const sourceIdentity = sourceUris.join("|");
  const [failedSourceUris, setFailedSourceUris] = useState<ReadonlySet<string>>(() => new Set());
  const wasActiveRef = useRef(active);
  const playbackUri = sourceUris.find((sourceUri) => !failedSourceUris.has(sourceUri));
  const previewFailed = !playbackUri;
  const handlePreviewError = useCallback(() => {
    if (!playbackUri) return;
    setFailedSourceUris((current) => {
      if (current.has(playbackUri)) return current;
      return new Set([...current, playbackUri]);
    });
  }, [playbackUri]);

  useEffect(() => {
    setFailedSourceUris((current) => (current.size ? new Set() : current));
  }, [mediaIdentity, sourceIdentity]);

  useEffect(() => {
    if (active && !wasActiveRef.current && previewFailed) {
      setFailedSourceUris(new Set());
    }
    wasActiveRef.current = active;
  }, [active, previewFailed]);

  if (!playbackUri || !shouldMountReviewTileVideoPlayer(mounted, previewFailed)) {
    return <ReviewVideoPlaceholder />;
  }

  return (
    <ReviewVideoErrorBoundary
      key={`${mediaIdentity}:${playbackUri}`}
      fallback={<ReviewVideoPlaceholder />}
      onError={handlePreviewError}
    >
      <ReviewAutoPreviewVideo uri={playbackUri} active={active} onError={handlePreviewError} />
    </ReviewVideoErrorBoundary>
  );
});

function ReviewVideoPlaceholder({ testID }: { testID?: string }) {
  const theme = useShoplyTheme();

  return (
    <View
      testID={testID}
      style={[styles.videoPlaceholder, { backgroundColor: theme.semantic.color.surfaceMuted }]}
    >
      <Play
        size={24}
        color={theme.semantic.color.textMuted}
        fill={theme.semantic.color.textMuted}
      />
    </View>
  );
}

function ReviewAutoPreviewVideo({
  uri,
  active,
  onError
}: {
  uri: string;
  active: boolean;
  onError: () => void;
}) {
  const source = useMemo(
    () => ({ uri, contentType: "progressive" as const, useCaching: true }),
    [uri]
  );
  const [firstFrameUri, setFirstFrameUri] = useState<string | null>(null);
  const player = useVideoPlayer(null, (nextPlayer) => {
    nextPlayer.loop = true;
    nextPlayer.muted = true;
    nextPlayer.audioMixingMode = "mixWithOthers";
    nextPlayer.bufferOptions = PREWARM_REVIEW_VIDEO_BUFFER_OPTIONS;
    nextPlayer.keepScreenOnWhilePlaying = false;
    nextPlayer.staysActiveInBackground = false;
  });
  const { status } = useEvent(player, "statusChange", { status: player.status });
  const firstFrameReady = firstFrameUri === uri;

  useEventListener(player, "sourceLoad", () => {
    try {
      player.muted = true;
      player.audioTrack = null;
    } catch {
      // Muting remains the safety boundary if a platform cannot detach the audio track.
    }
  });

  useEffect(() => {
    let cancelled = false;
    setFirstFrameUri(null);
    void player.replaceAsync(source).catch(() => {
      if (!cancelled) onError();
    });
    return () => {
      cancelled = true;
    };
  }, [onError, player, source]);

  useEffect(() => {
    try {
      player.bufferOptions = active
        ? ACTIVE_REVIEW_VIDEO_BUFFER_OPTIONS
        : PREWARM_REVIEW_VIDEO_BUFFER_OPTIONS;
    } catch {
      // Keep playback available if a native backend rejects runtime buffer tuning.
    }
  }, [active, player]);

  useEffect(() => {
    if (status === "error") {
      onError();
      return;
    }

    try {
      player.muted = true;
      if (status === "readyToPlay") {
        try {
          player.audioTrack = null;
        } catch {
          // The player is still muted even if the platform keeps its audio track selected.
        }
      }
      const command = resolveReviewVideoPlaybackCommand(active, firstFrameReady, status);
      if (command === "pause") {
        player.pause();
        return;
      }
      if (command === "play") {
        player.play();
      }
    } catch {
      onError();
    }
  }, [active, firstFrameReady, onError, player, status]);

  useEffect(
    () => () => {
      try {
        player.pause();
      } catch {
        // The native player may already be released while a recycled tile is unmounting.
      }
    },
    [player]
  );

  return (
    <View style={styles.videoLayer}>
      <VideoView
        player={player}
        style={StyleSheet.absoluteFill}
        contentFit="cover"
        nativeControls={false}
        allowsVideoFrameAnalysis={false}
        allowsPictureInPicture={false}
        fullscreenOptions={videoThumbnailFullscreenOptions}
        showsTimecodes={false}
        surfaceType="textureView"
        useExoShutter={false}
        onFirstFrameRender={() => setFirstFrameUri(uri)}
      />
      {firstFrameReady ? null : <ReviewVideoPlaceholder testID="review-video-first-frame-mask" />}
    </View>
  );
}

class ReviewVideoErrorBoundary extends Component<
  { children: ReactNode; fallback: ReactNode; onError: () => void },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch() {
    this.props.onError();
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

const videoThumbnailFullscreenOptions = { enable: false };
const PREWARM_REVIEW_VIDEO_BUFFER_OPTIONS = {
  preferredForwardBufferDuration: 1,
  minBufferForPlayback: 0.25,
  maxBufferBytes: 2 * 1024 * 1024
};
const ACTIVE_REVIEW_VIDEO_BUFFER_OPTIONS = {
  preferredForwardBufferDuration: 3,
  minBufferForPlayback: 0.5,
  maxBufferBytes: 6 * 1024 * 1024
};

const styles = StyleSheet.create({
  wrap: {
    flex: 1,
    minWidth: 0
  },
  mediaWrap: {
    aspectRatio: 3 / 4,
    flexShrink: 0,
    overflow: "hidden",
    position: "relative",
    width: "100%"
  },
  videoLayer: {
    bottom: 0,
    left: 0,
    position: "absolute",
    right: 0,
    top: 0
  },
  topSignals: {
    flexDirection: "row",
    gap: 5,
    position: "absolute",
    right: 8,
    top: 8
  },
  mediaFallback: {
    alignItems: "center",
    flex: 1,
    gap: 6,
    justifyContent: "center",
    padding: 8
  },
  videoPlaceholder: {
    alignItems: "center",
    bottom: 0,
    justifyContent: "center",
    left: 0,
    position: "absolute",
    right: 0,
    top: 0
  },
  signal: {
    alignItems: "center",
    backgroundColor: "rgba(98, 102, 241, 0.86)",
    borderRadius: 999,
    height: 26,
    justifyContent: "center",
    width: 26
  },
  signalWide: {
    alignItems: "center",
    backgroundColor: "rgba(26, 184, 134, 0.86)",
    borderRadius: 999,
    flexDirection: "row",
    gap: 3,
    height: 26,
    justifyContent: "center",
    minWidth: 34,
    paddingHorizontal: 7
  },
  signalText: {
    color: "white"
  },
  ownerVerificationBadge: {
    bottom: 8,
    left: 8,
    maxWidth: "72%",
    position: "absolute"
  },
  textBlock: {
    gap: 5,
    minHeight: 53,
    paddingHorizontal: 2,
    paddingTop: 8
  },
  metaLine: {
    alignItems: "flex-start",
    flexDirection: "row",
    gap: 7,
    justifyContent: "space-between"
  },
  purchaseMeta: {
    alignItems: "center",
    flex: 1,
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 5,
    minWidth: 0
  },
  purchaseText: {
    flexShrink: 1
  }
});
