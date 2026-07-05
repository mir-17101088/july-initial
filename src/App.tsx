import { useEffect } from "react";
import Masthead from "./components/Masthead";
import StoryTrack from "./scenes/StoryTrack";
import Explorer from "./explorer/Explorer";
import Methodology from "./scenes/Methodology";
import Footer from "./components/Footer";
import BackToTop from "./components/BackToTop";
import { preloadAssets } from "./story/preload";
import { useStory } from "./store/useStory";

declare global {
  interface Window {
    /** defined by the inline boot-loader script in index.html */
    __bootLoaderHide?: () => void;
  }
}

export default function App() {
  const setAssetsReady = useStory((s) => s.setAssetsReady);

  // hero-as-loader: decode the pool + fonts while the boot loader holds the
  // screen, then dismiss it the instant the real visuals are ready
  useEffect(() => {
    let alive = true;
    preloadAssets().then(() => {
      if (!alive) return;
      setAssetsReady(true);
      window.__bootLoaderHide?.();
    });
    return () => {
      alive = false;
    };
  }, [setAssetsReady]);

  return (
    <>
      <Masthead />
      <main>
        <StoryTrack />
        <Explorer />
        <Methodology />
        <Footer />
      </main>
      <BackToTop />
      <div className="grain" aria-hidden="true" />
      <div className="vignette" aria-hidden="true" />
    </>
  );
}
