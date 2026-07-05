import { useEffect, useRef } from "react";
import type { Segment } from "../story/pacing";
import { onFrame } from "../story/frameLoop";

/**
 * A quiet date index on the right edge (never a filling progress bar).
 * Click a date to jump there. Hidden on narrow screens.
 */
export default function ProgressRail({
  segments,
  trackRef,
}: {
  segments: Segment[];
  trackRef: React.RefObject<HTMLDivElement | null>;
}) {
  const railRef = useRef<HTMLElement>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const items = segments
    .map((seg, i) => ({ seg, i }))
    .filter(({ seg }) => seg.day != null && seg.phase !== "climax");

  useEffect(
    () =>
      onFrame((f) => {
        if (railRef.current) {
          railRef.current.style.opacity = f.phase === "hero" ? "0" : "1";
        }
        items.forEach(({ i }, k) => {
          const el = itemRefs.current[k];
          if (el) {
            const active = i === f.segIndex;
            el.style.color = active ? "var(--bone-100)" : "var(--blood-500)";
            el.style.fontSize = active ? "22px" : "14px";
            el.style.fontWeight = active ? "600" : "400";
            el.style.transform = active ? "translateX(-6px) scale(1.05)" : "translateX(0) scale(1)";
            el.style.textShadow = active ? "0 0 12px rgba(244, 241, 234, 0.45)" : "none";
          }
        });
      }),
    // items derive purely from segments, which are memoized upstream
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [segments],
  );

  const jump = (seg: Segment) => {
    const track = trackRef.current;
    if (!track) return;
    const top = track.getBoundingClientRect().top + window.scrollY;
    const scrollable = Math.max(track.offsetHeight - window.innerHeight, 1);
    // land just past the morph, on the settled number
    const target = seg.start + (seg.end - seg.start) * 0.5;
    window.scrollTo({ top: top + target * scrollable, behavior: "smooth" });
  };

  const label = (seg: Segment) => (seg.id === "lull" ? "22-28" : String(seg.day));

  return (
    <nav
      ref={railRef}
      aria-label="Days"
      className="progress-rail"
      style={{
        position: "absolute",
        right: "clamp(8px, 1.6vw, 22px)",
        top: "50%",
        transform: "translateY(-50%)",
        display: "flex",
        flexDirection: "column",
        gap: 4,
        zIndex: 5,
        transition: "opacity 400ms var(--ease-out)",
      }}
    >
      {items.map(({ seg }, k) => (
        <button
          key={seg.id}
          ref={(el) => {
            itemRefs.current[k] = el;
          }}
          onClick={() => jump(seg)}
          aria-label={`Go to day ${label(seg)}`}
          style={{
            fontSize: 14,
            fontVariantNumeric: "tabular-nums",
            fontFamily: "var(--font-ui)",
            color: "var(--blood-500)",
            padding: "3px 8px",
            textAlign: "right",
            lineHeight: 1.2,
            transition: "font-size 220ms var(--ease-out), color 220ms var(--ease-out), transform 220ms var(--ease-out), text-shadow 220ms var(--ease-out)",
          }}
        >
          {label(seg)}
        </button>
      ))}
    </nav>
  );
}
