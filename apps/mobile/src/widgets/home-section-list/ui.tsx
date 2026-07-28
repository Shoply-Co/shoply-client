import {
  FlashList,
  type FlashListRef,
  type FlashListProps,
  type ViewToken
} from "@shopify/flash-list";
import { Image as ExpoImage } from "expo-image";
import { router, useIsFocused, useNavigation } from "expo-router";
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  InteractionManager,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View
} from "react-native";
import { ImageIcon, Play } from "lucide-react-native";
import { Button, Chip, ShoplyText, Skeleton, useShoplyTheme } from "@shoply/design-system";
import { useReviewCategoryTree } from "@/entities/catalog";
import {
  createReviewDetailFeedKey,
  DEFAULT_HOME_REVIEWS_REFRESH_SEED,
  DisclosureBadge,
  getReviewTileDatasetIdentity,
  getReviewTileItemType,
  getReviewTileMediaDescriptor,
  PurchaseVerificationBadge,
  RecentlyViewedReviewOverlay,
  ReviewTile,
  ReviewVideoTileSurface,
  setReviewDetailFeedContext,
  type ReviewSummary,
  useHomeReviews,
  useHomeSection,
  useReviewListFilterSkeleton,
  useReviewTileCohortReadiness,
  useReviewTileVideoPreview,
  useReviewTileViewabilityRefresh,
  useReviewActivityState
} from "@/entities/review";
import { useSession } from "@/app/providers/session-provider";
import { ShoplyHomeWordmark } from "@/shared/ui/brand";
import { useScrollResponsiveChrome } from "@/shared/ui/scroll-responsive-chrome";
import { captureActionEventsQuietly } from "@/features/event-capture";
import { useRecentlyViewedReviewIds } from "@/features/review-recently-viewed";
import {
  readHomeCategoryPreference,
  resolveAvailableHomeCategoryPreference,
  writeHomeCategoryPreference
} from "@/features/home-category-preference";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { formatWon } from "@/shared/lib/money";
import type { HomeSection } from "@/shared/api/generated/shoply";
import {
  createHomeReviewRailExclusions,
  createHomeSectionPlacements,
  createMonthlyCategoryRails,
  eligibleHomeReviewRailReviews,
  homeSectionCategoryId,
  homeSectionPlacementId,
  type HomeReviewRailExclusionScope,
  type MonthlyCategoryRail
} from "./lib/home-section-placements";
import {
  discardDownstreamHomeCategoryRailReviewIds,
  homeCategoryRailCandidateIdentity,
  homeCategoryRailCandidateOffset,
  homeCategoryRailCandidateStartIndex,
  homeCategoryRailScheduledSlotCount,
  homeCategoryRailTailSlotIndexes,
  withHomeCategoryRailSlotResolution,
  type HomeCategoryRailSlotResolution,
  type HomeCategoryRailSlotResolutions
} from "./lib/home-category-rail-queue";
import { homeSectionFeedItems, type HomeSectionFeedItem } from "./lib/home-section-feed-items";
import { visibleHomeReviewRailIds } from "./lib/home-review-rail-visibility";

type HomeFeedItem =
  | {
      type: "review";
      review: ReviewSummary;
      reviewIndex: number;
    }
  | HomeSectionFeedItem;

interface HomeSectionListProps {
  renderDiscovery?: (options: { categoryId?: string | null }) => ReactNode;
}

const CATEGORY_CHIP_SKELETON_WIDTHS = [56, 56, 56, 70, 56];
const HOME_INITIAL_MEDIA_COHORT_COUNT = 6;
const HOME_FILTER_MEDIA_TIMEOUT_MS = 900;
const HOME_RAIL_INITIAL_MEDIA_COHORT_COUNT = 3;
const HOME_RAIL_MEDIA_OFFSET = 52;
const HOME_SECTION_VIEWABILITY_CONFIG = {
  itemVisiblePercentThreshold: 1,
  minimumViewTime: 0
};
const HOME_REVIEW_IMPRESSION_VIEWABILITY_CONFIG = {
  itemVisiblePercentThreshold: 50,
  minimumViewTime: 0
};
const HOME_RAIL_VIEWABILITY_CONFIG = {
  itemVisiblePercentThreshold: 50,
  minimumViewTime: 0
};
const HOME_LAZY_SECTIONS: HomeSection[] = [
  {
    key: "hot-reviews",
    title: "요즘 발견할 리뷰",
    source: "fallback",
    layout: "horizontal",
    insertAfterReviewCount: 6,
    state: "fallback",
    items: []
  },
  {
    key: "sponsor-slot",
    title: "스폰서",
    source: "editorial",
    layout: "single",
    insertAfterReviewCount: 12,
    state: "empty",
    items: []
  },
  {
    key: "monthly-category",
    title: "이번 달의 발견",
    source: "fallback",
    layout: "horizontal",
    insertAfterReviewCount: 20,
    state: "fallback",
    items: []
  },
  {
    key: "shoply-discovery",
    title: "쇼플리 디스커버리",
    source: "global",
    layout: "horizontal",
    insertAfterReviewCount: 28,
    state: "ready",
    items: []
  }
];

