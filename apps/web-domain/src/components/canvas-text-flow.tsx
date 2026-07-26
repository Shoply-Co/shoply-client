"use client";

import { Pause, Play } from "lucide-react";
import { useEffect, useRef, useState } from "react";

type CanvasTextFlowProps = {
  pauseLabel: string;
  playLabel: string;
  words: readonly string[];
};

type Pointer = {
  active: boolean;
  x: number;
  y: number;
};

export function CanvasTextFlow({ pauseLabel, playLabel, words }: CanvasTextFlowProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [isPaused, setIsPaused] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) {
      return;
    }

    const context = canvas.getContext("2d");
    if (!context) {
      return;
    }

    const pointer: Pointer = { active: false, x: -1000, y: -1000 };
    const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    let reducedMotion = mediaQuery.matches;
    let width = 0;
    let height = 0;
    let animationFrame = 0;
    let visible = true;
    let startTime = performance.now();

    const resize = () => {
      const bounds = container.getBoundingClientRect();
      const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
      width = bounds.width;
      height = bounds.height;
      canvas.width = Math.max(1, Math.floor(width * ratio));
      canvas.height = Math.max(1, Math.floor(height * ratio));
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      draw(performance.now());
    };

    const draw = (time: number) => {
      context.clearRect(0, 0, width, height);
      context.fillStyle = "#f2f0eb";
      context.fillRect(0, 0, width, height);

      const fontSize = Math.max(34, Math.min(50, width * 0.036));
      const rowCount = width < 760 ? 3 : 2;
      const rowHeight = height / rowCount;
      const elapsed = reducedMotion ? 0 : (time - startTime) / 1000;
      const radius = Math.max(86, Math.min(116, width * 0.08));

      context.textBaseline = "middle";
      context.font = `560 ${fontSize}px "Pretendard Variable", Arial, sans-serif`;

      const widths = words.map((word) => context.measureText(word).width + fontSize * 0.72);
      const patternWidth = widths.reduce((total, item) => total + item, 0);

      for (let row = 0; row < rowCount; row += 1) {
        const direction = row % 2 === 0 ? 1 : -1;
        const speed = 3.2 + row * 0.7;
        const travel = elapsed * speed * direction;
        const normalizedTravel =
          ((travel + row * fontSize * 2) % patternWidth + patternWidth) % patternWidth;
        let cursor = -patternWidth + normalizedTravel - fontSize;
        const y = (row + 0.5) * rowHeight;
        let wordIndex = 0;

        while (cursor < width + patternWidth) {
          const word = words[wordIndex % words.length] ?? "";
          const wordWidth = widths[wordIndex % widths.length] ?? fontSize * 3;
          const centerX = cursor + wordWidth / 2;
          const deltaX = centerX - pointer.x;
          const deltaY = y - pointer.y;
          const distance = Math.hypot(deltaX, deltaY);
          const influence =
            pointer.active && distance < radius ? Math.pow(1 - distance / radius, 1.8) : 0;

          context.fillStyle =
            influence > 0.08
              ? `rgba(67, 53, 201, ${0.72 + influence * 0.28})`
              : row % 2 === 0
                ? "rgba(17, 17, 18, 0.88)"
                : "rgba(17, 17, 18, 0.42)";
          context.fillText(word, cursor, y);

          cursor += wordWidth;
          wordIndex += 1;
        }
      }
    };

    const animate = (time: number) => {
      draw(time);
      if (visible && !reducedMotion && !isPaused) {
        animationFrame = requestAnimationFrame(animate);
      }
    };

    const start = () => {
      cancelAnimationFrame(animationFrame);
      if (reducedMotion || isPaused) {
        draw(performance.now());
        return;
      }
      startTime = performance.now();
      animationFrame = requestAnimationFrame(animate);
    };

    const handlePointerMove = (event: globalThis.PointerEvent) => {
      const bounds = container.getBoundingClientRect();
      pointer.active = true;
      pointer.x = event.clientX - bounds.left;
      pointer.y = event.clientY - bounds.top;
      if (reducedMotion || isPaused) {
        draw(performance.now());
      }
    };

    const handlePointerLeave = () => {
      pointer.active = false;
      if (reducedMotion || isPaused) {
        draw(performance.now());
      }
    };

    const handleMotionPreference = (event: MediaQueryListEvent) => {
      reducedMotion = event.matches;
      start();
    };

    const resizeObserver = new ResizeObserver(resize);
    const intersectionObserver = new IntersectionObserver(([entry]) => {
      visible = Boolean(entry?.isIntersecting);
      if (visible) {
        start();
      } else {
        cancelAnimationFrame(animationFrame);
      }
    });

    resizeObserver.observe(container);
    intersectionObserver.observe(container);
    container.addEventListener("pointermove", handlePointerMove);
    container.addEventListener("pointerleave", handlePointerLeave);
    mediaQuery.addEventListener("change", handleMotionPreference);
    resize();
    start();

    return () => {
      cancelAnimationFrame(animationFrame);
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
      container.removeEventListener("pointermove", handlePointerMove);
      container.removeEventListener("pointerleave", handlePointerLeave);
      mediaQuery.removeEventListener("change", handleMotionPreference);
    };
  }, [isPaused, words]);

  return (
    <div ref={containerRef} className="text-flow-canvas">
      <canvas ref={canvasRef} aria-hidden="true" />
      <button
        className="flow-control"
        type="button"
        onClick={() => setIsPaused((paused) => !paused)}
        aria-label={isPaused ? playLabel : pauseLabel}
      >
        {isPaused ? (
          <Play aria-hidden="true" fill="currentColor" size={14} />
        ) : (
          <Pause aria-hidden="true" fill="currentColor" size={14} />
        )}
        <span>{isPaused ? playLabel : pauseLabel}</span>
      </button>
    </div>
  );
}
