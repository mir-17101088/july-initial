import { Play, Pause } from "@phosphor-icons/react";
import { useStory } from "../store/useStory";

/** Play/Pause toggle for the hands-free run of 16 July -> 5 August -> the map. */
export default function PlayButton() {
  const playing = useStory((s) => s.playing);
  const setPlaying = useStory((s) => s.setPlaying);
  const assetsReady = useStory((s) => s.assetsReady);

  return (
    <button
      onClick={() => setPlaying(!playing)}
      disabled={!assetsReady}
      aria-label={playing ? "Pause" : "Play the sequence from 16 July"}
      className="mast-btn"
      style={{
        opacity: assetsReady ? 1 : 0.45,
        cursor: assetsReady ? "pointer" : "default",
      }}
    >
      {playing ? <Pause size="1em" weight="fill" /> : <Play size="1em" weight="fill" />}
      {playing ? "Pause" : "Play"}
    </button>
  );
}
