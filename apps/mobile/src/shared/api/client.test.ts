import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  expoFetch: vi.fn(),
  readAccessToken: vi.fn(),
  refreshStoredSession: vi.fn()
}));

vi.mock("expo/fetch", () => ({ fetch: mocks.expoFetch }));
vi.mock("@/shared/config/constants", () => ({ API_BASE_URL: "https://api.example.com/v1" }));
vi.mock("@/shared/storage/secure-store", () => ({
  readAccessToken: mocks.readAccessToken
}));
vi.mock("./session-refresh", () => ({
  refreshStoredSession: mocks.refreshStoredSession
}));

import { apiRequest } from "./client";

describe("apiRequest", () => {
  beforeEach(() => {
    mocks.expoFetch.mockReset();
    mocks.readAccessToken.mockReset();
    mocks.refreshStoredSession.mockReset();
    mocks.readAccessToken.mockResolvedValue("access-token");
    mocks.refreshStoredSession.mockResolvedValue(null);
  });

  it("uses Expo fetch for authenticated multipart uploads without forcing a content type", async () => {
    mocks.expoFetch.mockResolvedValue(
      new Response(JSON.stringify({ data: { storageKey: "review-media/image.jpg" } }), {
        status: 201,
        headers: { "content-type": "application/json" }
      })
    );
    const formData = new FormData();
    formData.append("mediaType", "image");

    await expect(
      apiRequest<{ storageKey: string }>("/uploads/review-media", {
        method: "POST",
        headers: { "Content-Type": "multipart/form-data" },
        body: formData
      })
    ).resolves.toEqual({ storageKey: "review-media/image.jpg" });

    expect(mocks.expoFetch).toHaveBeenCalledOnce();
    const [url, options] = mocks.expoFetch.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://api.example.com/v1/uploads/review-media");
    const headers = options.headers as Headers;
    expect(headers.get("Authorization")).toBe("Bearer access-token");
    expect(headers.get("Content-Type")).toBeNull();
  });

  it("refreshes an expired session once and retries the authenticated request", async () => {
    mocks.readAccessToken
      .mockResolvedValueOnce("expired-access-token")
      .mockResolvedValueOnce("refreshed-access-token");
    mocks.refreshStoredSession.mockResolvedValue({
      accessToken: "refreshed-access-token"
    });
    mocks.expoFetch
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ error: { code: "UNAUTHORIZED", message: "expired", details: {} } }),
          {
            status: 401,
            headers: { "content-type": "application/json" }
          }
        )
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ data: { id: "review-1" } }), {
          status: 201,
          headers: { "content-type": "application/json" }
        })
      );

    await expect(
      apiRequest<{ id: string }>("/reviews", {
        method: "POST",
        body: JSON.stringify({ title: "오래 작성한 리뷰" })
      })
    ).resolves.toEqual({ id: "review-1" });

    expect(mocks.refreshStoredSession).toHaveBeenCalledOnce();
    expect(mocks.expoFetch).toHaveBeenCalledTimes(2);
    const retryHeaders = mocks.expoFetch.mock.calls[1]?.[1]?.headers as Headers;
    expect(retryHeaders.get("Authorization")).toBe("Bearer refreshed-access-token");
  });

  it("does not loop when the retried request is still unauthorized", async () => {
    mocks.refreshStoredSession.mockResolvedValue({
      accessToken: "refreshed-access-token"
    });
    mocks.expoFetch.mockResolvedValue(
      new Response(
        JSON.stringify({ error: { code: "UNAUTHORIZED", message: "expired", details: {} } }),
        {
          status: 401,
          headers: { "content-type": "application/json" }
        }
      )
    );

    await expect(apiRequest("/reviews")).rejects.toMatchObject({
      code: "UNAUTHORIZED",
      status: 401
    });
    expect(mocks.refreshStoredSession).toHaveBeenCalledOnce();
    expect(mocks.expoFetch).toHaveBeenCalledTimes(2);
  });
});
