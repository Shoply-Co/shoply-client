import { FlashList, type FlashListRef, type ViewToken } from "@shopify/flash-list";
import { router, useIsFocused, useLocalSearchParams } from "expo-router";
import { ArrowLeft, SlidersHorizontal, X } from "lucide-react-native";
import type { ReactNode } from "react";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { NativeScrollEvent, NativeSyntheticEvent } from "react-native";
import { Modal, Pressable, StyleSheet, View } from "react-native";
import { useSharedValue } from "react-native-reanimated";
import { Button, Chip, ShoplyText, Skeleton, useShoplyTheme } from "@shoply/design-system";
import { useSession } from "@/app/providers/session-provider";
import {
  getReviewTileDatasetIdentity,
  getReviewTileItemType,
  ReviewTile,
  useMyActivityReviews,
  useReviewListFilterSkeleton,
  useReviewTileCohortReadiness,
  useReviewTileVideoPreview,
  useReviewTileViewabilityRefresh
} from "@/entities/review";
import type { ReviewSummary } from "@/entities/review";
import {
  useRecentlyViewedReviewIds,
  useRecentlyViewedReviews
} from "@/features/review-recently-viewed";
import { goBackOrReplace } from "@/shared/lib/navigation";
import { AdaptiveStickyHeader } from "@/shared/ui/adaptive-sticky-header";
import { buildActivityMonthGridItems, type ActivityGridItem } from "./lib/activity-month-groups";
import {
  resolveActivityScrollDirection,
  type ActivityScrollDirection
} from "./lib/scroll-direction";

const activityTabs = [
  { id: "viewed", label: "방금 본" },
  { id: "saved", label: "보관함" },
  { id: "liked", label: "좋아요" }
] as const;

const contentScopes = [
  { id: "all", label: "전체" },
  { id: "review", label: "리뷰" },
  { id: "shopi", label: "쇼피" },
  { id: "linking", label: "링킹" }
] as const;

const sortOptions = [
  { id: "recent", label: "최신순" },
  { id: "likes", label: "좋아요순" },
  { id: "linkClicks", label: "링크클릭순" }
] as const;

type ActivityTab = (typeof activityTabs)[number]["id"];
type ContentScope = (typeof contentScopes)[number]["id"];
type SortOption = (typeof sortOptions)[number]["id"];
const ACTIVITY_INITIAL_MEDIA_COHORT_COUNT = 12;
const ACTIVITY_FILTER_MEDIA_COHORT_COUNT = 9;
const ACTIVITY_FILTER_MEDIA_TIMEOUT_MS = 900;
const ACTIVITY_FILTER_SKELETON_MINIMUM_MS = 320;

