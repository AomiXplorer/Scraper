"use client";

import { useEffect, useRef, useState } from "react";

/** A resource-driven brand opening: no session gate, a readable short entrance, no skip control. */
export function IntroSplash() {
  const [phase, setPhase] = useState<"pending" | "loading" | "leaving" | "done">("pending");
  const [progress, setProgress] = useState(0);
  const [resourcesReady, setResourcesReady] = useState(false);
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = host.current?.closest<HTMLElement>(".landing");
    if (!root) return;
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    if (media.matches) { setPhase("done"); root.dataset.splash = "ready"; return; }
    let disposed = false, closed = false, exit = 0, minimum = 0;
    const started = performance.now();
    const contents = Array.from(root.children).filter((node): node is HTMLElement => node instanceof HTMLElement && node !== host.current);
    const inert = contents.map(node => node.inert);
    const restore = () => { contents.forEach((node, n) => { node.inert = inert[n]; }); root.dataset.splash = "ready"; };
    const finish = () => {
      if (disposed || closed) return;
      closed = true; setProgress(100); setPhase("leaving"); restore();
      exit = window.setTimeout(() => { if (!disposed) setPhase("done"); }, 180);
    };
    const complete = () => {
      if (disposed || closed) return;
      const remaining = Math.max(0, 1400 - (performance.now() - started));
      if (remaining) { clearTimeout(minimum); minimum = window.setTimeout(finish, remaining); }
      else finish();
    };
    root.dataset.splash = "loading"; contents.forEach(node => { node.inert = true; }); setPhase("loading");
    // Fail open on a slow or failed asset; the page never waits on WebGL or a remote API.
    const deadline = window.setTimeout(finish, 2200);
    const preference = () => { if (media.matches) finish(); }; media.addEventListener("change", preference);
    const removers: (() => void)[] = [];
    const image = root.querySelector<HTMLImageElement>("[data-mascot-main]");
    const imageReady = new Promise<void>(resolve => {
      if (!image || image.complete) { resolve(); return; }
      const ready = () => { image.removeEventListener("load", ready); image.removeEventListener("error", ready); resolve(); };
      image.addEventListener("load", ready, { once: true }); image.addEventListener("error", ready, { once: true }); removers.push(ready);
    });
    const resource = (promise: Promise<unknown>, value: number) => promise.finally(() => { if (!disposed && !closed) setProgress(p => Math.min(100, p + value)); });
    Promise.allSettled([resource(imageReady, 70), resource(document.fonts.ready, 30)]).then(() => { if (!disposed && !closed) { setResourcesReady(true); complete(); } });
    return () => { disposed = true; clearTimeout(deadline); clearTimeout(minimum); clearTimeout(exit); removers.forEach(remove => remove()); media.removeEventListener("change", preference); restore(); };
  }, []);
  if (phase === "done") return null;
  return (
    <div ref={host} className="intro-splash" data-phase={phase} role="status" aria-label="Pembuka Aomi" aria-busy={phase === "loading" && !resourcesReady}>
      <div className="intro-splash__identity">
        <span className="intro-splash__spark intro-splash__spark--one" aria-hidden="true" />
        <span className="intro-splash__spark intro-splash__spark--two" aria-hidden="true" />
        {/* This small original illustration supports the wordmark; it is never the hero composition. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/mascot/aomi-white.webp" width="736" height="1064" alt="" className="intro-splash__mascot" />
        <p className="intro-splash__word"><img src="/brand/aomi-mark.webp" width="48" height="48" alt="" />Aomi</p>
        <p className="intro-splash__label">Scraping & REST API</p>
        <div className="intro-splash__progress" aria-hidden="true"><span style={{ transform: `scaleX(${progress / 100})` }} /></div>
        <span className="intro-splash__loading">{resourcesReady ? "Siap menemani idemu" : "Menyiapkan ruangmu"}</span>
      </div>
    </div>
  );
}
