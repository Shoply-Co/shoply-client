import { describe, expect, it } from "vitest";
import { prepareReviewMediaForDirectUpload } from "./media-upload-preparation";

describe("review media upload preparation", () => {
  it("maps selected media directly without asynchronous capture work", () => {
    const result = prepareReviewMediaForDirectUpload(
      ["first", "second", "third"],
      (media, index) => `${index}:${media}`
    );

    expect(result.map(({ uploadMedia }) => uploadMedia)).toEqual([
      "0:first",
      "1:second",
      "2:third"
    ]);
  });

  it("keeps the original media object paired with its upload input", () => {
    const media = [{ uri: "file:///photo.jpg", width: 3024, height: 4032 }];

    expect(
      prepareReviewMediaForDirectUpload(media, (item) => ({
        uri: item.uri,
        width: item.width,
        height: item.height
      }))
    ).toEqual([
      {
        mediaItem: media[0],
        uploadMedia: {
          uri: "file:///photo.jpg",
          width: 3024,
          height: 4032
        }
      }
    ]);
  });
});
