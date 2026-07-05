import { create } from "zustand";

interface StoryState {
  /** heavy assets (atlas images, fonts, geo) decoded and ready for the stage */
  assetsReady: boolean;
  reducedMotion: boolean;
  /** autoplay (the Play button) is running */
  playing: boolean;
  setAssetsReady: (v: boolean) => void;
  setPlaying: (v: boolean) => void;
}

export const useStory = create<StoryState>((set) => ({
  assetsReady: false,
  reducedMotion:
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  playing: false,
  setAssetsReady: (v) => set({ assetsReady: v }),
  setPlaying: (v) => set({ playing: v }),
}));
