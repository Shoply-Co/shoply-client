import { FlashList, type FlashListRef } from "@shopify/flash-list";
import { useQueryClient } from "@tanstack/react-query";
import { Image as ExpoImage } from "expo-image";
import { useIsFocused, useLocalSearchParams, router, type Href } from "expo-router";
import { ArrowLeft, BookOpen, LayoutGrid, SlidersHorizontal, X } from "lucide-react-native";
import type { ReactNode } from "react";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  Modal,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  Pressable,
  ScrollView,
  StyleSheet,
  View
} from "react-native";
import { useSharedValue } from "react-native-reanimated";
import { Button, Chip, ShoplyText, Skeleton, useShoplyTheme } from "@shoply/design-system";
import { useSession } from "@/app/providers/session-provider";
import { useReviewCategoryTree } from "@/entities/catalog";
import {
  SelectionPrivacyBadge,
  useMyMagazines,
  usePublicProfileMagazines,
  type MagazineSummary
} from "@/entities/magazine";
import {
  createReviewDetailFeedKey,
  getReviewTileDatasetIdentity,
  getReviewTileItemType,
  ReviewTile,
  setReviewDetailFeedContext,
  useMyProfileReviews,
  usePublicProfileReviews,
  useReviewListFilterSkeleton,
  useReviewTileCohortReadiness,
  useReviewTileVideoPreview,
  useReviewTileViewabilityRefresh
} from "@/entities/review";
import { pickUser, usePublicProfile, userKeys } from "@/entities/user";
import type { ReviewSummary } from "@/entities/review";
import { captureActionEventsQuietly } from "@/features/event-capture";
import { useRecentlyViewedReviewIds } from "@/features/review-recently-viewed";
import { displayNickname } from "@/shared/lib/identity";
import { goBackOrReplace } from "@/shared/lib/navigation";
import { ShoplyWordmark } from "@/shared/ui/brand";
import { ProfileAvatarFallback } from "@/shared/ui/profile-avatar-fallback";
import { AdaptiveStickyHeader } from "@/shared/ui/adaptive-sticky-header";
import { profileReviewStatusLabel } from "./model/profile-review-status";

const contentScopes = [
  { id: "all", label: "전체" },
  { id: "review", label: "리뷰" }
] as const;

const sortOptions = [
  { id: "recent", label: "최신순" },
  { id: "likes", label: "좋아요순" },
  { id: "linkClicks", label: "링크클릭순" }
] as const;

const defaultSelectionVisibility = { weekly: true, monthly: true, editions: true };
const PROFILE_INITIAL_MEDIA_COHORT_COUNT = 12;
const PROFILE_FILTER_MEDIA_COHORT_COUNT = 9;
const PROFILE_FILTER_MEDIA_TIMEOUT_MS = 900;
const PROFILE_FILTER_SKELETON_MINIMUM_MS = 320;

type ContentScope = (typeof contentScopes)[number]["id"];
type SortOption = (typeof sortOptions)[number]["id"];
type ProfileTab = "posts" | "magazines";
type MagazineCadence = "monthly" | "weekly" | "edition";