export function MyActivityPage() {
  const theme = useShoplyTheme();
  const screenIsFocused = useIsFocused();
  const scrollY = useSharedValue(0);
  const params = useLocalSearchParams<{ type?: string }>();
  const { user } = useSession();
  const listRef = useRef<FlashListRef<ActivityGridItem>>(null);
  const scrollOffsetRef = useRef(0);
  const reportedScrollDirectionRef = useRef<ActivityScrollDirection | null>(null);
  const [activityType, setActivityType] = useState<ActivityTab>(normalizeActivityType(params.type));
  const [contentScope, setContentScope] = useState<ContentScope>("all");
  const [sortBy, setSortBy] = useState<SortOption>("recent");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [draftActivityType, setDraftActivityType] = useState<ActivityTab>("viewed");
  const [draftContentScope, setDraftContentScope] = useState<ContentScope>("all");
  const [draftSortBy, setDraftSortBy] = useState<SortOption>("recent");
  const activeFilterCount =
    Number(activityType !== "viewed") +
    Number(contentScope !== "all") +
    Number(sortBy !== "recent");

  useEffect(() => {
    setActivityType(normalizeActivityType(params.type));
  }, [params.type]);

  const recentlyViewedReviews = useRecentlyViewedReviews(user?.id);
  const recentlyViewedReviewIds = useRecentlyViewedReviewIds(user?.id);
  const reviewsQuery = useMyActivityReviews(
    activityType,
    Boolean(user && activityType !== "viewed")
  );

  const reviews = activityType === "viewed" ? recentlyViewedReviews : (reviewsQuery.data ?? []);
  const showActivityQuerySkeleton =
    Boolean(user) &&
    activityType !== "viewed" &&
    (reviewsQuery.isPending || reviewsQuery.isPlaceholderData);
  const displayedReviews = useMemo(
    () =>
      sortReviews(
        reviews.filter((review) => {
          if (contentScope === "shopi") return false;
          if (contentScope === "linking") return review.hasLinks;
          return true;
        }),
        sortBy
      ),
    [contentScope, reviews, sortBy]
  );
  const activityItems = useMemo(
    () => buildActivityMonthGridItems(displayedReviews),
    [displayedReviews]
  );
  const transitionMedia = useReviewTileCohortReadiness({
    enabled:
      screenIsFocused && !filtersOpen && !showActivityQuerySkeleton && displayedReviews.length > 0,
    initialItemCount: ACTIVITY_FILTER_MEDIA_COHORT_COUNT,
    reviews: displayedReviews,
    timeoutMs: ACTIVITY_FILTER_MEDIA_TIMEOUT_MS
  });
  const activityFilterTransitionKey = `${activityType}|${contentScope}|${sortBy}`;
  const filterTransitioning = useReviewListFilterSkeleton(activityFilterTransitionKey, {
    minimumDurationMs: ACTIVITY_FILTER_SKELETON_MINIMUM_MS,
    ready: !showActivityQuerySkeleton && transitionMedia.revealed
  });
  const showActivityFilterSkeleton =
    Boolean(user) && !showActivityQuerySkeleton && filterTransitioning;
  const reviewIndexById = useMemo(
    () => new Map(displayedReviews.map((review, index) => [review.id, index])),
    [displayedReviews]
  );
  const videoPreview = useReviewTileVideoPreview({
    enabled: screenIsFocused && !filtersOpen && !showActivityQuerySkeleton && !filterTransitioning,
    mountEnabled: screenIsFocused,
    initialMountItemCount: ACTIVITY_INITIAL_MEDIA_COHORT_COUNT,
    reviews: displayedReviews,
    prewarmItemCount: filtersOpen ? 0 : 3
  });
  const previewDataIdentity = useMemo(
    () => getReviewTileDatasetIdentity(displayedReviews),
    [displayedReviews]
  );
  useReviewTileViewabilityRefresh(listRef, previewDataIdentity, videoPreview.resetViewableItems);
  const onViewableItemsChanged = useCallback(
    ({ viewableItems }: { viewableItems: ViewToken<ActivityGridItem>[] }) => {
      const reviewTokens: ViewToken<ReviewSummary>[] = [];
      for (const token of viewableItems) {
        if (token.item.kind !== "review") continue;
        reviewTokens.push({
          ...token,
          index: reviewIndexById.get(token.item.review.id) ?? null,
          item: token.item.review
        });
      }
      videoPreview.onViewableItemsChanged({ viewableItems: reviewTokens });
    },
    [reviewIndexById, videoPreview.onViewableItemsChanged]
  );
  useEffect(() => {
    reportedScrollDirectionRef.current = null;
  }, [previewDataIdentity]);
  const updatePrewarmDirection = videoPreview.updatePrewarmDirection;
  const onScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const rawOffset = event.nativeEvent.contentOffset.y;
      const nextOffset = Math.max(0, rawOffset);
      const nextDirection = resolveActivityScrollDirection(
        scrollOffsetRef.current,
        nextOffset,
        reportedScrollDirectionRef.current
      );
      if (nextDirection) {
        reportedScrollDirectionRef.current = nextDirection;
        updatePrewarmDirection(nextDirection);
      }
      scrollOffsetRef.current = nextOffset;
      scrollY.value = rawOffset;
    },
    [scrollY, updatePrewarmDirection]
  );

  const openFilters = () => {
    setDraftActivityType(activityType);
    setDraftContentScope(contentScope);
    setDraftSortBy(sortBy);
    setFiltersOpen(true);
  };

  const closeFilters = () => {
    setFiltersOpen(false);
  };

  const resetDraftFilters = () => {
    setDraftActivityType("viewed");
    setDraftContentScope("all");
    setDraftSortBy("recent");
  };

  const applyDraftFilters = () => {
    setActivityType(draftActivityType);
    setContentScope(draftContentScope);
    setSortBy(draftSortBy);
    setFiltersOpen(false);
  };

  useLayoutEffect(() => {
    listRef.current?.scrollToOffset({ offset: 0, animated: false });
    scrollOffsetRef.current = 0;
    scrollY.value = 0;
  }, [activityFilterTransitionKey, scrollY]);

  return (
    <View style={{ flex: 1, backgroundColor: theme.semantic.color.background }}>
      <AdaptiveStickyHeader includeTopInset scrollY={scrollY} style={styles.stickyHeader}>
        <View style={styles.topBar}>
          <IconButton
            accessibilityLabel="뒤로 가기"
            onPress={() => goBackOrReplace()}
            icon={<ArrowLeft size={22} color={theme.semantic.color.text} />}
          />
          <ShoplyText variant="titleLg" style={{ flex: 1 }}>
            활동 목록
          </ShoplyText>
          <Button
            size="icon"
            variant={activeFilterCount ? "primary" : "secondary"}
            accessibilityLabel="활동 필터 열기"
            onPress={openFilters}
            icon={
              <SlidersHorizontal
                size={19}
                color={activeFilterCount ? "white" : theme.semantic.color.primary}
              />
            }
          />
        </View>
      </AdaptiveStickyHeader>
      <View style={styles.listStage}>
        <FlashList
          ref={listRef}
          data={user && !showActivityQuerySkeleton ? activityItems : []}
          numColumns={3}
          extraData={`${user?.id ?? "guest"}|${activityType}|${[...recentlyViewedReviewIds].join(
            ":"
          )}|${[...videoPreview.activePreviewReviewIds].join(":")}|${[
            ...videoPreview.mountedPreviewReviewIds
          ].join(":")}|${filterTransitioning ? "filter-hidden" : "filter-visible"}|${
            transitionMedia.revealed ? "media-ready" : "media-preparing"
          }`}
          keyExtractor={(item) => item.id}
          getItemType={(item) =>
            item.kind === "month" ? "activity-month" : getReviewTileItemType(item.review)
          }
          overrideItemLayout={(layout, item) => {
            layout.span = item.kind === "month" ? 3 : 1;
          }}
          maintainVisibleContentPosition={{ disabled: true }}
          viewabilityConfig={videoPreview.viewabilityConfig}
          onViewableItemsChanged={onViewableItemsChanged}
          onScroll={onScroll}
          scrollEventThrottle={32}
          renderItem={({ item }) => (
            <View
              accessibilityElementsHidden={filterTransitioning}
              importantForAccessibility={filterTransitioning ? "no-hide-descendants" : "auto"}
              pointerEvents={filterTransitioning ? "none" : "auto"}
              style={styles.filterTransitionItem}
            >
              {item.kind === "month" ? (
                <View style={styles.monthHeading}>
                  <ShoplyText accessibilityRole="header" variant="titleMd">
                    {item.label}
                  </ShoplyText>
                </View>
              ) : (
                <ReviewTile
                  review={item.review}
                  columns={3}
                  viewerUserId={user?.id}
                  recentlyViewed={recentlyViewedReviewIds.has(item.review.id)}
                  videoPreviewActive={videoPreview.activePreviewReviewIds.has(item.review.id)}
                  videoPreviewMounted={videoPreview.mountedPreviewReviewIds.has(item.review.id)}
                  onMediaReady={transitionMedia.markReviewMediaTerminal}
                  onPress={() =>
                    router.push({
                      pathname: "/review/[reviewId]",
                      params: { reviewId: item.review.id }
                    })
                  }
                />
              )}
            </View>
          )}
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={
            !user ? (
              <StatePanel
                title="로그인이 필요해요"
                body="로그인 후 활동 목록을 확인할 수 있어요."
                actionLabel="로그인"
                onAction={() => router.push("/login")}
              />
            ) : showActivityQuerySkeleton ? (
              <ActivityGridSkeleton />
            ) : filterTransitioning ? null : activityType !== "viewed" && reviewsQuery.isError ? (
              <StatePanel
                title="활동 목록을 불러오지 못했어요"
                body="잠시 후 다시 시도해주세요."
                actionLabel="다시 시도"
                onAction={() => {
                  void reviewsQuery.refetch();
                }}
              />
            ) : (
              <StatePanel
                title="표시할 게시글이 없어요"
                body={
                  activityType === "viewed"
                    ? "이번 앱 사용 중 상세에서 확인한 리뷰가 여기에 모여요."
                    : "선택한 조건에 맞는 활동 게시글이 없습니다."
                }
              />
            )
          }
        />
        {showActivityFilterSkeleton ? (
          <View
            accessible
            accessibilityLabel="활동 목록 불러오는 중"
            accessibilityLiveRegion="polite"
            accessibilityRole="progressbar"
            pointerEvents="box-only"
            style={[
              styles.filterTransitionOverlay,
              { backgroundColor: theme.semantic.color.background }
            ]}
          >
            <ActivityGridSkeleton />
          </View>
        ) : null}
      </View>

      <Modal visible={filtersOpen} transparent animationType="fade" onRequestClose={closeFilters}>
        <Pressable style={styles.modalBackdrop} onPress={closeFilters} />
        <View
          style={[
            styles.sheet,
            { backgroundColor: theme.semantic.color.surface },
            theme.semantic.shadow.overlay
          ]}
        >
          <View style={styles.sheetHeader}>
            <ShoplyText variant="titleMd">필터</ShoplyText>
            <Button
              size="icon"
              variant="tertiary"
              accessibilityLabel="활동 필터 닫기"
              onPress={closeFilters}
              icon={<X size={18} color={theme.semantic.color.text} />}
            />
          </View>
          <FilterGroup title="콘텐츠">
            {contentScopes.map((item) => (
              <Chip
                key={item.id}
                label={item.label}
                selected={draftContentScope === item.id}
                onPress={() => setDraftContentScope(item.id)}
              />
            ))}
          </FilterGroup>
          <FilterGroup title="활동">
            {activityTabs.map((item) => (
              <Chip
                key={item.id}
                label={item.label}
                selected={draftActivityType === item.id}
                onPress={() => setDraftActivityType(item.id)}
              />
            ))}
          </FilterGroup>
          <FilterGroup title="정렬">
            {sortOptions.map((item) => (
              <Chip
                key={item.id}
                label={item.label}
                selected={draftSortBy === item.id}
                onPress={() => setDraftSortBy(item.id)}
              />
            ))}
          </FilterGroup>
          <View style={styles.sheetActions}>
            <Button
              label="초기화"
              variant="tertiary"
              onPress={resetDraftFilters}
              style={{ flex: 1 }}
            />
            <Button label="필터 적용" onPress={applyDraftFilters} style={{ flex: 1 }} />
          </View>
        </View>
      </Modal>
    </View>
  );
}

