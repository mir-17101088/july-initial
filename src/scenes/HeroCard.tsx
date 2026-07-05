import { useEffect, useRef, ReactNode } from "react";
import { hero } from "../content/copy";
import { onFrame } from "../story/frameLoop";
import { useStory } from "../store/useStory";

/**
 * Helper to safely split and inject JSX tags for specific key phrases.
 */
function renderHighlightedText(text: string) {
  let parts: (string | ReactNode)[] = [text];

  const applyHighlight = (
    target: string,
    renderFn: (key: string) => ReactNode
  ) => {
    const nextParts: (string | ReactNode)[] = [];
    for (const part of parts) {
      if (typeof part === "string") {
        const subparts = part.split(target);
        for (let i = 0; i < subparts.length; i++) {
          nextParts.push(subparts[i]);
          if (i < subparts.length - 1) {
            nextParts.push(renderFn(target + "-" + i));
          }
        }
      } else {
        nextParts.push(part);
      }
    }
    parts = nextParts;
  };

  applyHighlight("no one died", (key) => (
    <span key={key} className="hero-highlight-peace">
      no one died
    </span>
  ));

  applyHighlight("On 16 July, the state opened fire.", (key) => (
    <span key={key} className="hero-highlight-climax">
      On 16 July, the state opened fire.
    </span>
  ));

  applyHighlight("32 July, 33 July, to 36 July", (key) => (
    <span key={key} className="hero-highlight-dates">
      32 July, 33 July, to 36 July
    </span>
  ));

  applyHighlight("1,522 deaths", (key) => (
    <strong key={key} className="hero-highlight-stat">
      1,522 deaths
    </strong>
  ));

  return <>{parts}</>;
}

/**
 * The opening glass card: the reader's brief on the July movement, and the
 * loading screen in disguise (hero-as-loader). Fades as the reader scrolls;
 * the numeral 16 arrives behind it.
 */
export default function HeroCard() {
  const ref = useRef<HTMLDivElement>(null);
  const hintRef = useRef<HTMLParagraphElement>(null);
  const assetsReady = useStory((s) => s.assetsReady);

  useEffect(
    () =>
      onFrame((f) => {
        if (ref.current) {
          ref.current.style.opacity = String(f.heroOpacity);
          ref.current.style.visibility = f.heroOpacity < 0.01 ? "hidden" : "visible";
          // a touch of lift as it departs; transform+opacity only
          ref.current.style.transform = `translateY(${(1 - f.heroOpacity) * -24}px)`;
        }
        if (hintRef.current) {
          // the one permitted first-visit affordance: gone forever after the first scroll
          hintRef.current.style.opacity = f.progress > 0.005 ? "0" : "1";
        }
      }),
    [],
  );

  return (
    <div
      ref={ref}
      className="hero-wrapper"
      style={{
        position: "absolute",
        inset: 0,
        // flex + margin:auto on the panel = centred, but never shoved under
        // the fixed masthead when the panel is taller than the free space
        display: "flex",
        zIndex: 3,
      }}
    >
      <div className="hero-atmos" aria-hidden="true" />
      <div className="hero-panel">

        <h1 className="hero-heading">
          {hero.heading}
        </h1>

        <div className="hero-divider" aria-hidden="true" />

        <div className="hero-body-grid">
          {hero.paragraphs[0] && (
            <p className="hero-lead-paragraph">
              {renderHighlightedText(hero.paragraphs[0])}
            </p>
          )}

          <div className="hero-sub-grid">
            {hero.paragraphs[1] && (
              <p className="hero-narrative-paragraph">
                {renderHighlightedText(hero.paragraphs[1])}
              </p>
            )}
            {hero.paragraphs[2] && (
              <p className="hero-callout-paragraph">
                {renderHighlightedText(hero.paragraphs[2])}
              </p>
            )}
          </div>
        </div>

        <p ref={hintRef} aria-hidden="true" className="hero-scroll-hint">
          {assetsReady ? "Scroll to begin" : hero.preparing + "…"}
        </p>
      </div>
    </div>
  );
}