export function HomeSectionList({ renderDiscovery }: HomeSectionListProps) {
  const theme = useShoplyTheme();
  const scrollMotion = useScrollResponsiveChrome();
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const screenIsFocused = useIsFocused();
  const { user } = useSession();
  const recentlyViewedReviewIds = useRecentlyViewedReviewIds(user?.id);
  const navigation = useNavigation<any>();
  const listRef = useRef<FlashListRef<HomeFeedItem>>(null);
  const pendingScrollTopRef = useRef(false);
  const feedScrollOffsetRef = useRef(0);
  const impressedReviewIdsRef = useRef(new Set<string>());
  const [selectedCategoryId, setSelectedCategoryId] = useState(readHomeCategoryPreference);
  const [refreshSeedsByCategory, setRefreshSeedsByCategory] = useState<Record<string, string>>(
    () => ({
      recommended: DEFAULT_HOME_REVIEWS_REFRESH_SEED
    })
  );
  const categoryQuery = useReviewCategoryTree();
  const categoryOptions = categoryQuery.data ?? [];
  const activityQuery = useReviewActivityState(Boolean(user));
  const [pullRefreshing, setPullRefreshing] = useState(false);
  const [listHeaderHeight, setListHeaderHeight] = useState(0);
  const [activeReviewRailSectionIds, setActiveReviewRailSectionIds] = useState<ReadonlySet<string>>(
    new Set()
  );
  const [warmHomeSectionIds, setWarmHomeSectionIds] = useState<ReadonlySet<string>>(new Set());
  const [activatedHomeSectionIds, setActivatedHomeSectionIds] = useState<ReadonlySet<string>>(
    new Set()
  );
  const [resolvedReviewIdsByRail, setResolvedReviewIdsByRail] = useState<Record<string, string[]>>(
    {}
  );
  const [monthlyCategoryRailQueue, setMonthlyCategoryRailQueue] = useState<{
    identity: string;
    resolutions: HomeCategoryRailSlotResolutions;
  }>({
    identity: "",
    resolutions: {}
  });
  const pullRefreshSawFetchRef = useRef(false);
  const pullRefreshCategoryIdRef = useRef<string | null>(null);
  const categoryTabs = useMemo(
    () => [
      { id: "recommended", name: "추천", slug: "recommended", serverId: null },
      ...categoryOptions.map((category) => ({
        id: category.id,
        name: category.name,
        slug: category.slug,
        serverId: category.id
      }))
    ],
    [categoryOptions]
  );
  const selectedCategory = categoryTabs.find((item) => item.id === selectedCategoryId) ?? {
    id: selectedCategoryId,
    name: selectedCategoryId,
    slug: selectedCategoryId,
    serverId: selectedCategoryId === "recommended" ? null : selectedCategoryId
  };
  const refreshSeed =
    refreshSeedsByCategory[selectedCategory.id] ?? refreshSeedsByCategory.recommended ?? "stable";
  const {
    data: serverReviews,
    home,
    isError,
    isFetching,
    isPending,
    isPlaceholderData,
    isFetchingNextPage,
    isFetchNextPageError,
    hasNextPage,
    fetchNextPage,
    refetch
  } = useHomeReviews(selectedCategory.serverId, refreshSeed, user?.id);
  const reviews = serverReviews ?? [];
  const preferredSubcategoryIds = home?.preferredSubcategoryIds;
  const refreshingCurrentCategory =
    pullRefreshing && pullRefreshCategoryIdRef.current === selectedCategory.id;
  const showGridSkeleton = !refreshingCurrentCategory && (isPending || isPlaceholderData);

  useEffect(() => {
    if (selectedCategoryId === "recommended" || categoryQuery.isPending || categoryQuery.isError) {
      return;
    }
    const resolvedCategoryId = resolveAvailableHomeCategoryPreference(
      selectedCategoryId,
      categoryOptions.map((category) => category.id)
    );
    if (resolvedCategoryId === selectedCategoryId) return;
    setSelectedCategoryId(writeHomeCategoryPreference(resolvedCategoryId));
  }, [categoryOptions, categoryQuery.isError, categoryQuery.isPending, selectedCategoryId]);

  const scrollToFeedTop = useCallback((animated = false) => {
    pendingScrollTopRef.current = true;
    InteractionManager.runAfterInteractions(() => {
      listRef.current?.scrollToOffset({ offset: 0, animated });
      requestAnimationFrame(() => {
        listRef.current?.scrollToOffset({ offset: 0, animated: false });
        pendingScrollTopRef.current = false;
      });
    });
  }, []);

  useEffect(() => {
    const unsubscribe = navigation.addListener("tabPress", () => {
      if (navigation.isFocused()) {
        scrollToFeedTop(true);
      }
    });
    return unsubscribe;
  }, [navigation, scrollToFeedTop]);

  useEffect(() => {
    scrollToFeedTop(false);
  }, [selectedCategoryId, scrollToFeedTop]);

  useEffect(() => {
    if (!pullRefreshing) {
      pullRefreshSawFetchRef.current = false;
      pullRefreshCategoryIdRef.current = null;
      return;
    }
    if (pullRefreshCategoryIdRef.current !== selectedCategory.id) {
      pullRefreshSawFetchRef.current = false;
      pullRefreshCategoryIdRef.current = null;
      setPullRefreshing(false);
      return;
    }
    if (isFetching && !isFetchingNextPage) {
      pullRefreshSawFetchRef.current = true;
      return;
    }
    if (pullRefreshSawFetchRef.current) {
      setPullRefreshing(false);
      pullRefreshSawFetchRef.current = false;
      pullRefreshCategoryIdRef.current = null;
    }
  }, [isFetching, isFetchingNextPage, pullRefreshing, selectedCategory.id]);

  const displayedReviews = useMemo(
    () =>
      reviews.map((review) => ({
        ...review,
        viewerActivity: activityQuery.data?.[review.id]
      })),
    [activityQuery.data, reviews]
  );
  const initialMediaCohort = useReviewTileCohortReadiness({
    enabled: screenIsFocused && !showGridSkeleton && displayedReviews.length > 0,
    initialItemCount: HOME_INITIAL_MEDIA_COHORT_COUNT,
    reviews: displayedReviews,
    timeoutMs: HOME_FILTER_MEDIA_TIMEOUT_MS
  });
  const filterTransitioning = useReviewListFilterSkeleton(selectedCategory.id, {
    ready: !showGridSkeleton && initialMediaCohort.revealed
  });
  const videoPreview = useReviewTileVideoPreview({
    enabled: screenIsFocused && !filterTransitioning && initialMediaCohort.revealed,
    mountEnabled: screenIsFocused,
    initialMountItemCount: HOME_INITIAL_MEDIA_COHORT_COUNT,
    preserveVisibleRangeWhenEmpty: true,
    reviews: displayedReviews,
    prewarmItemCount: 2
  });
  const previewDataIdentity = useMemo(
    () => getReviewTileDatasetIdentity(displayedReviews),
    [displayedReviews]
  );
  useReviewTileViewabilityRefresh(listRef, previewDataIdentity, videoPreview.resetViewableItems);
  const feedReviewIds = useMemo(
    () => displayedReviews.map((review) => review.id),
    [displayedReviews]
  );
  const monthlyCategoryRails = useMemo(() => {
    const serverSection = HOME_LAZY_SECTIONS.find((section) => section.key === "monthly-category");
    return createMonthlyCategoryRails({
      categories: categoryOptions,
      loadedReviews: displayedReviews,
      preferredSubcategoryIds,
      selectedCategoryId: selectedCategory.serverId,
      serverSection
    });
  }, [categoryOptions, displayedReviews, preferredSubcategoryIds, selectedCategory.serverId]);
  const monthlyCategoryRailCandidateIdentity = useMemo(
    () =>
      homeCategoryRailCandidateIdentity(
        monthlyCategoryRails.map((rail) => rail.section.context?.categoryId ?? "uncategorized")
      ),
    [monthlyCategoryRails]
  );
  const monthlyCategoryRailQueueIdentity = `${selectedCategory.id}|${refreshSeed}|${monthlyCategoryRailCandidateIdentity}`;
  const monthlyCategoryRailSlotResolutions =
    monthlyCategoryRailQueue.identity === monthlyCategoryRailQueueIdentity
      ? monthlyCategoryRailQueue.resolutions
      : {};
  const scheduledMonthlyCategoryRailSlotCount = homeCategoryRailScheduledSlotCount(
    monthlyCategoryRailSlotResolutions,
    monthlyCategoryRails.length
  );
  const scheduledMonthlyCategoryRails = useMemo(
    () => monthlyCategoryRails.slice(0, scheduledMonthlyCategoryRailSlotCount),
    [monthlyCategoryRails, scheduledMonthlyCategoryRailSlotCount]
  );
  const homeSections = useMemo(
    () =>
      HOME_LAZY_SECTIONS.flatMap((section) => {
        if (section.key !== "monthly-category") return [section];
        if (!monthlyCategoryRails.length) return [section];
        return scheduledMonthlyCategoryRails.map((rail) => rail.section);
      }),
    [monthlyCategoryRails.length, scheduledMonthlyCategoryRails]
  );
  const feedTerminal = hasNextPage === false || isFetchNextPageError;
  const tailMonthlyCategoryRailSlotIndexes = useMemo(
    () =>
      homeCategoryRailTailSlotIndexes(
        scheduledMonthlyCategoryRails.map((rail) => rail.section.insertAfterReviewCount ?? 0),
        displayedReviews.length,
        monthlyCategoryRailSlotResolutions,
        feedTerminal
      ),
    [
      displayedReviews.length,
      feedTerminal,
      monthlyCategoryRailSlotResolutions,
      scheduledMonthlyCategoryRails
    ]
  );
  const tailMonthlyCategoryRailSections = useMemo(
    () =>
      tailMonthlyCategoryRailSlotIndexes.flatMap((slotIndex) => {
        const rail = scheduledMonthlyCategoryRails[slotIndex];
        return rail ? [rail.section] : [];
      }),
    [scheduledMonthlyCategoryRails, tailMonthlyCategoryRailSlotIndexes]
  );

  const feedItems = useMemo<HomeFeedItem[]>(() => {
    const placements = createHomeSectionPlacements(homeSections, displayedReviews.length);
    const placementsByReviewCount = placements.reduce((groups, placement) => {
      const group = groups.get(placement.insertAfterReviewCount) ?? [];
      group.push(placement);
      groups.set(placement.insertAfterReviewCount, group);
      return groups;
    }, new Map<number, typeof placements>());
    const items: HomeFeedItem[] = [];
    displayedReviews.forEach((review, reviewIndex) => {
      items.push({ type: "review", review, reviewIndex });
      for (const placement of placementsByReviewCount.get(reviewIndex + 1) ?? []) {
        items.push(...homeSectionFeedItems(placement));
      }
    });
    const tailPlacements = createHomeSectionPlacements(
      tailMonthlyCategoryRailSections,
      Number.MAX_SAFE_INTEGER
    );
    items.push(...tailPlacements.flatMap((placement) => homeSectionFeedItems(placement)));
    return items;
  }, [displayedReviews, homeSections, tailMonthlyCategoryRailSections]);
  const reviewRailExclusionScopes = useMemo<HomeReviewRailExclusionScope[]>(
    () =>
      feedItems.flatMap((item) =>
        item.type === "home-section" &&
        (item.section.key === "hot-reviews" || item.section.key === "monthly-category")
          ? [
              {
                sectionId: item.id,
                feedPrefixReviewCount: item.section.insertAfterReviewCount ?? 0,
                carryResolvedReviewIdsForward: item.section.key === "hot-reviews"
              }
            ]
          : []
      ),
    [feedItems]
  );
  const excludedReviewIdsByRail = useMemo(
    () =>
      createHomeReviewRailExclusions(
        feedReviewIds,
        reviewRailExclusionScopes,
        resolvedReviewIdsByRail
      ),
    [feedReviewIds, resolvedReviewIdsByRail, reviewRailExclusionScopes]
  );
  const monthlyCategoryRailSlotIndexBySectionId = useMemo(
    () =>
      new Map(
        monthlyCategoryRails.map((rail, index) => [homeSectionPlacementId(rail.section), index])
      ),
    [monthlyCategoryRails]
  );
  const recordResolvedRailReviews = useCallback((sectionId: string, reviewIds: string[]) => {
    setResolvedReviewIdsByRail((current) =>
      sameStringArray(current[sectionId], reviewIds)
        ? current
        : { ...current, [sectionId]: reviewIds }
    );
  }, []);
  const recordMonthlyCategoryRailSlotResolution = useCallback(
    (slotIndex: number, resolution: HomeCategoryRailSlotResolution) => {
      const currentResolution = monthlyCategoryRailSlotResolutions[slotIndex];
      const resolutionChanged =
        currentResolution?.status !== resolution.status ||
        currentResolution?.selectedCategoryId !== resolution.selectedCategoryId ||
        !sameStringArray(currentResolution?.consumedCategoryIds, resolution.consumedCategoryIds);
      if (resolutionChanged) {
        setResolvedReviewIdsByRail((current) =>
          discardDownstreamHomeCategoryRailReviewIds(
            current,
            monthlyCategoryRailSlotIndexBySectionId,
            slotIndex
          )
        );
      }
      setMonthlyCategoryRailQueue((current) => {
        const currentResolutions =
          current.identity === monthlyCategoryRailQueueIdentity ? current.resolutions : {};
        const currentResolution = currentResolutions[slotIndex];
        if (
          current.identity === monthlyCategoryRailQueueIdentity &&
          currentResolution?.status === resolution.status &&
          currentResolution?.selectedCategoryId === resolution.selectedCategoryId &&
          sameStringArray(currentResolution.consumedCategoryIds, resolution.consumedCategoryIds)
        ) {
          return current;
        }
        return {
          identity: monthlyCategoryRailQueueIdentity,
          resolutions: withHomeCategoryRailSlotResolution(currentResolutions, slotIndex, resolution)
        };
      });
    },
    [
      monthlyCategoryRailQueueIdentity,
      monthlyCategoryRailSlotIndexBySectionId,
      monthlyCategoryRailSlotResolutions
    ]
  );

  useEffect(() => {
    setResolvedReviewIdsByRail({});
  }, [refreshSeed, selectedCategory.id]);

  const monthlyCategoryRailSlotIndexByPosition = useMemo(
    () =>
      new Map(
        monthlyCategoryRails.map((rail, index) => [
          rail.section.insertAfterReviewCount ?? -1,
          index
        ])
      ),
    [monthlyCategoryRails]
  );
  const railResolutionIdentity = useMemo(
    () =>
      Object.entries(resolvedReviewIdsByRail)
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([sectionId, reviewIds]) => `${sectionId}:${reviewIds.join(",")}`)
        .join("|"),
    [resolvedReviewIdsByRail]
  );
  const monthlyCategoryRailResolutionIdentity = useMemo(
    () =>
      Object.entries(monthlyCategoryRailSlotResolutions)
        .sort(([left], [right]) => Number(left) - Number(right))
        .map(
          ([slotIndex, resolution]) =>
            `${slotIndex}:${resolution.status}:${resolution.consumedCategoryIds.join(",")}:${
              resolution.selectedCategoryId ?? "empty"
            }`
        )
        .join("|"),
    [monthlyCategoryRailSlotResolutions]
  );

  const reviewRailMediaHeight =
    Math.min(176, Math.max(138, Math.round(windowWidth * 0.44))) * (4 / 3);
  const reviewRailLayoutEntries = useMemo(
    () =>
      feedItems.flatMap((item, index) =>
        item.type === "home-section" &&
        (item.section.key === "hot-reviews" || item.section.key === "monthly-category")
          ? [
              {
                id: item.id,
                index,
                mediaHeight: reviewRailMediaHeight,
                mediaOffset: HOME_RAIL_MEDIA_OFFSET
              }
            ]
          : []
      ),
    [feedItems, reviewRailMediaHeight]
  );
  const updateActiveReviewRails = useCallback(
    (absoluteScrollOffset?: number) => {
      if (filterTransitioning) return;
      const list = listRef.current;
      if (!list) return;
      const nextActiveSectionIds = visibleHomeReviewRailIds({
        entries: reviewRailLayoutEntries,
        getLayout: (index) => list.getLayout(index),
        absoluteScrollOffset: absoluteScrollOffset ?? list.getAbsoluteLastScrollOffset(),
        firstItemOffset: list.getFirstItemOffset(),
        viewportHeight: list.getWindowSize().height
      });
      setActiveReviewRailSectionIds((current) =>
        sameStringSet(current, nextActiveSectionIds) ? current : nextActiveSectionIds
      );
    },
    [filterTransitioning, reviewRailLayoutEntries]
  );

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      updateActiveReviewRails();
    });
    return () => cancelAnimationFrame(frame);
  }, [updateActiveReviewRails]);

  const onViewableSectionsChanged = useCallback(
    (info: { viewableItems: ViewToken<HomeFeedItem>[] }) => {
      if (filterTransitioning) return;
      const nextWarmSectionIds = new Set(
        info.viewableItems.flatMap((token) => {
          if (!token.isViewable) return [];
          if (token.item.type === "home-section") return [token.item.id];
          if (token.item.type === "home-section-warm-sentinel") {
            return [token.item.sectionId];
          }
          return [];
        })
      );
      setWarmHomeSectionIds((current) =>
        sameStringSet(current, nextWarmSectionIds) ? current : nextWarmSectionIds
      );
      if (nextWarmSectionIds.size) {
        setActivatedHomeSectionIds((current) => {
          const next = new Set([...current, ...nextWarmSectionIds]);
          return sameStringSet(current, next) ? current : next;
        });
      }
      updateActiveReviewRails();
    },
    [filterTransitioning, updateActiveReviewRails]
  );

  const onViewableReviewPreviewsChanged = useCallback(
    (info: { viewableItems: ViewToken<HomeFeedItem>[] }) => {
      const reviewTokens: ViewToken<ReviewSummary>[] = info.viewableItems.flatMap((token) =>
        token.item.type === "review"
          ? [
              {
                item: token.item.review,
                key: token.item.review.id,
                index: token.item.reviewIndex,
                isViewable: token.isViewable,
                timestamp: token.timestamp
              }
            ]
          : []
      );
      videoPreview.onViewableItemsChanged({ viewableItems: reviewTokens });
    },
    [videoPreview.onViewableItemsChanged]
  );
  const onViewableReviewImpressionsChanged = useCallback(
    (info: { viewableItems: ViewToken<HomeFeedItem>[] }) => {
      if (filterTransitioning) return;
      const newImpressions = info.viewableItems
        .filter(
          (token): token is ViewToken<Extract<HomeFeedItem, { type: "review" }>> =>
            token.isViewable &&
            token.item.type === "review" &&
            !impressedReviewIdsRef.current.has(token.item.review.id)
        )
        .map((token) => {
          impressedReviewIdsRef.current.add(token.item.review.id);
          return {
            eventType: "feed_impression" as const,
            targetType: "review",
            targetId: token.item.review.id,
            reviewId: token.item.review.id,
            sourceSurface: "home",
            trackingToken: token.item.review.recommendation?.trackingToken,
            payload: {
              categoryId: selectedCategory.serverId,
              position: token.item.reviewIndex,
              recommendationReasonCode: token.item.review.recommendation?.reasonCode,
              recommendationReasonLabel: token.item.review.recommendation?.reasonLabel
            }
          };
        });
      captureActionEventsQuietly(newImpressions);
    },
    [filterTransitioning, selectedCategory.serverId]
  );
  const viewabilityConfigCallbackPairs = useMemo<
    NonNullable<FlashListProps<HomeFeedItem>["viewabilityConfigCallbackPairs"]>
  >(
    () => [
      {
        viewabilityConfig: HOME_SECTION_VIEWABILITY_CONFIG,
        onViewableItemsChanged: onViewableSectionsChanged
      },
      {
        viewabilityConfig: videoPreview.viewabilityConfig,
        onViewableItemsChanged: onViewableReviewPreviewsChanged
      },
      {
        viewabilityConfig: HOME_REVIEW_IMPRESSION_VIEWABILITY_CONFIG,
        onViewableItemsChanged: onViewableReviewImpressionsChanged
      }
    ],
    [
      onViewableReviewImpressionsChanged,
      onViewableReviewPreviewsChanged,
      onViewableSectionsChanged,
      videoPreview.viewabilityConfig
    ]
  );

  const selectCategory = (categoryId: string) => {
    if (categoryId === selectedCategoryId) {
      scrollToFeedTop(true);
      return;
    }
    impressedReviewIdsRef.current.clear();
    setActiveReviewRailSectionIds(new Set());
    setWarmHomeSectionIds(new Set());
    setActivatedHomeSectionIds(new Set());
    setSelectedCategoryId(writeHomeCategoryPreference(categoryId));
    setRefreshSeedsByCategory((current) =>
      current[categoryId] ? current : { ...current, [categoryId]: createFeedRefreshSeed() }
    );
  };

  const openReviewDetail = (reviewId: string, index: number) => {
    const feedKey = createReviewDetailFeedKey("home");
    setReviewDetailFeedContext({
      key: feedKey,
      source: "home",
      selectedReviewId: reviewId,
      initialIndex: index,
      reviews: displayedReviews,
      home: {
        categoryId: selectedCategory.serverId,
        refreshSeed,
        userId: user?.id
      }
    });
    router.push({ pathname: "/review/[reviewId]", params: { reviewId, feedKey } });
  };

  const openRailReviewDetail = (
    reviewId: string,
    index: number,
    railReviews: ReviewSummary[],
    sectionKey: string
  ) => {
    const feedKey = `${createReviewDetailFeedKey("home")}-${sectionKey}`;
    setReviewDetailFeedContext({
      key: feedKey,
      source: "home",
      selectedReviewId: reviewId,
      initialIndex: index,
      reviews: railReviews
    });
    router.push({ pathname: "/review/[reviewId]", params: { reviewId, feedKey } });
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.semantic.color.background }}>
      <FlashList
        ref={listRef}
        data={showGridSkeleton ? [] : feedItems}
        numColumns={2}
        extraData={`${user?.id ?? "guest"}|${[...videoPreview.activePreviewReviewIds].join(
          ":"
        )}|${[...videoPreview.mountedPreviewReviewIds].join(":")}|${[
          ...activeReviewRailSectionIds
        ].join(":")}|${[...warmHomeSectionIds].join(":")}|${[...activatedHomeSectionIds].join(
          ":"
        )}|${[...recentlyViewedReviewIds].join(":")}|${
          initialMediaCohort.revealed ? "media-ready" : "media-preparing"
        }|${filterTransitioning ? "filter-hidden" : "filter-visible"}|${railResolutionIdentity}|${monthlyCategoryRailResolutionIdentity}`}
        keyExtractor={(item) => (item.type === "review" ? item.review.id : item.id)}
        drawDistance={900}
        getItemType={(item) => {
          if (item.type === "review") return getReviewTileItemType(item.review);
          return `${item.type}-${item.section.key}`;
        }}
        overrideItemLayout={(layout, item) => {
          layout.span = item.type === "review" ? 1 : 2;
        }}
        maxItemsInRecyclePool={18}
        viewabilityConfigCallbackPairs={viewabilityConfigCallbackPairs}
        onScroll={(event) => {
          const nextOffset = Math.max(0, event.nativeEvent.contentOffset.y);
          scrollMotion?.reportScrollOffset(nextOffset);
          const previousOffset = feedScrollOffsetRef.current;
          if (nextOffset > previousOffset) {
            videoPreview.updatePrewarmDirection("forward");
          } else if (nextOffset < previousOffset) {
            videoPreview.updatePrewarmDirection("backward");
          }
          feedScrollOffsetRef.current = nextOffset;
          updateActiveReviewRails(nextOffset);
        }}
        scrollEventThrottle={32}
        ListHeaderComponent={
          <View
            onLayout={(event) => {
              const nextHeight = event.nativeEvent.layout.height;
              setListHeaderHeight((current) => (current === nextHeight ? current : nextHeight));
            }}
            style={[styles.headerWrap, { paddingTop: insets.top + 8 }]}
          >
            <View style={styles.brandRow}>
              <ShoplyHomeWordmark />
            </View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chips}
            >
              {categoryTabs.map((item) => (
                <Chip
                  key={item.id}
                  label={item.name}
                  selected={selectedCategory.id === item.id}
                  selectedVariant="solid"
                  onPress={() => selectCategory(item.id)}
                  style={{ borderRadius: theme.semantic.radius.lg }}
                />
              ))}
              {categoryQuery.isPending ? <CategoryChipSkeletons /> : null}
            </ScrollView>
          </View>
        }
        ListFooterComponent={
          filterTransitioning ? null : isError && !displayedReviews.length ? (
            <StatePanel
              title="리뷰를 불러오지 못했어요"
              body="매거진을 둘러보거나 잠시 후 다시 시도해주세요."
              actionLabel="다시 시도"
              onAction={() => {
                void refetch();
              }}
            />
          ) : displayedReviews.length ? (
            <View style={styles.footerSpacer}>
              {isFetchNextPageError ? (
                <View style={styles.paginationRetry}>
                  <ShoplyText variant="bodyMd" color="textMuted">
                    다음 리뷰를 불러오지 못했어요.
                  </ShoplyText>
                  <Button
                    label="다시 시도"
                    variant="tertiary"
                    onPress={() => {
                      void fetchNextPage();
                    }}
                  />
                </View>
              ) : isFetchingNextPage ? (
                <ActivityIndicator color={theme.semantic.color.primary} />
              ) : null}
            </View>
          ) : null
        }
        renderItem={({ item }) => {
          const categoryRailSlotIndex =
            item.type === "home-section" && item.section.key === "monthly-category"
              ? monthlyCategoryRailSlotIndexByPosition.get(
                  item.section.insertAfterReviewCount ?? -1
                )
              : undefined;
          const categoryRailCandidateStartIndex =
            categoryRailSlotIndex === undefined
              ? null
              : homeCategoryRailCandidateStartIndex(
                  categoryRailSlotIndex,
                  monthlyCategoryRailSlotResolutions,
                  monthlyCategoryRails.length
                );

          return (
            <View
              accessibilityElementsHidden={filterTransitioning}
              importantForAccessibility={filterTransitioning ? "no-hide-descendants" : "auto"}
              pointerEvents={filterTransitioning ? "none" : "auto"}
              style={styles.feedItemGate}
            >
              {item.type === "review" ? (
                <ReviewTile
                  review={item.review}
                  columns={2}
                  viewerUserId={user?.id}
                  recentlyViewed={recentlyViewedReviewIds.has(item.review.id)}
                  videoPreviewActive={videoPreview.activePreviewReviewIds.has(item.review.id)}
                  videoPreviewMounted={videoPreview.mountedPreviewReviewIds.has(item.review.id)}
                  onMediaReady={initialMediaCohort.markReviewMediaTerminal}
                  onPress={() => openReviewDetail(item.review.id, item.reviewIndex)}
                />
              ) : item.type === "home-section-warm-sentinel" ? (
                <View style={styles.railWarmSentinel} />
              ) : (
                <HomeMixedSection
                  sectionId={item.id}
                  active={
                    screenIsFocused &&
                    !filterTransitioning &&
                    activeReviewRailSectionIds.has(item.id)
                  }
                  warm={
                    screenIsFocused &&
                    !filterTransitioning &&
                    (warmHomeSectionIds.has(item.id) || activeReviewRailSectionIds.has(item.id))
                  }
                  enabled={!filterTransitioning && activatedHomeSectionIds.has(item.id)}
                  section={item.section}
                  categoryId={selectedCategory.serverId}
                  categoryRailCandidates={monthlyCategoryRails}
                  categoryRailCandidateStartIndex={categoryRailCandidateStartIndex}
                  categoryRailSlotResolution={
                    categoryRailSlotIndex === undefined
                      ? undefined
                      : monthlyCategoryRailSlotResolutions[categoryRailSlotIndex]
                  }
                  categoryRailSlotIndex={categoryRailSlotIndex}
                  viewerUserId={user?.id}
                  recentlyViewedReviewIds={recentlyViewedReviewIds}
                  refreshSeed={refreshSeed}
                  excludedReviewIds={excludedReviewIdsByRail[item.id] ?? []}
                  renderDiscovery={renderDiscovery}
                  onCategoryRailSlotResolved={recordMonthlyCategoryRailSlotResolution}
                  onReviewsResolved={recordResolvedRailReviews}
                  onOpenReview={(reviewId, index, railReviews) =>
                    openRailReviewDetail(reviewId, index, railReviews, item.id)
                  }
                />
              )}
            </View>
          );
        }}
        ListEmptyComponent={
          showGridSkeleton || (isFetching && !displayedReviews.length) ? (
            <HomeReviewGridSkeleton />
          ) : filterTransitioning ? null : isError ? (
            <StatePanel
              title="리뷰를 불러오지 못했어요"
              body="잠시 후 다시 시도해주세요."
              actionLabel="다시 시도"
              onAction={() => {
                void refetch();
              }}
            />
          ) : (
            <StatePanel
              title="리뷰가 아직 없어요"
              body="다른 카테고리를 둘러보거나 잠시 후 다시 확인해주세요."
            />
          )
        }
        contentContainerStyle={styles.listContent}
        refreshing={refreshingCurrentCategory}
        onRefresh={() => {
          pullRefreshSawFetchRef.current = false;
          pullRefreshCategoryIdRef.current = selectedCategory.id;
          setPullRefreshing(true);
          setRefreshSeedsByCategory((current) => ({
            ...current,
            [selectedCategory.id]: createFeedRefreshSeed()
          }));
        }}
        onEndReached={() => {
          if (!filterTransitioning && hasNextPage && !isFetchingNextPage && !isFetchNextPageError) {
            void fetchNextPage();
          }
        }}
        onEndReachedThreshold={1.1}
        onContentSizeChange={() => {
          if (pendingScrollTopRef.current) {
            listRef.current?.scrollToOffset({ offset: 0, animated: false });
            pendingScrollTopRef.current = false;
          }
          updateActiveReviewRails();
        }}
        scrollIndicatorInsets={{ bottom: 108 }}
      />
      {filterTransitioning && !showGridSkeleton ? (
        <View
          accessible
          accessibilityLabel="리뷰 불러오는 중"
          accessibilityLiveRegion="polite"
          accessibilityRole="progressbar"
          pointerEvents="box-only"
          style={[
            styles.homeFilterSkeletonOverlay,
            {
              backgroundColor: theme.semantic.color.background,
              top: listHeaderHeight
            }
          ]}
        >
          <HomeReviewGridSkeleton />
        </View>
      ) : null}
    </View>
  );
}

