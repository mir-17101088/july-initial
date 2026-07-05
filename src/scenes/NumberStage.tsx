import { useEffect, useRef } from "react";
import { onFrame } from "../story/frameLoop";

const MONTH = (day: number) => (day <= 31 ? "July" : "August");
const CALENDAR_DAY = (day: number) => (day <= 31 ? day : day - 31);

/**
 * The date caption beneath the photo-mosaic numeral. The number itself is
 * rendered entirely by the Pixi tile field (no ghost, per the editor).
 * Anchored to the same glyph metrics via --mask-px.
 */
export default function NumberStage() {
  const dateRef = useRef<HTMLParagraphElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(
    () =>
      onFrame((f) => {
        const wrap = wrapRef.current;
        if (!wrap) return;
        const show = f.displayDay != null && f.phase !== "climax";
        wrap.style.opacity = show ? "1" : "0";
        if (!show || f.displayDay == null) return;

        if (dateRef.current) {
          const cal = `${CALENDAR_DAY(f.displayDay)} ${MONTH(f.displayDay)} 2024`;
          dateRef.current.textContent =
            f.displayDay > 31 ? `${f.displayDay} July · ${cal}` : cal;
        }
      }),
    [],
  );

  return (
    <div
      ref={wrapRef}
      aria-hidden="true"
      style={{
        position: "absolute",
        inset: 0,
        zIndex: 1,
        transition: "opacity 300ms var(--ease-out)",
        pointerEvents: "none",
      }}
    >
      <p
        ref={dateRef}
        style={{
          position: "absolute",
          left: "50%",
          top: "calc(44% + var(--mask-px, 38vmin) / 2 + 22px)",
          transform: "translateX(-50%)",
          fontFamily: "var(--font-display)",
          fontSize: "clamp(16px, 2.2vw, 22px)",
          color: "var(--bone-400)",
          whiteSpace: "nowrap",
        }}
      />
    </div>
  );
}
