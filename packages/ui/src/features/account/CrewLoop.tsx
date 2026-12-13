import { onSettled } from "solid-js";
import loopDark from "../../assets/loading/crew-loop-dark.webm";
import loopLight from "../../assets/loading/crew-loop-light.webm";

let loopStartedAt: number | undefined;

export function CrewLoop() {
  let video: HTMLVideoElement | undefined;
  const source = document.documentElement.dataset.openbotColorScheme === "light" ? loopLight : loopDark;

  function play(): void {
    if (!video) return;
    loopStartedAt ??= performance.now();
    video.currentTime = ((performance.now() - loopStartedAt) / 1000) % video.duration || 0;
    video.muted = true;
    void video.play();
  }

  onSettled(() => () => video?.pause());

  return (
    <video
      ref={(element) => {
        video = element;
      }}
      class="app-loading-loop"
      src={source}
      muted
      loop
      playsinline
      preload="auto"
      onLoadedMetadata={play}
    />
  );
}