function HomeSectionHeading({ section }: { section: HomeSection }) {
  return (
    <View style={[styles.railHeading, styles.railInlineHeading]}>
      <ShoplyText variant="titleLg">{section.title}</ShoplyText>
      {section.subtitle ? (
        <ShoplyText variant="caption" color="textMuted" numberOfLines={1}>
          {section.subtitle}
        </ShoplyText>
      ) : null}
    </View>
  );
}

interface HomeMixedSectionProps {
  sectionId: string;
  active: boolean;
  warm: boolean;
  enabled: boolean;
  section: HomeSection;
  categoryId?: string | null;
  categoryRailCandidates: MonthlyCategoryRail[];
  categoryRailCandidateStartIndex: number | null;
  categoryRailSlotResolution?: HomeCategoryRailSlotResolution;
  categoryRailSlotIndex?: number;
  viewerUserId?: string | null;
  recentlyViewedReviewIds: ReadonlySet<string>;
  refreshSeed?: string;
  excludedReviewIds: string[];
  renderDiscovery?: HomeSectionListProps["renderDiscovery"];
  onCategoryRailSlotResolved: (
    slotIndex: number,
    resolution: HomeCategoryRailSlotResolution
  ) => void;
  onReviewsResolved: (sectionId: string, reviewIds: string[]) => void;
  onOpenReview: (reviewId: string, index: number, reviews: ReviewSummary[]) => void;
}

