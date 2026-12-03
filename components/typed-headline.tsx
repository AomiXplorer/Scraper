"use client";

import { useEffect, useRef, useState } from "react";
const LINES = ["Explore data.", "Build something."];
const TOTAL = LINES[0].length + LINES[1].length;

export function TypedHeadline() {
  const host = useRef<HTMLHeadingElement>(null);
  const [phase, setPhase] = useState("static");
  const [shown, setShown] = useState(TOTAL);
  useEffect(() => {
    const root = host.current?.closest<HTMLElement>(".landing");
    if (!root) return;
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    let started = false, finished = false, disposed = false, raf = 0, last = 0, elapsed = 0, count = 0;
    const stop = () => { cancelAnimationFrame(raf); raf = 0; last = 0; };
    const frame = (now: number) => {
      raf = 0;
      if (disposed || finished || document.hidden || media.matches) { last = 0; return; }
      elapsed += last ? now - last : 0; last = now;
      const second = elapsed - LINES[0].length * 55 - 180;
      const next = second >= 0 ? LINES[0].length + Math.min(LINES[1].length, Math.floor(second / 55) + 1) : Math.min(LINES[0].length, Math.floor(elapsed / 55) + 1);
      if (count !== next) { count = next; setShown(next); }
      if (count < TOTAL) raf = requestAnimationFrame(frame);
      else { finished = true; setPhase("done"); }
    };
    const begin = () => {
      if (!started && !media.matches && root.dataset.splash === "ready") {
        started = true; setPhase("typing"); if (!document.hidden) raf = requestAnimationFrame(frame);
      }
    };
    if (!media.matches) { setShown(0); setPhase("waiting"); }
    const observer = new MutationObserver(begin); observer.observe(root, { attributes: true, attributeFilter: ["data-splash"] });
    const visibility = () => { if (document.hidden) stop(); else if (started && !finished && !media.matches && !raf) raf = requestAnimationFrame(frame); };
    const preference = () => { if (media.matches) { finished = true; stop(); setShown(TOTAL); setPhase("static"); } };
    // A partial script failure cannot leave the title hidden indefinitely.
    const deadline = window.setTimeout(() => { if (!started) { finished = true; setShown(TOTAL); setPhase("static"); } }, 3200);
    media.addEventListener("change", preference); document.addEventListener("visibilitychange", visibility); begin();
    return () => { disposed = true; stop(); clearTimeout(deadline); observer.disconnect(); media.removeEventListener("change", preference); document.removeEventListener("visibilitychange", visibility); };
  }, []);
  return <h1 id="hero-title" className="typed-headline" data-phase={phase} ref={host}>
    <span className="sr-only">Explore data. Build something.</span>
    {LINES.map((line, row) => <span key={line} className="typed-headline__line" aria-hidden="true">{Array.from(line).map((letter, index) => <span key={index} className="typed-headline__letter" data-visible={index + (row ? LINES[0].length : 0) < shown}>{letter === " " ? "\u00a0" : letter}</span>)}</span>)}
  </h1>;
}
