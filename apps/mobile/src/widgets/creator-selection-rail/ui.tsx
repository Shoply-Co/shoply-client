import * as Haptics from "expo-haptics";
import { Image } from "expo-image";
import { router, type Href } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
import { Button, ShoplyText, Skeleton, useShoplyTheme } from "@shoply/design-system";
import {
  useCreatorRecommendations,
  type CreatorRecommendation
} from "@/entities/creator-recommendation";
import { captureActionEventsQuietly } from "@/features/event-capture";
import { displayNickname } from "@/shared/lib/identity";
import { ProfileAvatarFallback } from "@/shared/ui/profile-avatar-fallback";
import { keepRecommendationsWithMagazine } from "./lib/magazine-recommendations";

const CARD_GAP = 12;

type CreatorSelectionRailProps = {
  sourceSurface: "home" | "creator_discovery";
  heading?: string;
  categoryId?: string | null;
};

export function CreatorSelectionRail({
  sourceSurface,
  heading,
  categoryId
}: CreatorSelectionRailProps) {
  const theme = useShoplyTheme();
  const { width: screenWidth } = useWindowDimensions();
  const cardWidth = Math.min(310, screenWidth - 44);
  const [refreshSeed] = useState(() => creatorDiscoverySeed());
  const requireMagazine = sourceSurface === "creator_discovery";
  const query = useCreatorRecommendations(refreshSeed, [], requireMagazine, categoryId);
  const impressedTokens = useRef(new Set<string>());
  const loadMorePending = useRef(false);
  const items = useMemo(
    () => keepRecommendationsWithMagazine(query.data?.items ?? [], requireMagazine),
    [query.data?.items, requireMagazine]
  );

  const captureVisibleItems = useCallback(
    (indexes: number[]) => {
      const visible = indexes
        .map((index) => items[index])
        .filter((item): item is CreatorRecommendation => Boolean(item))
        .filter((item) => {
          if (impressedTokens.current.has(item.recommendation.trackingToken)) return false;
          impressedTokens.current.add(item.recommendation.trackingToken);
          return true;
        });
      if (!visible.length) return;
      captureActionEventsQuietly(
        visible.map((item) => ({
          eventType: "profile_impression" as const,
          targetType: "creator",
          targetId: item.creator.userId,
          sourceSurface,
          trackingToken: item.recommendation.trackingToken,
          payload: {
            placement: sourceSurface === "home" ? "after_review_28" : "selection_discovery",
            rank: item.recommendation.rank,
            modelVersion: item.recommendation.modelVersion,
            reasonCode: item.recommendation.reasonCode,
            magazineIssueId: item.latestMagazine?.id
          }
        }))
      );
    },
    [items, sourceSurface]
  );

  useEffect(() => {
    captureVisibleItems([0, 1]);
  }, [captureVisibleItems]);

  const loadMore = useCallback(() => {
    if (!query.hasNextPage || query.isFetchingNextPage || loadMorePending.current) return;
    loadMorePending.current = true;
    void query.fetchNextPage().finally(() => {
      loadMorePending.current = false;
    });
  }, [query.fetchNextPage, query.hasNextPage, query.isFetchingNextPage]);

  return (
    <View
      accessibilityLabel={sourceSurface === "home" ? "쇼플리 디스커버리" : "추천 매거진"}
      style={[
        styles.section,
        {
          backgroundColor: theme.semantic.color.background
        }
      ]}
    >
      {heading ? (
        <View style={styles.headingRow}>
          <View style={styles.headingCopy}>
            <ShoplyText variant="titleLg">{heading}</ShoplyText>
            {sourceSurface === "home" ? (
              <ShoplyText variant="caption" color="textMuted">
                {query.data?.personalized
                  ? "최근 관심사와 쇼플리 반응을 함께 살펴 추천해요"
                  : "쇼플리의 품질과 활동 신호로 새로운 셀렉터를 소개해요"}
              </ShoplyText>
            ) : null}
          </View>
        </View>
      ) : null}

      {query.isPending ? (
        <CreatorRailSkeleton cardWidth={cardWidth} />
      ) : items.length ? (
        <ScrollView
          accessibilityLabel="추천 매거진 가로 목록"
          contentContainerStyle={styles.list}
          decelerationRate="fast"
          horizontal
          onScroll={(event) => {
            const first = Math.max(
              0,
              Math.floor(event.nativeEvent.contentOffset.x / (cardWidth + CARD_GAP))
            );
            captureVisibleItems([first, first + 1]);
            const remaining =
              event.nativeEvent.contentSize.width -
              event.nativeEvent.layoutMeasurement.width -
              event.nativeEvent.contentOffset.x;
            if (remaining <= cardWidth) loadMore();
          }}
          scrollEventThrottle={120}
          showsHorizontalScrollIndicator={false}
          snapToInterval={cardWidth + CARD_GAP}
        >
          {items.map((item) => (
            <CreatorSelectionCard
              key={item.creator.userId}
              item={item}
              width={cardWidth}
              sourceSurface={sourceSurface}
            />
          ))}
          {query.isFetchingNextPage ? <CreatorSelectionCardSkeleton cardWidth={cardWidth} /> : null}
        </ScrollView>
      ) : query.isError ? (
        <CreatorRailError onRetry={() => void query.refetch()} />
      ) : sourceSurface === "creator_discovery" ? (
        <CreatorDiscoveryEmpty />
      ) : null}
    </View>
  );
}

