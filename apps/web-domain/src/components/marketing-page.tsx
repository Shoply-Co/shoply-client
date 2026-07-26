import { ArrowUpRight } from "lucide-react";

import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/types";

import { BrandFilm } from "./brand-film";
import { CanvasTextFlow } from "./canvas-text-flow";
import { Hero } from "./hero";
import { ProductStory } from "./product-story";
import { PurpleReveal } from "./purple-reveal";
import { SiteHeader } from "./site-header";

type MarketingPageProps = {
  dictionary: Dictionary;
  locale: Locale;
};

export function MarketingPage({ dictionary, locale }: MarketingPageProps) {
  return (
    <>
      <a className="skip-link" href="#main-content">
        {dictionary.a11y.skipToContent}
      </a>
      <SiteHeader dictionary={dictionary} locale={locale} />

      <main id="main-content">
        <Hero
          copy={dictionary.hero}
          issueLabel={dictionary.a11y.heroIssueLabel}
          screenshotAlt={dictionary.a11y.screenshotAlt[1]}
        />
        <ProductStory copy={dictionary.story} imageAlts={dictionary.a11y.screenshotAlt} />
        <PurpleReveal copy={dictionary.manifesto} />

        <section className="flow-section" id="type-flow">
          <div className="section-shell flow-section__intro">
            <div>
              <p className="eyebrow eyebrow--dark">{dictionary.flow.eyebrow}</p>
            </div>
            <div>
              <h2>{dictionary.flow.title}</h2>
              <p>{dictionary.flow.body}</p>
            </div>
          </div>
          <div className="flow-section__canvas-wrap">
            <CanvasTextFlow
              words={dictionary.flow.words}
              playLabel={dictionary.flow.play}
              pauseLabel={dictionary.flow.pause}
            />
            <span className="flow-section__hint" aria-hidden="true">
              {dictionary.flow.hint}
            </span>
          </div>
        </section>

        <BrandFilm copy={dictionary.film} filmLabel={dictionary.a11y.filmLabel} />

        <section className="intent-system" id="system">
          <div className="section-shell">
            <div className="intent-system__heading">
              <div>
                <p className="eyebrow eyebrow--dark">{dictionary.system.eyebrow}</p>
                <h2>{dictionary.system.title}</h2>
              </div>
              <p>{dictionary.system.body}</p>
            </div>

            <div className="intent-index">
              {dictionary.system.items.map((item, index) => (
                <article className="intent-row" key={item.tag}>
                  <span className="intent-row__index">0{index + 1}</span>
                  <h3>{item.title}</h3>
                  <p>{item.body}</p>
                  <span className="intent-row__tag">{item.tag}</span>
                  <ArrowUpRight aria-hidden="true" size={18} strokeWidth={1.4} />
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="company-section" id="company">
          <div className="section-shell company-section__content">
            <div className="company-section__copy">
              <p className="eyebrow">{dictionary.company.eyebrow}</p>
              <h2>{dictionary.company.title}</h2>
              <p>{dictionary.company.body}</p>
              <div className="principle-list">
                {dictionary.company.principles.map((principle, index) => (
                  <div key={principle}>
                    <span>0{index + 1}</span>
                    <strong>{principle}</strong>
                  </div>
                ))}
              </div>
            </div>
            <figure className="company-section__media">
              <img
                className="media-cover"
                src="/editorial/fashion-purple.jpg"
                alt=""
                loading="lazy"
                decoding="async"
              />
            </figure>
          </div>
        </section>

        <section className="final-cta">
          <div className="section-shell final-cta__content">
            <div className="final-cta__label">
              <img
                src="/brand/shoply-wordmark-primary.svg"
                alt="Shoply"
                width={148}
                height={34}
                loading="lazy"
              />
              <span>REVIEWS MOVE PEOPLE</span>
            </div>
            <div className="final-cta__copy">
              <h2>{dictionary.final.title}</h2>
              <div>
                <p>{dictionary.final.body}</p>
                <a className="text-link" href="#top">
                  {dictionary.final.cta}
                  <ArrowUpRight aria-hidden="true" size={17} strokeWidth={1.4} />
                </a>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="site-footer">
        <div className="section-shell site-footer__inner">
          <img
            src="/brand/shoply-wordmark-white.svg"
            alt="Shoply"
            width={112}
            height={26}
            loading="lazy"
          />
          <p>{dictionary.footer.note}</p>
          <div>
            <span>SEOUL / KR</span>
            <span>{dictionary.footer.rights}</span>
          </div>
        </div>
      </footer>
    </>
  );
}
