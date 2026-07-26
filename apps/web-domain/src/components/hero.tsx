"use client";

import { ArrowDownRight } from "lucide-react";
import {
  motion,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform
} from "motion/react";
import { useRef } from "react";

import type { Dictionary } from "@/i18n/types";

import { EditorialPhone } from "./editorial-phone";

type HeroProps = {
  copy: Dictionary["hero"];
  screenshotAlt: string;
  issueLabel: string;
};

export function Hero({ copy, screenshotAlt, issueLabel }: HeroProps) {
  const sectionRef = useRef<HTMLElement>(null);
  const reduceMotion = useReducedMotion();
  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ["start start", "end start"]
  });
  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 90,
    damping: 28,
    restDelta: 0.001
  });
  const mediaY = useTransform(smoothProgress, [0, 1], [0, 34]);
  const mediaScale = useTransform(smoothProgress, [0, 1], [1, 1.025]);
  const phoneY = useTransform(smoothProgress, [0, 1], [0, -20]);

  return (
    <section className="hero" id="top" ref={sectionRef}>
      <div className="section-shell hero__grid">
        <div className="hero__copy">
          <div className="hero__issue" aria-label={issueLabel}>
            <span>SHOPLY / REVIEW COMMERCE</span>
            <span>SEOUL / 2026</span>
          </div>

          <div>
            <p className="eyebrow eyebrow--dark">{copy.eyebrow}</p>
            <motion.h1
              initial={reduceMotion ? false : { opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={
                reduceMotion
                  ? { duration: 0 }
                  : { duration: 0.82, ease: [0.2, 0.8, 0.2, 1] }
              }
            >
              <span>{copy.title}</span>
              {" "}
              <span>{copy.line2}</span>
            </motion.h1>
          </div>

          <motion.div
            className="hero__intro"
            initial={reduceMotion ? false : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={
              reduceMotion
                ? { duration: 0 }
                : { duration: 0.72, delay: 0.16, ease: [0.2, 0.8, 0.2, 1] }
            }
          >
            <p>{copy.body}</p>
            <a className="text-link" href="#product">
              {copy.explore}
              <ArrowDownRight aria-hidden="true" size={16} strokeWidth={1.5} />
            </a>
          </motion.div>
        </div>

        <motion.div
          className="hero__visual"
          style={reduceMotion ? undefined : { y: mediaY, scale: mediaScale }}
        >
          <img
            className="media-cover"
            src="/editorial/fashion-motion.jpg"
            alt=""
            loading="eager"
            fetchPriority="high"
            decoding="async"
          />
          <div className="hero__purple-selection" aria-hidden="true" />
          <span className="hero__media-index" aria-hidden="true">
            01 / 03
          </span>
          <span className="hero__credit" aria-hidden="true">
            REAL REVIEWS / REAL REASONS
          </span>

          <motion.div
            className="hero__phone"
            style={reduceMotion ? undefined : { y: phoneY }}
          >
            <EditorialPhone compact priority mode="reveal" alt={screenshotAlt} />
          </motion.div>
        </motion.div>
      </div>

      <div className="hero__folio" aria-hidden="true">
        <span>REVIEWS MOVE PEOPLE</span>
        <span>{copy.scrollHint}</span>
      </div>
    </section>
  );
}
