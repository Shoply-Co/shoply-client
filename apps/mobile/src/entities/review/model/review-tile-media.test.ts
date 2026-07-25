import { describe, expect, it } from "vitest";
import type { ReviewSummary } from "./types";
import {
  getReviewTileDatasetIdentity,
  getReviewTileItemType,
  getReviewTileMediaDescriptor
} from "./review-tile-media";

describe("review tile media recycling", () => {
  it("separates image and video recycler pools by the actual primary media", () => {
    const imageReview = review("image-review", "image");
    const videoReview = review("video-review", "video", {
      previewUrl: "https://cdn.example.com/video-cover.jpg",
      url: "https://cdn.example.com/video.mp4"
    });

    expect(getReviewTileItemType(imageReview)).toBe("review-tile-image");
    expect(getReviewTileItemType(videoReview)).toBe("review-tile-video");
  });

  it("does not let a stale summary type override the primary media", () => {
    const imageReview = {
      ...review("review-1", "image"),
      mediaType: "video" as const
    };

    expect(getReviewTileMediaDescriptor(imageReview).kind).toBe("image");
    expect(getReviewTileItemType(imageReview)).toBe("review-tile-image");
  });

  it("keeps a video native and ignores image cover metadata", () => {
    const videoReview = review("review-1", "video", {
      previewUrl: "https://cdn.example.com/cover.jpg",
      url: "https://cdn.example.com/playback.mp4"
    });

    expect(getReviewTileMediaDescriptor(videoReview)).toMatchObject({
      kind: "video"
    });
    expect(getReviewTileMediaDescriptor(videoReview).imageUrl).toBeUndefined();
  });

  it("does not substitute a generated first-frame image for native video media", () => {
    const videoReview = review("review-1", "video", {
      previewUrl:
        "https://cdn.example.com/review-media/video/user-1/review-1-thumbnail.jpg?version=2",
      url: "https://cdn.example.com/review-media/video/user-1/review-1.mp4"
    });

    expect(getReviewTileMediaDescriptor(videoReview).imageUrl).toBeUndefined();
  });

  it("never treats an unrelated legacy video cover as the tile image", () => {
    const videoReview = review("review-1", "video", {
      previewUrl: "https://cdn.example.com/unrelated-cover.png",
      url: "https://cdn.example.com/playback.mp4"
    });
    videoReview.media[0]!.thumbnailUrl = "https://cdn.example.com/unrelated-cover.png";

    expect(getReviewTileMediaDescriptor(videoReview).imageUrl).toBeUndefined();
  });

  it("changes native media identity when a recycled tile receives another media item", () => {
    const first = getReviewTileMediaDescriptor(review("review-1", "video"));
    const second = getReviewTileMediaDescriptor(review("review-2", "video"));

    expect(first.identity).not.toBe(second.identity);
  });

  it("keeps native video recycling identity stable when cover metadata changes", () => {
    const withoutCover = getReviewTileMediaDescriptor(review("review-1", "video"));
    const withCover = getReviewTileMediaDescriptor(
      review("review-1", "video", {
        previewUrl: "https://cdn.example.com/generated-first-frame.jpg"
      })
    );

    expect(withoutCover.identity).toBe(withCover.identity);
  });

  it("changes the dataset identity when media or list order changes at the same indices", () => {
    const first = review("review-1", "image");
    const second = review("review-2", "video");

    expect(getReviewTileDatasetIdentity([first, second])).not.toBe(
      getReviewTileDatasetIdentity([second, first])
    );
    expect(getReviewTileDatasetIdentity([first])).not.toBe(
      getReviewTileDatasetIdentity([
        {
          ...first,
          media: [{ ...first.media[0]!, mediaType: "video", url: "https://cdn.example.com/a.mp4" }]
        }
      ])
    );
  });
});

function review(
  id: string,
  mediaType: ReviewSummary["mediaType"],
  urls: { previewUrl?: string; url?: string } = {}
): ReviewSummary {
  const extension = mediaType === "video" ? "mp4" : "jpg";
  const url = urls.url ?? `https://cdn.example.com/${id}.${extension}`;
  return {
    id,
    productName: id,
    brandName: "",
    brandNames: [],
    merchantSiteNames: [],
    creatorNickname: "shoply",
    mediaUrl: urls.previewUrl ?? url,
    mediaType,
    media: [
      {
        id: `${id}-media`,
        mediaType,
        url,
        previewUrl: urls.previewUrl ?? url
      }
    ],
    category: "",
    price: 0,
    body: "",
    disclosureState: "none",
    likes: 0,
    saves: 0,
    hasLinks: false,
    stickers: []
  };
}
