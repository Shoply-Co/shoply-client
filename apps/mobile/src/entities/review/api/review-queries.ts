import {
  keepPreviousData,
  useInfiniteQuery,
  useMutation,
  useQueries,
  useQuery,
  useQueryClient
} from "@tanstack/react-query";
import type { QueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef } from "react";
import { apiRequest, type ApiEnvelope } from "@/shared/api/client";
import type {
  HomeEnvelope,
  HomeEnvelopeData,
  ActivityReviewSummaryListEnvelope,
  ReviewDetail as ApiReviewDetail,
  ReviewReport,
  ReviewSummaryListEnvelope,
  SearchReviewListEnvelope
} from "@/shared/api/generated/shoply";
import {
  extractHomeReviewSummaries,
  mapApiReviewDetail,
  mapApiReviewSummary
} from "./review-mappers";
import { buildHomeReviewPagePath, buildHomeSectionPath } from "./home-request";
import {
  pendingPurchaseVerificationRefetchInterval,
  syncReviewPurchaseVerificationQueries
} from "./purchase-verification-refresh";
import {
  MY_PROFILE_REVIEWS_PATH,
  reviewSummaryRowsFromResponse,
  sortMyReviewRowsNewestFirst
} from "./profile-review-response";
import { unwrapSearchReviewList } from "./search-review-response";
import { uniqueReviewsById } from "../lib/unique-reviews";
import { isTerminalPurchaseVerificationStatus } from "../model/purchase-verification";
import type { ReviewSummary } from "../model/types";

export interface SearchReviewFilters {
  query: string;
  categoryId?: string | null;
  priceMin?: number | null;
  priceMax?: number | null;
  userId?: string | null;
  facetFilters?: SearchReviewFacetFilter[];
}

export interface SearchReviewFacetFilter {
  key: string;
  value: string;
}

export interface ReportReasonOption {
  code: string;
  label: string;
  description?: string;
}

export type ReviewInteractionType = "like" | "save";
export type ReviewActivityType = "viewed" | "saved" | "liked";

export const reviewKeys = {
  all: ["reviews"] as const,
  detail: (reviewId?: string) => ["review", "detail", reviewId] as const,
  viewerActivity: () => [...reviewKeys.all, "viewer-activity"] as const,
  activity: (activityType?: ReviewActivityType) =>
    ["users", "me", "activity", "reviews", ...(activityType ? [activityType] : [])] as const,
  profile: (userId?: string) => ["profile", "reviews", userId] as const,
  myProfile: (userId?: string) => ["profile", "reviews", userId, "mine"] as const,
  home: () => ["home", "reviews"] as const,
  search: () => ["search", "reviews"] as const,
  reportReasons: () => [...reviewKeys.all, "report-reasons"] as const
};

interface HomeReviewsPage {
  reviews: ReviewSummary[];
  nextCursor: string | null;
  home: HomeEnvelopeData;
}

interface HomeReviewsPageParam {
  cursor: string | null;
}

interface SearchReviewsPage {
  reviews: ReviewSummary[];
  nextCursor: string | null;
  searchMeta?: SearchReviewListEnvelope["searchMeta"];
}

interface SearchReviewsPageParam {
  cursor: string | null;
}

interface ReviewListQueryOptions {
  enabled?: boolean;
  mediaOnly?: boolean;
}

export const DEFAULT_SEARCH_REVIEWS_REFRESH_SEED = "search-default";
export const DEFAULT_HOME_REVIEWS_REFRESH_SEED = "home-initial";
const SEARCH_REVIEW_PAGE_LIMIT = 36;

export function useHomeReviews(
  categoryId?: string | null,
  refreshSeed?: string,
  userId?: string,
  options: ReviewListQueryOptions = {}
) {
  const query = useInfiniteQuery({
    queryKey: homeReviewsQueryKey(categoryId, refreshSeed, userId),
    enabled: options.enabled ?? true,
    placeholderData: keepPreviousData,
    initialPageParam: { cursor: null } as HomeReviewsPageParam,
    queryFn: ({ pageParam }) => fetchHomeReviewsPage(categoryId, refreshSeed, pageParam),
    getNextPageParam: (lastPage: HomeReviewsPage) => {
      if (!lastPage.nextCursor) return undefined;
      return {
        cursor: lastPage.nextCursor
      } satisfies HomeReviewsPageParam;
    },
    retry: 1
  });

  const reviews = useMemo(
    () => mediaReviews(uniqueReviewsById(query.data?.pages.flatMap((page) => page.reviews) ?? [])),
    [query.data?.pages]
  );

  return {
    ...query,
    data: reviews,
    home: query.data?.pages[0]?.home
  };
}

