import { describe, expect, it } from "vitest";
import type {
  ReviewDetail as ApiReviewDetail,
  ReviewSummary as ApiReviewSummary
} from "@/shared/api/generated/shoply";
import { mapApiReviewDetail, mapApiReviewSummary } from "./review-mappers";

describe("mapApiReviewSummary", () => {
  it("keeps every unique brand and merchant while preserving video playback preference", () => {
    const review = {
      id: "review-1",
      author: { userId: "user-1", nickname: "shoply" },
      categoryId: "category-1",
      bodyPreview: "좋은 리뷰예요.",
      purchasePrice: 10000,
      disclosureState: "none",
      status: "published",
      publishedAt: "2026-07-13T00:00:00.000Z",
      metrics: {},
      brands: [
        { id: "brand-1", name: "브랜드 A" },
        { id: "brand-2", name: "브랜드 B" },
        { id: "brand-3", name: "브랜드 C" },
        { id: "brand-4", name: "브랜드 D" },
        { id: "brand-5", name: "브랜드 E" },
        { id: "brand-duplicate", name: " 브랜드 A " }
      ],
      merchantSites: [
        { id: "merchant-1", name: "구매처 A" },
        { id: "merchant-2", name: "구매처 B" },
        { id: "merchant-3", name: "구매처 C" },
        { id: "merchant-4", name: "구매처 D" },
        { id: "merchant-5", name: "구매처 E" }
      ],
      media: [
        {
          id: "media-1",
          mediaType: "video",
          storageKey: "https://cdn.example.com/review.mp4",
          storageUrl: "https://cdn.example.com/review.mp4",
          thumbnailUrl: "https://cdn.example.com/authored-cover.jpg",
          width: 720,
          height: 1_280,
          sortOrder: 0,
          status: "ready",
          responsiveUrls: {
            thumbnail: "https://cdn.example.com/generated-first-frame.jpg",
            video_720p: "https://cdn.example.com/review-720.mp4",
            video_1080p: "https://cdn.example.com/review.mp4"
          },
          variantsPayload: { playback: { mutedByDefault: false } }
        }
      ]
    } as unknown as ApiReviewSummary;

    const mapped = mapApiReviewSummary(review);

    expect(mapped.brandNames).toEqual(["브랜드 A", "브랜드 B", "브랜드 C", "브랜드 D", "브랜드 E"]);
    expect(mapped.merchantSiteNames).toEqual([
      "구매처 A",
      "구매처 B",
      "구매처 C",
      "구매처 D",
      "구매처 E"
    ]);
    expect(mapped.media[0]).toMatchObject({ width: 720, height: 1_280 });
    expect(mapped.media[0]?.mutedByDefault).toBe(false);
    expect(mapped.mediaType).toBe("video");
    expect(mapped.mediaUrl).toBe("https://cdn.example.com/authored-cover.jpg");
    expect(mapped.media[0]?.url).toBe("https://cdn.example.com/review.mp4");
    expect(mapped.media[0]?.previewVideoUrl).toBe("https://cdn.example.com/review-720.mp4");
    expect(mapped.media[0]?.previewUrl).toBe("https://cdn.example.com/authored-cover.jpg");
  });

  it("keeps legacy cover metadata separate from the native video source", () => {
    const review = {
      id: "legacy-video-review",
      author: { userId: "user-1", nickname: "shoply" },
      categoryId: "category-1",
      bodyPreview: "예전 영상 리뷰예요.",
      purchasePrice: 10000,
      disclosureState: "none",
      status: "published",
      publishedAt: "2026-07-13T00:00:00.000Z",
      metrics: {},
      representativeMediaUrl: "https://cdn.example.com/unrelated-cover.png",
      media: [
        {
          id: "legacy-video",
          mediaType: "video",
          storageKey: "https://cdn.example.com/review.mp4",
          storageUrl: "https://cdn.example.com/review.mp4",
          thumbnailUrl: "https://cdn.example.com/unrelated-cover.png",
          sortOrder: 0,
          status: "ready",
          responsiveUrls: {
            video_1080p: "https://cdn.example.com/review.mp4"
          }
        }
      ]
    } as unknown as ApiReviewSummary;

    const mapped = mapApiReviewSummary(review);

    expect(mapped.mediaType).toBe("video");
    expect(mapped.mediaUrl).toBe("https://cdn.example.com/unrelated-cover.png");
    expect(mapped.media[0]).toMatchObject({
      mediaType: "video",
      url: "https://cdn.example.com/review.mp4",
      previewVideoUrl: "https://cdn.example.com/review.mp4",
      previewUrl: "https://cdn.example.com/unrelated-cover.png",
      thumbnailUrl: "https://cdn.example.com/unrelated-cover.png"
    });
  });

  it("keeps ready image media primary while an earlier video is still processing", () => {
    const review = {
      id: "review-2",
      author: { userId: "user-1", nickname: "shoply" },
      categoryId: "category-1",
      bodyPreview: "처리 중인 영상이 있는 리뷰예요.",
      purchasePrice: 10000,
      disclosureState: "none",
      status: "published",
      publishedAt: "2026-07-13T00:00:00.000Z",
      metrics: {},
      representativeMediaUrl: "https://cdn.example.com/ready-image.jpg",
      media: [
        {
          id: "processing-video",
          mediaType: "video",
          storageKey: "https://cdn.example.com/processing-video.mp4",
          storageUrl: "https://cdn.example.com/processing-video.mp4",
          thumbnailUrl: "https://cdn.example.com/processing-video.jpg",
          sortOrder: 0,
          status: "processing"
        },
        {
          id: "ready-image",
          mediaType: "image",
          storageKey: "https://cdn.example.com/ready-image.jpg",
          storageUrl: "https://cdn.example.com/ready-image.jpg",
          sortOrder: 1,
          status: "ready"
        }
      ]
    } as unknown as ApiReviewSummary;

    const mapped = mapApiReviewSummary(review);

    expect(mapped.media.map((item) => item.id)).toEqual(["ready-image"]);
    expect(mapped.mediaType).toBe("image");
    expect(mapped.mediaUrl).toBe("https://cdn.example.com/ready-image.jpg");
  });

  it("keeps detail media in authored order without exposing media that is still processing", () => {
    const review = {
      id: "review-3",
      author: { userId: "user-1", nickname: "shoply" },
      categoryId: "category-1",
      body: "상세 리뷰예요.",
      bodyPreview: "상세 리뷰예요.",
      purchasePrice: 10000,
      disclosureState: "none",
      status: "published",
      publishedAt: "2026-07-13T00:00:00.000Z",
      metrics: {},
      representativeMediaUrl: "https://cdn.example.com/ready-image-1.jpg",
      links: [],
      media: [
        {
          id: "processing-video",
          mediaType: "video",
          storageKey: "https://cdn.example.com/processing-video.mp4",
          storageUrl: "https://cdn.example.com/processing-video.mp4",
          thumbnailUrl: "https://cdn.example.com/processing-video.jpg",
          sortOrder: 0,
          status: "processing"
        },
        {
          id: "ready-image-2",
          mediaType: "image",
          storageKey: "https://cdn.example.com/ready-image-2.jpg",
          storageUrl: "https://cdn.example.com/ready-image-2.jpg",
          sortOrder: 2,
          status: "ready"
        },
        {
          id: "ready-image-1",
          mediaType: "image",
          storageKey: "https://cdn.example.com/ready-image-1.jpg",
          storageUrl: "https://cdn.example.com/ready-image-1.jpg",
          sortOrder: 1,
          status: "ready"
        }
      ]
    } as unknown as ApiReviewDetail;

    const mapped = mapApiReviewDetail(review);

    expect(mapped.media.map((item) => item.id)).toEqual(["ready-image-1", "ready-image-2"]);
    expect(mapped.mediaType).toBe("image");
    expect(mapped.mediaUrl).toBe("https://cdn.example.com/ready-image-1.jpg");
  });

  it("keeps Shoply monolith sticker variants when mapping review detail links", () => {
    const variants = ["shoply_stamp", "shoply_ticket", "shoply_tag"] as const;
    const review = {
      id: "review-shoply-stickers",
      author: { userId: "user-1", nickname: "shoply" },
      categoryId: "category-1",
      body: "쇼플리 스티커를 사용한 리뷰예요.",
      bodyPreview: "쇼플리 스티커를 사용한 리뷰예요.",
      purchasePrice: 10000,
      disclosureState: "none",
      status: "published",
      publishedAt: "2026-07-13T00:00:00.000Z",
      metrics: {},
      media: [
        {
          id: "media-1",
          mediaType: "image",
          storageKey: "https://cdn.example.com/review.jpg",
          storageUrl: "https://cdn.example.com/review.jpg",
          sortOrder: 0,
          status: "ready"
        }
      ],
      links: variants.map((visualVariant, index) => ({
        id: `link-${index + 1}`,
        reviewId: "review-shoply-stickers",
        mediaId: "media-1",
        inputMethod: "media_sticker",
        label: `Shoply ${index + 1}`,
        stickerType: "asset_cutout",
        visualVariant,
        destination: {
          normalizedUrl: `https://shop.example.com/item-${index + 1}`,
          domain: "shop.example.com",
          merchantSite: { name: "Shoply Store" }
        },
        xRatio: 0.5,
        yRatio: 0.5,
        widthRatio: 0.3,
        heightRatio: 0.1,
        status: "active"
      }))
    } as unknown as ApiReviewDetail;

    const mapped = mapApiReviewDetail(review);

    expect(mapped.stickers.map((sticker) => sticker.visualVariant)).toEqual(variants);
  });

  it("keeps a saved sticker placement when the detail response omits its joined destination", () => {
    const review = {
      id: "review-link-without-destination",
      author: { userId: "user-1", nickname: "shoply" },
      categoryId: "category-1",
      body: "저장된 링크 스티커가 있는 리뷰예요.",
      bodyPreview: "저장된 링크 스티커가 있는 리뷰예요.",
      purchasePrice: 10000,
      disclosureState: "none",
      status: "published",
      metrics: {},
      media: [
        {
          id: "media-1",
          mediaType: "image",
          storageKey: "https://cdn.example.com/review.jpg",
          storageUrl: "https://cdn.example.com/review.jpg",
          sortOrder: 0,
          status: "ready"
        }
      ],
      links: [
        {
          id: "link-1",
          reviewId: "review-link-without-destination",
          mediaId: "media-1",
          inputMethod: "media_sticker",
          label: "상품 보기",
          stickerType: "asset_cutout",
          visualVariant: "shoply_ticket",
          destination: null,
          offer: null,
          xRatio: "0.37",
          yRatio: "0.62",
          widthRatio: "0.31",
          heightRatio: "0.1",
          status: "active"
        }
      ]
    } as unknown as ApiReviewDetail;

    const mapped = mapApiReviewDetail(review);

    expect(mapped.stickers).toEqual([
      expect.objectContaining({
        id: "link-1",
        mediaId: "media-1",
        url: "",
        xRatio: 0.37,
        yRatio: 0.62,
        widthRatio: 0.31,
        heightRatio: 0.1,
        visualVariant: "shoply_ticket"
      })
    ]);
    expect(mapped.hasLinks).toBe(true);
  });

  it.each([
    ["none", "none"],
    ["direct_purchase", "direct_purchase"],
    ["affiliate", "affiliate"],
    ["paid_sponsorship", "sponsored"],
    ["gifted", "provided"]
  ] as const)("maps detail disclosure %s into the editable display state %s", (input, expected) => {
    const review = {
      id: `review-disclosure-${input}`,
      author: { userId: "user-1", nickname: "shoply" },
      categoryId: "category-1",
      body: "고지 상태를 확인하는 상세 리뷰예요.",
      bodyPreview: "고지 상태를 확인하는 상세 리뷰예요.",
      purchasePrice: 10000,
      disclosureState: input,
      status: "published",
      metrics: {},
      media: [],
      links: []
    } as unknown as ApiReviewDetail;

    expect(mapApiReviewDetail(review).disclosureState).toBe(expected);
  });

  it.each([
    ["pending", "인증 대기"],
    ["verified", "구매 인증"],
    ["review_required", "인증 검토"],
    ["rejected", "인증 반려"]
  ] as const)("maps purchase verification status %s to %s", (purchaseVerifiedStatus, label) => {
    const review = {
      id: `review-${purchaseVerifiedStatus}`,
      author: { userId: "user-1", nickname: "shoply" },
      categoryId: "category-1",
      bodyPreview: "구매 인증 상태가 있는 리뷰예요.",
      purchasePrice: 10000,
      purchaseVerifiedStatus,
      disclosureState: "none",
      status: "published",
      metrics: {},
      media: []
    } as unknown as ApiReviewSummary;

    expect(mapApiReviewSummary(review)).toMatchObject({
      purchaseVerifiedStatus,
      creatorBadge: label
    });
  });
});