function ActivityGridSkeleton() {
  return (
    <View style={styles.skeletonGrid} accessibilityLabel="활동 목록 불러오는 중">
      {Array.from({ length: 12 }, (_, index) => (
        <View key={index} style={styles.skeletonTile}>
          <Skeleton height="100%" radius={4} />
        </View>
      ))}
    </View>
  );
}

function IconButton({
  accessibilityLabel,
  icon,
  onPress
}: {
  accessibilityLabel: string;
  icon: ReactNode;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      hitSlop={10}
      onPress={onPress}
      style={({ pressed }) => [styles.iconButton, { opacity: pressed ? 0.68 : 1 }]}
    >
      {icon}
    </Pressable>
  );
}

function FilterGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.filterGroup}>
      <ShoplyText variant="labelMd">{title}</ShoplyText>
      <View style={styles.sheetChips}>{children}</View>
    </View>
  );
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
    <View style={styles.emptyPanel}>
      <ShoplyText variant="labelLg" align="center">
        {title}
      </ShoplyText>
      <ShoplyText variant="caption" color="textMuted" align="center">
        {body}
      </ShoplyText>
      {actionLabel && onAction ? (
        <Button label={actionLabel} variant="secondary" onPress={onAction} />
      ) : null}
    </View>
  );
}