export async function prefetchInitialHomeReviews(client: QueryClient, userId?: string | null) {
  const result = await client.fetchInfiniteQuery({
    queryKey: homeReviewsQueryKey(null, DEFAULT_HOME_REVIEWS_REFRESH_SEED, userId),
    initialPageParam: { cursor: null } as HomeReviewsPageParam,
    queryFn: ({ pageParam }) =>
      fetchHomeReviewsPage(null, DEFAULT_HOME_REVIEWS_REFRESH_SEED, pageParam),
    getNextPageParam: (lastPage: HomeReviewsPage) => {
      if (!lastPage.nextCursor) return undefined;
      return { cursor: lastPage.nextCursor } satisfies HomeReviewsPageParam;
    }
  });

  return uniqueReviewsById(result.pages.flatMap((page) => page.reviews));
}

export function useHomeSection(
  sectionKey: string,
  categoryId: string | null | undefined,
  refreshSeed: string | undefined,
  excludedReviewIds: string[],
  enabled = true
) {
  return useQuery({
    queryKey: [
      "home",
      "section",
      sectionKey,
      categoryId ?? "all",
      refreshSeed ?? "stable",
      excludedReviewIds
    ],
    enabled,
    queryFn: () => fetchHomeSection(sectionKey, categoryId, refreshSeed, excludedReviewIds),
    staleTime: 60 * 1000,
    retry: 1
  });
}

export function useSearchReviews(
  filters: SearchReviewFilters,
  refreshSeed?: string,
  options: ReviewListQueryOptions = {}
) {
  const mediaOnly = options.mediaOnly ?? false;
  const query = useInfiniteQuery({
    queryKey: searchReviewsQueryKey(filters, refreshSeed, mediaOnly),
    enabled: options.enabled ?? true,
    placeholderData: keepPreviousData,
    initialPageParam: { cursor: null } as SearchReviewsPageParam,
    queryFn: ({ pageParam }) =>
      fetchSearchReviewsPage(filters, refreshSeed, pageParam, { mediaOnly }),
    getNextPageParam: (lastPage: SearchReviewsPage) => {
      if (!lastPage.nextCursor) return undefined;
      return {
        cursor: lastPage.nextCursor
      } satisfies SearchReviewsPageParam;
    },
    retry: 1
  });

  const reviews = useMemo(() => {
    const pageReviews = uniqueReviewsById(query.data?.pages.flatMap((page) => page.reviews) ?? []);
    return mediaOnly ? mediaReviews(pageReviews) : pageReviews;
  }, [mediaOnly, query.data?.pages]);
  const searchMeta = query.isPlaceholderData ? undefined : query.data?.pages[0]?.searchMeta;

  return {
    ...query,
    data: reviews,
    searchMeta
  };
}

export async function prefetchInitialSearchReviews(client: QueryClient, userId?: string | null) {
  const filters = initialSearchReviewFilters(userId);
  const result = await client.fetchInfiniteQuery({
    queryKey: searchReviewsQueryKey(filters, DEFAULT_SEARCH_REVIEWS_REFRESH_SEED),
    initialPageParam: { cursor: null } as SearchReviewsPageParam,
    queryFn: ({ pageParam }) =>
      fetchSearchReviewsPage(filters, DEFAULT_SEARCH_REVIEWS_REFRESH_SEED, pageParam),
    getNextPageParam: (lastPage: SearchReviewsPage) => {
      if (!lastPage.nextCursor) return undefined;
      return {
        cursor: lastPage.nextCursor
      } satisfies SearchReviewsPageParam;
    }
  });

  return uniqueReviewsById(result.pages.flatMap((page) => page.reviews));
}

function initialSearchReviewFilters(userId?: string | null): SearchReviewFilters {
  return {
    query: "",
    categoryId: null,
    priceMin: null,
    priceMax: null,
    userId: userId ?? null
  };
}

