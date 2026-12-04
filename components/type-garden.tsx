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
  const [cycle, setCycle] = useState(0);
  useEffect(() => {
    const element = host.current, root = element?.closest<HTMLElement>(".landing");
    if (!element || !root || canvases.current.length !== LINES.length || canvases.current.some(canvas => !canvas?.getContext("2d"))) return;
    const css = getComputedStyle(element), read = (key: string) => css.getPropertyValue(key).trim();
    const readPalette = () => ({ red: read("--garden-flower"), blue: read("--garden-stem"), line: read("--garden-detail"), text: read("--garden-text"), vein: read("--garden-vein") });
    const palette = readPalette();
    const gardens = canvases.current.map((canvas, index) => {
      const garden = new GardenEngine(canvas!, palette, read("--font-garden"), { layoutText: LINES[index], maxDpr: innerWidth < 700 ? 1.5 : 2 });
      garden.props.density = .48; return garden;
    });
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    let disposed = false, visible = false, reduced = media.matches, raf = 0, last = 0, paint = 0, elapsed = 0;
    let letters = [-1, -1], currentPhase = "waiting", currentCycle = 0;
    const secondStart = LINES[0].length * 65 + 220;
    const typeEnd = secondStart + LINES[1].length * 65;
    const eraseStart = typeEnd + 2200;
    const eraseSecondEnd = eraseStart + LINES[1].length * 42;
    const eraseEnd = eraseSecondEnd + LINES[0].length * 42;
    const duration = eraseEnd + 320;
    const frameGap = innerWidth < 700 ? 1000 / 24 : 1000 / 30;
    const stop = () => { cancelAnimationFrame(raf); raf = 0; last = 0; };
    const drawStatic = () => { gardens.forEach((garden, i) => { garden.setText(LINES[i], true); garden.tick(33, true); }); setCounts(LINES.map(line => line.length)); setPhase("static"); };
    const wake = () => { if (!raf && visible && !disposed && !reduced && !document.hidden && root.dataset.splash === "ready") raf = requestAnimationFrame(frame); };
    const frame = (now: number) => {
      raf = 0;
      if (disposed || !visible || reduced || document.hidden || root.dataset.splash !== "ready") { last = 0; return; }
      elapsed += last ? now - last : 0; last = now;
      const nextCycle = Math.floor(elapsed / duration), t = elapsed % duration;
      let next: number[], nextPhase: string;
      if (t < secondStart) { next = [Math.min(LINES[0].length, Math.floor(t / 65) + 1), 0]; nextPhase = "typing"; }
      else if (t < typeEnd) { next = [LINES[0].length, Math.min(LINES[1].length, Math.floor((t - secondStart) / 65) + 1)]; nextPhase = "typing"; }
      else if (t < eraseStart) { next = LINES.map(line => line.length); nextPhase = "holding"; }
      else if (t < eraseSecondEnd) { next = [LINES[0].length, Math.max(0, LINES[1].length - Math.floor((t - eraseStart) / 42) - 1)]; nextPhase = "erasing"; }
      else if (t < eraseEnd) { next = [Math.max(0, LINES[0].length - Math.floor((t - eraseSecondEnd) / 42) - 1), 0]; nextPhase = "erasing"; }
      else { next = [0, 0]; nextPhase = "waiting"; }
      if (next.some((n, i) => n !== letters[i])) {
        letters = next; gardens.forEach((garden, i) => garden.setText(LINES[i].slice(0, next[i]))); setCounts([...next]);
      }
      if (nextPhase !== currentPhase) { currentPhase = nextPhase; setPhase(nextPhase); }
      if (nextCycle !== currentCycle) { currentCycle = nextCycle; gardens.forEach(garden => { garden.fa = {}; }); setCycle(nextCycle); }
      if (!paint || now - paint >= frameGap) { gardens.forEach(garden => garden.tick(paint ? now - paint : 33)); paint = now; }
      raf = requestAnimationFrame(frame);
    };
    const resize = new ResizeObserver(() => { gardens.forEach(garden => { garden.resize(); garden.tick(33, reduced); }); wake(); }); resize.observe(element);
    const io = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; if (visible) wake(); else stop(); }); io.observe(element);
    const mutation = new MutationObserver(() => { if (root.dataset.splash !== "ready") stop(); else wake(); }); mutation.observe(root, { attributes: true, attributeFilter: ["data-splash"] });
    const theme = new MutationObserver(() => { const colors = readPalette(); gardens.forEach(garden => { garden.colors = colors; garden.tick(33, reduced); }); });
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    const preference = () => { reduced = media.matches; stop(); if (reduced) drawStatic(); else { elapsed = 0; letters = [-1, -1]; currentCycle = 0; currentPhase = "waiting"; setCycle(0); gardens.forEach(garden => garden.setText("", true)); setCounts([0, 0]); setPhase("waiting"); wake(); } };
    const visibility = () => { if (document.hidden) stop(); else wake(); };
    media.addEventListener("change", preference); document.addEventListener("visibilitychange", visibility);
    document.fonts.ready.then(() => { if (!disposed) gardens.forEach(garden => { garden.cache = {}; garden.layout(true); garden.tick(33, reduced); }); });
    if (reduced) drawStatic(); else { gardens.forEach(garden => garden.setText("")); setCounts([0, 0]); setPhase("waiting"); }
    setReady(true); wake();
    return () => { disposed = true; stop(); resize.disconnect(); io.disconnect(); mutation.disconnect(); theme.disconnect(); media.removeEventListener("change", preference); document.removeEventListener("visibilitychange", visibility); };
  }, []);
  return <h1 id="hero-title" className="garden-headline" ref={host} data-phase={phase} data-cycle={cycle} data-first={counts[0]} data-second={counts[1]}>
    <span className="sr-only">Explore data. Build something.</span>
    {LINES.map((line, index) => <span className="garden-headline__line" key={line} aria-hidden="true"><canvas ref={canvas => { canvases.current[index] = canvas; }} className={ready ? "is-ready" : ""} aria-hidden="true" /><span className="garden-headline__fallback" data-ready={ready}>{line}</span></span>)}
  </h1>;
}
