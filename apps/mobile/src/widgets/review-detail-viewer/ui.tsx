import {
  BottomSheetBackdrop,
  BottomSheetModal,
  BottomSheetScrollView,
  type BottomSheetBackdropProps
} from "@gorhom/bottom-sheet";
import { FlashList, type FlashListProps, type ViewToken } from "@shopify/flash-list";
import { useEvent, useEventListener } from "expo";
import { Image as ExpoImage } from "expo-image";
import * as Haptics from "expo-haptics";
import { router, useIsFocused, useNavigation } from "expo-router";
import { VideoView, useVideoPlayer } from "expo-video";
import { StatusBar } from "expo-status-bar";
import {
  ArrowLeft,
  Bookmark,
  ChevronRight,
  Heart,
  ImageIcon,
  Images,
  MoreHorizontal,
  Pause,
  Play,
  Share2,
  Volume2,
  VolumeX,
  X
} from "lucide-react-native";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  AppState,
  BackHandler,
  Dimensions,
  InteractionManager,
  Modal,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  View
} from "react-native";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { Button, ShoplyText, Skeleton, useShoplyTheme } from "@shoply/design-system";
import { useSession } from "@/app/providers/session-provider";
import {
  openOutboundReviewLink,
  resolveOutboundReviewDestination
} from "@/features/outbound-link-open";
import { ReviewOwnerActionsModal, reviewOwnedByUser } from "@/features/review-owner-actions";
import { createRecentlyViewedReviewBuffer } from "@/features/review-recently-viewed";
import {
  buildGalleryInteractionEvent,
  buildMediaConsumptionEvent,
  buildReviewConsumptionEvent,
  buildReviewImpressionEvent,
  captureActionEventsQuietly,
  captureConsumptionEvent,
  type ConsumptionStage
} from "@/features/event-capture";
import {
  DisclosureBadge,
  getReviewStickerDisplaySize,
  getReviewDetailFeedContext,
  LinkSticker,
  PurchaseVerificationBadge,
  recordReviewView,
  reviewKeys,
  submitReviewReport,
  useReviewActivityState,
  useHomeReviews,
  useReviewDetail,
  useReviewReportReasons,
  useSearchReviews,
  useToggleReviewInteraction
} from "@/entities/review";
import type {
  ReviewInteractionType,
  ReviewLinkSticker,
  ReviewMediaItem,
  ReviewSummary
} from "@/entities/review";
import { queryClient } from "@/shared/api/query-client";
import { displayNickname } from "@/shared/lib/identity";
import { formatWon } from "@/shared/lib/money";
import { ProfileAvatarFallback } from "@/shared/ui/profile-avatar-fallback";
import { AnimatedActionButton } from "./animated-action-button";
import { OutboundLinkConfirmationSheet } from "./outbound-link-confirmation-sheet";
import { REVIEW_ACTION_GROUP_TOP, ReviewActionGroup } from "./review-action-group";
import {
  createStableMediaFrameResolver,
  fitMediaFrameToRenderedStickerBounds,
  getImmersiveMediaFrame,
  getMediaDisplayDimensions,
  type MediaFrame
} from "./media-layout";
import {
  areLinksRevealedForMedia,
  getLinkRevealAvailability,
  linkRevealHintLabel,
  requestLinkRevealForMedia,
  shouldShowLinkRevealHint,
  type LinkRevealTarget
} from "./link-reveal-state";
import {
  equalStringSets,
  resolveDirectionalViewportResidency,
  resolveViewportDirection,
  resolveVisiblePageIndexes,
  type VideoViewportDirection
} from "./video-viewport";

interface ReviewDetailViewerProps {
  reviewId?: string;
  feedKey?: string | string[];
  reviewIds?: string[];
  reviewSummaries?: ReviewSummary[];
  sourceSurfaceOverride?: string;
  onBack: () => void;
}

const screen = Dimensions.get("window");
const DETAIL_VIEWABILITY_CONFIG = { itemVisiblePercentThreshold: 51, minimumViewTime: 0 };
const DETAIL_VIDEO_VIEWABILITY_CONFIG = { itemVisiblePercentThreshold: 1, minimumViewTime: 0 };
const DETAIL_VIDEO_EXIT_FRAME_RETENTION_MS = 200;
const DETAIL_ACTION_ICON_SIZE = 21;

function triggerSelectionHaptic() {
  try {
    void Haptics.selectionAsync().catch(() => undefined);
  } catch {
    // Haptics are optional and must never interrupt review interactions.
  }
}

type OutboundLinkDialog =
  | {
      kind: "confirmation";
      reviewId: string;
      sticker: ReviewLinkSticker;
      productName: string;
      merchantName: string;
      hostname: string;
      disclosureLabel: string;
      mediaId?: string;
      previousVideoPauseOverride?: boolean;
      opening: boolean;
      errorMessage?: string;
    }
  | {
      kind: "notice";
      title: string;
      description: string;
      mediaId?: string;
      previousVideoPauseOverride?: boolean;
    };