function searchReviewsQueryKey(
  filters: SearchReviewFilters,
  refreshSeed?: string,
  mediaOnly = false
) {
  return [
    "search",
    "reviews",
    normalizeSearchReviewFilters(filters),
    refreshSeed ?? "stable",
    mediaOnly ? "media-only" : "all"
  ] as const;
}

function homeReviewsQueryKey(
  categoryId?: string | null,
  refreshSeed?: string,
  userId?: string | null
) {
  return [
    "home",
    "reviews",
    categoryId ?? "all",
    refreshSeed ?? "stable",
    userId ?? "anonymous"
  ] as const;
}

async function fetchHomeReviewsPage(
  categoryId: string | null | undefined,
  refreshSeed: string | undefined,
  pageParam: HomeReviewsPageParam
) {
  const path = buildHomeReviewPagePath(categoryId, refreshSeed, pageParam.cursor);

  const homeEnvelope = await apiRequest<HomeEnvelope | ApiEnvelope<HomeEnvelope>>(path, {
    unwrapEnvelope: false
  });
  const home = unwrapResponseEnvelope(homeEnvelope);
  const payload = home.data ?? (home as unknown as HomeEnvelopeData);
  const payloadPage = (payload as HomeEnvelopeData & { page?: { nextCursor?: string | null } })
    .page;

  return {
    reviews: mediaReviews(extractHomeReviewSummaries(payload)),
    nextCursor: home.page?.nextCursor ?? payloadPage?.nextCursor ?? null,
    home: payload
  } satisfies HomeReviewsPage;
}

async function fetchHomeSection(
  sectionKey: string,
  categoryId: string | null | undefined,
  refreshSeed: string | undefined,
  excludedReviewIds: string[]
) {
  const path = buildHomeSectionPath(sectionKey, categoryId, refreshSeed, excludedReviewIds);

  const homeEnvelope = await apiRequest<HomeEnvelope | ApiEnvelope<HomeEnvelope>>(path, {
    unwrapEnvelope: false
  });
  const home = unwrapResponseEnvelope(homeEnvelope);
  const payload = home.data ?? (home as unknown as HomeEnvelopeData);
  return {
    section: payload.sections.find((section) => section.key === sectionKey),
    reviews: mediaReviews(extractHomeReviewSummariesForSection(payload, sectionKey))
  };
}

function extractHomeReviewSummariesForSection(home: HomeEnvelopeData, sectionKey: string) {
  const section = home.sections.find((item) => item.key === sectionKey);
  if (!section) return [];
  return extractHomeReviewSummaries({ ...home, sections: [section] });
}

async function fetchSearchReviewsPage(
  filters: SearchReviewFilters,
  refreshSeed: string | undefined,
  pageParam: SearchReviewsPageParam,
  options: { mediaOnly?: boolean } = {}
) {
  const normalizedFilters = normalizeSearchReviewFilters(filters);
  const params = new URLSearchParams({ limit: String(SEARCH_REVIEW_PAGE_LIMIT) });
  if (normalizedFilters.query) params.set("q", normalizedFilters.query);
  if (normalizedFilters.categoryId) params.set("categoryId", normalizedFilters.categoryId);
  if (normalizedFilters.priceMin !== null)
    params.set("priceMin", String(normalizedFilters.priceMin));
  if (normalizedFilters.priceMax !== null)
    params.set("priceMax", String(normalizedFilters.priceMax));
  for (const facetFilter of normalizedFilters.facetFilters) {
    params.append("facetFilters", `${facetFilter.key}:${facetFilter.value}`);
  }
  if (refreshSeed) params.set("refreshSeed", refreshSeed);
  if (pageParam.cursor) params.set("cursor", pageParam.cursor);

  const resultEnvelope = await apiRequest<
    SearchReviewListEnvelope | ApiEnvelope<SearchReviewListEnvelope>
  >(`/search/reviews?${params.toString()}`, {
    unwrapEnvelope: false
  });
  const result = unwrapSearchReviewList(resultEnvelope);
  const mappedReviews = (result.data ?? []).map((review, index) =>
    mapApiReviewSummary(review, index)
  );
  return {
    reviews: options.mediaOnly ? mediaReviews(mappedReviews) : mappedReviews,
    nextCursor: result.page?.nextCursor ?? null,
    ...(result.searchMeta ? { searchMeta: result.searchMeta } : {})
  } satisfies SearchReviewsPage;
}

