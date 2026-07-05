import { useEffect, useRef } from "react";
import { onFrame } from "../story/frameLoop";

/** Dev-only readout: seg / local / day / counter / fps. Never ships. */
export default function DevOverlay() {
  const ref = useRef<HTMLPreElement>(null);
  const frames = useRef(0);
  const lastFps = useRef({ t: performance.now(), fps: 0 });

  useEffect(
    () =>
      onFrame((f) => {
        frames.current++;
        const now = performance.now();
        if (now - lastFps.current.t >= 500) {
          lastFps.current.fps = (frames.current * 1000) / (now - lastFps.current.t);
          lastFps.current.t = now;
          frames.current = 0;
        }
        if (ref.current) {
          ref.current.textContent =
            `seg ${f.segId}  local ${f.segLocal.toFixed(2)}  day ${f.displayDay ?? "-"}\n` +
            `morph ${f.morphT.toFixed(2)}  card ${f.cardOpacity.toFixed(2)}  counter ${f.counter}\n` +
            `progress ${f.progress.toFixed(4)}  fps ${lastFps.current.fps.toFixed(0)}`;
        }
      }),
    [],
  );

  return (
    <pre
      ref={ref}
      style={{
        position: "fixed",
        bottom: 8,
        left: 8,
        zIndex: "var(--z-overlay)" as unknown as number,
        fontSize: 11,
        lineHeight: 1.5,
        color: "var(--bone-400)",
        background: "rgba(0,0,0,.6)",
        padding: "6px 10px",
        borderRadius: 6,
        pointerEvents: "none",
        margin: 0,
      }}
    />
  );
}