export function ReviewDetailViewer({
  reviewId,
  feedKey,
  reviewIds = [],
  reviewSummaries = [],
  sourceSurfaceOverride,
  onBack
}: ReviewDetailViewerProps) {
  const theme = useShoplyTheme();
  const detailBackground = "#000000";
  const detailSurface = "rgba(5, 5, 7, 0.56)";
  const detailBorder = "rgba(255, 255, 255, 0.2)";
  const detailText = theme.semantic.color.textInverse;
  const screenIsFocused = useIsFocused();
  const navigation = useNavigation();
  const { user } = useSession();
  const bodySheetRef = useRef<BottomSheetModal>(null);
  const feedContext = useMemo(() => getReviewDetailFeedContext(feedKey), [feedKey]);
  const [activeReviewId, setActiveReviewId] = useState(reviewId ?? null);
  const emptySearchFilters = useMemo(() => ({ query: "" }), []);
  const {
    data: loadedReview,
    isError,
    isFetching,
    refetch: refetchReview
  } = useReviewDetail(reviewId);
  const { data: activeLoadedReview } = useReviewDetail(
    activeReviewId && activeReviewId !== reviewId ? activeReviewId : undefined
  );
  const isMagazineFeed = reviewIds.length > 0;
  const activeMagazineIndex = isMagazineFeed
    ? reviewIds.indexOf(activeReviewId ?? reviewId ?? "")
    : -1;
  const previousMagazineReviewId =
    activeMagazineIndex > 0 ? reviewIds[activeMagazineIndex - 1] : undefined;
  const nextMagazineReviewId =
    activeMagazineIndex >= 0 && activeMagazineIndex < reviewIds.length - 1
      ? reviewIds[activeMagazineIndex + 1]
      : undefined;
  const { data: previousMagazineReview } = useReviewDetail(previousMagazineReviewId);
  const { data: nextMagazineReview } = useReviewDetail(nextMagazineReviewId);
  const activityQuery = useReviewActivityState(Boolean(user));
  const reportReasonsQuery = useReviewReportReasons();
  const interactionMutation = useToggleReviewInteraction();
  const shouldUseHomeFeed = !isMagazineFeed && (!feedContext || feedContext.source === "home");
  const homeFeedQuery = useHomeReviews(
    feedContext?.home?.categoryId,
    feedContext?.home?.refreshSeed,
    feedContext?.home?.userId ?? user?.id,
    { enabled: shouldUseHomeFeed }
  );
  const searchFeedQuery = useSearchReviews(
    feedContext?.source === "search"
      ? (feedContext.search?.filters ?? emptySearchFilters)
      : emptySearchFilters,
    feedContext?.source === "search" ? feedContext.search?.refreshSeed : undefined,
    { enabled: !isMagazineFeed && feedContext?.source === "search" }
  );
  const feedReviews = isMagazineFeed
    ? magazineReviewFeed(reviewIds, reviewSummaries)
    : feedContext?.source === "search"
      ? (searchFeedQuery.data ?? [])
      : feedContext?.source === "profile"
        ? []
        : (homeFeedQuery.data ?? []);
  const isFeedError = isMagazineFeed
    ? false
    : feedContext?.source === "search"
      ? searchFeedQuery.isError
      : feedContext?.source === "profile"
        ? false
        : homeFeedQuery.isError;
  const isFeedFetching = isMagazineFeed
    ? false
    : feedContext?.source === "search"
      ? searchFeedQuery.isFetching
      : feedContext?.source === "profile"
        ? false
        : homeFeedQuery.isFetching;
  const isFetchingNextFeedPage = isMagazineFeed
    ? false
    : feedContext?.source === "search"
      ? searchFeedQuery.isFetchingNextPage
      : feedContext?.source === "profile"
        ? false
        : homeFeedQuery.isFetchingNextPage;
  const hasNextFeedPage = isMagazineFeed
    ? false
    : feedContext?.source === "search"
      ? searchFeedQuery.hasNextPage
      : feedContext?.source === "profile"
        ? false
        : homeFeedQuery.hasNextPage;
  const fetchNextFeedPage =
    feedContext?.source === "search" ? searchFeedQuery.fetchNextPage : homeFeedQuery.fetchNextPage;
  const refetchFeed = isMagazineFeed
    ? async () => undefined
    : feedContext?.source === "search"
      ? searchFeedQuery.refetch
      : feedContext?.source === "profile"
        ? async () => undefined
        : homeFeedQuery.refetch;
  const data = useMemo(() => {
    const mergedFeed = mergeDetailReviews(feedContext?.reviews ?? [], feedReviews);
    const withLoadedReview = loadedReview
      ? replaceOrPrependReview(mergedFeed, loadedReview)
      : mergedFeed;
    const withActiveLoadedReview = activeLoadedReview
      ? replaceOrPrependReview(withLoadedReview, activeLoadedReview)
      : withLoadedReview;
    const withPreviousMagazineReview = previousMagazineReview
      ? replaceOrPrependReview(withActiveLoadedReview, previousMagazineReview)
      : withActiveLoadedReview;
    const withAdjacentMagazineReviews = nextMagazineReview
      ? replaceOrPrependReview(withPreviousMagazineReview, nextMagazineReview)
      : withPreviousMagazineReview;
    if (!loadedReview && reviewId && !isMagazineFeed && !(feedContext?.reviews.length ?? 0)) {
      return [];
    }
    const withActivity = (reviews: ReviewSummary[]) =>
      reviews.map((review) => ({
        ...review,
        viewerActivity: {
          ...review.viewerActivity,
          ...activityQuery.data?.[review.id]
        }
      }));
    if (!withAdjacentMagazineReviews.length && reviewId) return [];
    return withActivity(withAdjacentMagazineReviews);
  }, [
    activeLoadedReview,
    activityQuery.data,
    feedContext?.reviews,
    feedReviews,
    isMagazineFeed,
    loadedReview,
    nextMagazineReview,
    previousMagazineReview,
    reviewId
  ]);
  const initialScrollIndex = useMemo(() => {
    if (!data.length) return 0;
    const targetId = reviewId ?? feedContext?.selectedReviewId;
    const index = data.findIndex((review) => review.id === targetId);
    if (index >= 0) return index;
    return Math.min(feedContext?.initialIndex ?? 0, data.length - 1);
  }, [data, feedContext?.initialIndex, feedContext?.selectedReviewId, reviewId]);
  const actionGroupEntranceReviewId =
    reviewId ?? feedContext?.selectedReviewId ?? data[initialScrollIndex]?.id;
  const [viewportVisibleReviewIds, setViewportVisibleReviewIds] = useState<ReadonlySet<string>>(
    () => {
      const initialReviewId = data[initialScrollIndex]?.id;
      return initialReviewId ? new Set([initialReviewId]) : new Set();
    }
  );
  const [verticalVideoDirection, setVerticalVideoDirection] =
    useState<VideoViewportDirection>("forward");
  const verticalVideoDirectionRef = useRef<VideoViewportDirection>("forward");
  const [linkRevealTarget, setLinkRevealTarget] = useState<LinkRevealTarget | null>(null);
  const linkRevealTargetRef = useRef<LinkRevealTarget | null>(null);
  const [mediaIndexByReviewId, setMediaIndexByReviewId] = useState<Record<string, number>>({});
  const [activityOverride, setActivityOverride] = useState<
    Record<string, { liked?: boolean; saved?: boolean }>
  >({});
  const [mutedByMediaId, setMutedByMediaId] = useState<Record<string, boolean>>({});
  const [pausedByMediaId, setPausedByMediaId] = useState<Record<string, boolean>>({});
  const [measuredImageDimensions, setMeasuredImageDimensions] = useState<
    Record<string, { width: number; height: number }>
  >({});
  const [outboundLinkDialog, setOutboundLinkDialog] = useState<OutboundLinkDialog | null>(null);
  const outboundLinkDialogActiveRef = useRef(false);
  const outboundLinkRequestIdRef = useRef(0);
  const viewerMountedRef = useRef(true);
  const screenIsFocusedRef = useRef(screenIsFocused);
  const lastVerticalOffsetRef = useRef(initialScrollIndex * screen.height);
  const stableMediaFrameResolverRef = useRef(createStableMediaFrameResolver(screen));
  const actionGroupEntranceStartedRef = useRef(false);
  const [reportingReview, setReportingReview] = useState<ReviewSummary | null>(null);
  const [ownerActionReview, setOwnerActionReview] = useState<ReviewSummary | null>(null);
  const [readingReview, setReadingReview] = useState<ReviewSummary | null>(null);
  const [reportSubmitting, setReportSubmitting] = useState(false);
  const [appIsActive, setAppIsActive] = useState(AppState.currentState === "active");
  const recordedReviewViewIdsRef = useRef(new Set<string>());
  const pendingReviewViewRequestCountRef = useRef(0);
  const homePreferenceRefreshPendingRef = useRef(false);
  const homePreferenceRefreshReadyRef = useRef(false);
  const recentlyViewedBufferRef = useRef(createRecentlyViewedReviewBuffer());
  const viewerIsActive = appIsActive && screenIsFocused;
  const viewerPlaybackActive =
    viewerIsActive &&
    !outboundLinkDialog &&
    !reportingReview &&
    !ownerActionReview &&
    !readingReview;
  const readingReviewQuery = useReviewDetail(readingReview?.id);
  const sheetReview = readingReviewQuery.data ?? readingReview;
  const bodySheetSnapPoints = useMemo(() => ["42%", "76%"], []);
  const hasBlockingError = reviewId ? isError && !data.length : isFeedError;
  const isLoading = (isFetching && !data.length) || (isFeedFetching && !data.length);
  const selectedSummaryNeedsDetail = Boolean(
    !isMagazineFeed &&
    reviewId &&
    isFetching &&
    !loadedReview &&
    data.some((review) => review.id === reviewId && !hasCreatorNickname(review))
  );

  const refreshHomePreferencesAfterViewerClose = useCallback(() => {
    if (
      viewerMountedRef.current ||
      !homePreferenceRefreshReadyRef.current ||
      pendingReviewViewRequestCountRef.current > 0 ||
      !homePreferenceRefreshPendingRef.current
    ) {
      return;
    }
    homePreferenceRefreshPendingRef.current = false;
    void queryClient.invalidateQueries({
      queryKey: reviewKeys.home()
    });
  }, []);
  const sourceSurface =
    sourceSurfaceOverride ??
    (isMagazineFeed ? "magazine_detail" : (feedContext?.source ?? "review_detail"));
  const defaultVideoPaused = feedContext?.autoPlayVideo === false;
  const getStableMediaFrame = useCallback(
    (reviewId: string, media: ReviewMediaItem) => {
      const frameKey = `${reviewId}:${media.id}`;
      const measured = measuredImageDimensions[frameKey];
      const displayDimensions = getMediaDisplayDimensions(media, measured);

      return stableMediaFrameResolverRef.current({
        ...media,
        width: displayDimensions.width,
        height: displayDimensions.height,
        cacheKey: frameKey
      });
    },
    [measuredImageDimensions]
  );
  const recordImageDimensions = useCallback(
    (reviewId: string, mediaId: string, width: number, height: number) => {
      if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
        return;
      }
      const frameKey = `${reviewId}:${mediaId}`;
      setMeasuredImageDimensions((current) => {
        const previous = current[frameKey];
        if (previous?.width === width && previous.height === height) return current;
        return { ...current, [frameKey]: { width, height } };
      });
    },
    []
  );
  const markActionGroupEntranceStarted = useCallback(() => {
    actionGroupEntranceStartedRef.current = true;
  }, []);
  const sheetReviewId = sheetReview?.id;
  const captureBodyConsumptionStage = useCallback(
    (stage: ConsumptionStage, activeMs: number, scrollDepth?: number) => {
      if (!sheetReviewId) return;
      captureConsumptionEvent(
        buildReviewConsumptionEvent({
          reviewId: sheetReviewId,
          sourceSurface,
          contentMode: "text",
          stage,
          activeMs,
          scrollDepth
        })
      );
    },
    [sheetReviewId, sourceSurface]
  );
  const activeReview = useMemo(
    () => data.find((review) => review.id === activeReviewId),
    [activeReviewId, data]
  );
  const visibleReviewIdsForCurrentFeed = useMemo(() => {
    const currentReviewIds = new Set(data.map((review) => review.id));
    if ([...viewportVisibleReviewIds].some((id) => currentReviewIds.has(id))) {
      return viewportVisibleReviewIds;
    }
    const fallbackReviewId =
      (activeReviewId && currentReviewIds.has(activeReviewId) ? activeReviewId : undefined) ??
      data[initialScrollIndex]?.id;
    return fallbackReviewId ? new Set([fallbackReviewId]) : new Set<string>();
  }, [activeReviewId, data, initialScrollIndex, viewportVisibleReviewIds]);
  const verticalVideoResidency = useMemo(
    () =>
      resolveDirectionalViewportResidency({
        itemIds: data.map((review) => review.id),
        visibleItemIds: visibleReviewIdsForCurrentFeed,
        direction: verticalVideoDirection,
        prewarmItemCount: 1
      }),
    [data, verticalVideoDirection, visibleReviewIdsForCurrentFeed]
  );
  const activeReviewMedia = useMemo(() => {
    if (!activeReview) return undefined;
    const media = reviewMediaForDisplay(activeReview);
    return media[
      Math.min(mediaIndexByReviewId[activeReview.id] ?? 0, Math.max(0, media.length - 1))
    ];
  }, [activeReview, mediaIndexByReviewId]);

  useEffect(() => {
    screenIsFocusedRef.current = screenIsFocused;
  }, [screenIsFocused]);

  useEffect(() => {
    if (Platform.OS !== "android" || !screenIsFocused) return;

    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      if (outboundLinkDialog || ownerActionReview) return false;
      if (reportingReview) {
        setReportingReview(null);
        return true;
      }
      if (readingReview) {
        bodySheetRef.current?.dismiss();
        setReadingReview(null);
        return true;
      }

      onBack();
      return true;
    });

    return () => subscription.remove();
  }, [
    onBack,
    outboundLinkDialog,
    ownerActionReview,
    readingReview,
    reportingReview,
    screenIsFocused
  ]);

  useEffect(() => {
    viewerMountedRef.current = true;
    homePreferenceRefreshReadyRef.current = false;
    return () => {
      viewerMountedRef.current = false;
      outboundLinkRequestIdRef.current += 1;
      outboundLinkDialogActiveRef.current = false;
      InteractionManager.runAfterInteractions(() => {
        if (viewerMountedRef.current) return;
        recentlyViewedBufferRef.current.flush();
        homePreferenceRefreshReadyRef.current = true;
        refreshHomePreferencesAfterViewerClose();
      });
    };
  }, [refreshHomePreferencesAfterViewerClose]);

  useEffect(
    () =>
      navigation.addListener("beforeRemove", () => {
        recentlyViewedBufferRef.current.flush();
      }),
    [navigation]
  );

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) =>
      setAppIsActive(state === "active")
    );
    return () => subscription.remove();
  }, []);

  const renderSheetBackdrop = useCallback(
    (props: BottomSheetBackdropProps) => (
      <BottomSheetBackdrop
        {...props}
        appearsOnIndex={0}
        disappearsOnIndex={-1}
        opacity={0.52}
        pressBehavior="close"
      />
    ),
    []
  );
  const handleActiveReviewChanged = useCallback(
    ({ viewableItems }: { viewableItems: ViewToken<ReviewSummary>[] }) => {
      const nextReview = viewableItems.find((entry) => entry.isViewable)?.item;
      if (nextReview?.id) setActiveReviewId(nextReview.id);
    },
    []
  );
  const handleVideoViewportReviewsChanged = useCallback(
    ({ viewableItems }: { viewableItems: ViewToken<ReviewSummary>[] }) => {
      const nextVisibleReviewIds = new Set(
        viewableItems.flatMap((entry) => (entry.isViewable && entry.item.id ? [entry.item.id] : []))
      );
      // Full-height pages are contiguous, so an empty callback is a transient
      // recycle measurement rather than a real gap in the viewport.
      if (!nextVisibleReviewIds.size) return;
      setViewportVisibleReviewIds((current) =>
        equalStringSets(current, nextVisibleReviewIds) ? current : nextVisibleReviewIds
      );
    },
    []
  );
  const handleVerticalScroll = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const nextOffset = event.nativeEvent.contentOffset.y;
    const previousOffset = lastVerticalOffsetRef.current;
    lastVerticalOffsetRef.current = nextOffset;
    const nextDirection = resolveViewportDirection(
      previousOffset,
      nextOffset,
      verticalVideoDirectionRef.current
    );
    if (nextDirection === verticalVideoDirectionRef.current) return;
    verticalVideoDirectionRef.current = nextDirection;
    setVerticalVideoDirection(nextDirection);
  }, []);
  const detailViewabilityConfigCallbackPairs = useMemo<
    NonNullable<FlashListProps<ReviewSummary>["viewabilityConfigCallbackPairs"]>
  >(
    () => [
      {
        viewabilityConfig: DETAIL_VIEWABILITY_CONFIG,
        onViewableItemsChanged: handleActiveReviewChanged
      },
      {
        viewabilityConfig: DETAIL_VIDEO_VIEWABILITY_CONFIG,
        onViewableItemsChanged: handleVideoViewportReviewsChanged
      }
    ],
    [handleActiveReviewChanged, handleVideoViewportReviewsChanged]
  );

  useEffect(() => {
    if (!activeReview || !viewerIsActive) return;
    if (user) {
      recentlyViewedBufferRef.current.stage(user.id, activeReview);
    }
    if (!recordedReviewViewIdsRef.current.has(activeReview.id)) {
      recordedReviewViewIdsRef.current.add(activeReview.id);
      pendingReviewViewRequestCountRef.current += 1;
      void recordReviewView(activeReview.id, sourceSurface)
        .then(() => {
          if (user) {
            homePreferenceRefreshPendingRef.current = true;
            void queryClient.invalidateQueries({
              queryKey: reviewKeys.activity()
            });
          }
        })
        .catch(() => {
          recordedReviewViewIdsRef.current.delete(activeReview.id);
        })
        .finally(() => {
          pendingReviewViewRequestCountRef.current = Math.max(
            0,
            pendingReviewViewRequestCountRef.current - 1
          );
          refreshHomePreferencesAfterViewerClose();
        });
    }
    captureActionEventsQuietly([
      {
        eventType: "review_open",
        targetType: "review",
        targetId: activeReview.id,
        reviewId: activeReview.id,
        sourceSurface,
        trackingToken: activeReview.recommendation?.trackingToken,
        payload: {
          recommendationReasonCode: activeReview.recommendation?.reasonCode,
          recommendationReasonLabel: activeReview.recommendation?.reasonLabel
        }
      }
    ]);
    captureConsumptionEvent(
      buildReviewImpressionEvent({
        reviewId: activeReview.id,
        sourceSurface,
        visibleRatio: 0.7,
        visibleMs: DETAIL_VIEWABILITY_CONFIG.minimumViewTime
      })
    );
  }, [activeReview, refreshHomePreferencesAfterViewerClose, sourceSurface, user, viewerIsActive]);

  useEffect(() => {
    if (!activeReview || !viewerIsActive) return;
    const media = reviewMediaForDisplay(activeReview);
    const contentMode = reviewContentMode(activeReview);
    if (!activeReviewMedia || activeReviewMedia.mediaType !== "image") return;
    const qualifiedTimer = setTimeout(() => {
      captureConsumptionEvent(
        buildMediaConsumptionEvent({
          reviewId: activeReview.id,
          mediaId: activeReviewMedia.id,
          mediaType: "image",
          sourceSurface,
          stage: "qualified",
          activeMs: 3000,
          visibleRatio: 0.7
        })
      );
      captureConsumptionEvent(
        buildReviewConsumptionEvent({
          reviewId: activeReview.id,
          sourceSurface,
          contentMode,
          stage: "qualified",
          activeMs: 3000,
          visibleRatio: 0.7,
          mediaCount: media.length
        })
      );
    }, 3000);
    const deepTimer = setTimeout(() => {
      captureConsumptionEvent(
        buildMediaConsumptionEvent({
          reviewId: activeReview.id,
          mediaId: activeReviewMedia.id,
          mediaType: "image",
          sourceSurface,
          stage: "deep",
          activeMs: 6000,
          visibleRatio: 0.7
        })
      );
      captureConsumptionEvent(
        buildReviewConsumptionEvent({
          reviewId: activeReview.id,
          sourceSurface,
          contentMode,
          stage: "deep",
          activeMs: 6000,
          visibleRatio: 0.7,
          mediaCount: media.length
        })
      );
    }, 6000);
    return () => {
      clearTimeout(qualifiedTimer);
      clearTimeout(deepTimer);
    };
  }, [activeReview, activeReviewMedia, sourceSurface, viewerIsActive]);
  const retryLoad = () => {
    if (reviewId) void refetchReview();
    void refetchFeed();
  };

  const requestReveal = useCallback(
    (review: ReviewSummary, mediaId: string, placementsPending = false) => {
      const currentTarget = linkRevealTargetRef.current;
      const wasRevealed = areLinksRevealedForMedia(currentTarget, review.id, mediaId);
      const nextTarget = requestLinkRevealForMedia(
        currentTarget,
        review.id,
        mediaId,
        placementsPending
      );
      if (nextTarget === currentTarget) {
        triggerSelectionHaptic();
        return;
      }
      linkRevealTargetRef.current = nextTarget;
      setLinkRevealTarget(nextTarget);
      triggerSelectionHaptic();
      if (!nextTarget || wasRevealed) return;

      captureActionEventsQuietly([
        {
          eventType: "link_revealed",
          targetType: "review",
          targetId: review.id,
          reviewId: review.id,
          sourceSurface
        }
      ]);
    },
    [sourceSurface]
  );

  const setReviewMediaIndex = useCallback(
    (targetReviewId: string, index: number, action: "swipe" | "select" = "select") => {
      const review = data.find((candidate) => candidate.id === targetReviewId);
      const media = review ? reviewMediaForDisplay(review) : [];
      const previousIndex = mediaIndexByReviewId[targetReviewId] ?? 0;
      const selectedMedia = media[index];
      setMediaIndexByReviewId((state) => ({
        ...state,
        [targetReviewId]: index
      }));
      if (selectedMedia && index !== previousIndex) {
        captureConsumptionEvent(
          buildGalleryInteractionEvent({
            reviewId: targetReviewId,
            mediaId: selectedMedia.id,
            sourceSurface,
            action,
            mediaCount: media.length,
            fromIndex: previousIndex,
            toIndex: index
          })
        );
      }
      triggerSelectionHaptic();
    },
    [data, mediaIndexByReviewId, sourceSurface]
  );

  const toggleVideoMuted = useCallback((mediaId: string, defaultMuted: boolean) => {
    setMutedByMediaId((state) => ({
      ...state,
      [mediaId]: !(state[mediaId] ?? defaultMuted)
    }));
  }, []);

  const toggleVideoPlayback = useCallback(
    (mediaId: string) => {
      setPausedByMediaId((state) => ({
        ...state,
        [mediaId]: !(state[mediaId] ?? defaultVideoPaused)
      }));
    },
    [defaultVideoPaused]
  );

  const openCreatorProfile = useCallback(
    (review: ReviewSummary) => {
      if (!review.authorId) return;
      if (activeReviewMedia?.mediaType === "video") {
        setPausedByMediaId((state) => ({ ...state, [activeReviewMedia.id]: true }));
      }
      bodySheetRef.current?.dismiss();
      router.push({
        pathname: "/profile/[userId]",
        params: { userId: review.authorId }
      });
    },
    [activeReviewMedia]
  );

  const openBodySheet = useCallback((review: ReviewSummary) => {
    setReadingReview(review);
    triggerSelectionHaptic();
  }, []);

  useEffect(() => {
    if (readingReview) {
      bodySheetRef.current?.present();
    }
  }, [readingReview]);

  const requireUser = useCallback(() => {
    if (user) return true;
    Alert.alert("로그인이 필요해요", "로그인 후 사용할 수 있습니다.", [
      { text: "취소", style: "cancel" },
      { text: "로그인", onPress: () => router.push("/login") }
    ]);
    return false;
  }, [user]);

  const toggleInteraction = useCallback(
    (review: ReviewSummary, interactionType: ReviewInteractionType) => {
      if (!requireUser()) return;
      const key = interactionType === "like" ? "liked" : "saved";
      const current = activityOverride[review.id]?.[key] ?? review.viewerActivity?.[key] ?? false;
      const next = !current;
      setActivityOverride((state) => ({
        ...state,
        [review.id]: {
          ...state[review.id],
          [key]: next
        }
      }));
      interactionMutation.mutate(
        { reviewId: review.id, interactionType, active: next },
        {
          onSuccess: () => {
            captureActionEventsQuietly([
              {
                eventType:
                  interactionType === "like"
                    ? next
                      ? "like_added"
                      : "like_removed"
                    : next
                      ? "save_added"
                      : "save_removed",
                targetType: "review",
                targetId: review.id,
                reviewId: review.id,
                sourceSurface
              }
            ]);
          },
          onError: (error) => {
            setActivityOverride((state) => ({
              ...state,
              [review.id]: {
                ...state[review.id],
                [key]: current
              }
            }));
            Alert.alert(
              interactionType === "like" ? "좋아요 실패" : "보관 실패",
              error instanceof Error ? error.message : "잠시 후 다시 시도해주세요."
            );
          }
        }
      );
    },
    [activityOverride, interactionMutation, requireUser, sourceSurface]
  );

  const shareReview = useCallback(
    async (review: ReviewSummary) => {
      const shareUrl = `shoply://review/${review.id}`;
      try {
        await Share.share({
          title: review.productName,
          message: `${review.productName}\n${review.body}\n${shareUrl}`,
          url: shareUrl
        });
        captureActionEventsQuietly([
          {
            eventType: "share",
            targetType: "review",
            targetId: review.id,
            reviewId: review.id,
            sourceSurface
          }
        ]);
      } catch (error) {
        Alert.alert(
          "공유 실패",
          error instanceof Error ? error.message : "공유를 다시 시도해주세요."
        );
      }
    },
    [sourceSurface]
  );

  const openSticker = useCallback(
    (review: ReviewSummary, sticker: ReviewLinkSticker, media?: ReviewMediaItem) => {
      if (outboundLinkDialogActiveRef.current) return;
      outboundLinkDialogActiveRef.current = true;

      const mediaId = media?.mediaType === "video" ? media.id : undefined;
      const previousVideoPauseOverride = mediaId ? pausedByMediaId[mediaId] : undefined;
      if (mediaId) {
        setPausedByMediaId((state) => ({ ...state, [mediaId]: true }));
      }

      if (sticker.status === "blocked") {
        setOutboundLinkDialog({
          kind: "notice",
          title: "열 수 없는 상품 링크예요",
          description: "안전 확인에서 차단된 구매처 링크라 외부 이동을 제공하지 않습니다.",
          mediaId,
          previousVideoPauseOverride
        });
        return;
      }
      const destination = resolveOutboundReviewDestination(sticker);
      if (!destination) {
        setOutboundLinkDialog({
          kind: "notice",
          title: "열 수 없는 상품 링크예요",
          description:
            "스티커는 저장되어 있지만 안전하게 열 수 있는 구매처 주소가 아직 준비되지 않았어요.",
          mediaId,
          previousVideoPauseOverride
        });
        return;
      }

      setOutboundLinkDialog({
        kind: "confirmation",
        reviewId: review.id,
        sticker,
        productName: review.productName,
        merchantName: sticker.merchantName,
        hostname: destination.hostname,
        disclosureLabel: outboundDisclosureLabel(review.disclosureState),
        mediaId,
        previousVideoPauseOverride,
        opening: false
      });
    },
    [pausedByMediaId]
  );

  const restoreOutboundVideoState = useCallback((dialog: OutboundLinkDialog) => {
    const mediaId = dialog.mediaId;
    if (!mediaId) return;
    const previousPauseOverride = dialog.previousVideoPauseOverride;
    setPausedByMediaId((state) => {
      const next = { ...state };
      if (previousPauseOverride === undefined) {
        delete next[mediaId];
      } else {
        next[mediaId] = previousPauseOverride;
      }
      return next;
    });
  }, []);

  const closeOutboundLinkDialog = useCallback(() => {
    const dialog = outboundLinkDialog;
    outboundLinkRequestIdRef.current += 1;
    if (dialog) restoreOutboundVideoState(dialog);
    outboundLinkDialogActiveRef.current = false;
    setOutboundLinkDialog(null);
  }, [outboundLinkDialog, restoreOutboundVideoState]);

  const confirmOutboundLink = useCallback(() => {
    if (!outboundLinkDialog || outboundLinkDialog.kind !== "confirmation") return;
    if (outboundLinkDialog.opening) return;

    const dialog = outboundLinkDialog;
    setOutboundLinkDialog({ ...dialog, opening: true, errorMessage: undefined });
    captureActionEventsQuietly([
      {
        eventType: "link_open_confirmed",
        targetType: "review_link",
        targetId: dialog.sticker.id,
        reviewId: dialog.reviewId,
        linkId: dialog.sticker.id,
        sourceSurface
      }
    ]);

    const requestId = ++outboundLinkRequestIdRef.current;
    if (!screenIsFocusedRef.current) {
      setOutboundLinkDialog({ ...dialog, opening: false });
      return;
    }

    void openOutboundReviewLink(dialog.sticker)
      .then((opened) => {
        if (requestId !== outboundLinkRequestIdRef.current || !viewerMountedRef.current) {
          return;
        }
        if (opened) {
          restoreOutboundVideoState(dialog);
          outboundLinkDialogActiveRef.current = false;
          setOutboundLinkDialog(null);
          return;
        }
        setOutboundLinkDialog((current) =>
          current?.kind === "confirmation" && current.sticker.id === dialog.sticker.id
            ? {
                ...current,
                opening: false,
                errorMessage:
                  "상품 링크를 열지 못했어요. 구매처 주소를 확인하거나 다시 시도해주세요."
              }
            : current
        );
      })
      .catch(() => {
        if (requestId !== outboundLinkRequestIdRef.current || !viewerMountedRef.current) {
          return;
        }
        setOutboundLinkDialog((current) =>
          current?.kind === "confirmation" && current.sticker.id === dialog.sticker.id
            ? {
                ...current,
                opening: false,
                errorMessage:
                  "상품 링크를 열지 못했어요. 구매처 주소를 확인하거나 다시 시도해주세요."
              }
            : current
        );
      });
  }, [outboundLinkDialog, restoreOutboundVideoState, sourceSurface]);

  const reportReview = useCallback(
    (review: ReviewSummary) => {
      if (!requireUser()) return;
      setReportingReview(review);
    },
    [requireUser]
  );

  const sendReport = useCallback(
    async (reasonCode: string) => {
      if (!reportingReview || reportSubmitting) return;
      setReportSubmitting(true);
      try {
        await submitReviewReport(reportingReview.id, reasonCode);
        captureActionEventsQuietly([
          {
            eventType: "report",
            targetType: "review",
            targetId: reportingReview.id,
            reviewId: reportingReview.id,
            sourceSurface,
            payload: { reasonCode }
          }
        ]);
        setReportingReview(null);
        Alert.alert("신고 접수", "검토를 위해 신고가 접수됐어요.");
      } catch (error) {
        Alert.alert(
          "신고 실패",
          error instanceof Error ? error.message : "잠시 후 다시 시도해주세요."
        );
      } finally {
        setReportSubmitting(false);
      }
    },
    [reportSubmitting, reportingReview, sourceSurface]
  );

  if (selectedSummaryNeedsDetail) {
    return (
      <View style={[styles.loadingDetailScreen, { backgroundColor: detailBackground }]}>
        <DetailSkeleton />
        <View style={styles.fixedBackButton}>
          <BackIconButton onPress={onBack} />
        </View>
      </View>
    );
  }

  if (!data.length) {
    if (isLoading) {
      return (
        <View style={[styles.loadingDetailScreen, { backgroundColor: detailBackground }]}>
          <DetailSkeleton />
          <View style={styles.fixedBackButton}>
            <BackIconButton onPress={onBack} />
          </View>
        </View>
      );
    }

    return (
      <View style={[styles.emptyScreen, { backgroundColor: detailBackground }]}>
        <StatusBar style="light" />
        <BackIconButton onPress={onBack} />
        <ImageIcon size={36} color="rgba(255, 255, 255, 0.72)" />
        <ShoplyText variant="titleMd" align="center" style={{ color: detailText }}>
          {hasBlockingError ? "리뷰를 불러오지 못했어요" : "리뷰가 아직 없어요"}
        </ShoplyText>
        <ShoplyText variant="bodyMd" align="center" style={{ color: "rgba(255, 255, 255, 0.72)" }}>
          {hasBlockingError ? "잠시 후 다시 시도해주세요." : "아직 표시할 리뷰가 없습니다."}
        </ShoplyText>
        {hasBlockingError ? (
          <Button label="다시 시도" variant="secondary" onPress={retryLoad} />
        ) : null}
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: detailBackground }}>
      <View
        accessibilityElementsHidden={Boolean(outboundLinkDialog)}
        importantForAccessibility={outboundLinkDialog ? "no-hide-descendants" : "auto"}
        pointerEvents={outboundLinkDialog ? "none" : "auto"}
        style={styles.viewerContent}
      >
        <StatusBar style="light" />
        <FlashList
          key={`review-detail-${feedContext?.key ?? reviewId ?? "feed"}`}
          data={data}
          keyExtractor={(item) => item.id}
          decelerationRate="fast"
          disableIntervalMomentum
          drawDistance={screen.height * 3}
          getItemType={() => "review-detail-page"}
          initialScrollIndex={initialScrollIndex}
          maxItemsInRecyclePool={8}
          pagingEnabled
          snapToAlignment="start"
          snapToInterval={screen.height}
          ListFooterComponent={isFetchingNextFeedPage ? <DetailFooterSkeleton /> : null}
          onEndReached={() => {
            if (hasNextFeedPage && !isFetchingNextFeedPage) {
              void fetchNextFeedPage();
            }
          }}
          onEndReachedThreshold={2.25}
          onScroll={handleVerticalScroll}
          scrollEventThrottle={16}
          viewabilityConfigCallbackPairs={detailViewabilityConfigCallbackPairs}
          showsVerticalScrollIndicator={false}
          renderItem={({ item }) => {
            const creatorLabel = displayNickname(item.creatorNickname) || null;
            const mediaItems = reviewMediaForDisplay(item);
            const activeMediaIndex = Math.min(
              mediaIndexByReviewId[item.id] ?? 0,
              Math.max(0, mediaItems.length - 1)
            );
            const activeMedia = mediaItems[activeMediaIndex];
            const revealed = areLinksRevealedForMedia(linkRevealTarget, item.id, activeMedia?.id);
            const stickersForMedia = (mediaId?: string) =>
              item.stickers.filter(
                (sticker) => !sticker.mediaId || !mediaId || sticker.mediaId === mediaId
              );
            const getItemMediaFrame = (nextReviewId: string, media: ReviewMediaItem) => {
              const stableFrame = getStableMediaFrame(nextReviewId, media);
              return media.mediaType === "image"
                ? fitMediaFrameToRenderedStickerBounds(
                    stableFrame,
                    screen,
                    stickersForMedia(media.id),
                    (sticker, frame) =>
                      getReviewStickerDisplaySize({
                        frameWidth: frame.width,
                        frameHeight: frame.height,
                        widthRatio: sticker.widthRatio,
                        heightRatio: sticker.heightRatio,
                        label: sticker.label,
                        stickerType: sticker.type,
                        visualVariant: sticker.visualVariant,
                        emoji: sticker.emoji
                      })
                  )
                : stableFrame;
            };
            const activeMediaFrame = activeMedia
              ? getItemMediaFrame(item.id, activeMedia)
              : getImmersiveMediaFrame(undefined, screen);
            const activeVideoMuted = activeMedia
              ? (mutedByMediaId[activeMedia.id] ?? activeMedia.mutedByDefault ?? true)
              : true;
            const activeVideoPlaying = activeMedia
              ? !(pausedByMediaId[activeMedia.id] ?? defaultVideoPaused)
              : false;
            const brandSummary = compactIdentitySummary(reviewBrandNames(item));
            const isLiked = Boolean(activityOverride[item.id]?.liked ?? item.viewerActivity?.liked);
            const isSaved = Boolean(activityOverride[item.id]?.saved ?? item.viewerActivity?.saved);
            const viewerIsAuthor = reviewOwnedByUser(item, user?.id);
            const visibleStickers = stickersForMedia(activeMedia?.id);
            const linkRevealAvailability = getLinkRevealAvailability({
              hasReviewLinks: item.hasLinks,
              resolvedStickerCount: item.stickers.length,
              visibleStickerCount: visibleStickers.length
            });
            const linkPlacementsPending = linkRevealAvailability === "pending";
            const canRevealForMedia = (mediaId: string) =>
              getLinkRevealAvailability({
                hasReviewLinks: item.hasLinks,
                resolvedStickerCount: item.stickers.length,
                visibleStickerCount: stickersForMedia(mediaId).length
              }) !== "unavailable";
            const showLinkRevealHint = shouldShowLinkRevealHint({
              hasActiveMedia: Boolean(activeMedia),
              hasReviewLinks: item.hasLinks,
              resolvedStickerCount: item.stickers.length,
              visibleStickerCount: visibleStickers.length
            });
            const linkHintLabel = linkRevealHintLabel(revealed, linkPlacementsPending);
            const reviewInVideoViewport = verticalVideoResidency.visibleIds.has(item.id);
            const reviewVideoMounted =
              viewerIsActive && verticalVideoResidency.mountedIds.has(item.id);
            const actionGroupEntranceActive =
              !actionGroupEntranceStartedRef.current &&
              item.id === actionGroupEntranceReviewId &&
              item.id === activeReviewId &&
              viewerIsActive;

            return (
              <View
                style={[styles.page, { backgroundColor: detailBackground, height: screen.height }]}
              >
                <ReviewMediaCarousel
                  key={item.id}
                  media={mediaItems}
                  activeIndex={activeMediaIndex}
                  mutedByMediaId={mutedByMediaId}
                  pausedByMediaId={pausedByMediaId}
                  defaultVideoPaused={defaultVideoPaused}
                  reviewId={item.id}
                  reviewInViewport={reviewInVideoViewport}
                  reviewPlaybackActive={reviewInVideoViewport && viewerPlaybackActive}
                  reviewConsumptionActive={item.id === activeReviewId && viewerPlaybackActive}
                  reviewVideoMounted={reviewVideoMounted}
                  sourceSurface={sourceSurface}
                  getMediaFrame={getItemMediaFrame}
                  onImageDimensionsChange={recordImageDimensions}
                  canReveal={canRevealForMedia}
                  onReveal={(mediaId) => {
                    if (canRevealForMedia(mediaId)) {
                      requestReveal(item, mediaId, linkPlacementsPending);
                    }
                  }}
                  onSelect={(index, action) => setReviewMediaIndex(item.id, index, action)}
                />
                {visibleStickers.length ? (
                  <View pointerEvents="box-none" style={[styles.stickerFrame, activeMediaFrame]}>
                    {visibleStickers.map((sticker) => (
                      <LinkSticker
                        key={sticker.id}
                        sticker={sticker}
                        revealed={revealed}
                        frameWidth={activeMediaFrame.width}
                        frameHeight={activeMediaFrame.height}
                        visualAuthoredIntoMedia={activeMedia?.mediaType === "image"}
                        onPress={() => openSticker(item, sticker, activeMedia)}
                      />
                    ))}
                  </View>
                ) : null}

                {activeMedia && showLinkRevealHint ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={linkHintLabel}
                    accessibilityState={{ busy: revealed && linkPlacementsPending }}
                    onPress={(event) => {
                      event.stopPropagation();
                      requestReveal(item, activeMedia.id, linkPlacementsPending);
                    }}
                    style={({ pressed }) => [
                      styles.linkRevealHint,
                      {
                        backgroundColor: pressed
                          ? theme.component.button.onPrimary.pressedBackground
                          : theme.component.button.onPrimary.background,
                        borderColor: theme.component.button.onPrimary.border
                      }
                    ]}
                  >
                    <ShoplyText
                      variant="caption"
                      style={{ color: theme.component.button.onPrimary.text }}
                    >
                      {linkHintLabel}
                    </ShoplyText>
                  </Pressable>
                ) : null}

                <MediaPagerControls
                  media={mediaItems}
                  activeIndex={activeMediaIndex}
                  onSelect={(index) => {
                    if (index !== activeMediaIndex) {
                      setReviewMediaIndex(item.id, index);
                    }
                  }}
                />
                <DetailBottomScrim />

                <ReviewActionGroup
                  entranceActive={actionGroupEntranceActive}
                  onEntranceStart={markActionGroupEntranceStarted}
                >
                  {activeMedia?.mediaType === "video" ? (
                    <>
                      <AnimatedActionButton
                        label={activeVideoMuted ? "영상 소리 켜기" : "영상 음소거"}
                        active={!activeVideoMuted}
                        accessibilitySelected={!activeVideoMuted}
                        entranceActive={actionGroupEntranceActive}
                        entranceDelay={20}
                        icon={
                          activeVideoMuted ? (
                            <VolumeX size={DETAIL_ACTION_ICON_SIZE} color="white" />
                          ) : (
                            <Volume2 size={DETAIL_ACTION_ICON_SIZE} color="white" />
                          )
                        }
                        onPress={() =>
                          toggleVideoMuted(activeMedia.id, activeMedia.mutedByDefault ?? true)
                        }
                      />
                      <AnimatedActionButton
                        label={activeVideoPlaying ? "영상 일시정지" : "영상 재생"}
                        active={activeVideoPlaying}
                        accessibilitySelected={activeVideoPlaying}
                        entranceActive={actionGroupEntranceActive}
                        entranceDelay={45}
                        icon={
                          activeVideoPlaying ? (
                            <Pause size={DETAIL_ACTION_ICON_SIZE} color="white" fill="white" />
                          ) : (
                            <Play size={DETAIL_ACTION_ICON_SIZE} color="white" fill="white" />
                          )
                        }
                        onPress={() => toggleVideoPlayback(activeMedia.id)}
                      />
                      <View pointerEvents="none" style={styles.actionDivider} />
                    </>
                  ) : null}
                  <AnimatedActionButton
                    label={isLiked ? "좋아요 취소" : "좋아요"}
                    active={isLiked}
                    accessibilitySelected={isLiked}
                    entranceActive={actionGroupEntranceActive}
                    entranceDelay={activeMedia?.mediaType === "video" ? 70 : 20}
                    icon={
                      <Heart
                        size={DETAIL_ACTION_ICON_SIZE}
                        color={detailText}
                        fill={isLiked ? theme.semantic.color.reactionFill : "transparent"}
                      />
                    }
                    onPress={() => toggleInteraction(item, "like")}
                  />
                  <AnimatedActionButton
                    label={isSaved ? "보관 취소" : "보관"}
                    active={isSaved}
                    accessibilitySelected={isSaved}
                    entranceActive={actionGroupEntranceActive}
                    entranceDelay={activeMedia?.mediaType === "video" ? 95 : 45}
                    icon={
                      <Bookmark
                        size={DETAIL_ACTION_ICON_SIZE}
                        color={detailText}
                        fill={isSaved ? theme.semantic.color.primary : "transparent"}
                      />
                    }
                    onPress={() => toggleInteraction(item, "save")}
                  />
                  <AnimatedActionButton
                    label="공유"
                    entranceActive={actionGroupEntranceActive}
                    entranceDelay={activeMedia?.mediaType === "video" ? 120 : 70}
                    icon={<Share2 size={DETAIL_ACTION_ICON_SIZE} color={detailText} />}
                    onPress={() => void shareReview(item)}
                  />
                </ReviewActionGroup>

                <View style={styles.bottomInfo}>
                  <View style={styles.creatorRow}>
                    <Pressable
                      accessibilityRole="link"
                      accessibilityLabel={
                        creatorLabel ? `${creatorLabel} 프로필 보기` : "작성자 프로필 보기"
                      }
                      disabled={!item.authorId}
                      onPress={(event) => {
                        event.stopPropagation();
                        openCreatorProfile(item);
                      }}
                      style={({ pressed }) => [
                        styles.creatorProfileLink,
                        { opacity: pressed ? 0.72 : 1 }
                      ]}
                    >
                      <CreatorAvatar review={item} size="sm" inverse />
                      {creatorLabel ? (
                        <ShoplyText
                          variant="labelLg"
                          style={[styles.creatorHandleText, { color: detailText }]}
                          numberOfLines={1}
                        >
                          {creatorLabel}
                        </ShoplyText>
                      ) : (
                        <Skeleton
                          width={104}
                          height={18}
                          radius={999}
                          style={{ backgroundColor: "rgba(255, 255, 255, 0.24)" }}
                        />
                      )}
                    </Pressable>
                  </View>
                  <ShoplyText
                    variant="titleMd"
                    style={[styles.productTitle, { color: detailText }]}
                    numberOfLines={2}
                  >
                    {item.productName}
                  </ShoplyText>
                  <View style={styles.purchaseLine}>
                    {brandSummary ? (
                      <ShoplyText
                        variant="caption"
                        style={[styles.commerceText, { color: detailText }]}
                        numberOfLines={1}
                      >
                        {brandSummary}
                      </ShoplyText>
                    ) : null}
                    {brandSummary && item.price > 0 ? (
                      <ShoplyText
                        variant="caption"
                        style={[styles.commerceDivider, { color: detailText }]}
                      >
                        ·
                      </ShoplyText>
                    ) : null}
                    {item.price > 0 ? (
                      <ShoplyText
                        variant="labelMd"
                        style={[styles.commercePrice, { color: detailText }]}
                        numberOfLines={1}
                      >
                        {formatWon(item.price)}
                      </ShoplyText>
                    ) : null}
                    <PurchaseVerificationBadge
                      status={item.purchaseVerifiedStatus}
                      viewerIsAuthor={viewerIsAuthor}
                      inverse
                      style={styles.purchaseVerificationBadge}
                    />
                    <DisclosureBadge state={item.disclosureState} compact inverse />
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="리뷰 본문 보기"
                    onPress={(event) => {
                      event.stopPropagation();
                      openBodySheet(item);
                    }}
                    style={({ pressed }) => [
                      styles.bodyPreviewButton,
                      { opacity: pressed ? 0.74 : 1 }
                    ]}
                  >
                    <ShoplyText
                      variant="bodyMd"
                      style={[styles.bodyPreviewText, { color: detailText }]}
                      numberOfLines={1}
                    >
                      {item.body}
                    </ShoplyText>
                    <View
                      style={[
                        styles.bodyMoreButton,
                        {
                          backgroundColor: detailSurface,
                          borderColor: detailBorder
                        }
                      ]}
                    >
                      <MoreHorizontal size={17} color={detailText} />
                    </View>
                  </Pressable>
                </View>
              </View>
            );
          }}
        />

        <View style={styles.fixedBackButton}>
          <BackIconButton onPress={onBack} />
        </View>

        {activeReview ? (
          <View style={styles.fixedMoreButton}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                reviewOwnedByUser(activeReview, user?.id) ? "내 리뷰 관리" : "리뷰 더보기"
              }
              hitSlop={8}
              onPress={() => {
                if (reviewOwnedByUser(activeReview, user?.id)) {
                  setOwnerActionReview(activeReview);
                  triggerSelectionHaptic();
                } else {
                  reportReview(activeReview);
                }
              }}
              style={({ pressed }) => [
                styles.moreIconButton,
                {
                  backgroundColor: detailSurface,
                  borderColor: detailBorder,
                  opacity: pressed ? 0.68 : 1
                }
              ]}
            >
              <MoreHorizontal size={23} color={detailText} />
            </Pressable>
          </View>
        ) : null}

        <BottomSheetModal
          ref={bodySheetRef}
          snapPoints={bodySheetSnapPoints}
          backdropComponent={renderSheetBackdrop}
          backgroundStyle={{ backgroundColor: theme.semantic.color.surface }}
          handleIndicatorStyle={{ backgroundColor: theme.semantic.color.borderStrong }}
          onDismiss={() => setReadingReview(null)}
        >
          {sheetReview ? (
            <ReviewBodySheetContent
              review={sheetReview}
              viewerIsAuthor={reviewOwnedByUser(sheetReview, user?.id)}
              loadFailed={readingReviewQuery.isError}
              onClose={() => bodySheetRef.current?.dismiss()}
              onOpenCreator={openCreatorProfile}
              onConsumptionStage={captureBodyConsumptionStage}
            />
          ) : null}
        </BottomSheetModal>

        <ReviewOwnerActionsModal
          review={ownerActionReview}
          visible={Boolean(ownerActionReview)}
          onClose={() => setOwnerActionReview(null)}
          onEdit={(targetReviewId) => {
            setOwnerActionReview(null);
            InteractionManager.runAfterInteractions(() => {
              router.push({
                pathname: "/review/[reviewId]/edit",
                params: { reviewId: targetReviewId }
              });
            });
          }}
          onDeleted={() => {
            setOwnerActionReview(null);
            onBack();
          }}
        />

        <Modal
          visible={Boolean(reportingReview)}
          transparent
          animationType="fade"
          onRequestClose={() => setReportingReview(null)}
        >
          <Pressable style={styles.modalBackdrop} onPress={() => setReportingReview(null)} />
          <View
            style={[
              styles.reportSheet,
              { backgroundColor: theme.semantic.color.surface },
              theme.semantic.shadow.overlay
            ]}
          >
            <View style={styles.reportSheetHeader}>
              <ShoplyText variant="titleMd">신고하기</ShoplyText>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="신고 닫기"
                hitSlop={10}
                onPress={() => setReportingReview(null)}
                style={({ pressed }) => [styles.sheetCloseButton, { opacity: pressed ? 0.68 : 1 }]}
              >
                <X size={20} color={theme.semantic.color.text} />
              </Pressable>
            </View>
            <ScrollView
              contentContainerStyle={styles.reportReasonList}
              showsVerticalScrollIndicator={false}
            >
              {(reportReasonsQuery.data?.length
                ? reportReasonsQuery.data
                : [{ code: "other", label: "기타" }]
              ).map((reason) => (
                <Pressable
                  key={reason.code}
                  accessibilityRole="button"
                  disabled={reportSubmitting}
                  onPress={() => {
                    void sendReport(reason.code);
                  }}
                  style={({ pressed }) => [
                    styles.reportReasonRow,
                    {
                      backgroundColor: pressed ? theme.semantic.color.surfaceMuted : "transparent"
                    }
                  ]}
                >
                  <View style={styles.reportReasonCopy}>
                    <ShoplyText variant="labelLg">{reason.label}</ShoplyText>
                    {reason.description ? (
                      <ShoplyText variant="caption" color="textMuted">
                        {reason.description}
                      </ShoplyText>
                    ) : null}
                  </View>
                  <ChevronRight size={19} color={theme.semantic.color.textMuted} />
                </Pressable>
              ))}
            </ScrollView>
          </View>
        </Modal>
      </View>

      {outboundLinkDialog ? (
        <OutboundLinkConfirmationSheet
          title={
            outboundLinkDialog.kind === "confirmation"
              ? "외부 링크로 이동할까요?"
              : outboundLinkDialog.title
          }
          description={
            outboundLinkDialog.kind === "confirmation"
              ? "구매처와 주소를 확인한 뒤 이동해주세요."
              : outboundLinkDialog.description
          }
          productName={
            outboundLinkDialog.kind === "confirmation" ? outboundLinkDialog.productName : undefined
          }
          merchantName={
            outboundLinkDialog.kind === "confirmation" ? outboundLinkDialog.merchantName : undefined
          }
          hostname={
            outboundLinkDialog.kind === "confirmation" ? outboundLinkDialog.hostname : undefined
          }
          disclosureLabel={
            outboundLinkDialog.kind === "confirmation"
              ? outboundLinkDialog.disclosureLabel
              : undefined
          }
          errorMessage={
            outboundLinkDialog.kind === "confirmation" ? outboundLinkDialog.errorMessage : undefined
          }
          canOpen={outboundLinkDialog.kind === "confirmation"}
          opening={outboundLinkDialog.kind === "confirmation" && outboundLinkDialog.opening}
          onClose={closeOutboundLinkDialog}
          onOpen={confirmOutboundLink}
        />
      ) : null}
    </View>
  );
}