function normalizeSearchReviewFilters(filters: SearchReviewFilters) {
  const query = filters.query.trim();
  return {
    query,
    categoryId: filters.categoryId ?? null,
    priceMin: filters.priceMin ?? null,
    priceMax: filters.priceMax ?? null,
    userId: query ? null : (filters.userId ?? null),
    facetFilters: normalizeFacetFilters(filters.facetFilters ?? [])
  };
}

function normalizeFacetFilters(filters: SearchReviewFacetFilter[]) {
  return [...filters]
    .filter((filter) => filter.key.trim() && filter.value.trim())
    .map((filter) => ({ key: filter.key.trim(), value: filter.value.trim() }))
    .sort(
      (left, right) => left.key.localeCompare(right.key) || left.value.localeCompare(right.value)
    );
}

function unwrapResponseEnvelope<T>(value: T | ApiEnvelope<T>): T {
  if (value && typeof value === "object" && "meta" in value && "data" in value) {
    return (value as ApiEnvelope<T>).data;
  }
  return value as T;
}

export function useReviewDetail(reviewId?: string) {
  const queryClient = useQueryClient();
  const lastSyncedTerminalStatusRef = useRef<string | null>(null);
  const purchaseVerificationPollWindowRef = useRef<{
    reviewId: string;
    startedAt: number;
  } | null>(null);
  const query = useQuery({
    queryKey: reviewKeys.detail(reviewId),
    queryFn: () => fetchReviewDetail(reviewId),
    enabled: Boolean(reviewId),
    refetchInterval: (activeQuery) => {
      const review = activeQuery.state.data;
      if (review?.purchaseVerifiedStatus !== "pending") {
        purchaseVerificationPollWindowRef.current = null;
        return false;
      }

      if (purchaseVerificationPollWindowRef.current?.reviewId !== review.id) {
        purchaseVerificationPollWindowRef.current = {
          reviewId: review.id,
          startedAt: Date.now()
        };
      }

      return pendingPurchaseVerificationRefetchInterval(
        review,
        Date.now() - purchaseVerificationPollWindowRef.current.startedAt
      );
    },
    refetchIntervalInBackground: false,
    retry: 1
  });

  useEffect(() => {
    const review = query.data;
    const status = review?.purchaseVerifiedStatus;
    if (!review || !isTerminalPurchaseVerificationStatus(status)) return;
    const terminalKey = `${review.id}:${status}`;
    if (lastSyncedTerminalStatusRef.current === terminalKey) return;
    lastSyncedTerminalStatusRef.current = terminalKey;
    void syncReviewPurchaseVerificationQueries(queryClient, review).catch(() => undefined);
  }, [query.data, queryClient]);

  return query;
}

export function useReviewDetails(reviewIds: string[], enabled = true) {
  const normalizedReviewIds = useMemo(() => [...new Set(reviewIds.filter(Boolean))], [reviewIds]);

  return useQueries({
    queries: normalizedReviewIds.map((reviewId) => ({
      queryKey: reviewKeys.detail(reviewId),
      queryFn: () => fetchReviewDetail(reviewId),
      enabled,
      retry: 1
    })),
    combine: (results) => ({
      data: results.flatMap((result) => (result.data ? [result.data] : [])),
      isError: results.length > 0 && results.every((result) => result.isError),
      isFetching: results.some((result) => result.isFetching),
      isPending: enabled && results.some((result) => result.isPending),
      refetch: () => Promise.all(results.map((result) => result.refetch()))
    })
  });
}

export async function fetchReviewDetail(reviewId?: string) {
  if (!reviewId) throw new Error("reviewId is required");
  const result = await apiRequest<ApiReviewDetail>(`/reviews/${reviewId}`);
  return mapApiReviewDetail(result);
}

export function useReviewActivityState(enabled: boolean) {
  return useQuery({
    queryKey: reviewKeys.viewerActivity(),
    enabled,
    queryFn: async () => {
      const response = await apiRequest<
        | Array<{ id: string; _activityTypes?: string[] }>
        | { data?: Array<{ id: string; _activityTypes?: string[] }> }
      >("/users/me/activity/reviews?limit=100");
      const reviews = Array.isArray(response) ? response : (response.data ?? []);
      const activity: Record<string, { liked?: boolean; saved?: boolean }> = {};

      for (const review of reviews) {
        const activityTypes = new Set(review._activityTypes ?? []);
        activity[review.id] = {
          liked: activityTypes.has("like"),
          saved: activityTypes.has("save")
        };
      }

      return activity;
    },
    retry: 1
  });
}

