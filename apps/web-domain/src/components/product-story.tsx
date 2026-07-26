"use client";

import { AnimatePresence, motion, useMotionValueEvent, useReducedMotion, useScroll } from "motion/react";
import { useRef, useState } from "react";

import type { Dictionary } from "@/i18n/types";

import { EditorialPhone } from "./editorial-phone";

type ProductStoryProps = {
  copy: Dictionary["story"];
  imageAlts: Dictionary["a11y"]["screenshotAlt"];
};

const screenModes = ["discover", "reveal", "confirm"] as const;
const screenPhotos = ["motion", "motion", "purple"] as const;

export function ProductStory({ copy, imageAlts }: ProductStoryProps) {
  const sectionRef = useRef<HTMLElement>(null);
  const reduceMotion = useReducedMotion();
  const [activeStep, setActiveStep] = useState(0);
  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ["start start", "end end"]
  });

  useMotionValueEvent(scrollYProgress, "change", (latest) => {
    if (reduceMotion) {
      return;
    }

    const nextStep = Math.min(2, Math.floor(latest * 3));
    setActiveStep((current) => (current === nextStep ? current : nextStep));
  });

  const activeCopy = copy.steps[activeStep] ?? copy.steps[0];
  const activeAlt = imageAlts[activeStep] ?? imageAlts[0];
  const activeMode = screenModes[activeStep] ?? screenModes[0];
  const activePhoto = screenPhotos[activeStep] ?? screenPhotos[0];

  return (
    <section
      className={`product-story ${reduceMotion ? "is-static" : ""}`}
      id="product"
      ref={sectionRef}
    >
      <div className="product-story__sticky">
        <div className="section-shell product-story__shell">
          <header className="product-story__heading">
            <p className="eyebrow">{copy.eyebrow}</p>
            <h2>{copy.title}</h2>
            <p>{copy.body}</p>
          </header>

          <div className="product-story__desktop">
            <ol className="product-story__rail" aria-label={copy.title}>
              {copy.steps.map((step, index) => (
                <li className={index === activeStep ? "is-active" : ""} key={step.index}>
                  <span>{step.index}</span>
                  <span>{step.label}</span>
                </li>
              ))}
            </ol>

            <div className="product-story__stage">
              <AnimatePresence mode="wait">
                <motion.div
                  className="product-story__phone"
                  key={activeStep}
                  initial={reduceMotion ? false : { opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reduceMotion ? undefined : { opacity: 0, y: -10 }}
                  transition={
                    reduceMotion
                      ? { duration: 0 }
                      : { duration: 0.34, ease: [0.2, 0.8, 0.2, 1] }
                  }
                >
                  <EditorialPhone
                    mode={activeMode}
                    photo={activePhoto}
                    alt={activeAlt}
                  />
                </motion.div>
              </AnimatePresence>
            </div>

            <AnimatePresence mode="wait">
              <motion.article
                className="product-story__chapter"
                key={activeStep}
                initial={reduceMotion ? false : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reduceMotion ? undefined : { opacity: 0, y: -8 }}
                transition={
                  reduceMotion
                    ? { duration: 0 }
                    : { duration: 0.3, ease: [0.2, 0.8, 0.2, 1] }
                }
              >
                <div>
                  <span>{activeCopy.index} / 03</span>
                  <span>{activeCopy.label}</span>
                </div>
                <h3>{activeCopy.title}</h3>
                <p>{activeCopy.body}</p>
              </motion.article>
            </AnimatePresence>
          </div>

          <div className="product-story__mobile">
            {copy.steps.map((step, index) => (
              <article key={step.index}>
                <div className="product-story__mobile-meta">
                  <span>{step.index} / 03</span>
                  <span>{step.label}</span>
                </div>
                <EditorialPhone
                  mode={screenModes[index] ?? screenModes[0]}
                  photo={screenPhotos[index] ?? screenPhotos[0]}
                  alt={imageAlts[index] ?? imageAlts[0]}
                />
                <h3>{step.title}</h3>
                <p>{step.body}</p>
              </article>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
