import { useEffect, useRef } from "react";
import { CaretUp } from "@phosphor-icons/react";
import { onFrame } from "../story/frameLoop";

export default function BackToTop() {
  const btnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    return onFrame(() => {
      const el = btnRef.current;
      if (!el) return;

      const scrolled = window.scrollY > 300;

      if (scrolled) {
        el.style.opacity = "1";
        el.style.visibility = "visible";
        el.style.transform = "scale(1)";
      } else {
        el.style.opacity = "0";
        el.style.visibility = "hidden";
        el.style.transform = "scale(0.8)";
      }
    });
  }, []);

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <button
      ref={btnRef}
      onClick={scrollToTop}
      aria-label="Back to top"
      style={{
        position: "fixed",
        right: "calc(clamp(16px, 3vw, 56px) - 18px)",
        bottom: "calc(clamp(20px, 5vh, 64px) - 18px)",
        width: 36,
        height: 36,
        borderRadius: "50%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "rgba(10, 10, 11, 0.75)",
        border: "1px solid rgba(244, 241, 234, 0.12)",
        color: "var(--bone-400)",
        zIndex: 3, // Layer behind CounterCard (which has zIndex 4)
        pointerEvents: "auto",
        cursor: "pointer",
        opacity: 0,
        visibility: "hidden",
        transform: "scale(0.8)",
        transition:
          "opacity 300ms var(--ease-out), transform 300ms var(--ease-out), background-color 160ms, border-color 160ms, color 160ms",
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.backgroundColor = "rgba(161, 18, 18, 0.4)";
        e.currentTarget.style.borderColor = "rgba(161, 18, 18, 0.7)";
        e.currentTarget.style.color = "var(--bone-100)";
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.backgroundColor = "rgba(10, 10, 11, 0.75)";
        e.currentTarget.style.borderColor = "rgba(244, 241, 234, 0.12)";
        e.currentTarget.style.color = "var(--bone-400)";
      }}
    >
      <CaretUp size={16} weight="bold" />
    </button>
  );
}
