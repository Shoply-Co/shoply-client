import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  platform: { OS: "ios" },
  files: [] as Array<{
    uri: string;
    exists: boolean;
    size: number;
    upload: ReturnType<typeof vi.fn>;
  }>,
  apiRequest: vi.fn(),
  readAccessToken: vi.fn(),
  refreshStoredSession: vi.fn(),
  uploadResult: {
    body: JSON.stringify({ data: { storageKey: "review-media/video/review.mp4" } }),
    status: 201,
    headers: { "content-type": "application/json" }
  }
}));

vi.mock("react-native", () => ({ Platform: mocks.platform }));
vi.mock("expo-file-system", () => ({
  UploadType: { MULTIPART: 1 },
  File: class MockExpoFile {
    exists: boolean;
    size: number;
    upload = vi.fn(async () => mocks.uploadResult);

    constructor(public uri: string) {
      this.exists = !uri.includes("missing");
      this.size = this.exists ? (uri.includes("large") ? 11 * 1024 * 1024 : 128) : 0;
      mocks.files.push(this as (typeof mocks.files)[number]);
    }
  }
}));
vi.mock("./client", () => ({ apiRequest: mocks.apiRequest }));
vi.mock("@/shared/config/constants", () => ({
  API_BASE_URL: "https://api.example.com/v1"
}));
vi.mock("@/shared/storage/secure-store", () => ({
  readAccessToken: mocks.readAccessToken
}));
vi.mock("./session-refresh", () => ({
  refreshStoredSession: mocks.refreshStoredSession
}));

import { appendMultipartFile, uploadMultipartFile } from "./multipart-file";

function createFormDataStub() {
  const append = vi.fn();
  return {
    append,
    formData: { append } as unknown as FormData
  };
}

