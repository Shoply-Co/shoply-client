import { FlashList, type FlashListRef } from "@shopify/flash-list";
import * as Haptics from "expo-haptics";
import { router, useIsFocused, useLocalSearchParams } from "expo-router";
import { ArrowLeft } from "lucide-react-native";
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Alert, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  Button,
  Chip,
  SearchField,
  ShoplyText,
  Skeleton,
  useShoplyTheme
} from "@shoply/design-system";
import { useSession } from "@/app/providers/session-provider";
import { useReviewCategoryTree, type CategoryOption } from "@/entities/catalog";
import { useMagazineIssue } from "@/entities/magazine";
import {
  getReviewTileDatasetIdentity,
  getReviewTileItemType,
  ReviewTile,
  useMyActivityReviews,
  useMyProfileReviews,
  useReviewListFilterSkeleton,
  useReviewTileCohortReadiness,
  useReviewTileVideoPreview,
  useReviewTileViewabilityRefresh,
  useSearchReviews,
  type ReviewSummary
} from "@/entities/review";
import { useFillMagazineSlot } from "@/features/magazine-edit";
import {
  useRecentlyViewedReviewIds,
  useRecentlyViewedReviews
} from "@/features/review-recently-viewed";
import { userFacingErrorMessage } from "@/shared/api/errors";
import { goBackOrReplace } from "@/shared/lib/navigation";
import { ReviewDetailViewer } from "@/widgets/review-detail-viewer";
import {
  filterMagazineReviewPickerReviews,
  type MagazineReviewPickerScope
} from "./lib/review-picker";

const pickerScopes: Array<{ id: MagazineReviewPickerScope; label: string }> = [
  { id: "viewed", label: "방금 본" },
  { id: "saved", label: "보관함" },
  { id: "liked", label: "좋아요" },
  { id: "mine", label: "내 리뷰" },
  { id: "all", label: "전체" }
];
const PICKER_INITIAL_MEDIA_COHORT_COUNT = 12;
const PICKER_FILTER_MEDIA_COHORT_COUNT = 9;
const PICKER_FILTER_MEDIA_TIMEOUT_MS = 900;

