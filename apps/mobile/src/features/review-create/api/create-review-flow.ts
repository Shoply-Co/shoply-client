import { apiRequest } from "@/shared/api/client";
import type {
  Brand,
  CommerceDestination,
  MerchantSite,
  Product,
  ProductOffer,
  ProductOfferResolveRequest,
  PurchaseProofMediaUpload,
  ReviewCreateRequest,
  ReviewLink,
  ReviewLinkCreateRequest,
  ReviewMedia,
  ReviewMediaCreateRequest,
  ReviewMediaUpload,
  ReviewMutationResult
} from "@/shared/api/generated/shoply";
import { uploadMultipartFile } from "@/shared/api/multipart-file";

export interface DraftDirectPurchaseLink {
  id: string;
  label: string;
  url: string;
  stickerType:
    "button" | "asset_cutout" | "uploaded_image" | "uploaded_video" | "hotspot_dot" | "text";
  xRatio: number;
  yRatio: number;
  widthRatio: number;
  heightRatio: number;
  /** Editor-only resize baselines; intentionally omitted from API payloads. */
  editorInitialWidthRatio?: number;
  editorInitialHeightRatio?: number;
  assetUri?: string;
  assetFile?: Blob | null;
  assetFileName?: string | null;
  assetMimeType?: string | null;
  visualVariant?:
    | "pill"
    | "arrow"
    | "burst"
    | "bag"
    | "chrome"
    | "cart"
    | "emoji"
    | "ribbon"
    | "badge"
    | "pointer"
    | "spark"
    | "shoply_stamp"
    | "shoply_ticket"
    | "shoply_tag";
  emoji?: string;
  textColor?: string;
  textScale?: number;
  fontSizePx?: number;
  assetUrl?: string | null;
  merchantSiteId?: string;
  merchantName?: string;
}

export interface CreateReviewInput {
  categoryId: string;
  productId?: string;
  brandId?: string | null;
  brandIds: string[];
  merchantSiteIds: string[];
  body?: string;
  purchasePrice: number;
  disclosureState: ReviewCreateRequest["disclosureState"];
}

export interface DraftMediaInput {
  uri: string;
  file?: Blob | null;
  mediaType: "image" | "video";
  fileName?: string | null;
  mimeType?: string | null;
  width?: number | null;
  height?: number | null;
  durationMs?: number | null;
  trimStartMs?: number | null;
  trimDurationMs?: number | null;
  mutedByDefault?: boolean;
  sortOrder?: number;
}

export interface DraftPurchaseProofInput {
  uri: string;
  file?: Blob | null;
  fileName?: string | null;
  mimeType?: string | null;
  proofType?: "receipt";
  productName?: string;
  purchaseAmount?: number;
  currency?: string;
}

type ReviewLinkInputMethod = "button" | "media_sticker" | "direct_url";
const reviewImageMaxBytes = 10 * 1024 * 1024;

export async function uploadReviewStickerImage(input: {
  uri: string;
  file?: Blob | null;
  fileName?: string | null;
  mimeType?: string | null;
}) {
  const uploaded = await uploadReviewMedia({
    uri: input.uri,
    file: input.file,
    mediaType: "image",
    fileName: input.fileName ?? "review-link-sticker.jpg",
    mimeType: input.mimeType ?? "image/jpeg"
  });

  if (!uploaded.publicUrl) {
    throw new Error("사진 스티커 업로드 주소를 만들지 못했어요.");
  }

  return uploaded.publicUrl;
}

export interface ResolveProductInput {
  productName: string;
  brandId?: string;
  brandName?: string;
  categoryId: string;
}

export interface ResolveDirectPurchaseOfferInput {
  productId: string;
  productName: string;
  link: DraftDirectPurchaseLink;
  price?: number;
}

