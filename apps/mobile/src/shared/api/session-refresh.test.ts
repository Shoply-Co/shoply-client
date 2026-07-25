import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  clearTokens: vi.fn(),
  expoFetch: vi.fn(),
  readRefreshToken: vi.fn(),
  saveTokens: vi.fn()
}));

vi.mock("expo/fetch", () => ({ fetch: mocks.expoFetch }));
vi.mock("@/shared/config/constants", () => ({
  API_BASE_URL: "https://api.example.com/v1"
}));
vi.mock("@/shared/storage/secure-store", () => ({
  clearTokens: mocks.clearTokens,
  readRefreshToken: mocks.readRefreshToken,
  saveTokens: mocks.saveTokens
}));

import { clearStoredSessionTokens, refreshStoredSession } from "./session-refresh";

const refreshedSession = {
  accessToken: "new-access-token",
  refreshToken: "new-refresh-token",
  tokenType: "Bearer",
  expiresIn: 900,
  user: {
    id: "user-1",
    status: "active"
  }
};

describe("refreshStoredSession", () => {
  beforeEach(() => {
    mocks.clearTokens.mockReset();
    mocks.expoFetch.mockReset();
    mocks.readRefreshToken.mockReset();
    mocks.saveTokens.mockReset();
    mocks.readRefreshToken.mockResolvedValue("stored-refresh-token");
  });

  it("coalesces concurrent refresh attempts and stores the rotated tokens", async () => {
    let resolveResponse: ((response: Response) => void) | undefined;
    mocks.expoFetch.mockReturnValue(
      new Promise<Response>((resolve) => {
        resolveResponse = resolve;
      })
    );

    const first = refreshStoredSession();
    const second = refreshStoredSession();
    resolveResponse?.(
      new Response(JSON.stringify({ data: refreshedSession }), {
        status: 200,
        headers: { "content-type": "application/json" }
      })
    );

    await expect(Promise.all([first, second])).resolves.toEqual([
      refreshedSession,
      refreshedSession
    ]);
    expect(mocks.expoFetch).toHaveBeenCalledOnce();
    expect(mocks.saveTokens).toHaveBeenCalledWith("new-access-token", "new-refresh-token");
  });

  it("clears invalid stored tokens when the refresh token is rejected", async () => {
    mocks.expoFetch.mockResolvedValue(new Response(null, { status: 401 }));

    await expect(refreshStoredSession()).resolves.toBeNull();
    expect(mocks.clearTokens).toHaveBeenCalledOnce();
    expect(mocks.saveTokens).not.toHaveBeenCalled();
  });

  it("does not attempt a network refresh without a stored refresh token", async () => {
    mocks.readRefreshToken.mockResolvedValue(null);

    await expect(refreshStoredSession()).resolves.toBeNull();
    expect(mocks.expoFetch).not.toHaveBeenCalled();
  });

  it("does not restore tokens after an explicit session clear starts", async () => {
    let resolveResponse: ((response: Response) => void) | undefined;
    mocks.expoFetch.mockReturnValue(
      new Promise<Response>((resolve) => {
        resolveResponse = resolve;
      })
    );

    const refresh = refreshStoredSession();
    const clear = clearStoredSessionTokens();
    resolveResponse?.(
      new Response(JSON.stringify({ data: refreshedSession }), {
        status: 200,
        headers: { "content-type": "application/json" }
      })
    );

    await expect(refresh).resolves.toBeNull();
    await expect(clear).resolves.toBeUndefined();
    expect(mocks.saveTokens).not.toHaveBeenCalled();
    expect(mocks.clearTokens).toHaveBeenCalledOnce();
  });
});