export function MagazineReviewPickerPage() {
  const { issueId, slotId } = useLocalSearchParams<{ issueId?: string; slotId?: string }>();
  const theme = useShoplyTheme();
  const { user } = useSession();
  const isFocused = useIsFocused();
  const listRef = useRef<FlashListRef<ReviewSummary>>(null);
  const [scope, setScope] = useState<MagazineReviewPickerScope>("all");
  const [query, setQuery] = useState("");
  const [submittedQuery, setSubmittedQuery] = useState("");
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);

  const issueQuery = useMagazineIssue(issueId);
  const categoryQuery = useReviewCategoryTree();
  const categoryOptions = categoryQuery.data ?? [];
  const recentlyViewedReviews = useRecentlyViewedReviews(user?.id);
  const recentlyViewedReviewIds = useRecentlyViewedReviewIds(user?.id);
  const savedQuery = useMyActivityReviews("saved", Boolean(user && scope === "saved"));
  const likedQuery = useMyActivityReviews("liked", Boolean(user && scope === "liked"));
  const mineQuery = useMyProfileReviews(user?.id, Boolean(user && scope === "mine"));
  const allQuery = useSearchReviews(
    {
      query: submittedQuery,
      categoryId: selectedCategoryId
    },
    `magazine-picker-${issueId ?? "missing"}`,
    { enabled: scope === "all", mediaOnly: true }
  );

  const categoryIds = useMemo(
    () => selectedCategoryIds(categoryOptions, selectedCategoryId),
    [categoryOptions, selectedCategoryId]
  );
  const excludedReviewIds = useMemo(() => {
    const ids = new Set<string>();
    for (const section of issueQuery.data?.sections ?? []) {
      for (const item of section.items) {
        if (item.id !== slotId && item.reviewId) ids.add(item.reviewId);
      }
    }
    return ids;
  }, [issueQuery.data?.sections, slotId]);
  const sourceReviews =
    scope === "viewed"
      ? recentlyViewedReviews
      : scope === "saved"
        ? (savedQuery.data ?? [])
        : scope === "liked"
          ? (likedQuery.data ?? [])
          : scope === "mine"
            ? (mineQuery.data ?? [])
            : (allQuery.data ?? []);
  const reviews = useMemo(
    () =>
      filterMagazineReviewPickerReviews(sourceReviews, {
        excludedReviewIds,
        query: scope === "all" ? "" : submittedQuery,
        categoryIds
      }),
    [categoryIds, excludedReviewIds, scope, sourceReviews, submittedQuery]
  );
  const showPickerQuerySkeleton =
    issueQuery.isPending ||
    (scope === "saved" && savedQuery.isPending) ||
    (scope === "liked" && likedQuery.isPending) ||
    (scope === "mine" && mineQuery.isPending) ||
    (scope === "all" && (allQuery.isPending || allQuery.isPlaceholderData));
  const transitionMedia = useReviewTileCohortReadiness({
    enabled: isFocused && !showPickerQuerySkeleton && reviews.length > 0,
    initialItemCount: PICKER_FILTER_MEDIA_COHORT_COUNT,
    reviews,
    timeoutMs: PICKER_FILTER_MEDIA_TIMEOUT_MS
  });
  const filterTransitionKey = `${scope}|${submittedQuery}|${selectedCategoryId ?? "all"}`;
  const filterTransitioning = useReviewListFilterSkeleton(filterTransitionKey, {
    ready: !showPickerQuerySkeleton && transitionMedia.revealed
  });
  const showPickerFilterSkeleton = !showPickerQuerySkeleton && filterTransitioning;
  const sourceError =
    issueQuery.isError ||
    (scope === "saved" && savedQuery.isError) ||
    (scope === "liked" && likedQuery.isError) ||
    (scope === "mine" && mineQuery.isError) ||
    (scope === "all" && allQuery.isError);
  const videoPreview = useReviewTileVideoPreview({
    enabled: isFocused && !showPickerQuerySkeleton && !filterTransitioning,
    mountEnabled: isFocused,
    initialMountItemCount: PICKER_INITIAL_MEDIA_COHORT_COUNT,
    reviews,
    prewarmItemCount: 3
  });
  const datasetIdentity = useMemo(() => getReviewTileDatasetIdentity(reviews), [reviews]);
  useReviewTileViewabilityRefresh(listRef, datasetIdentity, videoPreview.resetViewableItems);
  useLayoutEffect(() => {
    listRef.current?.scrollToOffset({ offset: 0, animated: false });
  }, [filterTransitionKey]);

  const closePicker = useCallback(() => {
    if (!issueId) {
      goBackOrReplace("/(tabs)/shoply");
      return;
    }
    goBackOrReplace({
      pathname: "/magazine/[issueId]/edit",
      params: { issueId }
    });
  }, [issueId]);

  const openPreview = useCallback(
    (reviewId: string) => {
      if (!issueId || !slotId) return;
      void Haptics.selectionAsync().catch(() => undefined);
      router.push({
        pathname: "/magazine/[issueId]/select-review/[reviewId]" as never,
        params: { issueId, slotId, reviewId } as never
      });
    },
    [issueId, slotId]
  );

  if (
    !issueId ||
    !slotId ||
    (issueQuery.data && (!issueQuery.data.isOwner || issueQuery.data.issueType !== "custom"))
  ) {
    return (
      <PickerState
        title="리뷰를 고를 수 없어요"
        body="에디션 소유자만 빈 지면에 리뷰를 추가할 수 있어요."
        actionLabel="에디션으로 돌아가기"
        onAction={closePicker}
      />
    );
  }

  return (
    <SafeAreaView
      edges={["top"]}
      style={[styles.screen, { backgroundColor: theme.semantic.color.background }]}
    >
      <View
        style={[
          styles.header,
          {
            backgroundColor: theme.semantic.color.background,
            borderBottomColor: theme.semantic.color.border
          }
        ]}
      >
        <View style={styles.titleRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="에디션 편집으로 돌아가기"
            hitSlop={8}
            onPress={closePicker}
            style={({ pressed }) => [styles.backButton, { opacity: pressed ? 0.64 : 1 }]}
          >
            <ArrowLeft size={22} color={theme.semantic.color.text} />
          </Pressable>
          <View style={styles.headingCopy}>
            <ShoplyText variant="titleLg">에디션에 리뷰 추가</ShoplyText>
            <ShoplyText variant="caption" color="textMuted">
              리뷰를 열어 확인한 뒤 이 지면에 추가할 수 있어요.
            </ShoplyText>
          </View>
        </View>

        <SearchField
          accessibilityLabel="에디션에 추가할 리뷰 검색"
          value={query}
          onChangeText={setQuery}
          onClear={() => {
            setQuery("");
            setSubmittedQuery("");
          }}
          onSubmitEditing={() => setSubmittedQuery(query.trim())}
          placeholder="상품, 브랜드, 작성자 검색"
          returnKeyType="search"
          loading={scope === "all" && allQuery.isFetching}
        />

        <ScrollView
          horizontal
          keyboardShouldPersistTaps="handled"
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipRow}
        >
          {pickerScopes.map((item) => (
            <Chip
              key={item.id}
              label={item.label}
              selected={scope === item.id}
              onPress={() => {
                setScope(item.id);
              }}
            />
          ))}
        </ScrollView>

        <ScrollView
          horizontal
          keyboardShouldPersistTaps="handled"
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipRow}
        >
          <Chip
            label="전체 카테고리"
            selected={!selectedCategoryId}
            onPress={() => setSelectedCategoryId(null)}
          />
          {categoryOptions.map((category) => (
            <Chip
              key={category.id}
              label={category.name}
              selected={selectedCategoryId === category.id}
              onPress={() => setSelectedCategoryId(category.id)}
            />
          ))}
        </ScrollView>
      </View>

      <View style={styles.listStage}>
        <FlashList
          ref={listRef}
          data={showPickerQuerySkeleton ? [] : reviews}
          numColumns={3}
          extraData={`${scope}|${[...recentlyViewedReviewIds].join(":")}|${[
            ...videoPreview.activePreviewReviewIds
          ].join(":")}|${[...videoPreview.mountedPreviewReviewIds].join(":")}|${
            filterTransitioning ? "filter-hidden" : "filter-visible"
          }|${transitionMedia.revealed ? "media-ready" : "media-preparing"}`}
          keyExtractor={(item) => item.id}
          getItemType={getReviewTileItemType}
          maintainVisibleContentPosition={{ disabled: true }}
          viewabilityConfig={videoPreview.viewabilityConfig}
          onViewableItemsChanged={videoPreview.onViewableItemsChanged}
          renderItem={({ item }) => (
            <View
              accessibilityElementsHidden={filterTransitioning}
              importantForAccessibility={filterTransitioning ? "no-hide-descendants" : "auto"}
              pointerEvents={filterTransitioning ? "none" : "auto"}
              style={styles.filterTransitionItem}
            >
              <ReviewTile
                review={item}
                columns={3}
                viewerUserId={user?.id}
                recentlyViewed={scope === "viewed" || recentlyViewedReviewIds.has(item.id)}
                videoPreviewActive={videoPreview.activePreviewReviewIds.has(item.id)}
                videoPreviewMounted={videoPreview.mountedPreviewReviewIds.has(item.id)}
                onMediaReady={transitionMedia.markReviewMediaTerminal}
                onPress={() => openPreview(item.id)}
              />
            </View>
          )}
          contentContainerStyle={styles.listContent}
          onEndReached={() => {
            if (
              !showPickerQuerySkeleton &&
              !filterTransitioning &&
              scope === "all" &&
              allQuery.hasNextPage &&
              !allQuery.isFetchingNextPage
            ) {
              void allQuery.fetchNextPage();
            }
          }}
          onEndReachedThreshold={1.5}
          ListEmptyComponent={
            showPickerQuerySkeleton ? (
              <PickerGridSkeleton />
            ) : filterTransitioning ? null : sourceError ? (
              <PickerState
                title="리뷰를 불러오지 못했어요"
                body="잠시 후 다시 시도해주세요."
                actionLabel="다시 시도"
                onAction={() => {
                  void issueQuery.refetch();
                  if (scope === "saved") void savedQuery.refetch();
                  if (scope === "liked") void likedQuery.refetch();
                  if (scope === "mine") void mineQuery.refetch();
                  if (scope === "all") void allQuery.refetch();
                }}
              />
            ) : (
              <PickerState
                title="추가할 수 있는 리뷰가 없어요"
                body={
                  scope === "viewed"
                    ? "이번 앱 사용 중 상세에서 확인한 리뷰가 여기에 모여요."
                    : "검색어나 카테고리를 바꿔보세요."
                }
              />
            )
          }
        />
        {showPickerFilterSkeleton ? (
          <View
            accessible
            accessibilityLabel="리뷰 선택 목록 불러오는 중"
            accessibilityLiveRegion="polite"
            accessibilityRole="progressbar"
            pointerEvents="box-only"
            style={[
              styles.filterTransitionOverlay,
              { backgroundColor: theme.semantic.color.background }
            ]}
          >
            <PickerGridSkeleton />
          </View>
        ) : null}
      </View>
    </SafeAreaView>
  );
}

