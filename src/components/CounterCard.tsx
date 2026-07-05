import { useEffect, useRef } from "react";
import { onFrame } from "../story/frameLoop";

/**
 * The death counter: bottom-right glass card. "Total Killed" small, the number
 * large in blood red. Counts up as each date settles (scrub-reversible).
 */
export default function CounterCard() {
  const ref = useRef<HTMLDivElement>(null);
  const numRef = useRef<HTMLParagraphElement>(null);

  useEffect(
    () =>
      onFrame((f) => {
        if (ref.current) {
          const visible = f.phase !== "hero";
          ref.current.style.opacity = visible ? "1" : "0";
          ref.current.style.visibility = visible ? "visible" : "hidden";
        }
        if (numRef.current) {
          numRef.current.textContent = f.counter.toLocaleString("en-US");
        }
      }),
    [],
  );

  return (
    <div
      ref={ref}
      className="glass counter-card"
      role="status"
      aria-live="off"
      style={{
        position: "absolute",
        right: "clamp(16px, 3vw, 56px)",
        bottom: "clamp(20px, 5vh, 64px)",
        zIndex: 4,
        padding: "clamp(14px, 1.4vw, 28px) clamp(20px, 1.9vw, 40px) clamp(16px, 1.5vw, 30px)",
        textAlign: "right",
        pointerEvents: "none",
        transition: "opacity 400ms var(--ease-out)",
        minWidth: "clamp(120px, 12vw, 240px)",
      }}
    >
      <p
        style={{
          fontSize: "clamp(11px, min(0.85vw, 1.4vh), 16px)",
          color: "var(--bone-400)",
          letterSpacing: "0.16em",
          textTransform: "uppercase",
          marginBottom: "clamp(4px, 0.5vw, 9px)",
        }}
      >
        Total Deaths
      </p>
      <p
        ref={numRef}
        className="counter-num"
        style={{
          fontFamily: "var(--font-ui)",
          fontVariantNumeric: "tabular-nums",
          fontWeight: 600,
          fontSize: "clamp(38px, min(4.8vw, 8vh), 88px)",
          lineHeight: 1.0,
          letterSpacing: "-0.01em",
          color: "var(--blood-400)",
        }}
      >
        0
      </p>
    </div>
  );
}
