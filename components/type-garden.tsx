"use client";

import { useEffect, useRef, useState } from "react";
import { GardenEngine } from "./garden-engine";

const WORDS = ["Aomi", "Scapper", "For public"];

export function TypeGarden() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const [word, setWord] = useState(WORDS[0]);
  const [paused, setPaused] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!canvas.current || !host.current) return;
    const el = host.current;
    const root = el.closest<HTMLElement>(".landing")!;
    const css = getComputedStyle(el);
    const read = (key: string) => css.getPropertyValue(key).trim();
    const garden = new GardenEngine(canvas.current, {
      red: read("--garden-flower"), blue: read("--garden-stem"), line: read("--garden-detail"),
      text: read("--garden-text"), vein: read("--garden-vein"),
    }, read("--font-garden"));
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    let reduced = media.matches, visible = false, disposed = false, hover = false, focused = false;
    let hold = el.dataset.paused === "true" || root.dataset.motion === "paused";
    let raf = 0, last = 0, paint = 0, elapsed = 0, index = 0, letters = -1;
    const wake = () => { if (!raf && visible && !disposed && !document.hidden && !hold && !hover && !focused) raf = requestAnimationFrame(frame); };
    const frame = (now: number) => {
      raf = 0;
      if (disposed || !visible || document.hidden || hold || hover || focused) { last = 0; return; }
      elapsed += last ? now - last : 0; last = now;
      const nextIndex = reduced ? 0 : Math.floor(elapsed / 2000) % WORDS.length;
      const phase = elapsed % 2000;
      const nextLetters = reduced ? WORDS[0].length : Math.min(WORDS[nextIndex].length, Math.floor(phase / 85) + 1);
      if (index !== nextIndex) { index = nextIndex; setWord(WORDS[index]); letters = -1; }
      if (letters !== nextLetters) { letters = nextLetters; garden.setText(WORDS[index].slice(0, letters), reduced); }
      if (!paint || now - paint >= 32 || reduced) { garden.tick(paint ? now - paint : 33, reduced); paint = now; }
      if (!reduced) raf = requestAnimationFrame(frame);
    };
    const stop = () => { cancelAnimationFrame(raf); raf = 0; last = 0; };
    const resize = new ResizeObserver(() => { garden.resize(); garden.tick(33, reduced); wake(); }); resize.observe(el);
    const io = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; if (visible) wake(); else stop(); }); io.observe(el);
    const mutation = new MutationObserver(() => { const wasHeld = hold; hold = el.dataset.paused === "true" || root.dataset.motion === "paused"; if (hold) stop(); else { if (wasHeld) { hover = false; focused = false; } wake(); } });
    mutation.observe(el, { attributes: true, attributeFilter: ["data-paused"] });
    mutation.observe(root, { attributes: true, attributeFilter: ["data-motion"] });
    const preference = () => { reduced = media.matches; elapsed = 0; index = 0; letters = -1; setWord(WORDS[0]); garden.setText(WORDS[0], true); garden.tick(33, true); stop(); wake(); };
    const enter = () => { hover = true; stop(); };
    const leave = () => { hover = false; wake(); };
    const focus = () => { focused = true; stop(); };
    const blur = (e: FocusEvent) => { if (el.contains(e.relatedTarget as Node)) return; focused = false; wake(); };
    const visibility = () => { if (document.hidden) stop(); else wake(); };
    el.addEventListener("pointerenter", enter); el.addEventListener("pointerleave", leave);
    el.addEventListener("focusin", focus); el.addEventListener("focusout", blur);
    media.addEventListener("change", preference); document.addEventListener("visibilitychange", visibility);
    document.fonts.ready.then(() => { if (!disposed) { garden.cache = {}; garden.layout(true); garden.tick(33, reduced); wake(); } });
    setReady(true);
    return () => {
      disposed = true; stop(); resize.disconnect(); io.disconnect(); mutation.disconnect();
      el.removeEventListener("pointerenter", enter); el.removeEventListener("pointerleave", leave);
      el.removeEventListener("focusin", focus); el.removeEventListener("focusout", blur);
      media.removeEventListener("change", preference); document.removeEventListener("visibilitychange", visibility);
    };
  }, []);

  return (
    <div className="garden garden--auto" ref={host} data-paused={paused} data-word={word} role="group" aria-label="Aomi, Scapper, For public">
      <div className="garden__stage"><canvas ref={canvas} aria-hidden="true" className={ready ? "is-ready" : ""} /><span className={ready ? "garden__fallback is-ready" : "garden__fallback"} aria-hidden="true">{word}</span></div>
      <div className="garden__controls"><span>Made with a little love.</span><button type="button" className="garden__pause" aria-pressed={paused} onClick={() => setPaused(!paused)}>{paused ? "Putar teks" : "Jeda teks"}</button></div>
      <p className="garden__credit">Type Garden by <a href="https://type-garden.vercel.app/" target="_blank" rel="noreferrer">Akshat Agarwal</a></p>
    </div>
  );
}