export function MagazineReviewPickerPreviewPage() {
  const { issueId, slotId, reviewId } = useLocalSearchParams<{
    issueId?: string;
    slotId?: string;
    reviewId?: string;
  }>();
  const theme = useShoplyTheme();
  const fillSlot = useFillMagazineSlot();

  const addReview = async () => {
    if (!issueId || !slotId || !reviewId) return;
    try {
      await fillSlot.mutateAsync({ issueId, slotId, reviewId });
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
        () => undefined
      );
      router.dismissTo({
        pathname: "/magazine/[issueId]/edit",
        params: { issueId }
      } as never);
    } catch (error) {
      Alert.alert(
        "에디션에 리뷰를 추가하지 못했어요",
        userFacingErrorMessage(error, "잠시 후 다시 시도해주세요.")
      );
    }
  };

  if (!reviewId || !issueId || !slotId) {
    return (
      <PickerState
        title="리뷰를 열 수 없어요"
        body="선택 정보가 올바르지 않아요."
        actionLabel="에디션으로 돌아가기"
        onAction={() => {
          if (!issueId) {
            goBackOrReplace("/(tabs)/shoply");
            return;
          }
          goBackOrReplace({
            pathname: "/magazine/[issueId]/edit",
            params: { issueId }
          });
        }}
      />
    );
  }

  return (
    <View style={styles.previewScreen}>
      <ReviewDetailViewer
        reviewId={reviewId}
        reviewIds={[reviewId]}
        sourceSurfaceOverride="magazine_review_picker_preview"
        onBack={() =>
          goBackOrReplace({
            pathname: "/magazine/[issueId]/select-review",
            params: { issueId, slotId }
          })
        }
      />
      <SafeAreaView
        edges={["bottom"]}
        pointerEvents="box-none"
        style={[styles.previewFooterWrap, { backgroundColor: theme.semantic.color.primary }]}
      >
        <View
          style={[
            styles.previewFooter,
            { backgroundColor: theme.semantic.color.primary },
            theme.semantic.shadow.overlay
          ]}
        >
          <View style={styles.previewFooterCopy}>
            <ShoplyText
              variant="labelLg"
              style={{ color: theme.semantic.color.textInverse }}
              numberOfLines={1}
            >
              이 리뷰를 선택할까요?
            </ShoplyText>
            <ShoplyText
              variant="caption"
              style={{ color: "rgba(255,255,255,0.82)" }}
              numberOfLines={1}
            >
              작성자와 원문 출처는 에디션에 함께 표시돼요.
            </ShoplyText>
          </View>
          <Button
            label="에디션에 추가"
            variant="onPrimary"
            loading={fillSlot.isPending}
            onPress={() => void addReview()}
          />
        </View>
      </SafeAreaView>
    </View>
  );
}

