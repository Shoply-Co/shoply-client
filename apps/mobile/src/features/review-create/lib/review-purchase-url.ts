const supportedPurchaseUrlProtocols = new Set(["http:", "https:"]);
const urlSchemePattern = /^[a-z][a-z\d+.-]*:/i;
const invisibleClipboardCharactersPattern = /[\u200B-\u200D\uFEFF]/g;

export function normalizeReviewPurchaseUrl(value: string) {
  const sanitized = value.normalize("NFKC").replace(invisibleClipboardCharactersPattern, "").trim();
  if (!sanitized) return null;

  const candidate = urlSchemePattern.test(sanitized) ? sanitized : `https://${sanitized}`;

  try {
    const url = new URL(candidate);
    if (!supportedPurchaseUrlProtocols.has(url.protocol) || !url.hostname) return null;
    return url.toString();
  } catch {
    return null;
  }
}
