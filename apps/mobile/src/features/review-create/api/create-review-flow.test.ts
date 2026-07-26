import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  apiRequest: vi.fn(),
  uploadMultipartFile: vi.fn()
}));

vi.mock("@/shared/api/client", () => ({ apiRequest: mocks.apiRequest }));
vi.mock("@/shared/api/multipart-file", () => ({
  uploadMultipartFile: mocks.uploadMultipartFile
}));

import {
  addDirectPurchaseLink,
  attachPurchaseProof,
  attachReviewMedia,
  createDeduplicatedDirectPurchaseOfferResolver,
  createReviewDraft,
  requestReviewPublish,
  resolveDirectPurchaseOffer
} from "./create-review-flow";

describe("attachReviewMedia", () => {
  beforeEach(() => {
    mocks.apiRequest.mockReset();
    mocks.uploadMultipartFile.mockReset();
    mocks.uploadMultipartFile.mockResolvedValue({
      uploadAssetId: "00000000-0000-4000-8000-000000000901",
      expiresAt: "2026-07-27T00:00:00.000Z",
      storageKey: "review-media/video/user/review.mp4",
      thumbnailKey: "review-media/video/user/review-thumb.jpg",
      contentType: "video/mp4",
      sizeBytes: 1_024,
      originalSizeBytes: 2_048,
      sha256: "processed",
      originalSha256: "original",
      width: 720,
      height: 1_280,
      durationMs: 30_000,
      variantsPayload: { processing: { mode: "transcoded" } }
    });
    mocks.apiRequest.mockResolvedValue({ id: "media-1" });
  });

  it("uploads a selected video as multipart and attaches the processed media", async () => {
    await attachReviewMedia("review-1", {
      uri: "file:///tmp/review.mov",
      mediaType: "video",
      fileName: "review.mov",
      mimeType: "video/quicktime",
      durationMs: 65_000,
      trimStartMs: 12_000,
      trimDurationMs: 30_000,
      mutedByDefault: false,
      sortOrder: 2
    });

    expect(mocks.uploadMultipartFile).toHaveBeenCalledWith(
      "/uploads/review-media",
      expect.objectContaining({
        uri: "file:///tmp/review.mov",
        fileName: "review.mov",
        mimeType: "video/quicktime",
        fields: {
          mediaType: "video",
          fileName: "review.mov",
          durationMs: 65_000,
          trimStartMs: 12_000,
          trimDurationMs: 30_000,
          mutedByDefault: "false"
        }
      })
    );

    expect(mocks.apiRequest.mock.calls[0]?.[0]).toBe("/reviews/review-1/media");
    const attachBody = JSON.parse(String(mocks.apiRequest.mock.calls[0]?.[1]?.body));
    expect(attachBody).toMatchObject({
      uploadAssetId: "00000000-0000-4000-8000-000000000901",
      sortOrder: 2
    });
    expect(attachBody).not.toHaveProperty("storageKey");
    expect(attachBody).not.toHaveProperty("sha256");
  });

  it("uses the same multipart path for review images", async () => {
    await attachReviewMedia("review-2", {
      uri: "file:///tmp/review.jpg",
      mediaType: "image",
      fileName: "review.jpg",
      mimeType: "image/jpeg"
    });

    expect(mocks.uploadMultipartFile).toHaveBeenCalledWith(
      "/uploads/review-media",
      expect.objectContaining({
        uri: "file:///tmp/review.jpg",
        fileName: "review.jpg",
        mimeType: "image/jpeg",
        fields: expect.objectContaining({ mediaType: "image" })
      })
    );
  });

  it("does not send locally measured canonical metadata during attachment", async () => {
    mocks.uploadMultipartFile.mockResolvedValue({
      uploadAssetId: "00000000-0000-4000-8000-000000000902",
      expiresAt: "2026-07-27T00:00:00.000Z",
      storageKey: "review-media/video/user/review.mp4",
      contentType: "video/mp4",
      sizeBytes: 1_024,
      originalSizeBytes: 2_048,
      sha256: "processed",
      originalSha256: "original",
      width: null,
      height: null,
      durationMs: 30_000
    });
    mocks.apiRequest.mockResolvedValue({ id: "media-2" });

    await attachReviewMedia("review-3", {
      uri: "file:///tmp/landscape.mp4",
      mediaType: "video",
      width: 1_920,
      height: 1_080
    });

    const attachBody = JSON.parse(String(mocks.apiRequest.mock.calls[0]?.[1]?.body));
    expect(attachBody).toEqual({
      uploadAssetId: "00000000-0000-4000-8000-000000000902",
      sortOrder: 0
    });
  });

  it("does not attach malformed upload metadata to a review", async () => {
    mocks.uploadMultipartFile.mockResolvedValue({
      contentType: "image/jpeg",
      sizeBytes: 1_024,
      originalSizeBytes: 1_024,
      sha256: "processed",
      originalSha256: "original"
    });

    await expect(
      attachReviewMedia("review-4", {
        uri: "file:///tmp/review.jpg",
        mediaType: "image",
        fileName: "review.jpg",
        mimeType: "image/jpeg"
      })
    ).rejects.toThrow("미디어 업로드 정보를 확인하지 못했어요");
    expect(mocks.apiRequest).not.toHaveBeenCalled();
  });
});

