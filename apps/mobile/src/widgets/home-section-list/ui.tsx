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
  ReviewTile,
  ReviewVideoTileSurface,
  setReviewDetailFeedContext,
  type ReviewSummary,
  useHomeReviews,
  useHomeSection,
  useReviewTileVideoPreview,
  useReviewTileViewabilityRefresh,
  useReviewActivityState
} from "@/entities/review";
import { useSession } from "@/app/providers/session-provider";
import { ShoplyHomeWordmark } from "@/shared/ui/brand";
import { useScrollResponsiveChrome } from "@/shared/ui/scroll-responsive-chrome";
import { captureActionEventsQuietly } from "@/features/event-capture";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { formatWon } from "@/shared/lib/money";
import type { HomeSection } from "@/shared/api/generated/shoply";
import { createHomeSectionPlacements } from "./lib/home-section-placements";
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
const HOME_INITIAL_REVIEW_COUNT = 8;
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
  const navigation = useNavigation<any>();
  const listRef = useRef<FlashListRef<HomeFeedItem>>(null);
  const pendingScrollTopRef = useRef(false);
  const feedScrollOffsetRef = useRef(0);
  const impressedReviewIdsRef = useRef(new Set<string>());
  const [selectedCategoryId, setSelectedCategoryId] = useState("recommended");
  const [refreshSeedsByCategory, setRefreshSeedsByCategory] = useState<Record<string, string>>(
    () => ({
      recommended: DEFAULT_HOME_REVIEWS_REFRESH_SEED
    })
  );
  const categoryQuery = useReviewCategoryTree();
  const categoryOptions = categoryQuery.data ?? [];
  const activityQuery = useReviewActivityState(Boolean(user));
  const [pullRefreshing, setPullRefreshing] = useState(false);
  const [activeReviewRailSectionIds, setActiveReviewRailSectionIds] = useState<ReadonlySet<string>>(
    new Set()
  );
  const [warmHomeSectionIds, setWarmHomeSectionIds] = useState<ReadonlySet<string>>(new Set());
  const [activatedHomeSectionIds, setActivatedHomeSectionIds] = useState<ReadonlySet<string>>(
    new Set()
  );
  const pullRefreshSawFetchRef = useRef(false);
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
  const selectedCategory =
    categoryTabs.find((item) => item.id === selectedCategoryId) ?? categoryTabs[0];
  const refreshSeed =
    refreshSeedsByCategory[selectedCategory.id] ?? refreshSeedsByCategory.recommended ?? "stable";
  const {
    data: serverReviews,
    isError,
    isFetching,
    isPending,
    isPlaceholderData,
    isFetchingNextPage,
    hasNextPage,
    fetchNextPage,
    refetch
  } = useHomeReviews(selectedCategory.serverId, refreshSeed, user?.id);
  const reviews = serverReviews ?? [];
  const showGridSkeleton =
    isPending || (isPlaceholderData && !pullRefreshing && !isFetchingNextPage);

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
      return;
    }
    if (isFetching && !isFetchingNextPage) {
      pullRefreshSawFetchRef.current = true;
      return;
    }
    if (pullRefreshSawFetchRef.current) {
      setPullRefreshing(false);
      pullRefreshSawFetchRef.current = false;
    }
  }, [isFetching, isFetchingNextPage, pullRefreshing]);

  const displayedReviews = useMemo(
    () =>
      reviews.map((review) => ({
        ...review,
        viewerActivity: activityQuery.data?.[review.id]
      })),
    [activityQuery.data, reviews]
  );
  const videoPreview = useReviewTileVideoPreview({
    enabled: screenIsFocused,
    preserveVisibleRangeWhenEmpty: true,
    reviews: displayedReviews,
    prewarmItemCount: 2
  });
  const previewDataIdentity = useMemo(
    () => getReviewTileDatasetIdentity(displayedReviews),
    [displayedReviews]
  );
  useReviewTileViewabilityRefresh(listRef, previewDataIdentity, videoPreview.resetViewableItems);
  const railExcludedReviewIds = useMemo(
    () => displayedReviews.slice(0, HOME_INITIAL_REVIEW_COUNT).map((review) => review.id),
    [displayedReviews]
  );

  const feedItems = useMemo<HomeFeedItem[]>(() => {
    const placements = createHomeSectionPlacements(HOME_LAZY_SECTIONS, displayedReviews.length);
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
    return items;
  }, [displayedReviews]);
  const reviewRailMediaHeight =
    Math.min(176, Math.max(138, Math.round(windowWidth * 0.44))) * (4 / 3);
  const reviewRailLayoutEntries = useMemo(
    () =>
      feedItems.flatMap((item, index) =>
        item.type === "home-section" &&
        (item.section.key === "hot-reviews" || item.section.key === "monthly-category")
          ? [{ id: item.id, index, mediaHeight: reviewRailMediaHeight }]
          : []
      ),
    [feedItems, reviewRailMediaHeight]
  );
  const updateActiveReviewRails = useCallback(
    (absoluteScrollOffset?: number) => {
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
    [reviewRailLayoutEntries]
  );

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      updateActiveReviewRails();
    });
    return () => cancelAnimationFrame(frame);
  }, [updateActiveReviewRails]);

  const onViewableSectionsChanged = useCallback(
    (info: { viewableItems: ViewToken<HomeFeedItem>[] }) => {
      const nextWarmSectionIds = new Set(
        info.viewableItems.flatMap((token) => {
          if (!token.isViewable) return [];
          if (token.item.type === "home-section") return [token.item.id];
          if (
            token.item.type === "home-section-heading" ||
            token.item.type === "home-section-warm-sentinel"
          ) {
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
    [updateActiveReviewRails]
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
    [selectedCategory.serverId]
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
    if (categoryId === selectedCategory.id) {
      scrollToFeedTop(true);
      return;
    }
    impressedReviewIdsRef.current.clear();
    setActiveReviewRailSectionIds(new Set());
    setWarmHomeSectionIds(new Set());
    setActivatedHomeSectionIds(new Set());
    setSelectedCategoryId(categoryId);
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
        )}`}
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
          <View style={[styles.headerWrap, { paddingTop: insets.top + 8 }]}>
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
                  onPress={() => selectCategory(item.id)}
                  style={{ borderRadius: theme.semantic.radius.lg }}
                />
              ))}
              {categoryQuery.isPending ? <CategoryChipSkeletons /> : null}
            </ScrollView>
          </View>
        }
        ListFooterComponent={
          isError && !displayedReviews.length ? (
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
              {isFetchingNextPage ? (
                <ActivityIndicator color={theme.semantic.color.primary} />
              ) : null}
            </View>
          ) : null
        }
        renderItem={({ item }) =>
          item.type === "review" ? (
            <ReviewTile
              review={item.review}
              columns={2}
              viewerUserId={user?.id}
              videoPreviewActive={videoPreview.activePreviewReviewIds.has(item.review.id)}
              videoPreviewMounted={videoPreview.mountedPreviewReviewIds.has(item.review.id)}
              onPress={() => openReviewDetail(item.review.id, item.reviewIndex)}
            />
          ) : item.type === "home-section-heading" ? (
            <HomeSectionHeading section={item.section} />
          ) : item.type === "home-section-warm-sentinel" ? (
            <View style={styles.railWarmSentinel} />
          ) : (
            <HomeMixedSection
              active={screenIsFocused && activeReviewRailSectionIds.has(item.id)}
              warm={
                screenIsFocused &&
                (warmHomeSectionIds.has(item.id) || activeReviewRailSectionIds.has(item.id))
              }
              enabled={activatedHomeSectionIds.has(item.id)}
              section={item.section}
              categoryId={selectedCategory.serverId}
              viewerUserId={user?.id}
              refreshSeed={refreshSeed}
              excludedReviewIds={railExcludedReviewIds}
              renderDiscovery={renderDiscovery}
              onOpenReview={(reviewId, index, railReviews) =>
                openRailReviewDetail(reviewId, index, railReviews, item.id)
              }
            />
          )
        }
        ListEmptyComponent={
          showGridSkeleton || (isFetching && !displayedReviews.length) ? (
            <ReviewGridSkeleton columns={2} count={8} />
          ) : isError ? (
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
        refreshing={pullRefreshing}
        onRefresh={() => {
          pullRefreshSawFetchRef.current = false;
          setPullRefreshing(true);
          setRefreshSeedsByCategory((current) => ({
            ...current,
            [selectedCategory.id]: createFeedRefreshSeed()
          }));
        }}
        onEndReached={() => {
          if (hasNextPage && !isFetchingNextPage) {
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
    </View>
  );
}

function HomeSectionHeading({ section }: { section: HomeSection }) {
  return (
    <View style={styles.railHeadingSection}>
      <View style={styles.railHeading}>
        <ShoplyText variant="titleLg">{section.title}</ShoplyText>
        {section.subtitle ? (
          <ShoplyText variant="caption" color="textMuted" numberOfLines={1}>
            {section.subtitle}
          </ShoplyText>
        ) : null}
      </View>
    </View>
  );
}

function HomeMixedSection({
  active,
  warm,
  enabled,
  section,
  categoryId,
  viewerUserId,
  refreshSeed,
  excludedReviewIds,
  renderDiscovery,
  onOpenReview
}: {
  active: boolean;
  warm: boolean;
  enabled: boolean;
  section: HomeSection;
  categoryId?: string | null;
  viewerUserId?: string | null;
  refreshSeed?: string;
  excludedReviewIds: string[];
  renderDiscovery?: HomeSectionListProps["renderDiscovery"];
  onOpenReview: (reviewId: string, index: number, reviews: ReviewSummary[]) => void;
}) {
  const needsRemoteReviews = section.key === "hot-reviews" || section.key === "monthly-category";
  const sectionQuery = useHomeSection(
    section.key,
    categoryId,
    refreshSeed,
    excludedReviewIds,
    enabled && needsRemoteReviews
  );

  if (section.key === "sponsor-slot") {
    return <SponsorPlaceholder />;
  }
  if (section.key === "shoply-discovery") {
    if (!enabled) return <HomeRailSkeleton showHeading />;
    return renderDiscovery ? (
      <View style={styles.fullWidthSection}>{renderDiscovery({ categoryId })}</View>
    ) : null;
  }
  if (!enabled || sectionQuery.isPending) return <HomeRailSkeleton />;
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
  const reviews = sectionQuery.data?.reviews ?? [];
  if (!reviews.length) return null;
  return (
    <HomeReviewRail
      active={active}
      warm={warm}
      section={resolvedSection}
      reviews={reviews}
      viewerUserId={viewerUserId}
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
  onOpenReview
}: {
  active: boolean;
  warm: boolean;
  section: HomeSection;
  reviews: ReviewSummary[];
  viewerUserId?: string | null;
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
  const videoPreview = useReviewTileVideoPreview({
    enabled: active,
    mountEnabled: warm,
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
        videoPreviewActive={videoPreview.activePreviewReviewIds.has(item.id)}
        videoPreviewMounted={videoPreview.mountedPreviewReviewIds.has(item.id)}
        onPress={() => onOpenReview(item.id, index, reviews)}
      />
    ),
    [
      cardWidth,
      onOpenReview,
      reviews,
      viewerUserId,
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
      <FlashList
        ref={listRef}
        accessibilityLabel={`${section.title} 가로 목록`}
        data={reviews}
        extraData={`${viewerUserId ?? "guest"}|${[...videoPreview.activePreviewReviewIds].join(
          ":"
        )}|${[...videoPreview.mountedPreviewReviewIds].join(":")}`}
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
  videoPreviewActive,
  videoPreviewMounted,
  onPress
}: {
  review: ReviewSummary;
  width: number;
  viewerUserId?: string | null;
  videoPreviewActive: boolean;
  videoPreviewMounted: boolean;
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

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${review.productName} 리뷰 보기`}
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
        {mediaType === "video" && videoUrl ? (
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

function ReviewGridSkeleton({ columns, count }: { columns: 2 | 3; count: number }) {
  const theme = useShoplyTheme();
  return (
    <View style={styles.skeletonGrid}>
      {Array.from({ length: count }, (_, index) => (
        <View
          key={index}
          style={[
            styles.skeletonTile,
            {
              flexBasis: columns === 2 ? "46%" : "31%",
              margin: columns === 2 ? 4 : 1.5
            }
          ]}
        >
          <View style={styles.skeletonMedia}>
            <Skeleton height="100%" radius={columns === 2 ? theme.semantic.radius.sm : 4} />
          </View>
          {columns === 2 ? (
            <View style={styles.skeletonText}>
              <Skeleton width="78%" height={14} />
              <Skeleton width="52%" height={12} />
            </View>
          ) : null}
        </View>
      ))}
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
    height: 42,
    justifyContent: "center"
  },
  empty: {
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 24,
    paddingVertical: 40
  },
  skeletonGrid: {
    flexDirection: "row",
    flexWrap: "wrap"
  },
  skeletonText: {
    gap: 7,
    minHeight: 53,
    paddingHorizontal: 2,
    paddingTop: 8
  },
  skeletonTile: {
    flexGrow: 1
  },
  skeletonMedia: {
    aspectRatio: 3 / 4,
    overflow: "hidden"
  },
  fullWidthSection: {
    marginHorizontal: -6,
    paddingVertical: 18
  },
  railHeadingSection: {
    marginHorizontal: -6,
    paddingTop: 18
  },
  railHeading: {
    gap: 3,
    paddingBottom: 12,
    paddingHorizontal: 12
  },
  railContentSection: {
    marginHorizontal: -6,
    paddingBottom: 8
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
  }
});
