import type { MagazineIssue } from "@/entities/magazine";
import type { DisclosureState, ReviewMediaItem, ReviewSummary } from "@/entities/review";

const DISCLOSURE_STATES = new Set<DisclosureState>([
  "none",
  "direct_purchase",
  "affiliate",
  "sponsored",
  "ad",
  "provided"
]);

export function magazineReviewSummaries(issue: MagazineIssue | undefined): ReviewSummary[] {
  if (!issue) return [];

  const seen = new Set<string>();
  const summaries: ReviewSummary[] = [];

  for (const item of issue.sections.flatMap((section) => section.items)) {
    const reviewId = item.reviewId ?? item.facts?.reviewId;
    if (!reviewId || seen.has(reviewId)) continue;
    seen.add(reviewId);

    const facts = item.facts;
    const mediaUrl = facts?.mediaUrl ?? "";
    const mediaType = inferMediaType(mediaUrl);
    const media: ReviewMediaItem[] = mediaUrl
      ? [
          {
            id: facts?.mediaId ?? reviewId,
            mediaType,
            url: mediaUrl,
            previewUrl: mediaUrl,
            width: facts?.mediaWidth,
            height: facts?.mediaHeight
          }
        ]
      : [];
    const disclosureState = isDisclosureState(facts?.disclosureState)
      ? facts.disclosureState
      : "none";
    const brandName = facts?.brandName?.trim() ?? "";
    const merchantName = facts?.merchantName?.trim() ?? "";

    summaries.push({
      id: reviewId,
      authorId: facts?.authorUserId,
      productId: facts?.productId,
      brandId: facts?.brandId,
      productName: facts?.productName?.trim() || "매거진 리뷰",
      brandName,
      brandNames: brandName ? [brandName] : [],
      merchantSiteNames: merchantName ? [merchantName] : [],
      creatorNickname: facts?.authorNickname?.trim() ?? "",
      purchaseVerifiedStatus: facts?.purchaseVerifiedStatus ?? "none",
      mediaUrl,
      mediaType,
      media,
      category: "",
      price: Number.isFinite(facts?.purchasePrice) ? (facts?.purchasePrice ?? 0) : 0,
      body: "",
      disclosureState,
      likes: 0,
      saves: 0,
      hasLinks: false,
      stickers: [],
      publishedAt: facts?.sourcePublishedAt ?? null
    });
  }

  return summaries;
}

function isDisclosureState(value: string | undefined): value is DisclosureState {
  return Boolean(value && DISCLOSURE_STATES.has(value as DisclosureState));
}

function inferMediaType(url: string): ReviewMediaItem["mediaType"] {
  return /\.(?:m4v|mov|mp4|webm)(?:[?#]|$)/i.test(url) ? "video" : "image";
}
