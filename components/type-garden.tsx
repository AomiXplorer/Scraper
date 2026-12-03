"use client";

import { useEffect, useRef, useState } from "react";
import { GardenEngine } from "./garden-engine";

export function TypeGarden() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const engine = useRef<GardenEngine | null>(null);
  const textRef = useRef("Scraper");
  const [text, setText] = useState("Scraper");
  const [paused, setPaused] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!canvas.current || !host.current) return;
    const el = host.current;
    const css = getComputedStyle(el);
    const read = (key: string) => css.getPropertyValue(key).trim();
    const garden = new GardenEngine(canvas.current, {
      red: read("--garden-flower"), blue: read("--garden-stem"),
      line: read("--garden-detail"), text: read("--garden-text"), vein: read("--garden-vein"),
    }, read("--font-garden"));
    engine.current = garden;
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    let reduced = media.matches, visible = false, disposed = false;
    let raf = 0, last = 0, lastInput = performance.now();
    let hold = el.dataset.paused === "true", intro = 0;
    const wake = () => { lastInput = performance.now(); if (!raf) raf = requestAnimationFrame(frame); };
    const frame = (now: number) => {
      raf = 0;
      if (disposed || !visible || document.hidden || hold) return;
      if (!last || now - last >= 32) {
        const dt = last ? now - last : 33; last = now;
        if (!reduced && intro < 7 && !el.matches(":focus-within")) {
          intro = Math.min(7, Math.floor((now - introStart) / 160));
          garden.setText(textRef.current.slice(0, intro));
        }
        garden.tick(dt, reduced);
      }
      if (!reduced && now - lastInput < 4500) raf = requestAnimationFrame(frame);
    };
    const introStart = performance.now();
    garden.setText(reduced ? textRef.current : "", reduced);
    const resize = new ResizeObserver(() => { garden.resize(); garden.tick(33, reduced); wake(); });
    resize.observe(el);
    const intersection = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting; last = 0; if (visible) wake();
    });
    intersection.observe(el);
    const mutation = new MutationObserver(() => {
      hold = el.dataset.paused === "true"; last = 0; if (!hold) wake();
    });
    mutation.observe(el, { attributes: true, attributeFilter: ["data-paused"] });
    const input = () => { intro = 7; garden.setText(textRef.current, reduced); garden.tick(33, reduced); wake(); };
    const move = (e: PointerEvent) => {
      const box = canvas.current!.getBoundingClientRect();
      garden.mx = e.clientX - box.left; garden.my = e.clientY - box.top; wake();
    };
    const leave = () => { garden.mx = null; wake(); };
    const preference = () => {
      reduced = media.matches; intro = 7; garden.setText(textRef.current, true); garden.tick(33, true); wake();
    };
    const visibility = () => { last = 0; if (!document.hidden) wake(); };
    el.addEventListener("garden-input", input);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerleave", leave);
    media.addEventListener("change", preference);
    document.addEventListener("visibilitychange", visibility);
    document.fonts.ready.then(() => {
      if (disposed) return;
      garden.cache = {}; garden.layout(true); garden.tick(33, reduced); wake();
    });
    setReady(true);
    return () => {
      disposed = true; cancelAnimationFrame(raf); resize.disconnect(); intersection.disconnect(); mutation.disconnect();
      el.removeEventListener("garden-input", input); el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerleave", leave); media.removeEventListener("change", preference);
      document.removeEventListener("visibilitychange", visibility); engine.current = null;
    };
  }, []);

  const update = (value: string) => {
    const limited = [...value].slice(0, 24).join("");
    textRef.current = limited; setText(limited);
    host.current?.dispatchEvent(new Event("garden-input"));
  };

  return (
    <div className="garden" role="group" aria-label="Interactive Type Garden" ref={host} data-paused={paused}>
      <div className="garden__stage">
        <canvas ref={canvas} aria-hidden="true" className={ready ? "is-ready" : ""} />
        <span className={ready ? "garden__fallback is-ready" : "garden__fallback"} aria-hidden="true">{text || "Scraper"}</span>
      </div>
      <div className="garden__controls">
        <label className="garden__field">
          <span>Type to grow</span>
          <input aria-describedby="garden-help" value={text} maxLength={48} spellCheck={false}
            autoComplete="off" onChange={(e) => update(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); update(""); } }} />
        </label>
        <button type="button" className="garden__pause" aria-pressed={paused} onClick={() => setPaused(!paused)}>
          {paused ? "Resume garden" : "Pause garden"}
        </button>
      </div>
      <p className="garden__hint" id="garden-help">Space cuts. Backspace withers. Enter clears.</p>
      <p className="garden__credit">Type Garden by <a href="https://type-garden.vercel.app/" target="_blank" rel="noreferrer">Akshat Agarwal</a>, adapted for Scraper.</p>
    </div>
  );
}