describe("appendMultipartFile", () => {
  beforeEach(() => {
    mocks.platform.OS = "ios";
    mocks.files.length = 0;
    mocks.apiRequest.mockReset();
    mocks.readAccessToken.mockReset();
    mocks.refreshStoredSession.mockReset();
    mocks.readAccessToken.mockResolvedValue("access-token");
    mocks.refreshStoredSession.mockResolvedValue(null);
    mocks.uploadResult = {
      body: JSON.stringify({ data: { storageKey: "review-media/video/review.mp4" } }),
      status: 201,
      headers: { "content-type": "application/json" }
    };
  });

  it("uses an Expo File for native uploads", async () => {
    const { append, formData } = createFormDataStub();

    await appendMultipartFile(formData, "file", {
      uri: "file:///tmp/avatar.jpg",
      fileName: "avatar.jpg",
      mimeType: "image/jpeg"
    });

    expect(mocks.files).toHaveLength(1);
    expect(append).toHaveBeenCalledWith("file", mocks.files[0]);
  });

  it("keeps the browser Blob and upload filename on web", async () => {
    mocks.platform.OS = "web";
    const { append, formData } = createFormDataStub();
    const blob = new Blob(["image"], { type: "image/png", lastModified: Date.now() });

    await appendMultipartFile(formData, "file", {
      uri: "blob:avatar",
      file: blob,
      fileName: "avatar.png",
      mimeType: "image/png"
    });

    expect(append).toHaveBeenCalledWith("file", blob, "avatar.png");
    expect(mocks.files).toHaveLength(0);
  });

  it("retypes a generic browser Blob with the resolved review media MIME", async () => {
    mocks.platform.OS = "web";
    const { append, formData } = createFormDataStub();
    const blob = new Blob(["video"], {
      type: "application/octet-stream",
      lastModified: Date.now()
    });

    await appendMultipartFile(formData, "file", {
      uri: "blob:review-video",
      file: blob,
      fileName: "review-video.mp4",
      mimeType: "video/mp4"
    });

    const uploadedBlob = append.mock.calls[0]?.[1] as Blob;
    expect(uploadedBlob).not.toBe(blob);
    expect(uploadedBlob.type).toBe("video/mp4");
    expect(append).toHaveBeenCalledWith("file", uploadedBlob, "review-video.mp4");
  });

  it("fails before the request when the native file is unreadable", async () => {
    const { append, formData } = createFormDataStub();

    await expect(
      appendMultipartFile(formData, "file", {
        uri: "file:///tmp/missing.jpg",
        fileName: "missing.jpg",
        mimeType: "image/jpeg"
      })
    ).rejects.toThrow("선택한 파일을 읽지 못했어요");
    expect(append).not.toHaveBeenCalled();
  });

  it("fails before upload when a native file exceeds the configured limit", async () => {
    await expect(
      uploadMultipartFile("/uploads/review-media", {
        uri: "file:///tmp/large-review.jpg",
        fileName: "large-review.jpg",
        mimeType: "image/jpeg",
        maxBytes: 10 * 1024 * 1024
      })
    ).rejects.toThrow("10MB 이하");
    expect(mocks.files[0]?.upload).not.toHaveBeenCalled();
  });

  it("fails before append when a browser file exceeds the configured limit", async () => {
    mocks.platform.OS = "web";
    const { append, formData } = createFormDataStub();
    const blob = new Blob(["too-large"], { type: "image/jpeg", lastModified: Date.now() });

    await expect(
      appendMultipartFile(formData, "file", {
        uri: "blob:large-review",
        file: blob,
        fileName: "large-review.jpg",
        mimeType: "image/jpeg",
        maxBytes: 4
      })
    ).rejects.toThrow("1MB 이하");
    expect(append).not.toHaveBeenCalled();
  });

  it("streams an iOS file with authenticated native multipart fields", async () => {
    await expect(
      uploadMultipartFile<{ storageKey: string }>("/uploads/review-media", {
        uri: "file:///tmp/review.mov",
        fileName: "review.mov",
        mimeType: "video/quicktime",
        fields: {
          mediaType: "video",
          fileName: "review.mov",
          durationMs: 12_000,
          omitted: undefined
        }
      })
    ).resolves.toEqual({ storageKey: "review-media/video/review.mp4" });

    expect(mocks.files[0]?.upload).toHaveBeenCalledWith(
      "https://api.example.com/v1/uploads/review-media",
      expect.objectContaining({
        httpMethod: "POST",
        uploadType: 1,
        fieldName: "file",
        mimeType: "video/quicktime",
        parameters: {
          mediaType: "video",
          fileName: "review.mov",
          durationMs: "12000"
        },
        headers: {
          Accept: "application/json",
          Authorization: "Bearer access-token"
        },
        sessionType: "foreground"
      })
    );
  });

  it("supports Android ContentProvider URIs through the same native upload path", async () => {
    mocks.platform.OS = "android";

    await uploadMultipartFile("/uploads/review-media", {
      uri: "content://media/external/video/123",
      fileName: "VID_123.mp4",
      mimeType: "video/mp4",
      fields: { mediaType: "video" }
    });

    expect(mocks.files[0]?.uri).toBe("content://media/external/video/123");
    expect(mocks.files[0]?.upload).toHaveBeenCalledOnce();
  });

  it("uses standard FormData and the shared API client on web", async () => {
    mocks.platform.OS = "web";
    mocks.apiRequest.mockResolvedValue({ storageKey: "review-media/image/review.jpg" });
    const blob = new Blob(["image"], { type: "image/jpeg", lastModified: Date.now() });

    await uploadMultipartFile("/uploads/review-media", {
      uri: "blob:review",
      file: blob,
      fileName: "review.jpg",
      mimeType: "image/jpeg",
      fields: { mediaType: "image", fileName: "review.jpg" }
    });

    expect(mocks.apiRequest).toHaveBeenCalledWith(
      "/uploads/review-media",
      expect.objectContaining({
        method: "POST",
        body: expect.any(FormData)
      })
    );
    expect(mocks.files).toHaveLength(0);
  });

  it("maps a native upload API error through the shared error envelope", async () => {
    mocks.uploadResult = {
      body: JSON.stringify({
        error: { code: "UNSUPPORTED_MEDIA_TYPE", message: "bad type", details: {} }
      }),
      status: 415,
      headers: { "content-type": "application/json" }
    };

    await expect(
      uploadMultipartFile("/uploads/review-media", {
        uri: "file:///tmp/review.bin",
        fileName: "review.bin",
        mimeType: "application/octet-stream"
      })
    ).rejects.toMatchObject({
      code: "UNSUPPORTED_MEDIA_TYPE",
      status: 415
    });
  });

  it("refreshes an expired session and retries a native upload once", async () => {
    mocks.readAccessToken
      .mockResolvedValueOnce("expired-access-token")
      .mockResolvedValueOnce("refreshed-access-token");
    mocks.uploadResult = {
      body: JSON.stringify({
        error: { code: "UNAUTHORIZED", message: "expired", details: {} }
      }),
      status: 401,
      headers: { "content-type": "application/json" }
    };
    mocks.refreshStoredSession.mockImplementation(async () => {
      mocks.uploadResult = {
        body: JSON.stringify({
          data: { storageKey: "review-media/image/refreshed.jpg" }
        }),
        status: 201,
        headers: { "content-type": "application/json" }
      };
      return { accessToken: "refreshed-access-token" };
    });

    await expect(
      uploadMultipartFile<{ storageKey: string }>("/uploads/review-media", {
        uri: "file:///tmp/review.jpg",
        fileName: "review.jpg",
        mimeType: "image/jpeg"
      })
    ).resolves.toEqual({ storageKey: "review-media/image/refreshed.jpg" });

    expect(mocks.refreshStoredSession).toHaveBeenCalledOnce();
    expect(mocks.files[0]?.upload).toHaveBeenCalledTimes(2);
    expect(mocks.files[0]?.upload.mock.calls[1]?.[1]).toEqual(
      expect.objectContaining({
        headers: {
          Accept: "application/json",
          Authorization: "Bearer refreshed-access-token"
        }
      })
    );
  });
});
