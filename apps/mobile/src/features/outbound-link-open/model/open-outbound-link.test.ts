import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ReviewLinkSticker } from "@/entities/review";
import {
  buildOutboundReviewConfirmation,
  openOutboundReviewLink,
  parseOutboundReviewDestination,
  resolveOutboundReviewDestination
} from "./open-outbound-link";

const mocks = vi.hoisted(() => ({
  apiRequest: vi.fn(),
  impactAsync: vi.fn(),
  canOpenURL: vi.fn(),
  openBrowserAsync: vi.fn(),
  openURL: vi.fn()
}));

vi.mock("@/shared/api/client", () => ({
  apiRequest: mocks.apiRequest
}));

vi.mock("expo-haptics", () => ({
  ImpactFeedbackStyle: { Medium: "medium" },
  impactAsync: mocks.impactAsync
}));

vi.mock("expo-linking", () => ({
  canOpenURL: mocks.canOpenURL,
  openURL: mocks.openURL
}));

vi.mock("expo-web-browser", () => ({
  openBrowserAsync: mocks.openBrowserAsync,
  WebBrowserPresentationStyle: { PAGE_SHEET: "pageSheet" },
  WebBrowserResultType: {
    CANCEL: "cancel",
    DISMISS: "dismiss",
    LOCKED: "locked",
    OPENED: "opened"
  }
}));

