"use client";

import Image from "next/image";
import { useEffect, useState } from "react";

import { mediaSrc, type SectionPicture } from "@/lib/site";
import { useHold, useReducedMotion } from "./carousel";
import { PauseI, PlayI } from "./icons";

export const HERO_MS = 6000;

/**
 * TASK-30: the hero picture, or several that fade from one to the next every 6 s (Settings → Website → Hero).
 * They stop for the mouse, the keyboard, a finger and the pause button; with reduced motion only the dots change them.
 */
export function HeroPictures({ images }: { images: SectionPicture[] }) {
  const reduce = useReducedMotion();
  const { hold, release, on } = useHold();
  const [paused, setPaused] = useState(false);
  const [at, setAt] = useState(0);
  const many = images.length > 1;
  const running = many && !reduce && !paused && !hold;
  useEffect(() => {
    if (!running) return;
    const t = window.setInterval(() => { if (!document.hidden) setAt((n) => (n + 1) % images.length); }, HERO_MS);
    return () => window.clearInterval(t);
  }, [running, images.length]);
  return (
    <div className="bx-hero-pics" data-testid="hero-pictures" data-running={running} {...on}>
      {images.map((p, i) => (
        <Image key={p.id} src={mediaSrc(p.id)} alt={i === at ? p.alt : ""} aria-hidden={i !== at || undefined} fill preload={i === 0} loading={i === 0 ? undefined : "lazy"} sizes="(max-width: 1024px) 100vw, 560px" className={i === at ? "is-on" : undefined} />
      ))}
      {many && (
        <div className="bx-hero-bar">
          {images.map((p, i) => <button key={p.id} type="button" className="bx-hero-dot" aria-label={`Picture ${i + 1} of ${images.length}`} aria-current={i === at || undefined} onClick={() => setAt(i)} />)}
          {!reduce && (
            <button type="button" className="bx-hero-pause" data-testid="hero-pause" aria-label={paused ? "Play the pictures" : "Pause the pictures"} onClick={() => { setPaused(!paused); if (paused) release(); }}>
              {paused ? <PlayI /> : <PauseI />}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
