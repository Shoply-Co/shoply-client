import { StrictMode } from "react";
import { renderToString } from "react-dom/server";

import { MarketingPage } from "@/components/marketing-page";
import type { Locale } from "@/i18n/config";
import { getDictionary } from "@/i18n/get-dictionary";

export function render(locale: Locale): string {
  return renderToString(
    <StrictMode>
      <MarketingPage dictionary={getDictionary(locale)} locale={locale} />
    </StrictMode>
  );
}
