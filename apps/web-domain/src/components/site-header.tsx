"use client";

import { ArrowUpRight } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { localeLabels, locales, type Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/types";

type SiteHeaderProps = {
  dictionary: Dictionary;
  locale: Locale;
};

export function SiteHeader({ dictionary, locale }: SiteHeaderProps) {
  const [isOpen, setIsOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const nav = dictionary.nav;

  const closeMenu = () => setIsOpen(false);

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    const button = menuButtonRef.current;
    const panel = panelRef.current;
    if (!button || !panel) {
      return;
    }

    const previousOverflow = document.body.style.overflow;
    const focusableLinks = Array.from(panel.querySelectorAll<HTMLAnchorElement>("a"));
    const focusables: HTMLElement[] = [button, ...focusableLinks];

    document.body.style.overflow = "hidden";
    const focusTimer = window.setTimeout(() => focusableLinks[0]?.focus(), 80);

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setIsOpen(false);
        button.focus();
        return;
      }

      if (event.key !== "Tab") {
        return;
      }

      const first = focusables[0];
      const last = focusables.at(-1);
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    };

    document.addEventListener("keydown", handleKeyDown);

    return () => {
      window.clearTimeout(focusTimer);
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  return (
    <header className="site-header">
      <a className="site-header__brand" href={`/${locale}`} onClick={closeMenu}>
        <img
          src="/brand/shoply-wordmark-primary.svg"
          alt="Shoply"
          width={144}
          height={32}
          loading="eager"
          fetchPriority="high"
        />
      </a>

      <button
        ref={menuButtonRef}
        className="site-header__menu"
        type="button"
        aria-label={isOpen ? dictionary.a11y.closeMenu : dictionary.a11y.openMenu}
        aria-controls="primary-navigation"
        aria-expanded={isOpen}
        onClick={() => setIsOpen((open) => !open)}
      >
        <span>{isOpen ? dictionary.a11y.closeLabel : dictionary.a11y.menuLabel}</span>
        <span aria-hidden="true">(3)</span>
      </button>

      <nav
        ref={panelRef}
        id="primary-navigation"
        className={`site-header__panel ${isOpen ? "is-open" : ""}`}
        aria-label={dictionary.a11y.primaryNavigation}
      >
        <div className="site-header__links">
          <a href="#product" onClick={closeMenu}>
            {nav.product}
          </a>
          <a href="#experience" onClick={closeMenu}>
            {nav.experience}
          </a>
          <a href="#company" onClick={closeMenu}>
            {nav.company}
          </a>
        </div>

        <div className="locale-switcher" aria-label={dictionary.nav.languageLabel}>
          {locales.map((targetLocale) => (
            <a
              key={targetLocale}
              href={`/${targetLocale}`}
              hrefLang={targetLocale}
              lang={targetLocale}
              aria-current={locale === targetLocale ? "page" : undefined}
              onClick={closeMenu}
            >
              {localeLabels[targetLocale]}
            </a>
          ))}
        </div>

        <a className="header-cta" href="#product" onClick={closeMenu}>
          {nav.cta}
          <ArrowUpRight aria-hidden="true" size={15} strokeWidth={1.8} />
        </a>
      </nav>
    </header>
  );
}