function normalizeActivityType(value?: string): ActivityTab {
  return activityTabs.some((item) => item.id === value) ? (value as ActivityTab) : "viewed";
}

function sortReviews(reviews: ReviewSummary[], sortBy: SortOption) {
  const next = [...reviews];
  if (sortBy === "likes") return next.sort((a, b) => (b.likes ?? 0) - (a.likes ?? 0));
  if (sortBy === "linkClicks")
    return next.sort((a, b) => (b.linkClicks ?? 0) - (a.linkClicks ?? 0));
  return next.sort(
    (a, b) =>
      new Date(b.activityAt ?? b.publishedAt ?? 0).getTime() -
      new Date(a.activityAt ?? a.publishedAt ?? 0).getTime()
  );
}

const styles = StyleSheet.create({
  emptyPanel: {
    alignItems: "center",
    gap: 8,
    justifyContent: "center",
    minHeight: 420,
    padding: 32
  },
  filterGroup: {
    gap: 9
  },
  filterTransitionItem: {
    flex: 1,
    minWidth: 0
  },
  filterTransitionOverlay: {
    bottom: 0,
    left: 0,
    position: "absolute",
    right: 0,
    top: 0,
    zIndex: 4
  },
  iconButton: {
    alignItems: "center",
    height: 44,
    justifyContent: "center",
    width: 44
  },
  modalBackdrop: {
    backgroundColor: "rgba(5, 5, 7, 0.42)",
    bottom: 0,
    left: 0,
    position: "absolute",
    right: 0,
    top: 0
  },
  listContent: {
    paddingBottom: 120,
    paddingHorizontal: 6
  },
  listStage: {
    flex: 1
  },
  monthHeading: {
    justifyContent: "flex-end",
    minHeight: 56,
    paddingBottom: 10,
    paddingHorizontal: 4,
    paddingTop: 18
  },
  sheet: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    bottom: 0,
    gap: 18,
    left: 0,
    padding: 18,
    paddingBottom: 34,
    position: "absolute",
    right: 0
  },
  sheetChips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8
  },
  sheetActions: {
    flexDirection: "row",
    gap: 10
  },
  sheetHeader: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between"
  },
  skeletonGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    paddingTop: 2
  },
  skeletonTile: {
    aspectRatio: 3 / 4,
    flexBasis: "32%",
    flexGrow: 1,
    margin: 1.5,
    overflow: "hidden"
  },
  stickyHeader: {
    paddingVertical: 2
  },
  topBar: {
    alignItems: "center",
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 10
  }
});