describe("openOutboundReviewLink", () => {
  beforeEach(() => {
    mocks.apiRequest.mockReset();
    mocks.impactAsync.mockReset();
    mocks.canOpenURL.mockReset();
    mocks.openBrowserAsync.mockReset();
    mocks.openURL.mockReset();
    mocks.apiRequest.mockResolvedValue(undefined);
    mocks.impactAsync.mockResolvedValue(undefined);
    mocks.canOpenURL.mockResolvedValue(true);
    mocks.openBrowserAsync.mockResolvedValue({ type: "opened" });
    mocks.openURL.mockResolvedValue(undefined);
  });

  it("does not track or open a placement whose destination URL is missing", async () => {
    await expect(openOutboundReviewLink(sticker({ url: "" }))).resolves.toBe(false);

    expect(mocks.apiRequest).not.toHaveBeenCalled();
    expect(mocks.openBrowserAsync).not.toHaveBeenCalled();
    expect(mocks.openURL).not.toHaveBeenCalled();
    expect(mocks.impactAsync).not.toHaveBeenCalled();
  });

  it("rejects non-http and malformed destinations before confirmation or tracking", async () => {
    expect(parseOutboundReviewDestination("javascript:alert(1)")).toBeNull();
    expect(parseOutboundReviewDestination("https://")).toBeNull();

    await expect(
      openOutboundReviewLink(sticker({ url: "javascript:alert(1)" }))
    ).resolves.toBe(false);
    expect(mocks.apiRequest).not.toHaveBeenCalled();
    expect(mocks.openBrowserAsync).not.toHaveBeenCalled();
    expect(mocks.openURL).not.toHaveBeenCalled();
  });

  it("tracks without blocking and opens a valid merchant URL inside the app", async () => {
    await expect(
      openOutboundReviewLink(sticker({ url: " https://shop.example.com/item " }))
    ).resolves.toBe(true);

    expect(mocks.apiRequest).toHaveBeenCalledWith("/review-links/link-1/clicks", {
      method: "POST",
      body: JSON.stringify({ sourceSurface: "review_detail" })
    });
    expect(mocks.openBrowserAsync).toHaveBeenCalledWith("https://shop.example.com/item", {
      dismissButtonStyle: "close",
      presentationStyle: "pageSheet"
    });
    expect(mocks.openURL).not.toHaveBeenCalled();
  });

  it("uses the parsed URL host and falls back to the operating-system URL handler", async () => {
    expect(
      parseOutboundReviewDestination("https://actual.example.com/item")
    ).toEqual({
      url: "https://actual.example.com/item",
      hostname: "actual.example.com"
    });
    mocks.openBrowserAsync.mockRejectedValue(new Error("unsupported"));
    mocks.canOpenURL.mockResolvedValue(true);
    mocks.openURL.mockRejectedValue(new Error("unsupported"));

    await expect(
      openOutboundReviewLink(
        sticker({
          domain: "trusted.example.com",
          url: "https://actual.example.com/item"
        })
      )
    ).resolves.toBe(false);
    expect(mocks.canOpenURL).toHaveBeenCalledWith("https://actual.example.com/item");
    expect(mocks.openURL).toHaveBeenCalledWith("https://actual.example.com/item");
  });

  it("does not wait for click tracking before opening the merchant", async () => {
    let finishTracking: (() => void) | undefined;
    mocks.apiRequest.mockReturnValue(
      new Promise<void>((resolve) => {
        finishTracking = resolve;
      })
    );

    await expect(
      openOutboundReviewLink(sticker({ url: "https://shop.example.com/item" }))
    ).resolves.toBe(true);
    expect(mocks.openBrowserAsync).toHaveBeenCalledOnce();

    finishTracking?.();
  });

  it("contains haptic failures and prevents duplicate browser presentations", async () => {
    let finishBrowser: ((result: { type: string }) => void) | undefined;
    mocks.impactAsync.mockRejectedValue(new Error("haptics unavailable"));
    mocks.openBrowserAsync.mockReturnValue(
      new Promise((resolve) => {
        finishBrowser = resolve;
      })
    );

    const firstOpen = openOutboundReviewLink(
      sticker({ url: "https://shop.example.com/item" })
    );
    const secondOpen = openOutboundReviewLink(
      sticker({ id: "link-2", url: "https://other.example.com/item" })
    );
    expect(mocks.openBrowserAsync).toHaveBeenCalledOnce();

    finishBrowser?.({ type: "opened" });
    await expect(Promise.all([firstOpen, secondOpen])).resolves.toEqual([true, true]);
  });

  it("redirects legacy staging demo hosts to a routable merchant destination", async () => {
    const legacySticker = sticker({
      merchantName: "올리브영",
      url: "https://oliveyoung-deadbeef.shoply.example/products/demo"
    });

    expect(resolveOutboundReviewDestination(legacySticker)).toEqual({
      url: "https://www.oliveyoung.co.kr/",
      hostname: "www.oliveyoung.co.kr"
    });
    await expect(openOutboundReviewLink(legacySticker)).resolves.toBe(true);
    expect(mocks.openBrowserAsync).toHaveBeenCalledWith(
      "https://www.oliveyoung.co.kr/",
      expect.any(Object)
    );
  });

  it("rejects special-use, private, credentialed, and unknown legacy hosts", () => {
    expect(parseOutboundReviewDestination("https://merchant.example/item")).toBeNull();
    expect(parseOutboundReviewDestination("http://127.0.0.1/item")).toBeNull();
    expect(parseOutboundReviewDestination("http://[::1]/item")).toBeNull();
    expect(parseOutboundReviewDestination("https://user:pass@shop.example.com")).toBeNull();
    expect(parseOutboundReviewDestination("https://fcat.example.com/item")).toEqual({
      url: "https://fcat.example.com/item",
      hostname: "fcat.example.com"
    });
    expect(
      resolveOutboundReviewDestination(
        sticker({
          merchantName: "알 수 없는 판매처",
          url: "https://unknown.shoply.example/products/demo"
        })
      )
    ).toBeNull();
  });

  it("builds a short confirmation with merchant, actual host, disclosure, and safety notice", () => {
    expect(
      buildOutboundReviewConfirmation({
        merchantName: "예시 스토어",
        hostname: "shop.example.com",
        disclosureLabel: "제휴 링크"
      })
    ).toBe(
      [
        "구매처 예시 스토어",
        "주소 shop.example.com",
        "제휴 링크",
        "",
        "사기·허위광고에 주의하세요. 쇼플리는 외부 구매 책임을 지지 않아요."
      ].join("\n")
    );
  });
});

function sticker(overrides: Partial<ReviewLinkSticker>): ReviewLinkSticker {
  return {
    id: "link-1",
    label: "상품 보기",
    merchantName: "예시 스토어",
    domain: "shop.example.com",
    url: "https://shop.example.com/item",
    xRatio: 0.5,
    yRatio: 0.5,
    widthRatio: 0.3,
    heightRatio: 0.08,
    type: "button",
    status: "active",
    ...overrides
  };
}