export function useMyActivityReviews(activityType: ReviewActivityType, enabled: boolean) {
  return useQuery({
    queryKey: reviewKeys.activity(activityType),
    enabled,
    queryFn: async () => {
      const response = await apiRequest<ActivityReviewSummaryListEnvelope>(
        `/users/me/activity/reviews?type=${activityType}&limit=100`,
        { unwrapEnvelope: false }
      );
      const reviews = Array.isArray(response?.data) ? response.data : [];
      return reviews.map((review, index) => mapApiReviewSummary(review, index));
    },
    placeholderData: keepPreviousData,
    retry: 1
  });
}

export function usePublicProfileReviews(userId?: string, enabled = true) {
  return useQuery({
    queryKey: reviewKeys.profile(userId),
    enabled: enabled && Boolean(userId),
    queryFn: async () => {
      const response = await apiRequest<
        ReviewSummaryListEnvelope | ApiEnvelope<ReviewSummaryListEnvelope>
      >(`/reviews?authorUserId=${userId}&limit=120`, {
        auth: false,
        unwrapEnvelope: false
      });
      const rows = reviewSummaryRowsFromResponse(response);
      return mediaReviews(rows.map((review, index) => mapApiReviewSummary(review, index)));
    },
    placeholderData: keepPreviousData,
    retry: 1
  });
}

export function useMyProfileReviews(userId?: string, enabled = true) {
  return useQuery({
    queryKey: reviewKeys.myProfile(userId),
    enabled: enabled && Boolean(userId),
    queryFn: async () => {
      const response = await apiRequest<
        ReviewSummaryListEnvelope | ApiEnvelope<ReviewSummaryListEnvelope>
      >(MY_PROFILE_REVIEWS_PATH, {
        unwrapEnvelope: false
      });
      const rows = sortMyReviewRowsNewestFirst(reviewSummaryRowsFromResponse(response));
      return rows.map((review, index) => mapApiReviewSummary(review, index));
    },
    placeholderData: keepPreviousData,
    retry: 1
  });
}

export function useToggleReviewInteraction() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      reviewId,
      interactionType,
      active,
      sourceSurface = "review_detail"
    }: {
      reviewId: string;
      interactionType: ReviewInteractionType;
      active: boolean;
      sourceSurface?: string;
    }) => setReviewInteraction(reviewId, interactionType, active, sourceSurface),
    onSuccess: async (_data, variables) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: reviewKeys.viewerActivity() }),
        queryClient.invalidateQueries({ queryKey: reviewKeys.detail(variables.reviewId) }),
        queryClient.invalidateQueries({ queryKey: reviewKeys.home() }),
        queryClient.invalidateQueries({ queryKey: reviewKeys.activity() })
      ]);
    }
  });
}

export function useReviewReportReasons() {
  return useQuery({
    queryKey: reviewKeys.reportReasons(),
    queryFn: () => apiRequest<ReportReasonOption[]>("/reviews/report-reasons", { auth: false }),
    retry: 1
  });
}

export function submitReviewReport(reviewId: string, reasonCode: string, reasonText?: string) {
  return apiRequest<ReviewReport>(`/reviews/${reviewId}/reports`, {
    method: "POST",
    body: JSON.stringify({
      reasonCode,
      reasonText: reasonText?.trim() || undefined,
      sourceSurface: "review_detail"
    })
  });
}

function setReviewInteraction(
  reviewId: string,
  interactionType: ReviewInteractionType,
  active: boolean,
  sourceSurface = "review_detail"
) {
  return apiRequest<void>(`/reviews/${reviewId}/interactions/${interactionType}`, {
    method: active ? "PUT" : "DELETE",
    body: active
      ? JSON.stringify({
          sourceSurface,
          clientEventId: `${sourceSurface}-${interactionType}-${reviewId}-${Date.now()}`
        })
      : undefined
  });
}

function mediaReviews(reviews: ReviewSummary[]) {
  return reviews.filter((review) => Boolean(review.mediaUrl));
}