function BackIconButton({ onPress }: { onPress: () => void }) {
  const theme = useShoplyTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="뒤로가기"
      hitSlop={10}
      onPress={onPress}
      style={({ pressed }) => [
        styles.backIconButton,
        {
          backgroundColor: "rgba(5, 5, 7, 0.56)",
          borderColor: "rgba(255, 255, 255, 0.2)",
          opacity: pressed ? 0.68 : 1
        }
      ]}
    >
      <ArrowLeft size={22} color={theme.semantic.color.textInverse} />
    </Pressable>
  );
}

function DetailBottomScrim() {
  return (
    <View pointerEvents="none" style={styles.bottomInfoScrim}>
      <Svg width="100%" height="100%" viewBox="0 0 1 1" preserveAspectRatio="none">
        <Defs>
          <LinearGradient id="detail-bottom-scrim" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#000000" stopOpacity={0} />
            <Stop offset="0.48" stopColor="#000000" stopOpacity={0.03} />
            <Stop offset="1" stopColor="#000000" stopOpacity={0.24} />
          </LinearGradient>
        </Defs>
        <Rect width="1" height="1" fill="url(#detail-bottom-scrim)" />
      </Svg>
    </View>
  );
}

function ReviewMediaCarousel({
  media,
  activeIndex,
  mutedByMediaId,
  pausedByMediaId,
  defaultVideoPaused,
  reviewId,
  reviewInViewport,
  reviewPlaybackActive,
  reviewConsumptionActive,
  reviewVideoMounted,
  sourceSurface,
  getMediaFrame,
  onImageDimensionsChange,
  canReveal,
  onReveal,
  onSelect
}: {
  media: ReviewMediaItem[];
  activeIndex: number;
  mutedByMediaId: Record<string, boolean>;
  pausedByMediaId: Record<string, boolean>;
  defaultVideoPaused: boolean;
  reviewId: string;
  reviewInViewport: boolean;
  reviewPlaybackActive: boolean;
  reviewConsumptionActive: boolean;
  reviewVideoMounted: boolean;
  sourceSurface: string;
  getMediaFrame: (reviewId: string, media: ReviewMediaItem) => MediaFrame;
  onImageDimensionsChange: (
    reviewId: string,
    mediaId: string,
    width: number,
    height: number
  ) => void;
  canReveal: (mediaId: string) => boolean;
  onReveal: (mediaId: string) => void;
  onSelect: (index: number, action: "swipe" | "select") => void;
}) {
  const theme = useShoplyTheme();
  const mediaBackground = "#000000";
  const scrollRef = useRef<ScrollView>(null);
  const activeMedia = media[activeIndex] ?? media[0];
  const [viewportVisibleMediaIds, setViewportVisibleMediaIds] = useState<ReadonlySet<string>>(() =>
    activeMedia ? new Set([activeMedia.id]) : new Set()
  );
  const [horizontalVideoDirection, setHorizontalVideoDirection] =
    useState<VideoViewportDirection>("forward");
  const horizontalVideoDirectionRef = useRef<VideoViewportDirection>("forward");
  const viewportVisibleMediaIdsRef = useRef(viewportVisibleMediaIds);
  const lastHorizontalOffsetRef = useRef(activeIndex * screen.width);
  const mediaIds = useMemo(() => media.map((item) => item.id), [media]);
  const visibleMediaIdsForCurrentReview = useMemo(() => {
    if ([...viewportVisibleMediaIds].some((id) => mediaIds.includes(id))) {
      return viewportVisibleMediaIds;
    }
    return activeMedia ? new Set([activeMedia.id]) : new Set<string>();
  }, [activeMedia, mediaIds, viewportVisibleMediaIds]);
  const residencyVisibleMediaIds = useMemo(
    () =>
      reviewInViewport
        ? visibleMediaIdsForCurrentReview
        : activeMedia
          ? new Set([activeMedia.id])
          : new Set<string>(),
    [activeMedia, reviewInViewport, visibleMediaIdsForCurrentReview]
  );
  const horizontalVideoResidency = useMemo(
    () =>
      resolveDirectionalViewportResidency({
        itemIds: mediaIds,
        visibleItemIds: residencyVisibleMediaIds,
        direction: horizontalVideoDirection,
        prewarmItemCount: reviewInViewport ? 1 : 0
      }),
    [horizontalVideoDirection, mediaIds, residencyVisibleMediaIds, reviewInViewport]
  );

  useEffect(() => {
    scrollRef.current?.scrollTo({ x: screen.width * activeIndex, animated: true });
  }, [activeIndex]);

  const handleHorizontalScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const nextOffset = event.nativeEvent.contentOffset.x;
      const previousOffset = lastHorizontalOffsetRef.current;
      lastHorizontalOffsetRef.current = nextOffset;
      const nextDirection = resolveViewportDirection(
        previousOffset,
        nextOffset,
        horizontalVideoDirectionRef.current
      );
      if (nextDirection !== horizontalVideoDirectionRef.current) {
        horizontalVideoDirectionRef.current = nextDirection;
        setHorizontalVideoDirection(nextDirection);
      }

      const nextVisibleMediaIds = new Set(
        [...resolveVisiblePageIndexes(nextOffset, screen.width, media.length)].flatMap((index) => {
          const mediaId = media[index]?.id;
          return mediaId ? [mediaId] : [];
        })
      );
      if (!nextVisibleMediaIds.size) return;
      if (equalStringSets(viewportVisibleMediaIdsRef.current, nextVisibleMediaIds)) return;
      viewportVisibleMediaIdsRef.current = nextVisibleMediaIds;
      setViewportVisibleMediaIds(nextVisibleMediaIds);
    },
    [media]
  );

  const handleMomentumEnd = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      if (media.length <= 1) return;
      const nextIndex = Math.round(event.nativeEvent.contentOffset.x / screen.width);
      const clampedIndex = Math.min(media.length - 1, Math.max(0, nextIndex));
      if (clampedIndex !== activeIndex) onSelect(clampedIndex, "swipe");
    },
    [activeIndex, media.length, onSelect]
  );

  if (!activeMedia) {
    return (
      <View
        style={[StyleSheet.absoluteFill, styles.emptyMedia, { backgroundColor: mediaBackground }]}
      >
        <ImageIcon size={42} color={theme.semantic.color.textMuted} />
        <ShoplyText variant="bodyMd" color="textMuted" align="center">
          미디어가 없습니다
        </ShoplyText>
      </View>
    );
  }

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <ScrollView
        ref={scrollRef}
        horizontal
        pagingEnabled
        bounces={false}
        decelerationRate="fast"
        disableIntervalMomentum
        nestedScrollEnabled
        onScroll={handleHorizontalScroll}
        onMomentumScrollEnd={handleMomentumEnd}
        scrollEventThrottle={16}
        showsHorizontalScrollIndicator={false}
        style={StyleSheet.absoluteFill}
      >
        {media.map((item) => {
          const mediaFrame = getMediaFrame(reviewId, item);
          const linkRevealAvailable = canReveal(item.id);

          return (
            <Pressable
              key={item.id}
              accessible={linkRevealAvailable}
              accessibilityRole={linkRevealAvailable ? "button" : undefined}
              accessibilityLabel={
                linkRevealAvailable ? "미디어 상품 링크 표시 또는 숨기기" : undefined
              }
              onPress={linkRevealAvailable ? () => onReveal(item.id) : undefined}
              style={[styles.mediaCarouselItem, { backgroundColor: mediaBackground }]}
            >
              <View style={[styles.mediaDisplayFrame, mediaFrame]}>
                <ReviewMediaSurface
                  media={item}
                  muted={mutedByMediaId[item.id] ?? item.mutedByDefault ?? true}
                  playing={!(pausedByMediaId[item.id] ?? defaultVideoPaused)}
                  active={reviewPlaybackActive && horizontalVideoResidency.visibleIds.has(item.id)}
                  consumptionEnabled={reviewConsumptionActive && item.id === activeMedia.id}
                  videoMounted={
                    reviewVideoMounted &&
                    (horizontalVideoResidency.mountedIds.has(item.id) || item.id === activeMedia.id)
                  }
                  reviewId={reviewId}
                  sourceSurface={sourceSurface}
                  onImageDimensionsChange={onImageDimensionsChange}
                />
              </View>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

function ReviewMediaSurface({
  media,
  muted,
  playing,
  active = true,
  consumptionEnabled = active,
  videoMounted = active,
  reviewId,
  sourceSurface,
  onImageDimensionsChange
}: {
  media: ReviewMediaItem;
  muted: boolean;
  playing: boolean;
  active?: boolean;
  consumptionEnabled?: boolean;
  videoMounted?: boolean;
  reviewId: string;
  sourceSurface: string;
  onImageDimensionsChange: (
    reviewId: string,
    mediaId: string,
    width: number,
    height: number
  ) => void;
}) {
  const shouldMountVideo = useRetainedVideoMount(media.mediaType === "video" && videoMounted);

  if (media.mediaType === "video") {
    if (!shouldMountVideo) {
      return <ReviewVideoPreviewSurface />;
    }

    return (
      <ReviewVideoSurface
        media={media}
        muted={muted}
        playing={active && playing}
        consumptionEnabled={consumptionEnabled}
        reviewId={reviewId}
        sourceSurface={sourceSurface}
      />
    );
  }

  return (
    <ExpoImage
      source={{ uri: media.url }}
      style={StyleSheet.absoluteFill}
      contentFit="cover"
      cachePolicy="memory-disk"
      recyclingKey={media.id}
      onLoad={({ source: loadedSource }) =>
        onImageDimensionsChange(reviewId, media.id, loadedSource.width, loadedSource.height)
      }
    />
  );
}

function useRetainedVideoMount(requestedMounted: boolean) {
  const [retainedMounted, setRetainedMounted] = useState(requestedMounted);

  useEffect(() => {
    if (requestedMounted) {
      setRetainedMounted(true);
      return;
    }
    if (!retainedMounted) return;

    const releaseTimer = setTimeout(
      () => setRetainedMounted(false),
      DETAIL_VIDEO_EXIT_FRAME_RETENTION_MS
    );
    return () => clearTimeout(releaseTimer);
  }, [requestedMounted, retainedMounted]);

  return requestedMounted || retainedMounted;
}

function ReviewVideoPreviewSurface() {
  return <View style={[StyleSheet.absoluteFill, styles.videoPreviewPlaceholder]} />;
}

function ReviewVideoSurface({
  media,
  muted,
  playing,
  consumptionEnabled,
  reviewId,
  sourceSurface
}: {
  media: ReviewMediaItem;
  muted: boolean;
  playing: boolean;
  consumptionEnabled: boolean;
  reviewId: string;
  sourceSurface: string;
}) {
  const emittedStages = useRef(new Set<ConsumptionStage>());
  const engagedWatchedSecondsRef = useRef(0);
  const previousPlayerTimeRef = useRef<number | null>(null);
  const [failedSourceUri, setFailedSourceUri] = useState<string | null>(null);
  const source = useMemo(
    () => ({ uri: media.url, contentType: "progressive" as const, useCaching: true }),
    [media.url]
  );
  const player = useVideoPlayer(source, (nextPlayer) => {
    nextPlayer.loop = true;
    nextPlayer.muted = muted;
    nextPlayer.timeUpdateEventInterval = 0.5;
    nextPlayer.keepScreenOnWhilePlaying = false;
  });
  const { status } = useEvent(player, "statusChange", { status: player.status });
  const loadFailed = status === "error" || failedSourceUri === media.url;

  useEffect(() => {
    setFailedSourceUri(null);
    emittedStages.current.clear();
    engagedWatchedSecondsRef.current = 0;
    previousPlayerTimeRef.current = null;
  }, [media.url]);

  const emitStage = useCallback(
    (stage: ConsumptionStage, watchedSeconds: number) => {
      if (!consumptionEnabled) return;
      if (emittedStages.current.has(stage)) return;
      emittedStages.current.add(stage);
      const durationSeconds = Math.max(0, player.duration);
      const watchedMs = Math.max(0, Math.round(watchedSeconds * 1000));
      const durationMs = durationSeconds > 0 ? Math.round(durationSeconds * 1000) : undefined;
      const progress = durationSeconds > 0 ? watchedSeconds / durationSeconds : undefined;
      captureConsumptionEvent(
        buildMediaConsumptionEvent({
          reviewId,
          mediaId: media.id,
          mediaType: "video",
          sourceSurface,
          stage,
          activeMs: watchedMs,
          watchedMs,
          durationMs,
          progress,
          visibleRatio: 0.7
        })
      );
      captureConsumptionEvent(
        buildReviewConsumptionEvent({
          reviewId,
          sourceSurface,
          contentMode: "video",
          stage,
          activeMs: watchedMs,
          visibleRatio: 0.7
        })
      );
    },
    [consumptionEnabled, media.id, player, reviewId, sourceSurface]
  );

  useEventListener(player, "timeUpdate", ({ currentTime }) => {
    const previousTime = previousPlayerTimeRef.current;
    previousPlayerTimeRef.current = currentTime;
    if (!consumptionEnabled || !playing || previousTime === null) return;

    const nextDuration = Math.max(0, player.duration);
    const rawDelta =
      currentTime >= previousTime
        ? currentTime - previousTime
        : nextDuration > 0
          ? Math.max(0, nextDuration - previousTime) + Math.max(0, currentTime)
          : 0;
    engagedWatchedSecondsRef.current += Math.min(1, Math.max(0, rawDelta));
    const watchedSeconds = engagedWatchedSecondsRef.current;
    const progress = nextDuration > 0 ? watchedSeconds / nextDuration : 0;
    if (watchedSeconds >= 2) emitStage("light", watchedSeconds);
    if (watchedSeconds >= 3 || progress >= 0.25) emitStage("qualified", watchedSeconds);
    if (progress >= 0.5) emitStage("deep", watchedSeconds);
    if (progress >= 0.9) emitStage("complete", watchedSeconds);
  });

  useEventListener(player, "playToEnd", () => {
    const duration = Math.max(0, player.duration);
    const watchedSeconds = engagedWatchedSecondsRef.current;
    if (duration > 0 && watchedSeconds / duration >= 0.9) {
      emitStage("complete", watchedSeconds);
    }
  });

  useEffect(() => {
    player.muted = muted;
  }, [muted, player]);

  useEffect(() => {
    if (playing && status === "readyToPlay") {
      player.play();
    } else {
      player.pause();
    }
  }, [player, playing, status]);

  useEffect(
    () => () => {
      try {
        player.pause();
      } catch {
        // The native player may already be released while the route is closing.
      }
    },
    [player]
  );

  const retryPlayback = useCallback(() => {
    setFailedSourceUri(null);
    void player.replaceAsync(source).catch(() => setFailedSourceUri(media.url));
  }, [media.url, player, source]);

  return (
    <View style={styles.videoDisplayFrame}>
      <VideoView
        pointerEvents="none"
        player={player}
        style={styles.videoLayer}
        contentFit="cover"
        nativeControls={false}
        allowsVideoFrameAnalysis={false}
        surfaceType="textureView"
        useExoShutter={false}
      />
      {loadFailed ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="영상 다시 불러오기"
          onPress={(event) => {
            event.stopPropagation();
            retryPlayback();
          }}
          style={({ pressed }) => [styles.videoRetryButton, { opacity: pressed ? 0.72 : 1 }]}
        >
          <Play size={18} color="white" fill="white" />
          <ShoplyText variant="labelMd" style={{ color: "white" }}>
            영상 다시 불러오기
          </ShoplyText>
        </Pressable>
      ) : null}
    </View>
  );
}

function CreatorAvatar({
  review,
  size,
  inverse = false
}: {
  review: ReviewSummary;
  size: "sm" | "lg";
  inverse?: boolean;
}) {
  const theme = useShoplyTheme();
  const avatarStyle = size === "lg" ? styles.creatorAvatarLg : styles.creatorAvatarSm;
  return (
    <View
      style={[
        styles.creatorAvatar,
        avatarStyle,
        {
          backgroundColor: inverse ? "rgba(5, 5, 7, 0.42)" : theme.semantic.color.surfaceMuted,
          borderColor: inverse ? "rgba(255, 255, 255, 0.34)" : theme.semantic.color.border
        }
      ]}
    >
      {review.creatorProfileImageUrl ? (
        <ExpoImage
          source={{ uri: review.creatorProfileImageUrl }}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
        />
      ) : (
        <ProfileAvatarFallback
          size={size === "lg" ? 25 : 14}
          color={inverse ? theme.semantic.color.textInverse : theme.semantic.color.textMuted}
        />
      )}
    </View>
  );
}

function ReviewBodySheetContent({
  review,
  viewerIsAuthor,
  loadFailed,
  onClose,
  onOpenCreator,
  onConsumptionStage
}: {
  review: ReviewSummary;
  viewerIsAuthor: boolean;
  loadFailed: boolean;
  onClose: () => void;
  onOpenCreator: (review: ReviewSummary) => void;
  onConsumptionStage: (stage: ConsumptionStage, activeMs: number, scrollDepth?: number) => void;
}) {
  const theme = useShoplyTheme();
  const creatorLabel = displayNickname(review.creatorNickname) || null;
  const commerceLabel = representativeCommerceLabel(review);
  const openedAtRef = useRef(Date.now());
  const emittedStagesRef = useRef(new Set<ConsumptionStage>());

  const emitStage = useCallback(
    (stage: ConsumptionStage, scrollDepth?: number) => {
      if (emittedStagesRef.current.has(stage)) return;
      emittedStagesRef.current.add(stage);
      onConsumptionStage(stage, Date.now() - openedAtRef.current, scrollDepth);
    },
    [onConsumptionStage]
  );

  useEffect(() => {
    openedAtRef.current = Date.now();
    emittedStagesRef.current.clear();
    emitStage("light", 0);
    const qualifiedTimer = setTimeout(() => emitStage("qualified"), 5000);
    return () => clearTimeout(qualifiedTimer);
  }, [emitStage, review.id]);

  const handleBodyScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
      const scrollableHeight = Math.max(1, contentSize.height - layoutMeasurement.height);
      const scrollDepth = Math.max(0, Math.min(1, contentOffset.y / scrollableHeight));
      if (scrollDepth >= 0.3) emitStage("qualified", scrollDepth);
      if (scrollDepth >= 0.7) emitStage("deep", scrollDepth);
    },
    [emitStage]
  );

  return (
    <BottomSheetScrollView
      contentContainerStyle={styles.bodySheetContent}
      onScroll={handleBodyScroll}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.bodySheetHeader}>
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={creatorLabel ? `${creatorLabel} 프로필 보기` : "작성자 프로필 보기"}
          disabled={!review.authorId}
          onPress={() => onOpenCreator(review)}
          style={({ pressed }) => [styles.bodySheetCreator, { opacity: pressed ? 0.72 : 1 }]}
        >
          <CreatorAvatar review={review} size="lg" />
          <View style={styles.bodySheetCreatorCopy}>
            <View style={styles.bodySheetCreatorNameLine}>
              {creatorLabel ? (
                <ShoplyText variant="labelLg" numberOfLines={1} style={styles.bodySheetCreatorName}>
                  {creatorLabel}
                </ShoplyText>
              ) : (
                <Skeleton width={112} height={18} radius={999} />
              )}
            </View>
            <PurchaseVerificationBadge
              status={review.purchaseVerifiedStatus}
              viewerIsAuthor={viewerIsAuthor}
            />
          </View>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="본문 닫기"
          hitSlop={10}
          onPress={onClose}
          style={({ pressed }) => [styles.sheetCloseButton, { opacity: pressed ? 0.68 : 1 }]}
        >
          <X size={20} color={theme.semantic.color.text} />
        </Pressable>
      </View>

      <View style={styles.bodySheetMeta}>
        <View style={styles.bodySheetProductLine}>
          <ShoplyText
            variant="titleMd"
            numberOfLines={1}
            ellipsizeMode="tail"
            style={styles.bodySheetProductName}
          >
            {review.productName}
          </ShoplyText>
          {review.price > 0 ? (
            <ShoplyText variant="labelLg" numberOfLines={1} style={styles.bodySheetPrice}>
              {formatWon(review.price)}
            </ShoplyText>
          ) : null}
        </View>
        {commerceLabel ? (
          <ShoplyText variant="caption" color="textMuted" numberOfLines={1}>
            {commerceLabel}
          </ShoplyText>
        ) : null}
        <View style={styles.bodySheetPurchaseLine}>
          <DisclosureBadge state={review.disclosureState} compact />
        </View>
      </View>

      {loadFailed ? (
        <ShoplyText variant="caption" color="danger">
          전체 본문을 다시 불러오지 못해 현재 표시된 내용만 보여드려요.
        </ShoplyText>
      ) : null}
      <ShoplyText variant="bodyLg" style={styles.bodySheetText}>
        {review.body}
      </ShoplyText>
    </BottomSheetScrollView>
  );
}