export async function createReviewDraft(input: CreateReviewInput) {
  const brandIds = uniqueNonEmptyIds(input.brandIds);
  const merchantSiteIds = uniqueNonEmptyIds(input.merchantSiteIds);
  if (brandIds.length === 0) {
    throw new Error("브랜드를 하나 이상 선택해주세요.");
  }
  if (merchantSiteIds.length === 0) {
    throw new Error("구매처를 하나 이상 선택해주세요.");
  }
  if (!Number.isFinite(input.purchasePrice) || input.purchasePrice <= 0) {
    throw new Error("구매금액을 확인해주세요.");
  }

  const request: ReviewCreateRequest = {
    productId: input.productId,
    brandId: input.brandId ?? brandIds[0],
    brandIds,
    merchantSiteIds,
    categoryId: input.categoryId,
    body: input.body ?? "",
    purchasePrice: input.purchasePrice,
    disclosureState: input.disclosureState
  };

  return apiRequest<ReviewMutationResult>("/reviews", {
    method: "POST",
    body: JSON.stringify(request)
  });
}

export async function resolveReviewProduct(input: ResolveProductInput) {
  return apiRequest<Product>("/products/resolve", {
    method: "POST",
    body: JSON.stringify({
      name: input.productName,
      brandId: input.brandId,
      brandName: input.brandName?.trim() || undefined,
      categoryId: input.categoryId
    })
  });
}

export async function resolveDirectPurchaseOffer(input: ResolveDirectPurchaseOfferInput) {
  const request: ProductOfferResolveRequest = {
    productId: input.productId,
    offerType: "external_link",
    title: input.productName,
    merchantSiteId: input.link.merchantSiteId,
    price: input.price,
    currency: "KRW",
    originalUrl: input.link.url,
    destinationType: "external_url"
  };

  return apiRequest<{ offer: ProductOffer; destination: CommerceDestination }>(
    "/product-offers/resolve",
    {
      method: "POST",
      body: JSON.stringify(request)
    }
  );
}

export function createDeduplicatedDirectPurchaseOfferResolver() {
  const pendingByUrl = new Map<string, ReturnType<typeof resolveDirectPurchaseOffer>>();

  return (input: ResolveDirectPurchaseOfferInput) => {
    const key = input.link.url.trim();
    const pending = pendingByUrl.get(key);
    if (pending) return pending;

    const next = resolveDirectPurchaseOffer(input);
    pendingByUrl.set(key, next);
    return next;
  };
}

export function resolveBrandIdentity(name: string, createNew = false) {
  return apiRequest<Brand>("/brands/resolve", {
    method: "POST",
    body: JSON.stringify({ name, createNew })
  });
}

export function resolveMerchantIdentity(input: {
  name?: string;
  url?: string;
  createNew?: boolean;
}) {
  return apiRequest<MerchantSite>("/merchant-sites/resolve", {
    method: "POST",
    body: JSON.stringify(input)
  });
}

export async function attachReviewMedia(reviewId: string, media: DraftMediaInput) {
  const uploaded = await uploadReviewMedia(media);
  const uploadAssetId = uploaded?.uploadAssetId?.trim();
  if (!uploadAssetId) {
    throw new Error("미디어 업로드 정보를 확인하지 못했어요. 다시 업로드해주세요.");
  }

  const request: ReviewMediaCreateRequest = {
    uploadAssetId,
    sortOrder: media.sortOrder ?? 0
  };

  return apiRequest<ReviewMedia>(`/reviews/${reviewId}/media`, {
    method: "POST",
    body: JSON.stringify(request)
  });
}

async function uploadReviewMedia(media: DraftMediaInput) {
  const fileName = media.fileName ?? defaultMediaFileName(media.mediaType);
  return uploadMultipartFile<ReviewMediaUpload>("/uploads/review-media", {
    uri: media.uri,
    file: media.file,
    fileName,
    mimeType: media.mimeType ?? defaultMediaMimeType(media.mediaType),
    maxBytes: media.mediaType === "image" ? reviewImageMaxBytes : undefined,
    fields: {
      mediaType: media.mediaType,
      fileName,
      durationMs: positiveRoundedValue(media.durationMs),
      trimDurationMs: positiveRoundedValue(media.trimDurationMs),
      trimStartMs: nonNegativeRoundedValue(media.trimStartMs),
      mutedByDefault:
        media.mediaType === "video"
          ? media.mutedByDefault === false
            ? "false"
            : "true"
          : undefined
    }
  });
}

