import { createContext, type ReactNode, useCallback, useContext, useMemo, useRef } from "react";
import {
  type SharedValue,
  useReducedMotion,
  useSharedValue,
  withSpring
} from "react-native-reanimated";

interface ScrollResponsiveChromeMotion {
  expansion: SharedValue<number>;
  reportScrollOffset: (offsetY: number) => void;
  resetScrollMotion: () => void;
}

const ScrollResponsiveChromeContext = createContext<ScrollResponsiveChromeMotion | null>(null);

const topResetOffset = 8;
const directionNoiseThreshold = 0.75;
const expandTravelThreshold = 18;
const restoreTravelThreshold = 10;

export function ScrollResponsiveChromeProvider({ children }: { children: ReactNode }) {
  const reduceMotion = useReducedMotion();
  const expansion = useSharedValue(0);
  const previousOffsetRef = useRef<number | null>(null);
  const directionRef = useRef<"down" | "up" | null>(null);
  const directionTravelRef = useRef(0);
  const targetExpansionRef = useRef<0 | 1>(0);

  const animateExpansion = useCallback(
    (target: 0 | 1) => {
      if (targetExpansionRef.current === target) return;
      targetExpansionRef.current = target;
      expansion.value = reduceMotion
        ? target
        : withSpring(target, {
            damping: 19,
            stiffness: 230,
            mass: 0.76,
            overshootClamping: true
          });
    },
    [expansion, reduceMotion]
  );

  const resetScrollMotion = useCallback(() => {
    previousOffsetRef.current = null;
    directionRef.current = null;
    directionTravelRef.current = 0;
    animateExpansion(0);
  }, [animateExpansion]);

  const reportScrollOffset = useCallback(
    (offsetY: number) => {
      const nextOffset = Math.max(0, offsetY);
      const previousOffset = previousOffsetRef.current;
      previousOffsetRef.current = nextOffset;

      if (nextOffset <= topResetOffset) {
        directionRef.current = null;
        directionTravelRef.current = 0;
        animateExpansion(0);
        return;
      }

      if (previousOffset === null) return;

      const delta = nextOffset - previousOffset;
      if (Math.abs(delta) < directionNoiseThreshold) return;

      const nextDirection = delta > 0 ? "down" : "up";
      if (directionRef.current !== nextDirection) {
        directionRef.current = nextDirection;
        directionTravelRef.current = 0;
      }

      directionTravelRef.current += Math.abs(delta);
      const threshold = nextDirection === "down" ? expandTravelThreshold : restoreTravelThreshold;

      if (directionTravelRef.current < threshold) return;

      directionTravelRef.current = 0;
      animateExpansion(nextDirection === "down" ? 1 : 0);
    },
    [animateExpansion]
  );

  const value = useMemo(
    () => ({ expansion, reportScrollOffset, resetScrollMotion }),
    [expansion, reportScrollOffset, resetScrollMotion]
  );

  return (
    <ScrollResponsiveChromeContext.Provider value={value}>
      {children}
    </ScrollResponsiveChromeContext.Provider>
  );
}

export function useScrollResponsiveChrome() {
  return useContext(ScrollResponsiveChromeContext);
}
