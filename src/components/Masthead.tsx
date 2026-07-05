import { ArrowUpRight } from "@phosphor-icons/react";
import PlayButton from "./PlayButton";

export default function Masthead() {
  return (
    <header className="masthead">
      <a
        href="https://www.thedailystar.net/"
        target="_blank"
        rel="noopener noreferrer"
        style={{ pointerEvents: "auto", display: "inline-flex" }}
      >
        <img src="/logo.svg" alt="The Daily Star" className="masthead-logo" />
      </a>
      <div className="masthead-actions">
        <PlayButton />
        <a
          href="https://july36.thedailystar.net/"
          target="_blank"
          rel="noopener noreferrer"
          className="mast-btn mast-btn-archive"
        >
          July Archive
          <ArrowUpRight size="1em" weight="bold" />
        </a>
        <a href="#explorer" className="mast-link">
          Skip to the map
        </a>
      </div>
    </header>
  );
}
