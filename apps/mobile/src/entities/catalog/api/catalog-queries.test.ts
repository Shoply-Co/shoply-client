import { beforeEach, describe, expect, it, vi } from "vitest";

const apiRequestMock = vi.hoisted(() => vi.fn());

vi.mock("@/shared/api/client", () => ({
  apiRequest: apiRequestMock
}));

import { searchExistingBrands, searchExistingMerchantSites } from "./catalog-queries";

describe("catalog identity search", () => {
  beforeEach(() => {
    apiRequestMock.mockReset();
  });

  it("searches existing brands with GET and reuses normalized cached results", async () => {
    apiRequestMock.mockResolvedValueOnce([
      { id: "brand-1", name: "Acme", status: "active" },
      { id: "brand-blocked", name: "Acme Blocked", status: "blocked" }
    ]);

    await expect(searchExistingBrands("  Acme ")).resolves.toEqual([
      { id: "brand-1", name: "Acme", status: "active" }
    ]);
    await expect(searchExistingBrands("acme")).resolves.toEqual([
      { id: "brand-1", name: "Acme", status: "active" }
    ]);

    expect(apiRequestMock).toHaveBeenCalledOnce();
    expect(apiRequestMock).toHaveBeenCalledWith("/brands?q=Acme&limit=8", { auth: false });
  });

  it("searches existing merchant sites without exposing blocked entries", async () => {
    apiRequestMock.mockResolvedValueOnce([
      {
        id: "merchant-1",
        name: "빠른상점",
        status: "active",
        riskScore: 0
      },
      {
        id: "merchant-blocked",
        name: "차단상점",
        status: "blocked",
        riskScore: 100
      }
    ]);

    await expect(searchExistingMerchantSites("빠른상점")).resolves.toEqual([
      {
        id: "merchant-1",
        name: "빠른상점",
        status: "active",
        riskScore: 0
      }
    ]);

    const params = new URLSearchParams({ q: "빠른상점", limit: "8" });
    expect(apiRequestMock).toHaveBeenCalledWith(`/merchant-sites?${params.toString()}`, {
      auth: false
    });
  });
});
