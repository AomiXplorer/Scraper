"use client";

import { useEffect, useRef, useState } from "react";
import { GardenEngine } from "./garden-engine";

const LINES = ["Explore data.", "Build something."];

/** The supplied growing-letter effect is the actual heading, rather than a separate logo. */
export function TypeGarden() {
  const host = useRef<HTMLHeadingElement>(null);
  const canvases = useRef<Array<HTMLCanvasElement | null>>([]);
  const [ready, setReady] = useState(false);
  const [phase, setPhase] = useState("static");
  const [counts, setCounts] = useState(LINES.map(line => line.length));
  useEffect(() => {
    const element = host.current, root = element?.closest<HTMLElement>(".landing");
    if (!element || !root || canvases.current.length !== LINES.length || canvases.current.some(canvas => !canvas?.getContext("2d"))) return;
    const css = getComputedStyle(element), read = (key: string) => css.getPropertyValue(key).trim();
    const palette = { red: read("--garden-flower"), blue: read("--garden-stem"), line: read("--garden-detail"), text: read("--garden-text"), vein: read("--garden-vein") };
    const gardens = canvases.current.map((canvas, index) => {
      const garden = new GardenEngine(canvas!, palette, read("--font-garden"), { layoutText: LINES[index] });
      garden.props.density = .48; return garden;
    });
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    let disposed = false, visible = false, reduced = media.matches, finished = false, raf = 0, last = 0, paint = 0, elapsed = 0;
    let letters = [-1, -1];
    const stop = () => { cancelAnimationFrame(raf); raf = 0; last = 0; };
    const drawStatic = () => { gardens.forEach((garden, i) => { garden.setText(LINES[i], true); garden.tick(33, true); }); setCounts(LINES.map(line => line.length)); setPhase("static"); };
    const wake = () => { if (!raf && visible && !disposed && !finished && !reduced && !document.hidden && root.dataset.splash === "ready") raf = requestAnimationFrame(frame); };
    const frame = (now: number) => {
      raf = 0;
      if (disposed || !visible || reduced || document.hidden || root.dataset.splash !== "ready") { last = 0; return; }
      elapsed += last ? now - last : 0; last = now;
      const second = elapsed - LINES[0].length * 65 - 220;
      const next = [Math.min(LINES[0].length, Math.floor(elapsed / 65) + 1), second >= 0 ? Math.min(LINES[1].length, Math.floor(second / 65) + 1) : 0];
      if (next.some((n, i) => n !== letters[i])) {
        letters = next;
        gardens.forEach((garden, i) => garden.setText(LINES[i].slice(0, next[i])));
        setCounts([...next]); setPhase(next[1] === LINES[1].length ? "grown" : "typing");
      }
      if (!paint || now - paint >= 33) { gardens.forEach(garden => garden.tick(paint ? now - paint : 33)); paint = now; }
      if (elapsed < 6500) raf = requestAnimationFrame(frame);
      else { finished = true; setPhase("done"); }
    };
    const resize = new ResizeObserver(() => { gardens.forEach(garden => { garden.resize(); garden.tick(33, reduced || finished); }); wake(); }); resize.observe(element);
    const io = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; if (visible) wake(); else stop(); }); io.observe(element);
    const mutation = new MutationObserver(() => { if (root.dataset.splash !== "ready") stop(); else wake(); }); mutation.observe(root, { attributes: true, attributeFilter: ["data-splash"] });
    const preference = () => { reduced = media.matches; stop(); if (reduced) { finished = true; drawStatic(); } else if (!finished) wake(); };
    const visibility = () => { if (document.hidden) stop(); else wake(); };
    media.addEventListener("change", preference); document.addEventListener("visibilitychange", visibility);
    document.fonts.ready.then(() => { if (!disposed) gardens.forEach(garden => { garden.cache = {}; garden.layout(true); garden.tick(33, reduced || finished); }); });
    if (reduced) drawStatic(); else { gardens.forEach(garden => garden.setText("")); setCounts([0, 0]); setPhase("waiting"); }
    setReady(true); wake();
    return () => { disposed = true; stop(); resize.disconnect(); io.disconnect(); mutation.disconnect(); media.removeEventListener("change", preference); document.removeEventListener("visibilitychange", visibility); };
  }, []);
  return <h1 id="hero-title" className="garden-headline" ref={host} data-phase={phase} data-first={counts[0]} data-second={counts[1]}>
    <span className="sr-only">Explore data. Build something.</span>
    {LINES.map((line, index) => <span className="garden-headline__line" key={line} aria-hidden="true"><canvas ref={canvas => { canvases.current[index] = canvas; }} className={ready ? "is-ready" : ""} aria-hidden="true" /><span className="garden-headline__fallback" data-ready={ready}>{line}</span></span>)}
  </h1>;
}
