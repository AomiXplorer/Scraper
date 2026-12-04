"use client";

import { useEffect, useRef } from "react";
import type * as Three from "three";

// A single persistent stage, choreographed from the hero to the footer.
export function LivingEnvironment() {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const mount = host.current, root = mount?.closest<HTMLElement>(".landing");
    if (!mount || !root) return;
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    let disposed = false, started = false, cleanup = () => {}, idle = 0;
    async function initialize() {
      if (disposed || media.matches || started) return;
      started = true;
      const THREE = await import("three");
      if (disposed) return;
      if (media.matches) { started = false; return; }
      const element = mount!, page = root!;
      const canvas = document.createElement("canvas");
      const small = innerWidth < 700;
      const context = canvas.getContext("webgl2", { alpha: true, antialias: !small, powerPreference: "low-power" });
      if (!context) { element.dataset.state = "fallback"; return; }
      const renderer = new THREE.WebGLRenderer({ canvas, context, alpha: true, antialias: !small });
      renderer.setPixelRatio(Math.min(devicePixelRatio, small ? 1 : 1.5));
      renderer.setClearColor(0, 0); renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = .9;
      canvas.setAttribute("aria-hidden", "true"); element.appendChild(canvas);
      const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(35, 1, .1, 50);
      camera.position.z = 11;
      const css = getComputedStyle(element), color = (token: string) => new THREE.Color(css.getPropertyValue(token).trim());
      const geometries = new Set<Three.BufferGeometry>(), materials = new Set<Three.Material>();
      const geometry = <T extends Three.BufferGeometry,>(g: T) => { geometries.add(g); return g; };
      const material = <T extends Three.Material,>(m: T) => { materials.add(m); return m; };
      const release = () => { geometries.forEach(g => g.dispose()); materials.forEach(m => m.dispose()); renderer.dispose(); renderer.forceContextLoss(); canvas.remove(); };
      cleanup = release;
      scene.add(new THREE.AmbientLight(color("--anime-mask"), 1.8));
      const key = new THREE.DirectionalLight(color("--anime-mask"), 2.2); key.position.set(-4, 4, 6); scene.add(key);
      const fill = new THREE.DirectionalLight(color("--anime-rose"), 1.1); fill.position.set(4, -2, 3); scene.add(fill);
      const sculpture = new THREE.Group(); scene.add(sculpture);
      const sheetGeometry = geometry(new THREE.BoxGeometry(1.15, 3.2, .045));
      const edgeGeometry = geometry(new THREE.EdgesGeometry(sheetGeometry));
      const repaint: (() => void)[] = [];
      const sheets = Array.from({ length: 3 }, (_, n) => {
        const hue = color(n === 0 ? "--anime-rose" : n === 1 ? "--anime-cyan" : "--anime-mint");
        const face = material(new THREE.MeshStandardMaterial({ color: hue, transparent: true, opacity: .24, roughness: .75, metalness: .05, depthWrite: false }));
        const edge = material(new THREE.LineBasicMaterial({ color: color(n === 0 ? "--anime-rose-ink" : n === 1 ? "--anime-lilac" : "--anime-accent-ink"), transparent: true, opacity: .24 }));
        repaint.push(() => { face.color.copy(color(n === 0 ? "--anime-rose" : n === 1 ? "--anime-cyan" : "--anime-mint")); edge.color.copy(color(n === 0 ? "--anime-rose-ink" : n === 1 ? "--anime-lilac" : "--anime-accent-ink")); face.opacity = document.documentElement.dataset.theme === "dark" ? .13 : .24; });
        const group = new THREE.Group(); group.add(new THREE.Mesh(sheetGeometry, face), new THREE.LineSegments(edgeGeometry, edge));
        group.position.set((n - 1) * .94, 0, n === 1 ? .45 : 0); group.rotation.y = (n - 1) * -.65;
        sculpture.add(group); return group;
      });
      const shardGeometry = geometry(new THREE.OctahedronGeometry(.13, 0));
      const shardMaterial = material(new THREE.MeshStandardMaterial({ color: color("--anime-rose"), transparent: true, opacity: .75, roughness: .8, metalness: .05 }));
      const shards = Array.from({ length: small ? 4 : 7 }, (_, n) => {
        const mesh = new THREE.Mesh(shardGeometry, shardMaterial); mesh.rotation.set(n, n * .7, n * .3); sculpture.add(mesh); return mesh;
      });
      const positions = new Float32Array((small ? 20 : 36) * 3);
      for (let n = 0; n < positions.length / 3; n++) {
        positions[n * 3] = Math.sin(n * 127.1) * 6; positions[n * 3 + 1] = Math.cos(n * 311.7) * 4; positions[n * 3 + 2] = -2 - (n % 6) * .6;
      }
      const dustGeometry = geometry(new THREE.BufferGeometry()); dustGeometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
      const dustMaterial = material(new THREE.PointsMaterial({ color: color("--anime-accent-ink"), size: .025, transparent: true, opacity: .18, depthWrite: false }));
      const dust = new THREE.Points(dustGeometry, dustMaterial); scene.add(dust);
      let raf = 0, visible = true, lost = false, last = 0, target = 0, progress = 0, pointerX = 0, pointerY = 0, x = 0, y = 0, until = 0;
      const paused = () => document.hidden || !visible || lost || media.matches || page.dataset.splash === "loading";
      const stop = () => { cancelAnimationFrame(raf); raf = 0; last = 0; };
      const anchors = [
        { x: .56, y: .02, z: -.8, rx: -.16, ry: -.45, rz: -.18, scale: 1.15 },
        { x: -.64, y: .12, z: .1, rx: .35, ry: .95, rz: .3, scale: 1.05 },
        { x: .58, y: -.05, z: -1.4, rx: -.35, ry: 2.15, rz: -.25, scale: 1.18 },
        { x: .12, y: -.22, z: .35, rx: .24, ry: 3.35, rz: .18, scale: .95 },
      ];
      const render = (now: number) => {
        raf = 0; if (disposed || paused()) return;
        if (now - last < (small ? 1000 / 24 : 1000 / 30)) { raf = requestAnimationFrame(render); return; }
        const dt = last ? Math.min((now - last) / 1000, .2) : 1 / 30; last = now;
        const blend = 1 - Math.exp(-14 * dt);
        progress += (target - progress) * blend; x += (pointerX - x) * blend; y += (pointerY - y) * blend;
        if (Math.abs(target - progress) < .0002) progress = target;
        const path = progress * (anchors.length - 1), index = Math.min(anchors.length - 2, Math.floor(path));
        const t = THREE.MathUtils.smoothstep(path - index, 0, 1), a = anchors[index], b = anchors[index + 1];
        const value = (key: keyof typeof a) => THREE.MathUtils.lerp(a[key], b[key], t);
        const halfWidth = Math.tan(THREE.MathUtils.degToRad(35 / 2)) * 11 * camera.aspect;
        sculpture.position.set(value("x") * Math.min(halfWidth, 5) + x * .15, value("y") * 3, value("z"));
        sculpture.rotation.set(value("rx") + y * .05, value("ry") + x * .08, value("rz")); sculpture.scale.setScalar(value("scale") * (small ? .86 : 1));
        sheets.forEach((sheet, n) => { sheet.rotation.y = (n - 1) * (-.65 + Math.sin(progress * Math.PI * 2) * .48); sheet.position.y = Math.sin(progress * Math.PI * 3 + n) * .12; });
        shards.forEach((shard, n) => { const angle = n * 2.4 + progress * Math.PI * 2; shard.position.set(Math.cos(angle) * 2.1, Math.sin(angle * .8) * 2.2, Math.sin(angle) * 1.4); shard.rotation.y = n + progress * Math.PI; });
        dust.rotation.set(progress * .12, progress * -.25, progress * .08);
        page.style.setProperty("--mascot-x", `${x * 5}px`); page.style.setProperty("--mascot-y", `${y * 4}px`);
        renderer.render(scene, camera); element.dataset.state = "ready"; element.dataset.progress = progress.toFixed(4);
        if (now < until || Math.abs(target - progress) > .0002 || Math.abs(pointerX - x) + Math.abs(pointerY - y) > .005) raf = requestAnimationFrame(render);
      };
      const wake = () => { if (!disposed && !paused()) { until = performance.now() + 700; if (!raf) raf = requestAnimationFrame(render); } };
      const scroll = () => {
        const box = page.getBoundingClientRect(), distance = page.scrollHeight - innerHeight;
        target = Math.max(0, Math.min(1, -box.top / Math.max(1, distance)));
        element.style.setProperty("--environment-scroll", String(target)); wake();
      };
      const move = (event: PointerEvent) => { if (event.pointerType === "mouse") { pointerX = event.clientX / innerWidth - .5; pointerY = event.clientY / innerHeight - .5; wake(); } };
      const leave = () => { pointerX = pointerY = 0; wake(); };
      const fit = () => { const box = element.getBoundingClientRect(); if (!box.width || !box.height) return; renderer.setSize(box.width, box.height); camera.aspect = box.width / box.height; camera.updateProjectionMatrix(); scroll(); };
      const visibility = () => { if (paused()) stop(); else wake(); };
      const preference = () => { if (media.matches) { stop(); element.dataset.state = "fallback"; page.style.removeProperty("--mascot-x"); page.style.removeProperty("--mascot-y"); } else wake(); };
      const contextLost = (event: Event) => { event.preventDefault(); lost = true; stop(); element.dataset.state = "fallback"; };
      const resize = new ResizeObserver(fit); resize.observe(element); resize.observe(page);
      const observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; visibility(); }); observer.observe(page);
      const theme = new MutationObserver(() => { repaint.forEach(update => update()); dustMaterial.color.copy(color("--anime-accent-ink")); wake(); });
      theme.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
      const mutation = new MutationObserver(visibility); mutation.observe(page, { attributes: true, attributeFilter: ["data-splash"] });
      window.addEventListener("scroll", scroll, { passive: true }); window.addEventListener("pointermove", move, { passive: true }); document.documentElement.addEventListener("pointerleave", leave);
      document.addEventListener("visibilitychange", visibility); media.addEventListener("change", preference); canvas.addEventListener("webglcontextlost", contextLost);
      cleanup = () => {
        stop(); resize.disconnect(); observer.disconnect(); mutation.disconnect(); theme.disconnect(); window.removeEventListener("scroll", scroll); window.removeEventListener("pointermove", move); document.documentElement.removeEventListener("pointerleave", leave);
        document.removeEventListener("visibilitychange", visibility); media.removeEventListener("change", preference); canvas.removeEventListener("webglcontextlost", contextLost); release(); page.style.removeProperty("--mascot-x"); page.style.removeProperty("--mascot-y");
      };
      repaint.forEach(update => update()); fit(); wake();
    }
    const start = () => { initialize().catch(() => { cleanup(); mount!.dataset.state = "fallback"; }); };
    const preference = () => { if (!media.matches) start(); };
    media.addEventListener("change", preference);
    idle = window.setTimeout(start, 200);
    return () => { disposed = true; clearTimeout(idle); media.removeEventListener("change", preference); cleanup(); };
  }, []);
  return <div className="living-environment" ref={host} aria-hidden="true"><div className="living-environment__fallback"><span /><span /></div></div>;
}