export async function attachPurchaseProof(reviewId: string, proof: DraftPurchaseProofInput) {
  const uploaded = await uploadPurchaseProofImage(proof);

  return apiRequest(`/reviews/${reviewId}/purchase-proofs`, {
    method: "POST",
    body: JSON.stringify({
      proofType: proof.proofType ?? "receipt",
      originalStorageKey: uploaded.storageKey,
      redactedStorageKey: uploaded.storageKey,
      originalFileHash: uploaded.originalSha256 ?? uploaded.sha256,
      submittedProductName: proof.productName,
      submittedPurchaseAmount: proof.purchaseAmount,
      submittedCurrency: proof.currency ?? "KRW"
    })
  });
}

async function uploadPurchaseProofImage(proof: DraftPurchaseProofInput) {
  const fileName = proof.fileName ?? "purchase-receipt.jpg";
  return uploadMultipartFile<PurchaseProofMediaUpload>("/uploads/purchase-proofs", {
    uri: proof.uri,
    file: proof.file,
    fileName,
    mimeType: proof.mimeType ?? "image/jpeg",
    fields: {
      proofType: proof.proofType ?? "receipt",
      fileName
    }
  });
}

function defaultMediaFileName(mediaType: DraftMediaInput["mediaType"]) {
  return mediaType === "video" ? "review-video.mp4" : "review-image.jpg";
}

function defaultMediaMimeType(mediaType: DraftMediaInput["mediaType"]) {
  return mediaType === "video" ? "video/mp4" : "image/jpeg";
}

function positiveRoundedValue(value?: number | null) {
  return value && value > 0 ? Math.round(value) : undefined;
}

function nonNegativeRoundedValue(value?: number | null) {
  return value !== undefined && value !== null && value >= 0 ? Math.round(value) : undefined;
}

function uniqueNonEmptyIds(values: string[]) {
  return [...new Set(values.map((value) => value.trim()).filter(Boolean))];
}

export async function addDirectPurchaseLink(
  reviewId: string,
  link: DraftDirectPurchaseLink,
  refs: {
    productId: string;
    productOfferId: string;
    commerceDestinationId: string;
    mediaId?: string;
  },
  options: {
    inputMethod?: ReviewLinkInputMethod;
    includePlacement?: boolean;
  } = {}
) {
  const inputMethod =
    options.inputMethod ?? (link.stickerType === "button" ? "button" : "media_sticker");
  const includePlacement = options.includePlacement ?? inputMethod !== "direct_url";
  const request: ReviewLinkCreateRequest = {
    productId: refs.productId,
    productOfferId: refs.productOfferId,
    commerceDestinationId: refs.commerceDestinationId,
    mediaId: includePlacement ? refs.mediaId : undefined,
    originalUrl: link.url,
    inputMethod,
    label: link.label,
    stickerType: link.stickerType,
    visualVariant: link.visualVariant,
    emoji: link.emoji,
    assetUrl: link.assetUrl ?? undefined,
    destinationType: "external_url",
    xRatio: includePlacement ? link.xRatio : undefined,
    yRatio: includePlacement ? link.yRatio : undefined,
    widthRatio: includePlacement ? link.widthRatio : undefined,
    heightRatio: includePlacement ? link.heightRatio : undefined
  };

  return apiRequest<ReviewLink>(`/reviews/${reviewId}/links`, {
    method: "POST",
    body: JSON.stringify(request)
  });
}

export async function requestReviewPublish(reviewId: string) {
  return apiRequest<ReviewMutationResult>(`/reviews/${reviewId}/publish-requests`, {
    method: "POST"
  });
}
