"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { triggerHaptic } from "@/lib/haptics";

interface EdgeSwipeBackProps {
  enabled: boolean;
  fallbackHref: string;
}

const EDGE_HIT_WIDTH_PX = 28;
const COMMIT_THRESHOLD_PX = 68;
const MAX_VISUAL_OFFSET_PX = 84;

/**
 * Non-conflicting left-edge swipe-back gesture on nested stack routes.
 * Restricted to the 28px start edge so it never interferes with Leaflet maps,
 * horizontal carousels, or chat message interactions.
 */
export default function EdgeSwipeBack({ enabled, fallbackHref }: EdgeSwipeBackProps) {
  const router = useRouter();
  const [dragOffset, setDragOffset] = useState(0);
  const draggingRef = useRef(false);
  const startXRef = useRef(0);
  const startYRef = useRef(0);
  const hapticFiredRef = useRef(false);

  useEffect(() => {
    if (!enabled) {
      setDragOffset(0);
      draggingRef.current = false;
    }
  }, [enabled]);

  if (!enabled) return null;

  const isRTL = typeof document !== "undefined" && document.documentElement.dir === "rtl";

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    if (e.clientX > EDGE_HIT_WIDTH_PX && !isRTL) return;
    draggingRef.current = true;
    startXRef.current = e.clientX;
    startYRef.current = e.clientY;
    hapticFiredRef.current = false;
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    const dx = isRTL ? startXRef.current - e.clientX : e.clientX - startXRef.current;
    const dy = Math.abs(e.clientY - startYRef.current);

    if (dy > 32 && dx < 24) {
      draggingRef.current = false;
      setDragOffset(0);
      return;
    }

    if (dx <= 0) {
      setDragOffset(0);
      return;
    }

    const clamped = Math.min(dx, MAX_VISUAL_OFFSET_PX);
    setDragOffset(clamped);

    if (clamped >= COMMIT_THRESHOLD_PX && !hapticFiredRef.current) {
      hapticFiredRef.current = true;
      triggerHaptic("light");
    }
  };

  const finishDrag = () => {
    if (!draggingRef.current) return;
    const shouldGoBack = dragOffset >= COMMIT_THRESHOLD_PX;
    draggingRef.current = false;
    setDragOffset(0);

    if (shouldGoBack) {
      if (window.history.length > 1) {
        router.back();
      } else {
        router.push(fallbackHref);
      }
    }
  };

  const ready = dragOffset >= COMMIT_THRESHOLD_PX;

  return (
    <>
      <div
        aria-hidden="true"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        className="lg:hidden fixed inset-y-14 start-0 w-7 z-40 touch-pan-y"
      />

      {dragOffset > 8 && (
        <div
          aria-hidden="true"
          style={{
            transform: `translate3d(${dragOffset - 28}px, -50%, 0) scale(${ready ? 1.08 : 0.96})`,
            opacity: Math.min(dragOffset / 44, 1),
          }}
          className="lg:hidden fixed top-1/2 start-0 z-50 pointer-events-none flex h-11 w-11 items-center justify-center rounded-full border border-border-button-default bg-background-primary-default/95 text-text-primary shadow-xl backdrop-blur-md transition-colors duration-150"
        >
          <ArrowLeft
            className={`h-5 w-5 transition-colors ${ready ? "text-[#45BA50]" : "text-text-secondary"}`}
          />
        </div>
      )}
    </>
  );
}
