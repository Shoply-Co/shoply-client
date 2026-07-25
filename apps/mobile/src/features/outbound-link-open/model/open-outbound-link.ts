import * as Haptics from "expo-haptics";
import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";
import { apiRequest } from "@/shared/api/client";
import type { ReviewLinkSticker } from "@/entities/review";

export interface OutboundReviewDestination {
  url: string;
  hostname: string;
}

export interface OutboundReviewConfirmationInput {
  merchantName?: string;
  hostname: string;
  disclosureLabel: string;
}

const LEGACY_DEMO_DESTINATIONS: Readonly<Record<string, string>> = {
  "11번가": "https://www.11st.co.kr/",
  "29CM": "https://www.29cm.co.kr/",
  "ABC마트": "https://abcmart.a-rt.com/",
  "고양이대통령": "https://catpre.com/",
  "골프존마켓": "https://www.golfzonmarket.com/",
  "교보문고": "https://product.kyobobook.co.kr/",
  "네이버쇼핑": "https://shopping.naver.com/",
  "데카트론": "https://www.decathlon.co.kr/",
  "마켓컬리": "https://www.kurly.com/",
  "무신사": "https://www.musinsa.com/",
  "무신사 키즈": "https://www.musinsa.com/",
  "베이비하우스": "https://www.babyhaus.co.kr/",
  "시코르": "https://chicor.com/",
  "아이디어스": "https://www.idus.com/",
  "오늘의집": "https://ohou.se/",
  "올리브영": "https://www.oliveyoung.co.kr/",
  "전자랜드": "https://www.etlandmall.co.kr/",
  "캠핑고래": "https://campinggorae.com/",
  "컴퓨존": "https://www.compuzone.co.kr/",
  "쿠팡": "https://www.coupang.com/",
  "토이저러스": "https://toysrus.lottemart.com/",
  "펫프렌즈": "https://m.pet-friends.co.kr/",
  "프레시지": "https://corp.fresheasy.co.kr/"
};

let activeBrowserOpen: Promise<boolean> | null = null;

export function parseOutboundReviewDestination(
  value: string
): OutboundReviewDestination | null {
  const destination = parseHttpDestination(value);
  if (!destination || isNonPublicHostname(destination.hostname)) return null;
  return destination;
}

export function resolveOutboundReviewDestination(
  sticker: Pick<ReviewLinkSticker, "merchantName" | "url">
): OutboundReviewDestination | null {
  const destination = parseHttpDestination(sticker.url);
  if (!destination) return null;

  if (isLegacyDemoHostname(destination.hostname)) {
    const fallbackUrl = LEGACY_DEMO_DESTINATIONS[sticker.merchantName?.trim() ?? ""];
    return fallbackUrl ? parseOutboundReviewDestination(fallbackUrl) : null;
  }

  return isNonPublicHostname(destination.hostname) ? null : destination;
}

function parseHttpDestination(value: string): OutboundReviewDestination | null {
  try {
    const parsed = new URL(value.trim());
    if (
      !["http:", "https:"].includes(parsed.protocol) ||
      !parsed.hostname ||
      parsed.username ||
      parsed.password
    ) {
      return null;
    }
    return {
      url: parsed.toString(),
      hostname: parsed.hostname.toLowerCase().replace(/\.$/, "")
    };
  } catch {
    return null;
  }
}

function isLegacyDemoHostname(hostname: string) {
  return hostname === "shoply.example" || hostname.endsWith(".shoply.example");
}

function isNonPublicHostname(hostname: string) {
  const normalized = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (
    normalized === "localhost" ||
    normalized === "::1" ||
    normalized.endsWith(".localhost") ||
    normalized.endsWith(".example") ||
    normalized.endsWith(".invalid") ||
    normalized.endsWith(".test")
  ) {
    return true;
  }

  const octets = normalized.split(".").map(Number);
  if (
    octets.length === 4 &&
    octets.every((octet) => Number.isInteger(octet) && octet >= 0 && octet <= 255)
  ) {
    return (
      octets[0] === 0 ||
      octets[0] === 10 ||
      octets[0] === 127 ||
      (octets[0] === 169 && octets[1] === 254) ||
      (octets[0] === 172 && octets[1] >= 16 && octets[1] <= 31) ||
      (octets[0] === 192 && octets[1] === 168)
    );
  }

  if (!normalized.includes(":")) return false;
  return (
    normalized === "::" ||
    normalized.startsWith("fc") ||
    normalized.startsWith("fd") ||
    normalized.startsWith("fe8") ||
    normalized.startsWith("fe9") ||
    normalized.startsWith("fea") ||
    normalized.startsWith("feb")
  );
}

export function buildOutboundReviewConfirmation({
  merchantName,
  hostname,
  disclosureLabel
}: OutboundReviewConfirmationInput) {
  return [
    `구매처 ${merchantName?.trim() || "확인되지 않음"}`,
    `주소 ${hostname}`,
    disclosureLabel,
    "",
    "사기·허위광고에 주의하세요. 쇼플리는 외부 구매 책임을 지지 않아요."
  ].join("\n");
}

export async function openOutboundReviewLink(sticker: ReviewLinkSticker) {
  const destination = resolveOutboundReviewDestination(sticker);
  if (!destination) return false;

  if (activeBrowserOpen) return activeBrowserOpen;

  activeBrowserOpen = openResolvedDestination(sticker.id, destination.url);
  try {
    return await activeBrowserOpen;
  } finally {
    activeBrowserOpen = null;
  }
}

async function openResolvedDestination(linkId: string, url: string) {
  try {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => undefined);
  } catch {
    // Haptic support must never block navigation.
  }

  try {
    void apiRequest(`/review-links/${linkId}/clicks`, {
      method: "POST",
      body: JSON.stringify({
        sourceSurface: "review_detail"
      })
    }).catch(() => undefined);
  } catch {
    // Click tracking must never block navigation.
  }

  try {
    const result = await WebBrowser.openBrowserAsync(url, {
      dismissButtonStyle: "close",
      presentationStyle: WebBrowser.WebBrowserPresentationStyle.PAGE_SHEET
    });
    if (result.type !== WebBrowser.WebBrowserResultType.LOCKED) return true;
  } catch {
    // Fall back to the operating-system URL handler below.
  }

  try {
    if (!(await Linking.canOpenURL(url))) return false;
    await Linking.openURL(url);
    return true;
  } catch {
    return false;
  }
}
