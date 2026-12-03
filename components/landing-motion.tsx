"use client";

import { useState } from "react";

export function LandingMotion() {
  const [paused, setPaused] = useState(false);
  return <button type="button" className="motion-control" aria-pressed={paused} onClick={(e) => {
    const next = !paused; setPaused(next);
    e.currentTarget.closest(".landing")?.setAttribute("data-motion", next ? "paused" : "running");
  }}>{paused ? "Enable scroll motion" : "Pause scroll motion"}</button>;
}