function selectedCategoryIds(categories: CategoryOption[], selectedId: string | null) {
  if (!selectedId) return new Set<string>();
  const selected = categories.find((category) => category.id === selectedId);
  return new Set([
    selectedId,
    ...(selected?.children ?? []).flatMap((child) => [
      child.id,
      ...(child.children ?? []).map((grandchild) => grandchild.id)
    ])
  ]);
}

function PickerGridSkeleton() {
  return (
    <View accessibilityLabel="리뷰 선택 목록 불러오는 중" style={styles.skeletonGrid}>
      {Array.from({ length: 12 }, (_, index) => (
        <View key={index} style={styles.skeletonTile}>
          <Skeleton height="100%" radius={4} />
        </View>
      ))}
    </View>
  );
}

function PickerState({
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
  const theme = useShoplyTheme();
  return (
    <View style={[styles.state, { backgroundColor: theme.semantic.color.background }]}>
      <ShoplyText variant="titleMd" align="center">
        {title}
      </ShoplyText>
      <ShoplyText variant="bodyMd" color="textMuted" align="center">
        {body}
      </ShoplyText>
      {actionLabel && onAction ? <Button label={actionLabel} onPress={onAction} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 10,
    paddingBottom: 10,
    paddingHorizontal: 10
  },
  titleRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 8,
    minHeight: 52
  },
  backButton: {
    alignItems: "center",
    height: 44,
    justifyContent: "center",
    width: 44
  },
  headingCopy: { flex: 1, gap: 2 },
  chipRow: { gap: 8, paddingRight: 12 },
  filterTransitionItem: { flex: 1, minWidth: 0 },
  filterTransitionOverlay: {
    bottom: 0,
    left: 0,
    position: "absolute",
    right: 0,
    top: 0,
    zIndex: 4
  },
  listContent: { paddingBottom: 120, paddingHorizontal: 6 },
  listStage: { flex: 1 },
  state: {
    alignItems: "center",
    flex: 1,
    gap: 10,
    justifyContent: "center",
    minHeight: 360,
    padding: 28
  },
  skeletonGrid: { flexDirection: "row", flexWrap: "wrap", paddingTop: 2 },
  skeletonTile: {
    aspectRatio: 3 / 4,
    flexBasis: "32%",
    flexGrow: 1,
    margin: 1.5,
    overflow: "hidden"
  },
  previewScreen: { backgroundColor: "#000000", flex: 1 },
  previewFooterWrap: {
    bottom: 0,
    left: 0,
    position: "absolute",
    right: 0
  },
  previewFooter: {
    alignItems: "center",
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    flexDirection: "row",
    gap: 12,
    paddingHorizontal: 16,
    paddingTop: 14
  },
  previewFooterCopy: { flex: 1, gap: 2, minWidth: 0 }
});
