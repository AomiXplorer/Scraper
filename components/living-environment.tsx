"use client";

import { useEffect, useRef } from "react";
import type * as Three from "three";

/** One small, deferred scene. The original illustration always remains a DOM image. */
export function LivingEnvironment() {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = host.current;
    const hero = element?.closest<HTMLElement>(".aomi-hero");
    const root = element?.closest<HTMLElement>(".landing");
    if (!element || !hero || !root) return;
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    let disposed = false, teardown = () => {}, cancelIdle = () => {};
    async function initialize() {
      if (disposed || media.matches) return;
      const THREE = await import("three");
      if (disposed || media.matches) return;
      let renderer: Three.WebGLRenderer;
      try {
        const canvas = document.createElement("canvas");
        const context = canvas.getContext("webgl2", { alpha: true, antialias: innerWidth > 700, powerPreference: "low-power" });
        if (!context) { element!.dataset.state = "fallback"; return; }
        renderer = new THREE.WebGLRenderer({ canvas, context, alpha: true, antialias: innerWidth > 700, powerPreference: "low-power" });
      }
      catch { element!.dataset.state = "fallback"; return; }
      const mount = element!, area = hero!, landing = root!;
      const css = getComputedStyle(mount);
      const color = (name: string) => new THREE.Color(css.getPropertyValue(name).trim());
      const small = innerWidth < 700;
      renderer.setPixelRatio(Math.min(devicePixelRatio, small ? 1 : 1.5));
      renderer.setClearColor(0, 0); renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.domElement.setAttribute("aria-hidden", "true");
      mount.appendChild(renderer.domElement);
      const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(34, 1, .1, 40);
      camera.position.z = 10;
      const environment = new THREE.Group(); scene.add(environment);
      const geometries = new Set<Three.BufferGeometry>(), materials = new Set<Three.Material>();
      teardown = () => { geometries.forEach(g => g.dispose()); materials.forEach(m => m.dispose()); renderer.dispose(); renderer.forceContextLoss(); renderer.domElement.remove(); };
      const geometry = <T extends Three.BufferGeometry,>(g: T) => { geometries.add(g); return g; };
      const material = <T extends Three.Material,>(m: T) => { materials.add(m); return m; };
      scene.add(new THREE.AmbientLight(color("--anime-cyan"), 2));
      const light = new THREE.DirectionalLight(color("--anime-mint"), 3); light.position.set(-3, 4, 5); scene.add(light);
      const panelGeometry = geometry(new THREE.BoxGeometry(1.65, 2.35, .035));
      const panelMaterial = material(new THREE.MeshStandardMaterial({ color: color("--anime-mint"), transparent: true, opacity: .055, metalness: .15, roughness: .75, depthWrite: false }));
      const edgeMaterial = material(new THREE.LineBasicMaterial({ color: color("--anime-mint"), transparent: true, opacity: .18 }));
      const edgeGeometry = geometry(new THREE.EdgesGeometry(panelGeometry));
      const panels: Three.Group[] = [];
      for (let n = 0; n < 2; n++) {
        const panel = new THREE.Group();
        panel.add(new THREE.Mesh(panelGeometry, panelMaterial), new THREE.LineSegments(edgeGeometry, edgeMaterial));
        panel.position.set(n === 0 ? -.75 : 1.05, n === 0 ? .15 : -.5, -1.2 - n * .6);
        panel.rotation.set(.12, n === 0 ? -.3 : .35, n === 0 ? -.22 : .22);
        environment.add(panel); panels.push(panel);
      }
      const shardGeometry = geometry(new THREE.OctahedronGeometry(.1, 0));
      const shardMaterial = material(new THREE.MeshStandardMaterial({ color: color("--anime-rose"), roughness: .5, metalness: .12, transparent: true, opacity: .6 }));
      const shards = Array.from({ length: small ? 3 : 5 }, (_, n) => {
        const mesh = new THREE.Mesh(shardGeometry, shardMaterial);
        mesh.position.set(Math.sin(n * 2.4) * 2, Math.cos(n * 1.7) * 2, -.4 - n * .25);
        mesh.rotation.set(n, n * .8, n * .2); environment.add(mesh); return mesh;
      });
      const positions = new Float32Array((small ? 16 : 28) * 3);
      for (let n = 0; n < positions.length / 3; n++) {
        positions[n * 3] = Math.sin(n * 127.1) * 2.8;
        positions[n * 3 + 1] = Math.cos(n * 311.7) * 2.9;
        positions[n * 3 + 2] = -1 - (n % 5) * .5;
      }
      const pointsGeometry = geometry(new THREE.BufferGeometry()); pointsGeometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
      const pointsMaterial = material(new THREE.PointsMaterial({ color: color("--anime-cyan"), size: .026, transparent: true, opacity: .35, depthWrite: false }));
      const dust = new THREE.Points(pointsGeometry, pointsMaterial); environment.add(dust);
      let raf = 0, visible = true, last = 0, elapsed = 0, until = performance.now() + 4000, pointerX = 0, pointerY = 0, currentX = 0, currentY = 0;
      const paused = () => document.hidden || !visible || media.matches || landing.dataset.splash === "loading";
      const stop = () => { cancelAnimationFrame(raf); raf = 0; last = 0; };
      const render = (now: number) => {
        raf = 0;
        if (disposed || paused()) return;
        if (now - last < (small ? 1000 / 24 : 1000 / 30)) { raf = requestAnimationFrame(render); return; }
        const dt = last ? Math.min((now - last) / 1000, .05) : 0; last = now; elapsed += dt;
        currentX += (pointerX - currentX) * .09; currentY += (pointerY - currentY) * .09;
        environment.rotation.y = currentX * .07; environment.rotation.x = currentY * .035;
        panels.forEach((panel, n) => { panel.position.y = (n === 0 ? .15 : -.5) + Math.sin(elapsed * .55 + n) * .05; });
        shards.forEach((shard, n) => { shard.rotation.y += dt * .1; shard.position.y = Math.cos(n * 1.7) * 2 + Math.sin(elapsed * .6 + n) * .06; });
        dust.rotation.z = Math.sin(elapsed * .12) * .015;
        area.style.setProperty("--mascot-x", `${currentX * 5}px`); area.style.setProperty("--mascot-y", `${currentY * 4}px`);
        renderer.render(scene, camera); mount.dataset.state = "ready";
        // Settle after four seconds; pointer and scrolling wake the scene, never an endless idle loop.
        if (now < until || Math.abs(pointerX - currentX) + Math.abs(pointerY - currentY) > .01) raf = requestAnimationFrame(render);
      };
      const wake = () => { if (!disposed && !paused()) { until = performance.now() + 4000; if (!raf) raf = requestAnimationFrame(render); } };
      const move = (event: PointerEvent) => {
        if (event.pointerType !== "mouse") return;
        const box = area.getBoundingClientRect(); pointerX = (event.clientX - box.left) / box.width - .5; pointerY = (event.clientY - box.top) / box.height - .5; wake();
      };
      const leave = () => { pointerX = pointerY = 0; wake(); };
      const scroll = () => { pointerY = Math.min(.5, -area.getBoundingClientRect().top / innerHeight * .15); wake(); };
      const fit = () => {
        const box = mount.getBoundingClientRect(); if (!box.width || !box.height) return;
        renderer.setSize(box.width, box.height); camera.aspect = box.width / box.height; camera.updateProjectionMatrix(); wake();
      };
      const visibility = () => { if (paused()) stop(); else wake(); };
      const preference = () => { if (media.matches) { stop(); mount.dataset.state = "fallback"; area.style.removeProperty("--mascot-x"); area.style.removeProperty("--mascot-y"); } else wake(); };
      const lost = (event: Event) => { event.preventDefault(); stop(); mount.dataset.state = "fallback"; };
      const observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; visibility(); }); observer.observe(area);
      const resize = new ResizeObserver(fit); resize.observe(mount);
      const mutation = new MutationObserver(visibility); mutation.observe(landing, { attributes: true, attributeFilter: ["data-splash"] });
      area.addEventListener("pointermove", move, { passive: true }); area.addEventListener("pointerleave", leave);
      window.addEventListener("scroll", scroll, { passive: true }); document.addEventListener("visibilitychange", visibility);
      media.addEventListener("change", preference); renderer.domElement.addEventListener("webglcontextlost", lost);
      teardown = () => {
        stop(); observer.disconnect(); resize.disconnect(); mutation.disconnect();
        area.removeEventListener("pointermove", move); area.removeEventListener("pointerleave", leave);
        window.removeEventListener("scroll", scroll); document.removeEventListener("visibilitychange", visibility);
        media.removeEventListener("change", preference); renderer.domElement.removeEventListener("webglcontextlost", lost);
        geometries.forEach(g => g.dispose()); materials.forEach(m => m.dispose());
        renderer.dispose(); renderer.forceContextLoss(); renderer.domElement.remove();
        area.style.removeProperty("--mascot-x"); area.style.removeProperty("--mascot-y");
      };
      fit(); wake();
    }
    const start = () => { initialize().catch(() => { teardown(); if (element) element.dataset.state = "fallback"; }); };
    const preference = () => { if (!media.matches) start(); };
    if (media.matches) media.addEventListener("change", preference, { once: true });
    else {
      const timer = window.setTimeout(start, 250); cancelIdle = () => clearTimeout(timer);
    }
    return () => { disposed = true; cancelIdle(); media.removeEventListener("change", preference); teardown(); };
  }, []);
  return <div className="living-environment" ref={host} aria-hidden="true"><div className="living-environment__fallback"><span /><span /></div></div>;
}