function MediaPagerControls({
  media,
  activeIndex,
  onSelect
}: {
  media: ReviewMediaItem[];
  activeIndex: number;
  onSelect: (index: number) => void;
}) {
  const theme = useShoplyTheme();
  const isDark = theme.semantic.mode === "dark";
  const foreground = isDark ? theme.semantic.color.textInverse : theme.semantic.color.text;
  const controlBackground = isDark ? "rgba(5, 5, 7, 0.48)" : theme.semantic.color.surface;
  const controlBorder = isDark ? "rgba(255, 255, 255, 0.18)" : theme.semantic.color.border;
  if (media.length <= 1) return null;

  const activeMedia = media[activeIndex];

  return (
    <View style={styles.mediaPager} pointerEvents="box-none">
      <View style={styles.mediaPagerCenter}>
        <View
          style={[
            styles.mediaPagerCounter,
            { backgroundColor: controlBackground, borderColor: controlBorder }
          ]}
        >
          {activeMedia?.mediaType === "video" ? (
            <Play size={13} color={foreground} fill={foreground} />
          ) : (
            <Images size={13} color={foreground} />
          )}
          <ShoplyText variant="caption" style={{ color: foreground }}>
            {activeIndex + 1}/{media.length}
          </ShoplyText>
        </View>
        <View style={styles.mediaDots}>
          {media.map((item, index) => (
            <Pressable
              key={item.id}
              accessibilityRole="button"
              accessibilityLabel={`${index + 1}번째 미디어 보기`}
              hitSlop={8}
              onPress={() => onSelect(index)}
              style={[
                styles.mediaDot,
                {
                  backgroundColor:
                    index === activeIndex
                      ? isDark
                        ? theme.semantic.color.textInverse
                        : theme.semantic.color.primary
                      : isDark
                        ? "rgba(255, 255, 255, 0.38)"
                        : theme.semantic.color.borderStrong
                },
                index === activeIndex ? styles.mediaDotActive : null
              ]}
            />
          ))}
        </View>
      </View>
    </View>
  );
}

