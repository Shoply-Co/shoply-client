import { useInfiniteQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import {
  listCreatorRecommendations,
  type CreatorRecommendationEnvelopeData
} from "@/shared/api/generated/shoply";

export const creatorRecommendationKeys = {
  all: ["creator-recommendations"] as const,
  list: (
    refreshSeed: string,
    excludeCreatorIds: string[],
    requireCustomSelection: boolean,
    categoryId?: string | null
  ) =>
    [
      ...creatorRecommendationKeys.all,
      refreshSeed,
      requireCustomSelection ? "custom-selection" : "all-creators",
      categoryId ?? "all-categories",
      ...excludeCreatorIds
    ] as const
};

const CREATOR_RECOMMENDATION_PAGE_LIMIT = 5;
const MAX_EXCLUDED_CREATOR_IDS = 100;

interface CreatorRecommendationPageParam {
  excludeCreatorIds: string[];
}

export function useCreatorRecommendations(
  refreshSeed: string,
  excludeCreatorIds: string[] = [],
  requireCustomSelection = false,
  categoryId?: string | null
) {
  const query = useInfiniteQuery({
    queryKey: creatorRecommendationKeys.list(
      refreshSeed,
      excludeCreatorIds,
      requireCustomSelection,
      categoryId
    ),
    initialPageParam: {
      excludeCreatorIds
    } satisfies CreatorRecommendationPageParam,
    queryFn: ({ pageParam }) =>
      listCreatorRecommendations({
        limit: CREATOR_RECOMMENDATION_PAGE_LIMIT,
        refreshSeed,
        requireCustomSelection,
        ...(categoryId ? { categoryId } : {}),
        ...(pageParam.excludeCreatorIds.length
          ? { excludeCreatorIds: pageParam.excludeCreatorIds }
          : {})
      }).then((response) => response.data.data),
    getNextPageParam: (lastPage, allPages) => {
      if (lastPage.items.length < CREATOR_RECOMMENDATION_PAGE_LIMIT) return undefined;

      const priorCreatorIds = new Set(
        allPages.slice(0, -1).flatMap((page) => page.items.map((item) => item.creator.userId))
      );
      if (lastPage.items.every((item) => priorCreatorIds.has(item.creator.userId))) {
        return undefined;
      }

      const loadedCreatorIds = uniqueCreatorIds([
        ...excludeCreatorIds,
        ...allPages.flatMap((page) => page.items.map((item) => item.creator.userId))
      ]);
      if (loadedCreatorIds.length >= MAX_EXCLUDED_CREATOR_IDS) return undefined;

      return {
        excludeCreatorIds: loadedCreatorIds
      } satisfies CreatorRecommendationPageParam;
    },
    staleTime: 60 * 1000,
    retry: 1
  });

  const data = useMemo(() => {
    const pages = query.data?.pages;
    const firstPage = pages?.[0];
    if (!firstPage) return undefined;

    const seenCreatorIds = new Set<string>();
    const items = pages
      .flatMap((page) => page.items)
      .filter((item) => {
        if (seenCreatorIds.has(item.creator.userId)) return false;
        seenCreatorIds.add(item.creator.userId);
        return true;
      });

    return { ...firstPage, items };
  }, [query.data?.pages]);

  return { ...query, data };
}

export type CreatorRecommendationResult = CreatorRecommendationEnvelopeData;

function uniqueCreatorIds(ids: string[]) {
  return [...new Set(ids)].slice(0, MAX_EXCLUDED_CREATOR_IDS);
}