describe("createReviewDraft", () => {
  beforeEach(() => {
    mocks.apiRequest.mockReset();
    mocks.uploadMultipartFile.mockReset();
    mocks.apiRequest.mockResolvedValue({ id: "review-1" });
  });

  it("sends the required brand, merchant, and price contract", async () => {
    await createReviewDraft({
      categoryId: "category-1",
      brandIds: ["brand-1", "brand-1"],
      merchantSiteIds: ["merchant-1"],
      purchasePrice: 12_000,
      disclosureState: "none"
    });

    const body = JSON.parse(String(mocks.apiRequest.mock.calls[0]?.[1]?.body));
    expect(body).toMatchObject({
      brandId: "brand-1",
      brandIds: ["brand-1"],
      merchantSiteIds: ["merchant-1"],
      purchasePrice: 12_000,
      body: ""
    });
    expect(body).not.toHaveProperty("title");
  });

  it.each([
    {
      patch: { brandIds: [] },
      message: "브랜드"
    },
    {
      patch: { merchantSiteIds: [] },
      message: "구매처"
    },
    {
      patch: { purchasePrice: 0 },
      message: "구매금액"
    }
  ])(
    "rejects incomplete required review data before creating a draft",
    async ({ patch, message }) => {
      await expect(
        createReviewDraft({
          categoryId: "category-1",
          brandIds: ["brand-1"],
          merchantSiteIds: ["merchant-1"],
          purchasePrice: 12_000,
          disclosureState: "none",
          ...patch
        })
      ).rejects.toThrow(message);
      expect(mocks.apiRequest).not.toHaveBeenCalled();
    }
  );
});