function reviewBrandNames(review: ReviewSummary) {
  if (review.brandNames?.length) return review.brandNames;
  return review.brandName ? [review.brandName] : [];
}

function representativeCommerceLabel(review: ReviewSummary) {
  const brandName = reviewBrandNames(review)[0];
  const merchantName = review.merchantSiteNames?.[0];
  return [brandName ? `브랜드 ${brandName}` : "", merchantName ? `구매처 ${merchantName}` : ""]
    .filter(Boolean)
    .join(" · ");
}

function outboundDisclosureLabel(state: ReviewSummary["disclosureState"]) {
  if (state === "direct_purchase") return "직접 구매";
  if (state === "affiliate") return "제휴 링크";
  if (state === "sponsored") return "유료 협찬";
  if (state === "ad") return "광고";
  if (state === "provided") return "제품 제공";
  return "해당 없음";
}

function compactIdentitySummary(names: string[], visibleCount = 2) {
  if (!names.length) return "";
  const visible = names.slice(0, visibleCount).join(", ");
  const hiddenCount = names.length - visibleCount;
  return hiddenCount > 0 ? `${visible} 외 ${hiddenCount}개` : visible;
}

function hasCreatorNickname(review: ReviewSummary) {
  return Boolean(displayNickname(review.creatorNickname));
}

