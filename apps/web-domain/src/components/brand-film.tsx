"use client";

import { Pause, Play } from "lucide-react";
import { useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";

import type { Dictionary } from "@/i18n/types";

type BrandFilmProps = {
  copy: Dictionary["film"];
  filmLabel: string;
};

export function BrandFilm({ copy, filmLabel }: BrandFilmProps) {
  const sectionRef = useRef<HTMLElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const reduceMotion = useReducedMotion();
  const [isInView, setIsInView] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackPreference, setPlaybackPreference] = useState<"auto" | "pause" | "play">("auto");

  useEffect(() => {
    const section = sectionRef.current;
    if (!section) {
      return;
    }

    const observer = new IntersectionObserver(
      ([entry]) => setIsInView(Boolean(entry?.isIntersecting)),
      { threshold: 0.24 }
    );

    observer.observe(section);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) {
      return;
    }

    const shouldPlay =
      isInView &&
      playbackPreference !== "pause" &&
      (!reduceMotion || playbackPreference === "play");

    if (!shouldPlay) {
      video.pause();
      setIsPlaying(false);
      return;
    }

    void video.play().then(
      () => setIsPlaying(true),
      () => setIsPlaying(false)
    );
  }, [isInView, playbackPreference, reduceMotion]);

  const togglePlayback = () => {
    const video = videoRef.current;
    if (!video) {
      return;
    }

    if (video.paused) {
      setPlaybackPreference("play");
    } else {
      video.pause();
      setIsPlaying(false);
      setPlaybackPreference("pause");
    }
  };

  return (
    <section ref={sectionRef} className="brand-film" aria-label={filmLabel}>
      <div className="section-shell brand-film__shell">
        <header className="brand-film__heading">
          <div>
            <p className="eyebrow eyebrow--dark">{copy.eyebrow}</p>
            <span aria-hidden="true">03 / FROM REVIEW TO PURCHASE</span>
          </div>
          <h2>{copy.title}</h2>
        </header>

        <div className="brand-film__media">
          <video
            ref={videoRef}
            muted
            loop
            playsInline
            preload="metadata"
            poster="/editorial/fashion-motion.jpg"
            aria-label={filmLabel}
          >
            <source src="/media/shoply-editorial-film.mp4" type="video/mp4" />
          </video>
          <div className="brand-film__scrim" aria-hidden="true" />
          <span className="brand-film__timecode" aria-hidden="true">
            FILM 01 / 00:10
          </span>
          <button
            className="film-control"
            type="button"
            onClick={togglePlayback}
            aria-label={isPlaying ? copy.pause : copy.play}
          >
            {isPlaying ? (
              <Pause aria-hidden="true" fill="currentColor" size={14} />
            ) : (
              <Play aria-hidden="true" fill="currentColor" size={14} />
            )}
            <span>{isPlaying ? copy.pause : copy.play}</span>
          </button>
        </div>

        <div className="brand-film__caption">
          <span>REVIEWS MOVE PEOPLE</span>
          <p>{copy.body}</p>
        </div>
      </div>
    </section>
  );
}