function HomeMixedSection(props: HomeMixedSectionProps) {
  if (
    props.section.key === "monthly-category" &&
    props.categoryRailCandidates.length &&
    props.categoryRailSlotIndex !== undefined
  ) {
    const candidateIdentity = props.categoryRailCandidates
      .map((rail) => rail.section.context?.categoryId ?? "uncategorized")
      .join("|");
    return (
      <HomeMonthlyCategoryRailSlot
        key={`${props.sectionId}|${props.categoryRailCandidateStartIndex ?? "waiting"}|${
          props.refreshSeed ?? "stable"
        }|${candidateIdentity}`}
        {...props}
        categoryRailSlotIndex={props.categoryRailSlotIndex}
      />
    );
  }

  return <HomeStandardMixedSection {...props} />;
}

function HomeStandardMixedSection({
  sectionId,
  active,
  warm,
  enabled,
  section,
  categoryId,
  viewerUserId,
  recentlyViewedReviewIds,
  refreshSeed,
  excludedReviewIds,
  renderDiscovery,
  onReviewsResolved,
  onOpenReview
}: HomeMixedSectionProps) {
  const needsRemoteReviews = section.key === "hot-reviews" || section.key === "monthly-category";
  const resolvedCategoryId = homeSectionCategoryId(section, categoryId);
  const sectionQuery = useHomeSection(
    section.key,
    resolvedCategoryId,
    refreshSeed,
    excludedReviewIds,
    enabled && needsRemoteReviews
  );
  const reviews = eligibleHomeReviewRailReviews(
    sectionQuery.data?.reviews ?? [],
    excludedReviewIds
  );
  const reviewIds = reviews.map((review) => review.id);
  const reviewIdsIdentity = reviewIds.join("|");

  useEffect(() => {
    if (!needsRemoteReviews || !enabled || !sectionQuery.isSuccess) return;
    onReviewsResolved(sectionId, reviewIds);
  }, [
    enabled,
    needsRemoteReviews,
    onReviewsResolved,
    reviewIdsIdentity,
    sectionId,
    sectionQuery.isSuccess
  ]);

  if (section.key === "sponsor-slot") {
    return <SponsorPlaceholder />;
  }
  if (section.key === "shoply-discovery") {
    if (!enabled) return <HomeRailSkeleton showHeading />;
    return renderDiscovery ? (
      <View style={styles.fullWidthSection}>{renderDiscovery({ categoryId })}</View>
    ) : null;
  }
  if (!enabled) return <HomeReviewRailReserve />;
  if (sectionQuery.isPending) return <HomeRailSkeleton showHeading />;
  if (sectionQuery.isError) {
    return (
      <HomeRailRetry
        onRetry={() => {
          void sectionQuery.refetch();
        }}
      />
    );
  }
  const resolvedSection = sectionQuery.data?.section ?? section;
  if (!reviews.length) return null;
  return (
    <HomeReviewRail
      active={active}
      warm={warm}
      section={resolvedSection}
      reviews={reviews}
      viewerUserId={viewerUserId}
      recentlyViewedReviewIds={recentlyViewedReviewIds}
      onOpenReview={onOpenReview}
    />
  );
}

