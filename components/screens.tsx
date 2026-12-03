"use client";

import Image, { type StaticImageData } from "next/image";
import { useState } from "react";

interface Screen {
  id: string;
  label: string;
  title: string;
  line: string;
  image: StaticImageData;
  alt: string;
}

export function Screens({ screens }: { screens: Screen[] }) {
  const [current, setCurrent] = useState(screens[0]?.id ?? "");

  if (!screens.length) return null;
  const active = screens.find((screen) => screen.id === current) ?? screens[0];

  return (
    <div className="screens">
      <div className="screens__tabs" role="tablist" aria-label="Product screens">
        {screens.map((screen) => (
          <button
            key={screen.id}
            type="button"
            role="tab"
            aria-selected={screen.id === active.id}
            className={screen.id === active.id ? "screen-tab is-current" : "screen-tab"}
            onClick={() => setCurrent(screen.id)}
          >
            {screen.label}
          </button>
        ))}
      </div>

      <div className="screens__grid">
        <figure className="screens__figure">
          <Image
            key={active.id}
            src={active.image}
            alt={active.alt}
            width={1440}
            height={900}
            sizes="(max-width: 960px) 100vw, 900px"
            priority={false}
          />
        </figure>
        <div className="screens__note">
          <h3>{active.title}</h3>
          <p className="small">{active.line}</p>
        </div>
      </div>
    </div>
  );
}
