import { ReactNode } from "react";
import { methodology } from "../content/copy";

/** Helper to render a link for the ACLED text */
function renderMethodologyText(text: string): ReactNode {
  const target = "Armed Conflict Location and Event Data (ACLED)";
  if (!text.includes(target)) return text;
  const parts = text.split(target);
  return (
    <>
      {parts[0]}
      <a
        href="https://acleddata.com/"
        target="_blank"
        rel="noopener noreferrer"
        style={{
          color: "var(--blood-400)",
          textDecoration: "underline",
          fontWeight: 500,
          transition: "color 140ms var(--ease-out)",
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.color = "var(--bone-100)";
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.color = "var(--blood-400)";
        }}
      >
        {target}
      </a>
      {parts[1]}
    </>
  );
}

/** Post-story footer: the honesty note. */
export default function Methodology() {
  return (
    <section
      id="about"
      style={{
        maxWidth: 1600,
        margin: "0 auto",
        padding: "10vh clamp(16px, 4vw, 72px) 8vh",
      }}
    >
      <div style={{ maxWidth: 700 }}>
        <h2
          style={{
            fontFamily: "var(--font-display)",
            fontWeight: 500,
            fontSize: 24,
            marginBottom: 16,
            color: "var(--bone-100)",
          }}
        >
          {methodology.heading}
        </h2>
        {methodology.paragraphs.map((p, i) => (
          <p
            key={i}
            style={{
              color: "var(--bone-400)",
              fontSize: 15,
              lineHeight: 1.7,
              marginBottom: 12,
            }}
          >
            {renderMethodologyText(p)}
          </p>
        ))}
      </div>
    </section>
  );
}
