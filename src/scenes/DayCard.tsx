import { useEffect, useRef, useState } from "react";
import { days, lull, climax } from "../content/copy";
import { onFrame } from "../story/frameLoop";

interface CardContent {
  date: string;
  text: string;
}

function contentFor(segId: string): CardContent | null {
  if (segId === "lull") return lull;
  if (segId === "climax") return { date: "16 July to 5 August 2024", text: climax.line };
  const m = segId.match(/^day-(\d+)$/);
  if (m) return days[Number(m[1])] ?? null;
  return null;
}

/**
 * The per-day glass card: arrives once the number has settled, departs as the
 * reader scrolls on. Opacity is scrubbed by the frame loop (interruptible both
 * directions); only the CONTENT swap goes through React state.
 */
export default function DayCard() {
  const ref = useRef<HTMLDivElement>(null);
  const [segId, setSegId] = useState<string>("hero");
  const lastSeg = useRef("hero");

  useEffect(
    () =>
      onFrame((f) => {
        if (ref.current) {
          ref.current.style.opacity = String(f.cardOpacity);
          ref.current.style.visibility = f.cardOpacity < 0.01 ? "hidden" : "visible";
          ref.current.style.transform = `translateY(${(1 - f.cardOpacity) * 14}px)`;
        }
        if (f.segId !== lastSeg.current) {
          lastSeg.current = f.segId;
          setSegId(f.segId);
        }
      }),
    [],
  );

  const content = contentFor(segId);
  if (!content) return <div ref={ref} style={{ display: "none" }} />;

  return (
    <div ref={ref} className="day-card-wrap">
      <div
        className="glass day-card"
        role="status"
        aria-live="polite"
        style={{
          padding: "clamp(20px, 1.7vw, 34px) clamp(24px, 2vw, 40px) clamp(22px, 1.9vw, 36px)",
        }}
      >
        <p
          className="day-card-date"
          style={{
            fontFamily: "var(--font-display)",
            fontWeight: 700,
            fontSize: "clamp(16px, min(1.25vw, 2.1vh), 25px)",
            color: "var(--bone-100)",
            marginBottom: "clamp(9px, 0.9vw, 16px)",
          }}
        >
          {content.date}
        </p>
        <p
          style={{
            fontSize: "clamp(15px, min(1.05vw, 1.9vh), 21px)",
            lineHeight: 1.62,
            color: "var(--bone-100)",
          }}
        >
          {content.text}
        </p>
      </div>
    </div>
  );
}
