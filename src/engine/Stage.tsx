import { useEffect, useRef } from "react";
import { createEngine } from "./engine";
import { useStory } from "../store/useStory";

/** Mounts the Pixi canvas once assets are ready (hero-as-loader gating). */
export default function Stage() {
  const ref = useRef<HTMLDivElement>(null);
  const assetsReady = useStory((s) => s.assetsReady);
  const reducedMotion = useStory((s) => s.reducedMotion);

  useEffect(() => {
    if (!assetsReady || !ref.current) return;
    let engine: { destroy: () => void } | null = null;
    let cancelled = false;
    createEngine(ref.current, reducedMotion).then((e) => {
      if (cancelled) e.destroy();
      else engine = e;
    });
    return () => {
      cancelled = true;
      engine?.destroy();
    };
  }, [assetsReady, reducedMotion]);

  return (
    <div
      ref={ref}
      aria-hidden="true"
      style={{
        position: "absolute",
        inset: 0,
        zIndex: 2,
        pointerEvents: "none",
      }}
    />
  );
}
