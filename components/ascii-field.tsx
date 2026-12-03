"use client";

import { useEffect, useRef } from "react";

const RAMP = " .:-=+*#%@";

function hash(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function rand(seed: number): () => number {
  let state = seed || 1;
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    state >>>= 0;
    return state / 4294967296;
  };
}

export function AsciiField({ seed, className }: { seed: string; className?: string }) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const parent = canvas.parentElement;
    if (!parent) return;

    const context = canvas.getContext("2d");
    if (!context) return;

    const styles = getComputedStyle(document.documentElement);
    const tints = [1, 2, 3, 4].map((step) => styles.getPropertyValue(`--color-glyph-${step}`).trim() || "#cbd5e1");
    const densest = styles.getPropertyValue("--color-accent-deep").trim() || "#1e3a8a";
    const mono = styles.getPropertyValue("--font-outlier").trim() || "monospace";

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let lens: { x: number; y: number } | null = null;
    let frame = 0;

    const draw = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const width = parent.clientWidth;
      const height = parent.clientHeight;
      if (!width || !height) return;

      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;

      context.setTransform(dpr, 0, 0, dpr, 0, 0);
      context.clearRect(0, 0, width, height);
      context.font = `12px ${mono}`;
      context.textBaseline = "top";

      const cellW = 8;
      const cellH = 16;
      const columns = Math.ceil(width / cellW);
      const rows = Math.ceil(height / cellH);
      const random = rand(hash(seed));

      for (let row = 0; row < rows; row += 1) {
        for (let column = 0; column < columns; column += 1) {
          const drift = Math.sin((column / columns) * Math.PI * 1.4 + row * 0.18) * 0.34;
          const band = 1 - row / rows;
          let value = random() * 0.62 + drift + band * 0.28;

          if (lens) {
            const dx = column * cellW - lens.x;
            const dy = row * cellH - lens.y;
            const distance = Math.sqrt(dx * dx + dy * dy);
            if (distance < 132) value += (1 - distance / 132) * 0.55;
          }

          value = Math.max(0, Math.min(1, value));
          if (value < 0.28) continue;

          const index = Math.min(RAMP.length - 1, Math.floor(value * RAMP.length));
          const glyph = RAMP[index];
          if (glyph === " ") continue;

          context.fillStyle = value > 0.86 ? densest : tints[Math.min(3, Math.floor(value * 4))];
          context.fillText(glyph, column * cellW, row * cellH);
        }
      }
    };

    const schedule = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        draw();
      });
    };

    const onPointer = (event: PointerEvent) => {
      if (reduced.matches) return;
      const rect = parent.getBoundingClientRect();
      lens = { x: event.clientX - rect.left, y: event.clientY - rect.top };
      schedule();
    };

    const onLeave = () => {
      lens = null;
      schedule();
    };

    const observer = new ResizeObserver(schedule);
    observer.observe(parent);
    parent.addEventListener("pointermove", onPointer);
    parent.addEventListener("pointerleave", onLeave);
    reduced.addEventListener("change", schedule);
    draw();

    return () => {
      observer.disconnect();
      parent.removeEventListener("pointermove", onPointer);
      parent.removeEventListener("pointerleave", onLeave);
      reduced.removeEventListener("change", schedule);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [seed]);

  return <canvas ref={ref} aria-hidden="true" className={className} />;
}
