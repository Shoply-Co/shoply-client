import { describe, expect, it } from "vitest";
import { resolveReviewMediaAssetUploadMetadata } from "./review-media-asset";

describe("resolveReviewMediaAssetUploadMetadata", () => {
  it("detects an Android ContentProvider video when ImagePicker type is null", () => {
    expect(
      resolveReviewMediaAssetUploadMetadata(
        {
          uri: "content://media/external/video/123",
          type: null,
          mimeType: "video/mp4",
          fileName: "VID_123.mp4",
          duration: 12_000
        },
        "gallery-1"
      )
    ).toEqual({
      mediaType: "video",
      fileName: "VID_123.mp4",
      mimeType: "video/mp4"
    });
  });

  it("uses the filename when Android omits both picker type and MIME", () => {
    expect(
      resolveReviewMediaAssetUploadMetadata(
        {
          uri: "content://media/external/video/456",
          type: null,
          mimeType: null,
          fileName: "VID_456.MOV"
        },
        "gallery-2"
      )
    ).toMatchObject({
      mediaType: "video",
      mimeType: "video/quicktime"
    });
  });

  it("uses positive duration as the last native video signal", () => {
    expect(
      resolveReviewMediaAssetUploadMetadata(
        {
          uri: "content://picker/opaque-id",
          type: null,
          mimeType: null,
          fileName: null,
          duration: 4_500
        },
        "gallery-3"
      )
    ).toEqual({
      mediaType: "video",
      fileName: "gallery-3.mp4",
      mimeType: "video/mp4"
    });
  });

  it("preserves Android 3GP camera MIME metadata", () => {
    expect(
      resolveReviewMediaAssetUploadMetadata(
        {
          uri: "content://media/external/video/789",
          type: null,
          mimeType: "video/3gpp",
          fileName: null,
          duration: 7_000
        },
        "camera-1"
      )
    ).toEqual({
      mediaType: "video",
      fileName: "camera-1.3gp",
      mimeType: "video/3gpp"
    });
  });

  it("preserves supported HEIC image metadata", () => {
    expect(
      resolveReviewMediaAssetUploadMetadata(
        {
          uri: "file:///tmp/IMG_1.HEIC",
          type: "image",
          mimeType: "image/heic",
          fileName: "IMG_1.HEIC"
        },
        "gallery-4"
      )
    ).toEqual({
      mediaType: "image",
      fileName: "IMG_1.HEIC",
      mimeType: "image/heic"
    });
  });

  it("infers a supported video MIME when a picker reports generic binary data", () => {
    expect(
      resolveReviewMediaAssetUploadMetadata(
        {
          uri: "content://picker/opaque-video",
          type: "video",
          mimeType: "application/octet-stream",
          fileName: "selected-clip.MOV"
        },
        "gallery-5"
      )
    ).toEqual({
      mediaType: "video",
      fileName: "selected-clip.MOV",
      mimeType: "video/quicktime"
    });
  });

  it("adds a MIME-compatible extension to an extensionless picker filename", () => {
    expect(
      resolveReviewMediaAssetUploadMetadata(
        {
          uri: "content://picker/opaque-video",
          type: "video",
          mimeType: "VIDEO/QUICKTIME; charset=binary",
          fileName: "selected-clip"
        },
        "gallery-6"
      )
    ).toEqual({
      mediaType: "video",
      fileName: "selected-clip.mov",
      mimeType: "video/quicktime"
    });
  });
});