function HomeMonthlyCategoryRailSlot({
  sectionId,
  active,
  warm,
  enabled,
  categoryRailCandidates,
  categoryRailCandidateStartIndex,
  categoryRailSlotResolution,
  categoryRailSlotIndex,
  viewerUserId,
  recentlyViewedReviewIds,
  refreshSeed,
  excludedReviewIds,
  onCategoryRailSlotResolved,
  onReviewsResolved,
  onOpenReview
}: HomeMixedSectionProps & { categoryRailSlotIndex: number }) {
  const candidateOffset = homeCategoryRailCandidateOffset(categoryRailSlotResolution);
  const candidateIndex =
    categoryRailCandidateStartIndex === null
      ? null
      : categoryRailCandidateStartIndex + candidateOffset;
  const candidate = candidateIndex === null ? undefined : categoryRailCandidates[candidateIndex];
  const candidateCategoryId = candidate?.section.context?.categoryId;
  const sectionQuery = useHomeSection(
    "monthly-category",
    candidateCategoryId,
    refreshSeed,
    excludedReviewIds,
    enabled && Boolean(candidateCategoryId)
  );
  const reviews = eligibleHomeReviewRailReviews(
    sectionQuery.data?.reviews ?? [],
    excludedReviewIds
  );
  const reviewIds = reviews.map((review) => review.id);
  const reviewIdsIdentity = reviewIds.join("|");
  const consumedCategoryIds = useMemo(() => {
    if (categoryRailCandidateStartIndex === null || candidateIndex === null) return [];
    return categoryRailCandidates
      .slice(categoryRailCandidateStartIndex, candidateIndex + 1)
      .flatMap((rail) =>
        rail.section.context?.categoryId ? [rail.section.context.categoryId] : []
      );
  }, [candidateIndex, categoryRailCandidateStartIndex, categoryRailCandidates]);
  const consumedCategoryIdsIdentity = consumedCategoryIds.join("|");

  useEffect(() => {
    if (!enabled || !candidateCategoryId || candidateIndex === null || !sectionQuery.isSuccess) {
      return;
    }

    if (reviews.length) {
      onReviewsResolved(sectionId, reviewIds);
      onCategoryRailSlotResolved(categoryRailSlotIndex, {
        consumedCategoryIds,
        selectedCategoryId: candidateCategoryId,
        status: "selected"
      });
      return;
    }

    onReviewsResolved(sectionId, []);
    if (candidateIndex + 1 < categoryRailCandidates.length) {
      onCategoryRailSlotResolved(categoryRailSlotIndex, {
        consumedCategoryIds,
        selectedCategoryId: null,
        status: "searching"
      });
      return;
    }

    onCategoryRailSlotResolved(categoryRailSlotIndex, {
      consumedCategoryIds,
      selectedCategoryId: null,
      status: "exhausted"
    });
  }, [
    candidateCategoryId,
    candidateIndex,
    categoryRailCandidates.length,
    categoryRailSlotIndex,
    consumedCategoryIdsIdentity,
    enabled,
    onCategoryRailSlotResolved,
    onReviewsResolved,
    reviewIdsIdentity,
    sectionId,
    sectionQuery.isSuccess
  ]);

  if (categoryRailCandidateStartIndex === null) return <HomeReviewRailReserve />;
  if (!candidate) return null;
  if (!enabled) return <HomeReviewRailReserve />;
  if (sectionQuery.isPending) return <HomeRailSkeleton showHeading />;
  if (sectionQuery.isError) {
    return (
      <HomeRailRetry
        onRetry={() => {
          void sectionQuery.refetch();
        }}
      />
    );
  }
  if (!reviews.length) {
    return candidateIndex !== null && candidateIndex + 1 < categoryRailCandidates.length ? (
      <HomeRailSkeleton showHeading />
    ) : null;
  }

  return (
    <HomeReviewRail
      active={active}
      warm={warm}
      section={sectionQuery.data?.section ?? candidate.section}
      reviews={reviews}
      viewerUserId={viewerUserId}
      recentlyViewedReviewIds={recentlyViewedReviewIds}
      onOpenReview={onOpenReview}
    />
  );
}

