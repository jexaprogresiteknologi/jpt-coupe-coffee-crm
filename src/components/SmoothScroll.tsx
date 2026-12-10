"use client";

import Lenis from "lenis";
import { useEffect } from "react";

/**
 * Inertia scrolling for the whole page (wheel and trackpad glide to a stop).
 * Hash links like #menu glide too; Lenis honours the sections' `scroll-mt-*`,
 * so they still clear the mobile top bar.
 *
 * Touch keeps the phone's native momentum. With "reduce motion" on, Lenis
 * switches itself to plain 1:1 scrolling. Overlays opt out with `data-lenis-prevent`.
 */
export function SmoothScroll() {
  useEffect(() => {
    const lenis = new Lenis({
      autoRaf: true,
      lerp: 0.085,
      wheelMultiplier: 1,
      anchors: { duration: 1.4 },
    });
    return () => lenis.destroy();
  }, []);

  return null;
}