export function PublicProfilePage() {
  const theme = useShoplyTheme();
  const screenIsFocused = useIsFocused();
  const scrollY = useSharedValue(0);
  const onScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      scrollY.value = event.nativeEvent.contentOffset.y;
    },
    [scrollY]
  );
  const queryClient = useQueryClient();
  const { user } = useSession();
  const recentlyViewedReviewIds = useRecentlyViewedReviewIds(user?.id);
  const { userId } = useLocalSearchParams<{ userId?: string }>();
  const targetUserId = userId ?? user?.id;
  const reviewListRef = useRef<FlashListRef<ReviewSummary>>(null);
  const reviewScrollOffsetRef = useRef(0);
  const [reviewListHeaderHeight, setReviewListHeaderHeight] = useState(0);
  const enabled = Boolean(targetUserId);
  const isMine = Boolean(user?.id && targetUserId === user.id);
  const [activeTab, setActiveTab] = useState<ProfileTab>("posts");
  const [magazineCadence, setMagazineCadence] = useState<MagazineCadence>("monthly");
  const [contentScope, setContentScope] = useState<ContentScope>("all");
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState<SortOption>("recent");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [draftContentScope, setDraftContentScope] = useState<ContentScope>("all");
  const [draftSelectedCategoryId, setDraftSelectedCategoryId] = useState<string | null>(null);
  const [draftSortBy, setDraftSortBy] = useState<SortOption>("recent");
  const activeFilterCount =
    Number(contentScope !== "all") +
    Number(Boolean(selectedCategoryId)) +
    Number(sortBy !== "recent");
  const categoryQuery = useReviewCategoryTree();
  const categoryOptions = categoryQuery.data ?? [];
  const profileQuery = usePublicProfile(targetUserId, enabled);
  useEffect(() => {
    if (!targetUserId) return;
    captureActionEventsQuietly([
      {
        eventType: "profile_impression",
        targetType: "user_profile",
        targetId: targetUserId,
        sourceSurface: "public_profile"
      }
    ]);
  }, [targetUserId]);
  const myReviewsQuery = useMyProfileReviews(user?.id, enabled && isMine);
  const publicReviewsQuery = usePublicProfileReviews(targetUserId, enabled && !isMine);
  const reviewsQuery = isMine ? myReviewsQuery : publicReviewsQuery;
  const profile = profileQuery.data;
  const selectionVisibility = profile?.selectionVisibility ?? defaultSelectionVisibility;
  const visibleSelectionCadences = useMemo(() => {
    if (isMine) return ["monthly", "weekly", "edition"] satisfies MagazineCadence[];

    return (
      [
        selectionVisibility.monthly ? "monthly" : null,
        selectionVisibility.weekly ? "weekly" : null,
        selectionVisibility.editions ? "edition" : null
      ] as Array<MagazineCadence | null>
    ).filter((value): value is MagazineCadence => value !== null);
  }, [
    isMine,
    selectionVisibility.editions,
    selectionVisibility.monthly,
    selectionVisibility.weekly
  ]);
  const showSelectionTab = Boolean(profile) && visibleSelectionCadences.length > 0;
  const visibleActiveTab: ProfileTab = showSelectionTab ? activeTab : "posts";
  const visibleMagazineCadence = visibleSelectionCadences.includes(magazineCadence)
    ? magazineCadence
    : (visibleSelectionCadences[0] ?? "monthly");
  const myMagazineQuery = useMyMagazines(enabled && isMine && showSelectionTab && Boolean(profile));
  const publicMagazineQuery = usePublicProfileMagazines(
    targetUserId,
    enabled && !isMine && showSelectionTab && Boolean(profile)
  );
  const magazineQuery = isMine ? myMagazineQuery : publicMagazineQuery;
  const showProfileSkeleton = enabled && profileQuery.isPending && !profile;
  const showReviewQuerySkeleton =
    enabled && (reviewsQuery.isPending || reviewsQuery.isPlaceholderData);
  const showMagazineSkeleton = enabled && magazineQuery.isPending;
  const flatCategoryOptions = useMemo(
    () => categoryOptions.flatMap((category) => [category, ...(category.children ?? [])]),
    [categoryOptions]
  );
  const selectedCategoryIds = useMemo(() => {
    if (!selectedCategoryId) return null;
    const parent = categoryOptions.find((category) => category.id === selectedCategoryId);
    return new Set([
      selectedCategoryId,
      ...(parent?.children ?? []).map((category) => category.id)
    ]);
  }, [categoryOptions, selectedCategoryId]);
  const displayedReviews = useMemo(() => {
    const filteredReviews = (reviewsQuery.data ?? []).filter((review) => {
      if (!isMine && contentScope !== "all" && contentScope !== "review") return false;
      if (!selectedCategoryIds) return true;
      return Boolean(review.categoryId && selectedCategoryIds.has(review.categoryId));
    });

    return isMine ? filteredReviews : sortReviews(filteredReviews, sortBy);
  }, [contentScope, isMine, reviewsQuery.data, selectedCategoryIds, sortBy]);
  const reviewTransitionMedia = useReviewTileCohortReadiness({
    enabled:
      screenIsFocused &&
      visibleActiveTab === "posts" &&
      !filtersOpen &&
      !showReviewQuerySkeleton &&
      displayedReviews.length > 0,
    initialItemCount: PROFILE_FILTER_MEDIA_COHORT_COUNT,
    reviews: displayedReviews,
    timeoutMs: PROFILE_FILTER_MEDIA_TIMEOUT_MS
  });
  const reviewFilterTransitionKey = `${targetUserId ?? "guest"}|${contentScope}|${
    selectedCategoryId ?? "all"
  }|${sortBy}`;
  const reviewFilterTransitioning = useReviewListFilterSkeleton(reviewFilterTransitionKey, {
    minimumDurationMs: PROFILE_FILTER_SKELETON_MINIMUM_MS,
    ready: !showReviewQuerySkeleton && reviewTransitionMedia.revealed
  });
  const showReviewFilterSkeleton = enabled && !showReviewQuerySkeleton && reviewFilterTransitioning;
  const videoPreview = useReviewTileVideoPreview({
    enabled:
      screenIsFocused &&
      visibleActiveTab === "posts" &&
      !filtersOpen &&
      !showReviewQuerySkeleton &&
      !reviewFilterTransitioning,
    mountEnabled: screenIsFocused && visibleActiveTab === "posts",
    initialMountItemCount: PROFILE_INITIAL_MEDIA_COHORT_COUNT,
    reviews: displayedReviews,
    prewarmItemCount: filtersOpen ? 0 : 3
  });
  const previewDataIdentity = useMemo(
    () => getReviewTileDatasetIdentity(displayedReviews),
    [displayedReviews]
  );
  useReviewTileViewabilityRefresh(
    reviewListRef,
    previewDataIdentity,
    videoPreview.resetViewableItems
  );
  const onReviewScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      onScroll(event);
      const nextOffset = Math.max(0, event.nativeEvent.contentOffset.y);
      const previousOffset = reviewScrollOffsetRef.current;
      if (nextOffset > previousOffset) {
        videoPreview.updatePrewarmDirection("forward");
      } else if (nextOffset < previousOffset) {
        videoPreview.updatePrewarmDirection("backward");
      }
      reviewScrollOffsetRef.current = nextOffset;
    },
    [onScroll, videoPreview.updatePrewarmDirection]
  );
  useLayoutEffect(() => {
    reviewListRef.current?.scrollToOffset({ offset: 0, animated: false });
    reviewScrollOffsetRef.current = 0;
    scrollY.value = 0;
  }, [reviewFilterTransitionKey, scrollY]);
  const displayedMagazines = useMemo(
    () =>
      (magazineQuery.data ?? []).filter((issue) =>
        visibleMagazineCadence === "edition"
          ? issue.issueType === "custom"
          : issue.issueType === "automatic" && issue.cadence === visibleMagazineCadence
      ),
    [magazineQuery.data, visibleMagazineCadence]
  );
  const reviewFilterOverlayTop = Math.max(
    0,
    reviewListHeaderHeight - reviewScrollOffsetRef.current
  );

  const pick = async () => {
    if (!user) {
      router.push("/login");
      return;
    }
    if (!targetUserId || targetUserId === user.id) {
      Alert.alert("픽할 수 없어요", "내 프로필은 픽 대상에서 제외됩니다.");
      return;
    }
    try {
      await pickUser(targetUserId);
      await queryClient.invalidateQueries({ queryKey: userKeys.publicProfile(targetUserId) });
      Alert.alert("픽 완료", "이 작성자를 내 픽 목록에 저장했어요.");
    } catch (error) {
      Alert.alert("픽 실패", error instanceof Error ? error.message : "잠시 후 다시 시도해주세요.");
    }
  };

  const openFilters = () => {
    setDraftContentScope(contentScope);
    setDraftSelectedCategoryId(selectedCategoryId);
    setDraftSortBy(sortBy);
    setFiltersOpen(true);
  };

  const closeFilters = () => {
    setFiltersOpen(false);
  };

  const resetDraftFilters = () => {
    setDraftContentScope("all");
    setDraftSelectedCategoryId(null);
    setDraftSortBy("recent");
  };

  const applyDraftFilters = () => {
    setContentScope(draftContentScope);
    setSelectedCategoryId(draftSelectedCategoryId);
    setSortBy(draftSortBy);
    setFiltersOpen(false);
  };

  const selectProfileTab = (tab: ProfileTab) => {
    if (visibleActiveTab === tab) return;
    scrollY.value = 0;
    reviewScrollOffsetRef.current = 0;
    setActiveTab(tab);
  };

  const openReviewDetail = (reviewId: string, index: number) => {
    if (!targetUserId) return;
    const feedKey = createReviewDetailFeedKey("profile");
    setReviewDetailFeedContext({
      key: feedKey,
      source: "profile",
      selectedReviewId: reviewId,
      initialIndex: index,
      reviews: displayedReviews,
      profile: { userId: targetUserId }
    });
    router.push({ pathname: "/review/[reviewId]", params: { reviewId, feedKey } });
  };

  const listHeader = (
    <View style={styles.headerWrap}>
      {showProfileSkeleton ? (
        <ProfileHeaderSkeleton />
      ) : profileQuery.isError && !profile ? null : (
        <View style={styles.profileHeader}>
          <View style={[styles.avatar, { backgroundColor: theme.semantic.color.surfaceMuted }]}>
            {profile?.profileImageUrl ? (
              <ExpoImage
                source={{ uri: profile.profileImageUrl }}
                style={StyleSheet.absoluteFill}
                contentFit="cover"
              />
            ) : (
              <ProfileAvatarFallback size={42} />
            )}
          </View>
          <View style={styles.profileCopy}>
            <ShoplyText variant="titleLg" numberOfLines={1}>
              {displayNickname(profile?.nickname, "Shoply 작성자")}
            </ShoplyText>
            {profile?.bio ? (
              <ShoplyText variant="bodyMd" numberOfLines={2}>
                {profile.bio}
              </ShoplyText>
            ) : null}
          </View>
        </View>
      )}

      {!isMine && profile ? (
        <View style={styles.actions}>
          <Button label="작성자 픽" onPress={pick} style={{ flex: 1 }} />
          <Button
            label="리뷰 탐색"
            variant="secondary"
            onPress={() => router.push("/(tabs)/search")}
            style={{ flex: 1 }}
          />
        </View>
      ) : null}

      <View
        accessibilityLabel="프로필 콘텐츠 탭"
        style={[
          styles.profileTabs,
          {
            backgroundColor: theme.semantic.color.surfaceMuted,
            borderColor: theme.semantic.color.border
          }
        ]}
      >
        {(["posts", ...(showSelectionTab ? ["magazines" as const] : [])] as ProfileTab[]).map(
          (tab) => {
            const selected = visibleActiveTab === tab;
            return (
              <Pressable
                key={tab}
                accessibilityRole="tab"
                accessibilityState={{ selected }}
                accessibilityLabel={tab === "posts" ? "게시물 탭" : "매거진 탭"}
                onPress={() => selectProfileTab(tab)}
                style={({ pressed }) => [
                  styles.profileTab,
                  selected ? styles.profileTabSelected : styles.profileTabIconOnly,
                  selected
                    ? {
                        backgroundColor: theme.semantic.color.surface,
                        borderColor: theme.semantic.color.borderStrong
                      }
                    : null,
                  { opacity: pressed ? 0.72 : 1 }
                ]}
              >
                {tab === "posts" ? (
                  <LayoutGrid
                    size={18}
                    color={selected ? theme.semantic.color.primary : theme.semantic.color.textMuted}
                  />
                ) : (
                  <BookOpen
                    size={18}
                    color={selected ? theme.semantic.color.primary : theme.semantic.color.textMuted}
                  />
                )}
                {selected ? (
                  <ShoplyText variant="labelMd" color="primary">
                    {tab === "posts" ? "게시물" : "매거진"}
                  </ShoplyText>
                ) : null}
              </Pressable>
            );
          }
        )}
      </View>

      {visibleActiveTab === "posts" ? (
        isMine ? (
          <ScrollView
            horizontal
            accessibilityLabel="내 게시글 카테고리"
            showsHorizontalScrollIndicator={false}
            style={styles.categoryRail}
            contentContainerStyle={styles.categoryChips}
          >
            <Chip
              label="전체"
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
            {categoryQuery.isPending
              ? [72, 64, 80].map((width) => (
                  <Skeleton key={width} width={width} height={36} radius={18} />
                ))
              : null}
          </ScrollView>
        ) : (
          <View style={styles.tabToolbar}>
            <View style={{ flex: 1 }} />
            <Button
              size="icon"
              variant={activeFilterCount ? "primary" : "secondary"}
              accessibilityLabel="게시글 필터 열기"
              icon={
                <SlidersHorizontal
                  size={19}
                  color={activeFilterCount ? "white" : theme.semantic.color.primary}
                />
              }
              onPress={openFilters}
            />
          </View>
        )
      ) : (
        <View style={styles.tabToolbar}>
          <View style={styles.magazineCadenceTabs}>
            {isMine || selectionVisibility.monthly ? (
              <Chip
                label="월간"
                selected={visibleMagazineCadence === "monthly"}
                onPress={() => setMagazineCadence("monthly")}
              />
            ) : null}
            {isMine || selectionVisibility.weekly ? (
              <Chip
                label="주간"
                selected={visibleMagazineCadence === "weekly"}
                onPress={() => setMagazineCadence("weekly")}
              />
            ) : null}
            {isMine || selectionVisibility.editions ? (
              <Chip
                label="에디션"
                selected={visibleMagazineCadence === "edition"}
                onPress={() => setMagazineCadence("edition")}
              />
            ) : null}
          </View>
        </View>
      )}
    </View>
  );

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
            프로필
          </ShoplyText>
        </View>
      </AdaptiveStickyHeader>
      {visibleActiveTab === "posts" ? (
        <View style={styles.listStage}>
          <FlashList
            ref={reviewListRef}
            key="profile-posts-grid"
            data={enabled && !showReviewQuerySkeleton ? displayedReviews : []}
            numColumns={3}
            extraData={`${user?.id ?? "guest"}|${[...videoPreview.activePreviewReviewIds].join(
              ":"
            )}|${[...videoPreview.mountedPreviewReviewIds].join(":")}|${[
              ...recentlyViewedReviewIds
            ].join(":")}|${reviewFilterTransitioning ? "filter-hidden" : "filter-visible"}|${
              reviewTransitionMedia.revealed ? "media-ready" : "media-preparing"
            }`}
            keyExtractor={(item) => item.id}
            drawDistance={900}
            getItemType={getReviewTileItemType}
            maxItemsInRecyclePool={15}
            viewabilityConfig={videoPreview.viewabilityConfig}
            onViewableItemsChanged={videoPreview.onViewableItemsChanged}
            onScroll={onReviewScroll}
            scrollEventThrottle={32}
            ListHeaderComponent={
              <View
                onLayout={(event) => {
                  setReviewListHeaderHeight(event.nativeEvent.layout.height);
                }}
              >
                {listHeader}
              </View>
            }
            renderItem={({ item, index }) => (
              <View
                accessibilityElementsHidden={reviewFilterTransitioning}
                importantForAccessibility={
                  reviewFilterTransitioning ? "no-hide-descendants" : "auto"
                }
                pointerEvents={reviewFilterTransitioning ? "none" : "auto"}
                style={styles.filterTransitionItem}
              >
                <ProfileReviewTile
                  review={item}
                  showOwnerStatus={isMine}
                  viewerUserId={user?.id}
                  recentlyViewed={recentlyViewedReviewIds.has(item.id)}
                  videoPreviewActive={videoPreview.activePreviewReviewIds.has(item.id)}
                  videoPreviewMounted={videoPreview.mountedPreviewReviewIds.has(item.id)}
                  onMediaReady={reviewTransitionMedia.markReviewMediaTerminal}
                  onPress={() => openReviewDetail(item.id, index)}
                />
              </View>
            )}
            contentContainerStyle={styles.listContent}
            ListEmptyComponent={
              !enabled ? (
                <StatePanel
                  title="로그인이 필요해요"
                  body="로그인 후 프로필을 확인할 수 있어요."
                  actionLabel="로그인"
                  onAction={() => router.push("/login")}
                />
              ) : showReviewQuerySkeleton ? (
                <ProfileGridSkeleton />
              ) : reviewFilterTransitioning ? null : profileQuery.isError && !profile ? (
                <StatePanel
                  title="프로필을 불러오지 못했어요"
                  body="작성자 정보를 가져오지 못했습니다."
                  actionLabel="다시 시도"
                  onAction={() => void profileQuery.refetch()}
                />
              ) : reviewsQuery.isFetching ? null : reviewsQuery.isError ? (
                <StatePanel
                  title={isMine ? "내 게시글을 불러오지 못했어요" : "공개 리뷰를 불러오지 못했어요"}
                  body="잠시 후 다시 시도해주세요."
                  actionLabel="다시 시도"
                  onAction={() => void reviewsQuery.refetch()}
                />
              ) : (
                <StatePanel
                  title="게시글이 아직 없어요"
                  body={
                    isMine
                      ? "등록한 게시글이 없거나 선택한 카테고리에 게시글이 없습니다."
                      : "선택한 조건에 맞는 공개 게시글이 없습니다."
                  }
                />
              )
            }
          />
          {showReviewFilterSkeleton ? (
            <View
              accessible
              accessibilityLabel="프로필 리뷰 불러오는 중"
              accessibilityLiveRegion="polite"
              accessibilityRole="progressbar"
              pointerEvents="box-only"
              style={[
                styles.filterTransitionOverlay,
                {
                  backgroundColor: theme.semantic.color.background,
                  top: reviewFilterOverlayTop
                }
              ]}
            >
              <ProfileGridSkeleton />
            </View>
          ) : null}
        </View>
      ) : (
        <FlashList
          key="profile-magazines-grid"
          data={enabled && !showMagazineSkeleton ? displayedMagazines : []}
          numColumns={2}
          keyExtractor={(item) => item.id}
          drawDistance={900}
          getItemType={() => "profile-magazine"}
          maxItemsInRecyclePool={10}
          onScroll={onScroll}
          scrollEventThrottle={32}
          ListHeaderComponent={listHeader}
          renderItem={({ item }) => <MagazineTile issue={item} />}
          contentContainerStyle={styles.magazineListContent}
          ListEmptyComponent={
            !enabled ? (
              <StatePanel
                title="로그인이 필요해요"
                body="로그인 후 매거진을 확인할 수 있어요."
                actionLabel="로그인"
                onAction={() => router.push("/login")}
              />
            ) : showMagazineSkeleton ? (
              <MagazineGridSkeleton />
            ) : magazineQuery.isError ? (
              <StatePanel
                title="매거진을 불러오지 못했어요"
                body="잠시 후 다시 시도해주세요."
                actionLabel="다시 시도"
                onAction={() => void magazineQuery.refetch()}
              />
            ) : (
              <StatePanel
                title={`${visibleMagazineCadence === "edition" ? "에디션" : visibleMagazineCadence === "monthly" ? "월간" : "주간"}이 아직 없어요`}
                body={
                  visibleMagazineCadence === "edition"
                    ? isMine
                      ? "쇼플리에서 직접 만든 에디션이 이곳에 표시됩니다."
                      : "작성자가 프로필에 보이게 한 에디션이 준비되면 표시됩니다."
                    : isMine
                      ? "자동 발행이 완료되면 이곳에 표시됩니다."
                      : "프로필에 보이는 매거진이 준비되면 이곳에 표시됩니다."
                }
              />
            )
          }
        />
      )}

      {!isMine ? (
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
                accessibilityLabel="게시글 필터 닫기"
                onPress={closeFilters}
                icon={<X size={18} color={theme.semantic.color.text} />}
              />
            </View>
            <ScrollView
              contentContainerStyle={styles.sheetBody}
              showsVerticalScrollIndicator={false}
            >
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
              <FilterGroup title="카테고리">
                <Chip
                  label="전체 카테고리"
                  selected={!draftSelectedCategoryId}
                  onPress={() => setDraftSelectedCategoryId(null)}
                />
                {flatCategoryOptions.map((category) => (
                  <Chip
                    key={category.id}
                    label={category.name}
                    selected={draftSelectedCategoryId === category.id}
                    onPress={() => setDraftSelectedCategoryId(category.id)}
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
            </ScrollView>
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
      ) : null}
    </View>
  );
}

function ProfileHeaderSkeleton() {
  return (
    <View style={styles.profileHeader} accessibilityLabel="프로필 불러오는 중">
      <Skeleton width={86} height={86} radius={43} />
      <View style={styles.profileCopy}>
        <Skeleton width="56%" height={22} radius={7} />
        <Skeleton width="82%" height={14} radius={6} />
      </View>
    </View>
  );
}

function ProfileGridSkeleton() {
  return (
    <View style={styles.skeletonGrid} accessibilityLabel="프로필 리뷰 불러오는 중">
      {Array.from({ length: 12 }, (_, index) => (
        <View key={index} style={styles.skeletonTile}>
          <Skeleton height="100%" radius={4} />
        </View>
      ))}
    </View>
  );
}

function ProfileReviewTile({
  review,
  showOwnerStatus,
  viewerUserId,
  recentlyViewed,
  videoPreviewActive,
  videoPreviewMounted,
  onMediaReady,
  onPress
}: {
  review: ReviewSummary;
  showOwnerStatus: boolean;
  viewerUserId?: string | null;
  recentlyViewed: boolean;
  videoPreviewActive: boolean;
  videoPreviewMounted: boolean;
  onMediaReady?: (reviewId: string) => void;
  onPress: () => void;
}) {
  const theme = useShoplyTheme();
  const statusLabel = showOwnerStatus ? profileReviewStatusLabel(review.status) : null;

  return (
    <View style={styles.profileReviewTile}>
      <ReviewTile
        review={review}
        columns={3}
        viewerUserId={viewerUserId}
        recentlyViewed={recentlyViewed}
        videoPreviewActive={videoPreviewActive}
        videoPreviewMounted={videoPreviewMounted}
        onMediaReady={onMediaReady}
        onPress={onPress}
      />
      {statusLabel ? (
        <View
          pointerEvents="none"
          style={[
            styles.ownerStatusBadge,
            {
              backgroundColor:
                review.status === "rejected"
                  ? theme.semantic.color.dangerFill
                  : theme.semantic.color.mediaScrimStrong
            }
          ]}
        >
          <ShoplyText variant="caption" style={styles.ownerStatusText}>
            {statusLabel}
          </ShoplyText>
        </View>
      ) : null}
    </View>
  );
}

function MagazineGridSkeleton() {
  return (
    <View style={styles.magazineSkeletonGrid} accessibilityLabel="매거진 불러오는 중">
      {Array.from({ length: 4 }, (_, index) => (
        <View key={index} style={styles.magazineSkeletonTile}>
          <Skeleton height="100%" radius={2} />
        </View>
      ))}
    </View>
  );
}

function MagazineTile({ issue }: { issue: MagazineSummary }) {
  const theme = useShoplyTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${issue.issueLabel} 매거진 열기`}
      onPress={() => router.push(`/magazine/${issue.id}` as Href)}
      style={({ pressed }) => [styles.magazineTile, { opacity: pressed ? 0.86 : 1 }]}
    >
      <View style={[styles.magazineCover, { backgroundColor: theme.semantic.color.surfaceMuted }]}>
        {issue.coverImageUrl ? (
          <ExpoImage
            source={{ uri: issue.coverImageUrl }}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
          />
        ) : (
          <ShoplyWordmark width={112} />
        )}
        <View
          style={[styles.magazineIssueLabel, { backgroundColor: theme.semantic.color.primary }]}
        >
          <ShoplyText variant="caption" style={styles.magazineInverseText}>
            {issue.issueLabel}
          </ShoplyText>
        </View>
        <View style={styles.magazinePrivacyBadge}>
          <SelectionPrivacyBadge
            visibility={issue.visibility}
            inverse={Boolean(issue.coverImageUrl)}
          />
        </View>
        <View style={styles.magazineCoverCopy}>
          <ShoplyText style={styles.magazineCoverTitle} numberOfLines={3}>
            {issue.coverTitle ?? issue.issueLabel}
          </ShoplyText>
        </View>
      </View>
      <ShoplyText
        variant="caption"
        color="textMuted"
        numberOfLines={2}
        style={styles.magazineSubtitle}
      >
        {issue.coverSubtitle ?? `${issue.itemCount}개의 장면을 담은 이번 호`}
      </ShoplyText>
    </Pressable>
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

function sortReviews(reviews: ReviewSummary[], sortBy: SortOption) {
  const next = [...reviews];
  if (sortBy === "likes") return next.sort((a, b) => (b.likes ?? 0) - (a.likes ?? 0));
  if (sortBy === "linkClicks")
    return next.sort((a, b) => (b.linkClicks ?? 0) - (a.linkClicks ?? 0));
  return next.sort(
    (a, b) => new Date(b.publishedAt ?? 0).getTime() - new Date(a.publishedAt ?? 0).getTime()
  );
}

const styles = StyleSheet.create({
  actions: {
    flexDirection: "row",
    gap: 10
  },
  avatar: {
    alignItems: "center",
    borderRadius: 999,
    height: 86,
    justifyContent: "center",
    overflow: "hidden",
    width: 86
  },
  categoryChips: {
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 4
  },
  categoryRail: {
    marginHorizontal: -10
  },
  emptyPanel: {
    alignItems: "center",
    gap: 8,
    justifyContent: "center",
    minHeight: 380,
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
    zIndex: 4
  },
  headerWrap: {
    gap: 14,
    paddingBottom: 18,
    paddingHorizontal: 10,
    paddingTop: 8
  },
  iconButton: {
    alignItems: "center",
    height: 44,
    justifyContent: "center",
    width: 44
  },
  listContent: {
    paddingBottom: 120,
    paddingHorizontal: 2
  },
  listStage: {
    flex: 1
  },
  magazineCadenceTabs: {
    flexDirection: "row",
    gap: 6
  },
  magazineCover: {
    alignItems: "center",
    aspectRatio: 0.76,
    justifyContent: "center",
    overflow: "hidden"
  },
  magazineCoverCopy: {
    backgroundColor: "rgba(5,5,7,0.62)",
    bottom: 0,
    left: 0,
    padding: 12,
    position: "absolute",
    right: 0
  },
  magazineCoverTitle: {
    color: "#FFFFFF",
    fontFamily: "Georgia",
    fontSize: 22,
    fontWeight: "700",
    letterSpacing: -0.8,
    lineHeight: 25
  },
  magazineInverseText: { color: "#FFFFFF" },
  magazineIssueLabel: {
    left: 10,
    paddingHorizontal: 8,
    paddingVertical: 5,
    position: "absolute",
    top: 10
  },
  magazineListContent: {
    paddingBottom: 120,
    paddingHorizontal: 2
  },
  magazinePrivacyBadge: { position: "absolute", right: 8, top: 8 },
  magazineSkeletonGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    paddingHorizontal: 6
  },
  magazineSkeletonTile: {
    aspectRatio: 0.76,
    flexBasis: "47%",
    flexGrow: 1,
    margin: 5,
    overflow: "hidden"
  },
  magazineSubtitle: { marginTop: 8 },
  magazineTile: { flex: 1, margin: 5, paddingBottom: 16 },
  modalBackdrop: {
    backgroundColor: "rgba(5, 5, 7, 0.42)",
    bottom: 0,
    left: 0,
    position: "absolute",
    right: 0,
    top: 0
  },
  ownerStatusBadge: {
    borderRadius: 999,
    left: 8,
    maxWidth: "78%",
    minHeight: 24,
    paddingHorizontal: 8,
    position: "absolute",
    top: 8,
    justifyContent: "center"
  },
  ownerStatusText: {
    color: "#FFFFFF"
  },
  profileCopy: {
    flex: 1,
    gap: 5,
    justifyContent: "center"
  },
  profileHeader: {
    alignItems: "center",
    flexDirection: "row",
    gap: 16,
    paddingHorizontal: 2,
    paddingVertical: 8
  },
  profileReviewTile: {
    flex: 1,
    minWidth: 0,
    position: "relative"
  },
  profileTab: {
    alignItems: "center",
    borderColor: "transparent",
    borderRadius: 11,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
    gap: 6,
    height: 38,
    justifyContent: "center"
  },
  profileTabIconOnly: {
    width: 42
  },
  profileTabSelected: {
    width: 92
  },
  profileTabs: {
    alignSelf: "flex-start",
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
    gap: 4,
    padding: 3
  },
  sheet: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    bottom: 0,
    gap: 18,
    left: 0,
    maxHeight: "82%",
    padding: 18,
    paddingBottom: 34,
    position: "absolute",
    right: 0
  },
  sheetBody: {
    gap: 18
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
    flexWrap: "wrap"
  },
  skeletonTile: {
    aspectRatio: 3 / 4,
    flexBasis: "32%",
    flexGrow: 1,
    margin: 1.5,
    overflow: "hidden"
  },
  stickyHeader: {
    paddingHorizontal: 10,
    paddingVertical: 4
  },
  tabToolbar: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "flex-end",
    minHeight: 44
  },
  topBar: {
    alignItems: "center",
    flexDirection: "row",
    gap: 8
  }
});
