import { useEffect, useMemo, useRef } from "react";
import { buildTrack } from "../story/pacing";
import { startFrameLoop } from "../story/frameLoop";
import { startPlayback } from "../playback/PlaybackController";
import { useStory } from "../store/useStory";
import HeroCard from "./HeroCard";
import DayCard from "./DayCard";
import Backdrop from "./Backdrop";
import Stage from "../engine/Stage";
import CounterCard from "../components/CounterCard";
import ProgressRail from "../components/ProgressRail";

/**
 * The tall scroll track. A sticky 100dvh stage pins the scene while the track
 * scrolls beneath; everything on stage is driven by the shared frame loop.
 */
export default function StoryTrack() {
  const trackRef = useRef<HTMLDivElement>(null);
  const reducedMotion = useStory((s) => s.reducedMotion);

  const { segments, totalScreens } = useMemo(() => {
    const isMobile = window.matchMedia("(max-width: 767px)").matches;
    return buildTrack(isMobile);
  }, []);

  useEffect(() => {
    if (!trackRef.current) return;
    return startFrameLoop(trackRef.current, segments, reducedMotion);
  }, [segments, reducedMotion]);

  // autoplay: the Play button scrolls the same track; any user scroll cancels
  const playing = useStory((s) => s.playing);
  const setPlaying = useStory((s) => s.setPlaying);
  useEffect(() => {
    if (!playing || !trackRef.current) return;
    const stop = startPlayback(trackRef.current, segments, () => setPlaying(false));
    return stop;
  }, [playing, segments, setPlaying]);

  return (
    <div ref={trackRef} style={{ height: `${totalScreens * 100}vh`, position: "relative" }}>
      <div
        style={{
          position: "sticky",
          top: 0,
          height: "100dvh",
          overflow: "hidden",
        }}
      >
        <Backdrop segments={segments} />
        <Stage />
        <HeroCard />
        <DayCard />
        <CounterCard />
        <ProgressRail segments={segments} trackRef={trackRef} />
      </div>
    </div>
  );
}