describe("review purchase link requests", () => {
  beforeEach(() => {
    mocks.apiRequest.mockReset();
    mocks.uploadMultipartFile.mockReset();
  });

  const link = {
    id: "link-1",
    label: "상품 보기",
    url: "https://shop.example.com/products/1",
    stickerType: "button" as const,
    xRatio: 0.2,
    yRatio: 0.3,
    widthRatio: 0.25,
    heightRatio: 0.08,
    editorInitialWidthRatio: 0.25,
    editorInitialHeightRatio: 0.08,
    visualVariant: "pill" as const,
    assetUrl: null,
    merchantSiteId: "merchant-1",
    merchantName: "예시 스토어"
  };

  it("resolves an offer using only fields in the generated API contract", async () => {
    mocks.apiRequest.mockResolvedValue({
      offer: { id: "offer-1" },
      destination: { id: "destination-1" }
    });

    await resolveDirectPurchaseOffer({
      productId: "product-1",
      productName: "테스트 상품",
      link,
      price: 12_000
    });

    expect(mocks.apiRequest.mock.calls[0]?.[0]).toBe("/product-offers/resolve");
    const body = JSON.parse(String(mocks.apiRequest.mock.calls[0]?.[1]?.body));
    expect(body).toEqual({
      productId: "product-1",
      offerType: "external_link",
      title: "테스트 상품",
      merchantSiteId: "merchant-1",
      price: 12_000,
      currency: "KRW",
      originalUrl: "https://shop.example.com/products/1",
      destinationType: "external_url"
    });
    expect(body).not.toHaveProperty("merchantName");
  });

  it("shares one in-flight offer resolution for duplicate purchase URLs", async () => {
    mocks.apiRequest.mockResolvedValue({
      offer: { id: "offer-1" },
      destination: { id: "destination-1" }
    });
    const resolveOfferOnce = createDeduplicatedDirectPurchaseOfferResolver();
    const input = {
      productId: "product-1",
      productName: "테스트 상품",
      link,
      price: 12_000
    };

    const first = resolveOfferOnce(input);
    const duplicate = resolveOfferOnce({
      ...input,
      link: { ...link, id: "link-2" }
    });
    const different = resolveOfferOnce({
      ...input,
      link: {
        ...link,
        id: "link-3",
        url: "https://shop.example.com/products/2"
      }
    });

    expect(duplicate).toBe(first);
    await Promise.all([first, duplicate, different]);
    expect(mocks.apiRequest).toHaveBeenCalledTimes(2);
  });

  it("adds the resolved link without serializing nullable optional fields", async () => {
    mocks.apiRequest.mockResolvedValue({ id: "review-link-1" });

    await addDirectPurchaseLink("review-1", link, {
      productId: "product-1",
      productOfferId: "offer-1",
      commerceDestinationId: "destination-1",
      mediaId: "media-1"
    });

    expect(mocks.apiRequest.mock.calls[0]?.[0]).toBe("/reviews/review-1/links");
    const body = JSON.parse(String(mocks.apiRequest.mock.calls[0]?.[1]?.body));
    expect(body).toMatchObject({
      productId: "product-1",
      productOfferId: "offer-1",
      commerceDestinationId: "destination-1",
      mediaId: "media-1",
      originalUrl: "https://shop.example.com/products/1",
      inputMethod: "button",
      label: "상품 보기",
      stickerType: "button",
      visualVariant: "pill",
      destinationType: "external_url",
      xRatio: 0.2,
      yRatio: 0.3,
      widthRatio: 0.25,
      heightRatio: 0.08
    });
    expect(body).not.toHaveProperty("assetUrl");
    expect(body).not.toHaveProperty("editorInitialWidthRatio");
    expect(body).not.toHaveProperty("editorInitialHeightRatio");
    expect(body).not.toHaveProperty("merchantName");
  });
});

describe("attachPurchaseProof", () => {
  beforeEach(() => {
    mocks.apiRequest.mockReset();
    mocks.uploadMultipartFile.mockReset();
    mocks.uploadMultipartFile.mockResolvedValue({
      storageKey: "purchase-proofs/receipt/user/receipt.jpg",
      contentType: "image/jpeg",
      sizeBytes: 1_024,
      originalSizeBytes: 1_024,
      sha256: "processed-hash",
      originalSha256: "original-hash"
    });
    mocks.apiRequest.mockResolvedValue({ id: "proof-1" });
  });

  it("uploads the image first and attaches the returned private storage metadata", async () => {
    await attachPurchaseProof("review-1", {
      uri: "content://media/external/images/123",
      fileName: "receipt.heic",
      mimeType: "image/heic",
      productName: "러닝화",
      purchaseAmount: 120_000
    });

    expect(mocks.uploadMultipartFile).toHaveBeenCalledWith(
      "/uploads/purchase-proofs",
      expect.objectContaining({
        uri: "content://media/external/images/123",
        fileName: "receipt.heic",
        mimeType: "image/heic",
        fields: {
          proofType: "receipt",
          fileName: "receipt.heic"
        }
      })
    );
    expect(mocks.apiRequest.mock.calls[0]?.[0]).toBe("/reviews/review-1/purchase-proofs");
    expect(JSON.parse(String(mocks.apiRequest.mock.calls[0]?.[1]?.body))).toMatchObject({
      proofType: "receipt",
      originalStorageKey: "purchase-proofs/receipt/user/receipt.jpg",
      redactedStorageKey: "purchase-proofs/receipt/user/receipt.jpg",
      originalFileHash: "original-hash",
      submittedProductName: "러닝화",
      submittedPurchaseAmount: 120_000,
      submittedCurrency: "KRW"
    });
  });
});

describe("requestReviewPublish", () => {
  it("uses the publish-request mutation after content attachments complete", async () => {
    mocks.apiRequest.mockReset();
    mocks.apiRequest.mockResolvedValue({ id: "review-1", status: "pending_review" });

    await expect(requestReviewPublish("review-1")).resolves.toMatchObject({
      id: "review-1",
      status: "pending_review"
    });
    expect(mocks.apiRequest).toHaveBeenCalledWith("/reviews/review-1/publish-requests", {
      method: "POST"
    });
  });
});