function HomeReviewRail({
  active,
  warm,
  section,
  reviews,
  viewerUserId,
  recentlyViewedReviewIds,
  onOpenReview
}: {
  active: boolean;
  warm: boolean;
  section: HomeSection;
  reviews: ReviewSummary[];
  viewerUserId?: string | null;
  recentlyViewedReviewIds: ReadonlySet<string>;
  onOpenReview: (reviewId: string, index: number, reviews: ReviewSummary[]) => void;
}) {
  const { width } = useWindowDimensions();
  const listRef = useRef<FlashListRef<ReviewSummary>>(null);
  const railScrollOffsetRef = useRef(0);
  const cardWidth = Math.min(176, Math.max(138, Math.round(width * 0.44)));
  const impressedReviewIds = useRef(new Set<string>());
  const [firstVisibleIndex, setFirstVisibleIndex] = useState(0);
  const sourceSurface = section.key === "hot-reviews" ? "home_hot" : "home_monthly";
  const identity = useMemo(() => reviews.map((review) => review.id).join(":"), [reviews]);
  const previewDataIdentity = useMemo(() => getReviewTileDatasetIdentity(reviews), [reviews]);
  const initialMediaCohort = useReviewTileCohortReadiness({
    enabled: warm && reviews.length > 0,
    initialItemCount: HOME_RAIL_INITIAL_MEDIA_COHORT_COUNT,
    reviews
  });
  const videoPreview = useReviewTileVideoPreview({
    enabled: active && initialMediaCohort.revealed,
    mountEnabled: warm,
    initialMountItemCount: HOME_RAIL_INITIAL_MEDIA_COHORT_COUNT,
    reviews,
    prewarmItemCount: 1
  });
  useReviewTileViewabilityRefresh(listRef, previewDataIdentity, videoPreview.resetViewableItems);

  const captureVisible = useCallback(
    (indexes: number[]) => {
      const events = indexes.flatMap((index) => {
        const review = reviews[index];
        if (!review || impressedReviewIds.current.has(review.id)) return [];
        impressedReviewIds.current.add(review.id);
        return [
          {
            eventType: "feed_impression" as const,
            targetType: "review",
            targetId: review.id,
            reviewId: review.id,
            sourceSurface,
            trackingToken: review.recommendation?.trackingToken,
            payload: {
              categoryId: section.context?.categoryId ?? null,
              sectionKey: section.key,
              position: index,
              recommendationReasonCode: review.recommendation?.reasonCode,
              recommendationReasonLabel: review.recommendation?.reasonLabel
            }
          }
        ];
      });
      captureActionEventsQuietly(events);
    },
    [reviews, section.context?.categoryId, section.key, sourceSurface]
  );

  const onRailViewableItemsChanged = useCallback(
    ({ viewableItems }: { viewableItems: ViewToken<ReviewSummary>[] }) => {
      const indexes = viewableItems.flatMap((token) =>
        token.isViewable && token.index !== null ? [token.index] : []
      );
      if (!indexes.length) return;
      const first = Math.min(...indexes);
      setFirstVisibleIndex((current) => (current === first ? current : first));
      captureVisible(indexes);
    },
    [captureVisible]
  );
  const railViewabilityConfigCallbackPairs = useMemo<
    NonNullable<FlashListProps<ReviewSummary>["viewabilityConfigCallbackPairs"]>
  >(
    () => [
      {
        viewabilityConfig: HOME_RAIL_VIEWABILITY_CONFIG,
        onViewableItemsChanged: onRailViewableItemsChanged
      },
      {
        viewabilityConfig: videoPreview.viewabilityConfig,
        onViewableItemsChanged: videoPreview.onViewableItemsChanged
      }
    ],
    [
      onRailViewableItemsChanged,
      videoPreview.onViewableItemsChanged,
      videoPreview.viewabilityConfig
    ]
  );

  const renderRailReview = useCallback(
    ({ item, index }: { item: ReviewSummary; index: number }) => (
      <HomeReviewRailCard
        review={item}
        width={cardWidth}
        viewerUserId={viewerUserId}
        recentlyViewed={recentlyViewedReviewIds.has(item.id)}
        videoPreviewActive={videoPreview.activePreviewReviewIds.has(item.id)}
        videoPreviewMounted={videoPreview.mountedPreviewReviewIds.has(item.id)}
        onMediaReady={initialMediaCohort.markReviewMediaTerminal}
        onPress={() => onOpenReview(item.id, index, reviews)}
      />
    ),
    [
      cardWidth,
      onOpenReview,
      recentlyViewedReviewIds,
      reviews,
      viewerUserId,
      initialMediaCohort.markReviewMediaTerminal,
      videoPreview.activePreviewReviewIds,
      videoPreview.mountedPreviewReviewIds
    ]
  );

  useEffect(() => {
    impressedReviewIds.current.clear();
  }, [identity]);

  useEffect(() => {
    if (active) captureVisible([firstVisibleIndex, firstVisibleIndex + 1]);
  }, [active, captureVisible, firstVisibleIndex]);

  return (
    <View style={styles.railContentSection}>
      <HomeSectionHeading section={section} />
      <FlashList
        ref={listRef}
        accessibilityLabel={`${section.title} 가로 목록`}
        data={reviews}
        extraData={`${viewerUserId ?? "guest"}|${[...recentlyViewedReviewIds].join(":")}|${[
          ...videoPreview.activePreviewReviewIds
        ].join(":")}|${[...videoPreview.mountedPreviewReviewIds].join(":")}|${
          initialMediaCohort.revealed ? "media-ready" : "media-preparing"
        }`}
        keyExtractor={(review) => review.id}
        getItemType={getReviewTileItemType}
        renderItem={renderRailReview}
        ItemSeparatorComponent={RailItemSeparator}
        contentContainerStyle={styles.railList}
        decelerationRate="fast"
        drawDistance={cardWidth * 3}
        horizontal
        onScroll={(event) => {
          const nextOffset = Math.max(0, event.nativeEvent.contentOffset.x);
          const previousOffset = railScrollOffsetRef.current;
          if (nextOffset > previousOffset) {
            videoPreview.updatePrewarmDirection("forward");
          } else if (nextOffset < previousOffset) {
            videoPreview.updatePrewarmDirection("backward");
          }
          railScrollOffsetRef.current = nextOffset;
        }}
        scrollEventThrottle={32}
        viewabilityConfigCallbackPairs={railViewabilityConfigCallbackPairs}
        showsHorizontalScrollIndicator={false}
        snapToInterval={cardWidth + 10}
        style={{ height: cardWidth * (4 / 3) + 104 }}
      />
    </View>
  );
}