function reviewMediaForDisplay(review: ReviewSummary): ReviewMediaItem[] {
  if (review.media.length) return review.media;
  if (!review.mediaUrl) return [];
  return [
    {
      // Legacy summaries do not expose a media row id. Reuse the review UUID so
      // telemetry remains valid for the UUID-backed event store without sending URLs.
      id: review.id,
      mediaType: review.mediaType,
      url: review.mediaUrl,
      previewUrl: review.mediaUrl
    }
  ];
}

function reviewContentMode(review: ReviewSummary) {
  const media = reviewMediaForDisplay(review);
  const hasImage = media.some((item) => item.mediaType === "image");
  const hasVideo = media.some((item) => item.mediaType === "video");
  if (hasImage && hasVideo) return "mixed" as const;
  if (hasVideo) return "video" as const;
  if (hasImage) return "image" as const;
  return "text" as const;
}

function DetailSkeleton() {
  const subtle = "rgba(255, 255, 255, 0.14)";
  const strong = "rgba(255, 255, 255, 0.24)";
  return (
    <View style={styles.detailSkeleton}>
      <StatusBar style="light" />
      <View style={[styles.detailSkeletonMedia, { backgroundColor: "#050507" }]}>
        <Skeleton width="100%" height="100%" radius={0} style={{ backgroundColor: subtle }} />
      </View>
      <View style={styles.detailSkeletonActions}>
        <Skeleton width={54} height={190} radius={28} style={{ backgroundColor: strong }} />
      </View>
      <View style={styles.detailSkeletonCopy}>
        <Skeleton width="38%" height={16} radius={999} style={{ backgroundColor: strong }} />
        <Skeleton width="74%" height={24} radius={8} style={{ backgroundColor: strong }} />
        <Skeleton width="58%" height={16} radius={999} style={{ backgroundColor: subtle }} />
        <Skeleton width="88%" height={18} radius={8} style={{ backgroundColor: subtle }} />
      </View>
    </View>
  );
}

