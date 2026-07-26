import { StrictMode, type ReactNode } from "react";
import { createRoot, hydrateRoot } from "react-dom/client";

import { MarketingPage } from "@/components/marketing-page";
import { NotFoundPage } from "@/components/not-found-page";
import { getDictionary } from "@/i18n/get-dictionary";
import {
  getLocaleFromPathname,
  isLocaleHomePath,
  resolveLocale
} from "@/i18n/routing";

import "./styles/globals.css";

const rootElement = document.getElementById("root");

if (!rootElement) {
  throw new Error("Shoply root element was not found.");
}

const { hash, pathname, search } = window.location;

if (pathname === "/") {
  const acceptedLanguages = navigator.languages?.join(",") || navigator.language;
  const locale = resolveLocale(acceptedLanguages);
  window.location.replace(`/${locale}${search}${hash}`);
} else {
  const locale = getLocaleFromPathname(pathname);
  const isHomePage = isLocaleHomePath(pathname);
  const dictionary = getDictionary(locale);

  document.documentElement.lang = locale;

  const content: ReactNode = isHomePage ? (
    <MarketingPage dictionary={dictionary} locale={locale} />
  ) : (
    <NotFoundPage locale={locale} />
  );
  const app = <StrictMode>{content}</StrictMode>;

  if (isHomePage && rootElement.hasChildNodes()) {
    hydrateRoot(rootElement, app);
  } else {
    createRoot(rootElement).render(app);
  }
}
