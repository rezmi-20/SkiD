"use client";

import { useEffect, useState } from "react";

export interface ScrollDirectionState {
  direction: "up" | "down";
  scrollY: number;
  isScrolled: boolean;
}

/**
 * Tracks scroll direction and vertical offset cleanly via requestAnimationFrame.
 */
export function useScrollDirection(threshold = 10): ScrollDirectionState {
  const [state, setState] = useState<ScrollDirectionState>({
    direction: "up",
    scrollY: 0,
    isScrolled: false,
  });

  useEffect(() => {
    let lastY = window.scrollY;
    let ticking = false;

    const handleScroll = () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        const y = window.scrollY;
        const diff = y - lastY;
        const isScrolled = y > 24;

        if (y <= 16) {
          setState({ direction: "up", scrollY: y, isScrolled: false });
          lastY = y;
        } else if (Math.abs(diff) >= threshold) {
          setState({
            direction: diff > 0 ? "down" : "up",
            scrollY: y,
            isScrolled,
          });
          lastY = y;
        } else {
          setState((prev) =>
            prev.isScrolled === isScrolled ? prev : { ...prev, scrollY: y, isScrolled },
          );
        }
        ticking = false;
      });
    };

    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, [threshold]);

  return state;
}

/**
 * Persists and restores scroll positions across top-level navigation tabs.
 */
export function useTabScrollMemory(pathname: string, tabRoots: readonly string[]): void {
  const activeRoot = tabRoots.find((root) => pathname === root);

  useEffect(() => {
    if (!activeRoot || typeof window === "undefined") return;

    const storageKey = `direskill:tab-scroll:${activeRoot}`;
    const saved = window.sessionStorage.getItem(storageKey);
    if (saved) {
      const targetY = Number(saved);
      if (Number.isFinite(targetY) && targetY > 0) {
        requestAnimationFrame(() => {
          window.scrollTo({ top: targetY, behavior: "instant" as ScrollBehavior });
        });
      }
    }

    const persistScroll = () => {
      window.sessionStorage.setItem(storageKey, String(window.scrollY));
    };

    window.addEventListener("scroll", persistScroll, { passive: true });
    return () => {
      persistScroll();
      window.removeEventListener("scroll", persistScroll);
    };
  }, [activeRoot]);
}