function RailItemSeparator() {
  return <View style={styles.railItemSeparator} />;
}

function HomeReviewRailCard({
  review,
  width,
  viewerUserId,
  recentlyViewed,
  videoPreviewActive,
  videoPreviewMounted,
  onMediaReady,
  onPress
}: {
  review: ReviewSummary;
  width: number;
  viewerUserId?: string | null;
  recentlyViewed: boolean;
  videoPreviewActive: boolean;
  videoPreviewMounted: boolean;
  onMediaReady?: (reviewId: string) => void;
  onPress: () => void;
}) {
  const theme = useShoplyTheme();
  const primaryMedia = review.media[0];
  const mediaDescriptor = getReviewTileMediaDescriptor(review);
  const mediaType = mediaDescriptor.kind;
  const detailVideoUrl = mediaType === "video" ? (primaryMedia?.url ?? review.mediaUrl) : undefined;
  const videoUrl =
    mediaType === "video" ? (primaryMedia?.previewVideoUrl ?? detailVideoUrl) : undefined;
  const imageUrl = mediaDescriptor.imageUrl;
  const viewerIsAuthor = Boolean(viewerUserId && review.authorId === viewerUserId);
  const showOwnerVerificationStatus =
    viewerIsAuthor && review.purchaseVerifiedStatus !== "verified";
  const shouldRenderVideoTile = mediaType === "video" && Boolean(videoUrl);
  const [terminalMediaIdentity, setTerminalMediaIdentity] = useState<string | null>(null);
  const markMediaReady = useCallback(() => {
    setTerminalMediaIdentity(mediaDescriptor.identity);
  }, [mediaDescriptor.identity]);

  useEffect(() => {
    if (!shouldRenderVideoTile && !imageUrl) markMediaReady();
  }, [imageUrl, markMediaReady, shouldRenderVideoTile]);

  useEffect(() => {
    if (terminalMediaIdentity === mediaDescriptor.identity) {
      onMediaReady?.(review.id);
    }
  }, [mediaDescriptor.identity, onMediaReady, review.id, terminalMediaIdentity]);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${review.productName} 리뷰 보기${recentlyViewed ? ", 방금 본 리뷰" : ""}`}
      onPress={onPress}
      style={({ pressed }) => [styles.railCard, { width, opacity: pressed ? 0.82 : 1 }]}
    >
      <View
        style={[
          styles.railMedia,
          {
            backgroundColor: theme.semantic.color.surfaceMuted,
            borderRadius: theme.semantic.radius.sm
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
            onMediaReady={markMediaReady}
          />
        ) : imageUrl ? (
          <ExpoImage
            source={{ uri: imageUrl }}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
            cachePolicy="memory-disk"
            recyclingKey={mediaDescriptor.identity}
            enableLiveTextInteraction={false}
            onDisplay={markMediaReady}
            onError={markMediaReady}
          />
        ) : (
          <View style={styles.railMediaFallback}>
            <ImageIcon size={22} color={theme.semantic.color.textMuted} />
          </View>
        )}
        {mediaType === "video" ? (
          <View style={styles.railVideoBadge}>
            <Play size={13} color="white" fill="white" />
          </View>
        ) : null}
        {showOwnerVerificationStatus ? (
          <PurchaseVerificationBadge
            status={review.purchaseVerifiedStatus}
            viewerIsAuthor
            inverse
            style={styles.railVerificationBadge}
          />
        ) : null}
        {recentlyViewed ? <RecentlyViewedReviewOverlay /> : null}
      </View>
      <View style={styles.railCardCopy}>
        <ShoplyText variant="labelMd" numberOfLines={1}>
          {review.productName}
        </ShoplyText>
        <View style={styles.railPurchaseLine}>
          {review.price > 0 ? (
            <ShoplyText
              variant="caption"
              color="textMuted"
              numberOfLines={1}
              style={styles.railPurchaseText}
            >
              구매 당시 {formatWon(review.price)}
            </ShoplyText>
          ) : review.brandName ? (
            <ShoplyText
              variant="caption"
              color="textMuted"
              numberOfLines={1}
              style={styles.railPurchaseText}
            >
              {review.brandName}
            </ShoplyText>
          ) : null}
          {review.purchaseVerifiedStatus === "verified" ? (
            <PurchaseVerificationBadge status={review.purchaseVerifiedStatus} />
          ) : null}
          <DisclosureBadge state={review.disclosureState} compact />
        </View>
        {review.recommendation ? (
          <ShoplyText variant="caption" color="primary" numberOfLines={1}>
            {review.recommendation.reasonLabel}
          </ShoplyText>
        ) : null}
      </View>
    </Pressable>
  );
}

function SponsorPlaceholder() {
  const { width } = useWindowDimensions();
  const reviewTileWidth = Math.max(0, (width - 12) / 2 - 8);
  const reviewRowHeight = reviewTileWidth * (4 / 3) + 58;

  return (
    <View
      accessibilityLabel="Sponsored content"
      style={[styles.sponsorSlot, { minHeight: reviewRowHeight }]}
    >
      <ShoplyText variant="caption" color="textMuted" style={styles.sponsorEyebrow}>
        SPONSORED
      </ShoplyText>
    </View>
  );
}

function HomeReviewRailReserve() {
  const { width } = useWindowDimensions();
  const cardWidth = Math.min(176, Math.max(138, Math.round(width * 0.44)));

  return (
    <View
      accessibilityLabel="추천 리뷰 준비 중"
      style={[styles.railReserve, { minHeight: cardWidth * (4 / 3) + 158 }]}
    />
  );
}

function HomeRailSkeleton({ showHeading = false }: { showHeading?: boolean }) {
  const { width } = useWindowDimensions();
  const cardWidth = Math.min(176, Math.max(138, Math.round(width * 0.44)));

  return (
    <View
      style={showHeading ? styles.fullWidthSection : styles.railContentSection}
      accessibilityLabel="추천 리뷰 불러오는 중"
    >
      {showHeading ? (
        <View style={styles.railHeading}>
          <Skeleton width={132} height={20} radius={7} />
          <Skeleton width={196} height={12} radius={6} />
        </View>
      ) : null}
      <ScrollView
        horizontal
        scrollEnabled={false}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.railSkeletonList}
      >
        {[0, 1].map((index) => (
          <View key={index} style={[styles.railCard, { width: cardWidth }]}>
            <Skeleton width={cardWidth} height={cardWidth * (4 / 3)} radius={10} />
            <View style={styles.railSkeletonCopy}>
              <Skeleton width={cardWidth * 0.72} height={14} radius={6} />
              <Skeleton width={cardWidth * 0.5} height={12} radius={6} />
              <Skeleton width={cardWidth * 0.34} height={18} radius={9} />
            </View>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

function HomeRailRetry({ onRetry }: { onRetry: () => void }) {
  return (
    <View style={[styles.railContentSection, styles.railRetry]}>
      <ShoplyText variant="bodyMd" color="textMuted">
        추천 목록을 불러오지 못했어요.
      </ShoplyText>
      <Button label="다시 시도" variant="tertiary" onPress={onRetry} />
    </View>
  );
}

function sameStringSet(left: ReadonlySet<string>, right: ReadonlySet<string>) {
  return left.size === right.size && [...left].every((value) => right.has(value));
}

function sameStringArray(left: readonly string[] | undefined, right: readonly string[]) {
  return Boolean(
    left && left.length === right.length && left.every((value, index) => value === right[index])
  );
}

function createFeedRefreshSeed() {
  return `home-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function StatePanel({
  title,
  body,
  actionLabel,
  onAction
}: {
  title: string;
  body: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <View style={styles.empty}>
      <ShoplyText variant="titleMd" align="center">
        {title}
      </ShoplyText>
      <ShoplyText variant="bodyMd" color="textMuted" align="center">
        {body}
      </ShoplyText>
      {actionLabel && onAction ? (
        <Button label={actionLabel} variant="secondary" onPress={onAction} />
      ) : null}
    </View>
  );
}

function CategoryChipSkeletons() {
  return (
    <View style={styles.categorySkeletons} accessibilityLabel="카테고리 불러오는 중">
      {CATEGORY_CHIP_SKELETON_WIDTHS.map((width, index) => (
        <Skeleton key={`${width}-${index}`} width={width} height={36} radius={18} />
      ))}
    </View>
  );
}

function HomeReviewGridSkeleton() {
  return (
    <View
      accessible
      accessibilityLabel="리뷰 불러오는 중"
      accessibilityRole="progressbar"
      style={styles.reviewGridSkeleton}
    >
      {Array.from({ length: 6 }, (_, index) => (
        <View key={index} style={styles.reviewGridSkeletonTile}>
          <View style={styles.reviewGridSkeletonMedia}>
            <Skeleton height="100%" radius={8} />
          </View>
          <View style={styles.reviewGridSkeletonCopy}>
            <Skeleton width="78%" height={14} radius={6} />
            <Skeleton width="52%" height={12} radius={6} />
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  brandRow: {
    alignItems: "flex-start"
  },
  headerWrap: {
    gap: 6,
    paddingBottom: 10,
    paddingHorizontal: 10,
    paddingTop: 8
  },
  chips: {
    gap: 8,
    paddingRight: 10
  },
  categorySkeletons: {
    flexDirection: "row",
    gap: 8
  },
  listContent: {
    paddingBottom: 112,
    paddingHorizontal: 6
  },
  footerSpacer: {
    alignItems: "center",
    minHeight: 42,
    justifyContent: "center"
  },
  paginationRetry: {
    alignItems: "center",
    gap: 8,
    paddingVertical: 12
  },
  feedItemGate: {
    flex: 1,
    minWidth: 0
  },
  homeFilterSkeletonOverlay: {
    bottom: 0,
    left: 0,
    position: "absolute",
    right: 0,
    zIndex: 3
  },
  empty: {
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 24,
    paddingVertical: 40
  },
  fullWidthSection: {
    marginHorizontal: -6,
    paddingVertical: 18
  },
  railHeading: {
    gap: 3,
    paddingBottom: 12,
    paddingHorizontal: 12
  },
  railInlineHeading: {
    paddingTop: 18
  },
  railContentSection: {
    marginHorizontal: -6,
    paddingBottom: 8
  },
  railReserve: {
    marginHorizontal: -6
  },
  railWarmSentinel: {
    height: 12,
    marginHorizontal: -6
  },
  railList: {
    paddingHorizontal: 12,
    paddingRight: 28
  },
  railSkeletonList: {
    flexDirection: "row",
    gap: 10,
    overflow: "hidden",
    paddingHorizontal: 12,
    paddingRight: 28
  },
  railSkeletonCopy: {
    alignItems: "flex-start",
    gap: 6,
    minHeight: 58,
    paddingHorizontal: 2
  },
  railItemSeparator: {
    width: 10
  },
  railCard: {
    gap: 8
  },
  railMedia: {
    aspectRatio: 3 / 4,
    flexShrink: 0,
    overflow: "hidden",
    position: "relative",
    width: "100%"
  },
  railMediaFallback: {
    alignItems: "center",
    flex: 1,
    justifyContent: "center"
  },
  railVideoBadge: {
    alignItems: "center",
    backgroundColor: "rgba(5, 5, 7, 0.52)",
    borderRadius: 999,
    height: 28,
    justifyContent: "center",
    position: "absolute",
    right: 8,
    top: 8,
    width: 28
  },
  railVerificationBadge: {
    bottom: 8,
    left: 8,
    maxWidth: "84%",
    position: "absolute"
  },
  railCardCopy: {
    alignItems: "flex-start",
    gap: 4,
    paddingHorizontal: 2
  },
  railPurchaseLine: {
    alignItems: "center",
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 5
  },
  railPurchaseText: {
    flexShrink: 1
  },
  sponsorSlot: {
    alignItems: "center",
    justifyContent: "center",
    marginVertical: 28,
    paddingHorizontal: 24
  },
  sponsorEyebrow: {
    letterSpacing: 1.2
  },
  railRetry: {
    alignItems: "center",
    gap: 10,
    justifyContent: "center",
    minHeight: 220
  },
  reviewGridSkeleton: {
    flexDirection: "row",
    flexWrap: "wrap"
  },
  reviewGridSkeletonCopy: {
    gap: 6,
    minHeight: 53,
    paddingHorizontal: 2,
    paddingTop: 8
  },
  reviewGridSkeletonMedia: {
    aspectRatio: 3 / 4,
    width: "100%"
  },
  reviewGridSkeletonTile: {
    padding: 4,
    width: "50%"
  }
});