function DetailFooterSkeleton() {
  return (
    <View style={[styles.detailFooterSkeleton, { backgroundColor: "#000000" }]}>
      <DetailSkeleton />
    </View>
  );
}

function mergeDetailReviews(...groups: ReviewSummary[][]) {
  const seen = new Set<string>();
  const merged: ReviewSummary[] = [];
  for (const group of groups) {
    for (const review of group) {
      if (seen.has(review.id)) continue;
      seen.add(review.id);
      merged.push(review);
    }
  }
  return merged;
}

function magazineReviewFeed(reviewIds: string[], summaries: ReviewSummary[]) {
  const summaryById = new Map(summaries.map((review) => [review.id, review]));
  return reviewIds.map(
    (id): ReviewSummary =>
      summaryById.get(id) ?? {
        id,
        productName: "매거진 리뷰",
        brandName: "",
        brandNames: [],
        merchantSiteNames: [],
        creatorNickname: "",
        mediaUrl: "",
        mediaType: "image",
        media: [],
        category: "",
        price: 0,
        body: "",
        disclosureState: "none",
        likes: 0,
        saves: 0,
        hasLinks: false,
        stickers: []
      }
  );
}

function replaceOrPrependReview(reviews: ReviewSummary[], review: ReviewSummary) {
  const index = reviews.findIndex((item) => item.id === review.id);
  if (index < 0) return [review, ...reviews];
  const next = [...reviews];
  const existingReview = next[index];
  const media = mergeReviewMedia(existingReview.media, review.media);
  next[index] = {
    ...existingReview,
    ...review,
    media,
    mediaUrl: media[0]?.previewUrl ?? review.mediaUrl ?? existingReview.mediaUrl,
    mediaType: media[0]?.mediaType ?? review.mediaType ?? existingReview.mediaType,
    viewerActivity: existingReview.viewerActivity ?? review.viewerActivity
  };
  return next;
}