function CreatorDiscoveryEmpty() {
  return (
    <View accessibilityLiveRegion="polite" style={styles.emptyState}>
      <ShoplyText variant="bodyMd" color="textMuted">
        아직 쇼플리 셀렉션이 없어요.
      </ShoplyText>
    </View>
  );
}

function CreatorRailError({ onRetry }: { onRetry: () => void }) {
  return (
    <View accessibilityLiveRegion="polite" style={[styles.statePanel, styles.errorPanel]}>
      <View style={styles.stateCopy}>
        <ShoplyText variant="titleMd">추천 매거진을 불러오지 못했어요.</ShoplyText>
        <ShoplyText variant="bodyMd" color="textMuted">
          연결 상태를 확인한 뒤 다시 시도해주세요.
        </ShoplyText>
      </View>
      <Button
        accessibilityLabel="추천 매거진 다시 시도"
        label="다시 시도"
        onPress={onRetry}
        size="md"
        style={styles.stateAction}
        variant="secondary"
      />
    </View>
  );
}

function CreatorSelectionCard({
  item,
  width,
  sourceSurface
}: {
  item: CreatorRecommendation;
  width: number;
  sourceSurface: "home" | "creator_discovery";
}) {
  const theme = useShoplyTheme();
  const creatorNickname = displayNickname(item.creator.nickname, "쇼플리 사용자");

  const openRecommendedContent = () => {
    void Haptics.selectionAsync().catch(() => undefined);
    if (!item.latestMagazine) {
      if (sourceSurface === "home") openProfile();
      return;
    }
    captureActionEventsQuietly([
      {
        eventType: "magazine_open",
        targetType: "magazine_issue",
        targetId: item.latestMagazine.id,
        sourceSurface,
        trackingToken: item.recommendation.trackingToken,
        payload: {
          creatorUserId: item.creator.userId,
          rank: item.recommendation.rank,
          modelVersion: item.recommendation.modelVersion,
          reasonCode: item.recommendation.reasonCode
        }
      }
    ]);
    router.push(`/magazine/${item.latestMagazine.id}` as Href);
  };

  const openProfile = () => {
    captureActionEventsQuietly([
      {
        eventType: "profile_open",
        targetType: "creator",
        targetId: item.creator.userId,
        sourceSurface,
        trackingToken: item.recommendation.trackingToken,
        payload: {
          rank: item.recommendation.rank,
          modelVersion: item.recommendation.modelVersion,
          reasonCode: item.recommendation.reasonCode
        }
      }
    ]);
    router.push({ pathname: "/profile/[userId]", params: { userId: item.creator.userId } });
  };

  return (
    <View
      style={[
        styles.card,
        {
          width
        }
      ]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={
          item.latestMagazine
            ? `${item.latestMagazine.issueLabel} 커스텀 매거진 열기`
            : `${creatorNickname} 공개 리뷰 둘러보기`
        }
        onPress={openRecommendedContent}
        style={({ pressed }) => [
          styles.preview,
          {
            borderRadius: theme.semantic.radius.sheet,
            opacity: pressed ? 0.86 : 1,
            transform: [{ scale: pressed ? 0.985 : 1 }]
          }
        ]}
      >
        {item.latestMagazine?.coverImageUrl ? (
          <Image
            accessibilityLabel={`${item.latestMagazine.issueLabel} 표지`}
            contentFit="cover"
            source={{ uri: item.latestMagazine.coverImageUrl }}
            style={StyleSheet.absoluteFill}
          />
        ) : item.previewMedia.length ? (
          item.previewMedia
            .slice(0, 3)
            .map((media, index) => (
              <Image
                key={media.reviewId}
                accessibilityLabel={
                  media.categoryName ? `${media.categoryName} 리뷰 이미지` : "매거진 리뷰 이미지"
                }
                contentFit="cover"
                source={{ uri: media.mediaUrl }}
                style={[styles.previewImage, index < 2 ? styles.previewImageGap : undefined]}
              />
            ))
        ) : (
          <View
            style={[styles.previewFallback, { backgroundColor: theme.semantic.color.surfaceMuted }]}
          >
            <ShoplyText variant="bodyMd" color="textMuted" numberOfLines={3} align="center">
              {item.creator.bio ?? item.latestMagazine?.issueLabel ?? "공개 리뷰를 둘러보세요."}
            </ShoplyText>
          </View>
        )}
      </Pressable>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={
          item.latestMagazine
            ? `${item.latestMagazine.issueLabel} 열기`
            : `${creatorNickname} 공개 리뷰 열기`
        }
        onPress={openRecommendedContent}
        style={({ pressed }) => [styles.magazineCopy, { opacity: pressed ? 0.65 : 1 }]}
      >
        <ShoplyText variant="labelLg" numberOfLines={1}>
          {item.latestMagazine?.issueLabel ?? `${creatorNickname}의 공개 리뷰`}
        </ShoplyText>
        <ShoplyText variant="caption" color="textMuted" numberOfLines={1}>
          {item.recommendation.reasonLabel}
        </ShoplyText>
      </Pressable>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${creatorNickname} 프로필 열기`}
        onPress={openProfile}
        style={({ pressed }) => [styles.creatorByline, { opacity: pressed ? 0.58 : 1 }]}
      >
        <View style={[styles.avatar, { backgroundColor: theme.semantic.color.surfaceMuted }]}>
          {item.creator.profileImageUrl ? (
            <Image
              accessibilityLabel={`${creatorNickname} 프로필 사진`}
              contentFit="cover"
              source={{ uri: item.creator.profileImageUrl }}
              style={StyleSheet.absoluteFill}
            />
          ) : (
            <ProfileAvatarFallback size={15} color={theme.semantic.color.textMuted} />
          )}
        </View>
        <ShoplyText variant="caption" color="textMuted" numberOfLines={1}>
          {creatorNickname}
        </ShoplyText>
      </Pressable>
    </View>
  );
}

function CreatorRailSkeleton({ cardWidth }: { cardWidth: number }) {
  return (
    <ScrollView
      accessibilityLabel="추천 매거진 불러오는 중"
      contentContainerStyle={styles.list}
      horizontal
      scrollEnabled={false}
      showsHorizontalScrollIndicator={false}
    >
      {[0, 1].map((index) => (
        <CreatorSelectionCardSkeleton key={index} cardWidth={cardWidth} />
      ))}
    </ScrollView>
  );
}

function CreatorSelectionCardSkeleton({ cardWidth }: { cardWidth: number }) {
  const theme = useShoplyTheme();

  return (
    <View
      accessibilityLabel="추천 매거진 카드 불러오는 중"
      style={[styles.card, { width: cardWidth }]}
    >
      <Skeleton
        width={cardWidth}
        height={cardWidth * (3 / 4)}
        radius={theme.semantic.radius.sheet}
      />
      <View style={styles.skeletonMagazineCopy}>
        <Skeleton width={cardWidth * 0.62} height={16} radius={6} />
        <Skeleton width={cardWidth * 0.82} height={12} radius={6} />
      </View>
      <View style={styles.creatorByline}>
        <Skeleton width={24} height={24} radius={12} />
        <Skeleton width={cardWidth * 0.34} height={12} radius={6} />
      </View>
    </View>
  );
}

function creatorDiscoverySeed() {
  return `creator-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

const styles = StyleSheet.create({
  avatar: {
    alignItems: "center",
    borderRadius: 12,
    height: 24,
    justifyContent: "center",
    overflow: "hidden",
    width: 24
  },
  card: {
    gap: 10,
    minHeight: 326
  },
  creatorByline: {
    alignItems: "center",
    alignSelf: "flex-start",
    flexDirection: "row",
    gap: 7,
    minHeight: 44
  },
  headingCopy: { flex: 1, gap: 4 },
  headingRow: {
    alignItems: "flex-end",
    flexDirection: "row",
    gap: 12,
    paddingHorizontal: 16
  },
  errorPanel: { minHeight: 220 },
  emptyState: {
    justifyContent: "center",
    minHeight: 120,
    paddingHorizontal: 20,
    paddingVertical: 24
  },
  list: {
    flexDirection: "row",
    gap: CARD_GAP,
    minHeight: 326,
    paddingHorizontal: 16
  },
  magazineCopy: { gap: 3, justifyContent: "center" },
  preview: { aspectRatio: 4 / 3, flexDirection: "row", overflow: "hidden" },
  previewFallback: {
    alignItems: "center",
    flex: 1,
    justifyContent: "center",
    paddingHorizontal: 18
  },
  previewImage: { flex: 1, height: "100%" },
  previewImageGap: { marginRight: 3 },
  stateAction: {
    alignSelf: "flex-start",
    minHeight: 44,
    minWidth: 132
  },
  stateCopy: {
    gap: 7,
    maxWidth: 320
  },
  statePanel: {
    alignItems: "flex-start",
    gap: 24,
    justifyContent: "center",
    minHeight: 292,
    paddingHorizontal: 20,
    paddingVertical: 36
  },
  section: {
    gap: 12,
    paddingBottom: 12,
    paddingTop: 16
  },
  skeletonMagazineCopy: {
    alignItems: "flex-start",
    gap: 6,
    justifyContent: "center"
  }
});
