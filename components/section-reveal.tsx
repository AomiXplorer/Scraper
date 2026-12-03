"use client";

import { useEffect } from "react";
export function SectionReveal() {
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const nodes = document.querySelectorAll<HTMLElement>(".landing [data-reveal]");
    const observer = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        entry.target.animate([{ opacity: .45, transform: "translateY(12px)" }, { opacity: 1, transform: "translateY(0)" }], { duration: 240, easing: "ease-out" });
        observer.unobserve(entry.target);
      });
    }, { threshold: .12 });
    nodes.forEach(node => observer.observe(node));
    return () => observer.disconnect();
  }, []);
  return null;
}
