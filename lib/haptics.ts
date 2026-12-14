export type HapticStyle = "light" | "selection" | "medium";

/**
 * Triggers gentle progressive haptic feedback on supported mobile browsers
 * while respecting system Reduced Motion preferences.
 */
export function triggerHaptic(style: HapticStyle = "selection"): void {
  if (typeof window === "undefined" || typeof navigator === "undefined") return;
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
  if (typeof navigator.vibrate !== "function") return;

  const duration = style === "medium" ? 16 : style === "light" ? 6 : 10;
  try {
    navigator.vibrate(duration);
  } catch {
    // Ignore on platforms restricting vibration calls
  }
}
