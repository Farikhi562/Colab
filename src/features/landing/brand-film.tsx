"use client";

import { useRef, useState } from "react";
import { Play } from "lucide-react";

const VIDEO = "/brand-film/kolab-brand-motion-40s.mp4";
const POSTER = "/brand-film/poster.jpg";

/** Brand film player: only the poster loads until the visitor presses play. */
export function BrandFilm() {
  const video = useRef<HTMLVideoElement>(null);
  const [started, setStarted] = useState(false);

  function play() {
    setStarted(true);
    video.current?.focus();
    // If the browser refuses, the native controls are already showing.
    video.current?.play().catch(() => {});
  }

  return (
    <div className="relative aspect-video overflow-hidden rounded-2xl border bg-[#100e1c] shadow-lift sm:rounded-3xl">
      <video
        ref={video}
        className="size-full"
        src={VIDEO}
        poster={POSTER}
        preload="none"
        playsInline
        controls={started}
        onPlay={() => setStarted(true)}
        aria-label="Brand film Kolab, 40 detik"
      >
        Browser-mu belum bisa memutar video. <a href={VIDEO}>Buka file videonya</a>.
      </video>
      {!started && (
        <button
          type="button"
          onClick={play}
          className="group absolute inset-0 flex cursor-pointer items-end justify-center pb-3 transition-colors hover:bg-white/5 focus-visible:outline-4 focus-visible:-outline-offset-4 focus-visible:outline-primary sm:pb-8"
        >
          <span className="inline-flex items-center gap-2 rounded-full bg-white py-1.5 pl-1.5 pr-4 text-xs font-bold text-[#242238] shadow-lift transition-transform group-hover:scale-105 sm:gap-3 sm:py-2 sm:pl-2 sm:pr-6 sm:text-base">
            <span className="grid size-7 place-items-center rounded-full bg-primary text-primary-foreground sm:size-11">
              <Play aria-hidden className="size-3.5 fill-current sm:size-5" />
            </span>
            Tonton Brand Film
          </span>
        </button>
      )}
    </div>
  );
}