function mergeReviewMedia(existingMedia: ReviewMediaItem[], loadedMedia: ReviewMediaItem[]) {
  if (!existingMedia.length) return loadedMedia;
  if (!loadedMedia.length) return existingMedia;

  const loadedById = new Map(loadedMedia.map((item) => [item.id, item]));
  const existingIds = new Set(existingMedia.map((item) => item.id));
  const mergedInExistingOrder = existingMedia.map((item) => ({
    ...item,
    ...loadedById.get(item.id)
  }));
  const loadedOnly = loadedMedia.filter((item) => !existingIds.has(item.id));

  return [...mergedInExistingOrder, ...loadedOnly];
}

const styles = StyleSheet.create({
  viewerContent: {
    flex: 1
  },
  page: {
    overflow: "hidden",
    width: screen.width
  },
  emptyScreen: {
    alignItems: "center",
    flex: 1,
    gap: 12,
    justifyContent: "center",
    padding: 24
  },
  loadingDetailScreen: {
    flex: 1
  },
  emptyMedia: {
    alignItems: "center",
    gap: 8,
    justifyContent: "center",
    padding: 24
  },
  mediaCarouselItem: {
    height: screen.height,
    overflow: "hidden",
    width: screen.width
  },
  mediaDisplayFrame: {
    overflow: "hidden",
    position: "absolute"
  },
  stickerFrame: {
    position: "absolute",
    zIndex: 2
  },
  videoDisplayFrame: {
    alignItems: "center",
    bottom: 0,
    justifyContent: "center",
    left: 0,
    overflow: "hidden",
    position: "absolute",
    right: 0,
    top: 0
  },
  videoLayer: {
    bottom: 0,
    left: 0,
    position: "absolute",
    right: 0,
    top: 0
  },
  videoPreviewPlaceholder: {
    alignItems: "center",
    backgroundColor: "#050507",
    bottom: 0,
    justifyContent: "center",
    left: 0,
    position: "absolute",
    right: 0,
    top: 0
  },
  videoRetryButton: {
    alignItems: "center",
    alignSelf: "center",
    backgroundColor: "rgba(5, 5, 7, 0.72)",
    borderColor: "rgba(255, 255, 255, 0.2)",
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
    gap: 8,
    minHeight: 44,
    paddingHorizontal: 16
  },
  fixedBackButton: {
    left: 14,
    position: "absolute",
    top: 58
  },
  fixedMoreButton: {
    position: "absolute",
    right: 14,
    top: 58
  },
  backIconButton: {
    alignItems: "center",
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    height: 44,
    justifyContent: "center",
    width: 44
  },
  moreIconButton: {
    alignItems: "center",
    borderRadius: 15,
    borderWidth: StyleSheet.hairlineWidth,
    height: 44,
    justifyContent: "center",
    width: 48
  },
  actionDivider: {
    backgroundColor: "rgba(255, 255, 255, 0.22)",
    height: StyleSheet.hairlineWidth,
    marginVertical: 2,
    width: 22
  },
  bottomInfoScrim: {
    bottom: 0,
    height: 220,
    left: 0,
    position: "absolute",
    right: 0
  },
  bottomInfo: {
    bottom: 36,
    gap: 6,
    left: 16,
    position: "absolute",
    right: 16
  },
  creatorRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 10,
    minWidth: 0
  },
  creatorProfileLink: {
    alignItems: "center",
    flexDirection: "row",
    flexShrink: 1,
    gap: 6,
    maxWidth: "72%",
    minHeight: 32,
    minWidth: 0,
    paddingRight: 2
  },
  creatorHandleText: {
    flexShrink: 1,
    minWidth: 0,
    textShadowColor: "rgba(0, 0, 0, 0.38)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2
  },
  productTitle: {
    maxWidth: "84%",
    textShadowColor: "rgba(0, 0, 0, 0.38)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2
  },
  creatorAvatar: {
    alignItems: "center",
    borderWidth: StyleSheet.hairlineWidth,
    justifyContent: "center",
    overflow: "hidden"
  },
  creatorAvatarSm: {
    borderRadius: 14,
    height: 28,
    width: 28
  },
  creatorAvatarLg: {
    borderRadius: 22,
    height: 44,
    width: 44
  },
  purchaseLine: {
    alignItems: "center",
    flexDirection: "row",
    gap: 5,
    minHeight: 24,
    minWidth: 0
  },
  purchaseVerificationBadge: {
    alignItems: "center",
    borderRadius: 999,
    flexDirection: "row",
    flexShrink: 0,
    gap: 4,
    minHeight: 24,
    paddingHorizontal: 8
  },
  commerceText: {
    flexShrink: 1,
    minWidth: 0,
    opacity: 0.9,
    textShadowColor: "rgba(0, 0, 0, 0.38)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2
  },
  commerceDivider: {
    opacity: 0.72,
    textShadowColor: "rgba(0, 0, 0, 0.38)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2
  },
  commercePrice: {
    flexShrink: 0,
    textShadowColor: "rgba(0, 0, 0, 0.38)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2
  },
  bodyPreviewButton: {
    alignItems: "center",
    flexDirection: "row",
    gap: 4,
    minHeight: 36
  },
  bodyPreviewText: {
    flex: 1,
    minWidth: 0,
    textShadowColor: "rgba(0, 0, 0, 0.42)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2
  },
  bodyMoreButton: {
    alignItems: "center",
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    height: 36,
    justifyContent: "center",
    width: 36
  },
  bodySheetContent: {
    gap: 18,
    padding: 20,
    paddingBottom: 38
  },
  bodySheetHeader: {
    alignItems: "center",
    flexDirection: "row",
    gap: 12,
    justifyContent: "space-between"
  },
  bodySheetCreator: {
    alignItems: "center",
    flex: 1,
    flexDirection: "row",
    gap: 12,
    minHeight: 48,
    minWidth: 0
  },
  bodySheetCreatorCopy: {
    flex: 1,
    gap: 3,
    minWidth: 0
  },
  bodySheetCreatorName: {
    flexShrink: 1
  },
  bodySheetCreatorNameLine: {
    alignItems: "center",
    flexDirection: "row",
    gap: 6,
    minWidth: 0
  },
  bodySheetMeta: {
    gap: 8
  },
  bodySheetProductLine: {
    alignItems: "center",
    flexDirection: "row",
    gap: 12,
    minWidth: 0
  },
  bodySheetProductName: {
    flex: 1,
    minWidth: 0
  },
  bodySheetPrice: {
    flexShrink: 0
  },
  bodySheetPurchaseLine: {
    alignItems: "center",
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 7
  },
  bodySheetText: {
    lineHeight: 24
  },
  detailSkeleton: {
    flex: 1,
    overflow: "hidden"
  },
  detailSkeletonActions: {
    alignItems: "center",
    position: "absolute",
    right: 12,
    top: REVIEW_ACTION_GROUP_TOP
  },
  detailSkeletonCopy: {
    bottom: 42,
    gap: 10,
    left: 16,
    position: "absolute",
    right: 82
  },
  detailSkeletonMedia: {
    bottom: 0,
    left: 0,
    position: "absolute",
    right: 0,
    top: 0
  },
  detailFooterSkeleton: {
    height: screen.height
  },
  linkRevealHint: {
    alignItems: "center",
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 999,
    flexDirection: "row",
    gap: 6,
    left: 16,
    minHeight: 44,
    paddingHorizontal: 12,
    paddingVertical: 8,
    position: "absolute",
    top: 118,
    zIndex: 1
  },
  mediaPager: {
    alignItems: "center",
    elevation: 4,
    justifyContent: "center",
    left: 74,
    position: "absolute",
    right: 74,
    top: 64,
    zIndex: 4
  },
  mediaPagerCenter: {
    alignItems: "center",
    gap: 8,
    minWidth: 110
  },
  mediaPagerCounter: {
    alignItems: "center",
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
    gap: 5,
    minHeight: 28,
    paddingHorizontal: 10
  },
  mediaDots: {
    alignItems: "center",
    flexDirection: "row",
    gap: 5,
    justifyContent: "center"
  },
  mediaDot: {
    borderRadius: 999,
    height: 6,
    width: 6
  },
  mediaDotActive: {
    width: 16
  },
  modalBackdrop: {
    backgroundColor: "rgba(5, 5, 7, 0.48)",
    bottom: 0,
    left: 0,
    position: "absolute",
    right: 0,
    top: 0
  },
  reportSheet: {
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    bottom: 0,
    gap: 14,
    left: 0,
    maxHeight: "72%",
    padding: 18,
    paddingBottom: 34,
    position: "absolute",
    right: 0
  },
  reportSheetHeader: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between"
  },
  reportReasonList: {
    gap: 2
  },
  reportReasonRow: {
    alignItems: "center",
    borderRadius: 12,
    flexDirection: "row",
    gap: 12,
    minHeight: 64,
    paddingHorizontal: 12,
    paddingVertical: 10
  },
  reportReasonCopy: {
    flex: 1,
    gap: 4,
    minWidth: 0
  },
  sheetCloseButton: {
    alignItems: "center",
    height: 40,
    justifyContent: "center",
    width: 40
  }
});
