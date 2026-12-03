"use client";

import { useEffect, useRef, useState } from "react";
import type * as Three from "three";

export function KineticCore() {
  const host = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const element = host.current;
    if (!element) return;
    let disposed = false;
    let destroy = () => {};
    const initialize = async () => {
      const THREE = await import("three");
      if (disposed) return;
      const root = element.closest<HTMLElement>(".landing")!;
      const track = root;
      const css = getComputedStyle(element);
      const color = (name: string) => css.getPropertyValue(name).trim();
      const media = matchMedia("(prefers-reduced-motion: reduce)");
      let reduced = media.matches;
      let renderer: Three.WebGLRenderer;
      try {
        renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: "low-power" });
      } catch { return; }
      renderer.setPixelRatio(Math.min(devicePixelRatio, innerWidth < 700 ? 1.25 : 1.6));
      renderer.setClearColor(0, 0);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.domElement.setAttribute("aria-hidden", "true");
      element.appendChild(renderer.domElement);
      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
      camera.position.set(0, 0, 12);
      const core = new THREE.Group();
      scene.add(core);
      scene.add(new THREE.AmbientLight(color("--core-light"), 2.5));
      const key = new THREE.DirectionalLight(color("--core-light"), 5);
      key.position.set(-3, 5, 6); scene.add(key);
      const rim = new THREE.DirectionalLight(color("--core-rim"), 4);
      rim.position.set(4, 1, -2); scene.add(rim);
      const dark = new THREE.MeshStandardMaterial({ color: color("--core-metal"), metalness: .72, roughness: .38 });
      const edge = new THREE.MeshStandardMaterial({ color: color("--core-edge"), metalness: .82, roughness: .28 });
      const bright = new THREE.MeshBasicMaterial({ color: color("--core-signal") });
      const palette = Array.from({ length: 8 }, (_, i) => color(`--core-led-${i}`));
      const layers: Three.Group[] = [];
      const rotations: Three.Group[] = [];
      const dummy = new THREE.Object3D();
      const torus = (radius: number, tube: number, material: Three.Material) => new THREE.Mesh(new THREE.TorusGeometry(radius, tube, 8, 112), material);
      for (let i = 0; i < 8; i++) {
        const layer = new THREE.Group();
        const radius = i < 3 ? 2.55 - i * .12 : 2.25 - (i - 3) * .12;
        const ring = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, .14, 112, 1, true), i % 2 ? edge : dark);
        ring.rotation.x = Math.PI / 2;
        ring.visible = false;
        layer.add(ring);
        layer.add(torus(radius, .024, edge));
        layer.add(torus(radius - .1, .018, dark));
        const teeth = new THREE.InstancedMesh(new THREE.BoxGeometry(.025, .055, .035), dark, 144);
        for (let k = 0; k < 144; k++) {
          const angle = k / 144 * Math.PI * 2;
          dummy.position.set(Math.cos(angle) * radius, Math.sin(angle) * radius, 0);
          dummy.rotation.set(0, 0, angle - Math.PI / 2); dummy.updateMatrix();
          teeth.setMatrixAt(k, dummy.matrix);
        }
        teeth.visible = false;
        layer.add(teeth);
        layer.position.z = -.26 * i;
        layers.push(layer); core.add(layer);
        const rotating = new THREE.Group(); layer.add(rotating); rotations.push(rotating);
        if (i === 0 || i === 4) {
          for (let j = 0; j < 8; j++) {
            const mat = new THREE.MeshBasicMaterial({ color: palette[j] });
            const arc = new THREE.Mesh(new THREE.TorusGeometry(radius - .12, .026, 8, 24, Math.PI / 4 - .045), mat);
            arc.rotation.z = j / 8 * Math.PI * 2; arc.position.z = .1; rotating.add(arc);
            const halo = new THREE.Mesh(new THREE.TorusGeometry(radius - .12, .065, 8, 24, Math.PI / 4 - .045), new THREE.MeshBasicMaterial({ color: palette[j], transparent: true, opacity: .12, depthWrite: false }));
            halo.rotation.copy(arc.rotation); halo.position.z = .09; rotating.add(halo);
          }
        }
        if (i === 2 || i === 6) {
          const vents = new THREE.InstancedMesh(new THREE.BoxGeometry(.16, .3, .18), edge, 24);
          for (let j = 0; j < 24; j++) {
            const a = j / 24 * Math.PI * 2;
            dummy.position.set(Math.cos(a) * (radius - .12), Math.sin(a) * (radius - .12), 0);
            dummy.rotation.set(0, 0, a - Math.PI / 2); dummy.updateMatrix(); vents.setMatrixAt(j, dummy.matrix);
          }
          vents.visible = false;
          rotating.add(vents);
        }
      }
      const face = new THREE.Group(); layers[0].add(face);
      face.add(torus(2.13, .015, edge)); face.add(torus(1.96, .009, bright));
      const bolts = new THREE.InstancedMesh(new THREE.CylinderGeometry(.045, .045, .035, 8), edge, 8);
      for (let j = 0; j < 8; j++) {
        const a = j / 8 * Math.PI * 2;
        dummy.position.set(Math.cos(a) * 2.25, Math.sin(a) * 2.25, .12); dummy.rotation.set(Math.PI / 2, 0, 0); dummy.updateMatrix(); bolts.setMatrixAt(j, dummy.matrix);
      }
      bolts.visible = false;
      face.add(bolts);
      const bars = new THREE.InstancedMesh(new THREE.BoxGeometry(1, .014, .018), bright, 48);
      face.add(bars); bars.visible = false;
      const beads = new THREE.InstancedMesh(new THREE.SphereGeometry(.038, 8, 6), new THREE.MeshBasicMaterial({ color: color("--core-bead") }), 40);
      face.add(beads);
      const stars = new THREE.InstancedMesh(new THREE.OctahedronGeometry(.06), new THREE.MeshBasicMaterial({ color: color("--core-led-0") }), 18);
      for (let i = 0; i < 18; i++) {
        const a = i / 18 * Math.PI * 2, radius = 2.7 + Math.sin(i * 2.3) * .3;
        dummy.position.set(Math.cos(a) * radius, Math.sin(a) * radius, Math.sin(i) * .3);
        dummy.rotation.set(a, a * .5, a); dummy.scale.setScalar(.6 + (i % 3) * .35); dummy.updateMatrix(); stars.setMatrixAt(i, dummy.matrix);
      }
      core.add(stars); dummy.scale.setScalar(1);
      const fins = new THREE.Group(); core.add(fins); fins.visible = false;
      for (let i = 0; i < 6; i++) {
        const fin = new THREE.Mesh(new THREE.BoxGeometry(.4, .9, .13), dark);
        const a = i / 6 * Math.PI * 2;
        fin.position.set(Math.cos(a) * 2.0, Math.sin(a) * 2.0, -1.2);
        fin.rotation.z = a - Math.PI / 2; fins.add(fin);
      }
      let contextAvailable = true;
      let visible = false, paused = root.dataset.motion === "paused", hover = false;
      let raf = 0, last = 0, phase = 0, progress = 0, target = 0, pointerX = 0, pointerY = 0;
      const scroll = () => {
        const box = track.getBoundingClientRect();
        target = reduced ? 0 : Math.max(0, Math.min(1, -box.top / Math.max(1, box.height - innerHeight)));
        if (!raf && visible && !paused) raf = requestAnimationFrame(frame);
      };
      const frame = (now: number) => {
        raf = 0;
        if (disposed || !visible || document.hidden || paused || !contextAvailable) { last = 0; return; }
        if (last && now - last < 32 && !reduced) { raf = requestAnimationFrame(frame); return; }
        const dt = Math.min(50, last ? now - last : 16); last = now;
        if (!reduced && !hover) phase += dt * .00015;
        progress += (target - progress) * Math.min(1, dt / 90);
        const p = reduced ? 0 : progress;
        const vHeight = 2 * Math.tan(THREE.MathUtils.degToRad(35) / 2) * camera.position.z;
        const worldWidth = vHeight * camera.aspect;
        const compact = camera.aspect < 1;
        const horizontal = compact ? Math.cos(p * Math.PI * 3) * .08 : Math.cos(p * Math.PI * 3) * .46;
        const scale = Math.min(.88, worldWidth / 6.1) * (1 - Math.sin(p * Math.PI) * .12);
        core.rotation.set(.1 + p * 1.25 + (reduced ? 0 : pointerY * .035), -.2 + p * Math.PI * 2 + (reduced ? 0 : pointerX * .035), -.04 + p * Math.PI);
        core.position.set(horizontal * worldWidth / 2, compact ? -.8 + Math.sin(p * Math.PI * 2) * .4 : Math.sin(p * Math.PI * 2) * .25, 0);
        core.scale.setScalar(scale);
        layers.forEach((layer, i) => {
          layer.position.z = -.1 * i - Math.sin(p * Math.PI * 3) ** 2 * i * .21 + Math.sin(p * Math.PI * 3) ** 2 * .6;
          layer.rotation.z = p * (i % 2 ? -.11 : .11) * i;
          rotations[i].rotation.z = (i % 2 ? -1 : 1) * phase * (i === 0 ? .45 : .7);
        });
        fins.children.forEach((fin, i) => {
          const a = i / 6 * Math.PI * 2;
          fin.position.x = Math.cos(a) * (2.0 + p * .35); fin.position.y = Math.sin(a) * (2.0 + p * .35);
        });
        for (let i = 0; i < 48; i++) {
          const y = (i - 23.5) * .055;
          const width = Math.max(.08, (1 - Math.pow(Math.abs(y) / 1.5, 1.6)) * 2.1 * (.76 + Math.sin(i * .13 + phase * 8) * .24));
          dummy.position.set(Math.sin(i * .07 + phase * 3) * .1, y, .18); dummy.rotation.set(0, 0, 0); dummy.scale.set(width, 1, 1); dummy.updateMatrix(); bars.setMatrixAt(i, dummy.matrix);
        }
        bars.instanceMatrix.needsUpdate = true;
        for (let i = 0; i < 40; i++) {
          const t = i / 40, x = Math.cos(t * Math.PI * 2 + phase) * 1.7;
          const y = Math.sin(t * Math.PI * 2 + phase) * .6;
          dummy.position.set(x, y, .23); dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(1); dummy.updateMatrix(); beads.setMatrixAt(i, dummy.matrix);
        }
        beads.instanceMatrix.needsUpdate = true;
        element.dataset.progress = p.toFixed(3);
        track.style.setProperty("--core-progress", String(p));
        renderer.render(scene, camera);
        if (!reduced) raf = requestAnimationFrame(frame);
      };
      const resize = () => {
        const box = element.getBoundingClientRect();
        if (!box.width || !box.height) return;
        renderer.setSize(box.width, box.height); camera.aspect = box.width / box.height;
        camera.position.z = camera.aspect < 1 ? 12.5 : 10.5; camera.updateProjectionMatrix(); scroll();
      };
      const observe = new ResizeObserver(resize); observe.observe(element); observe.observe(track);
      const io = new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting; if (visible) { last = 0; scroll(); }
        else { cancelAnimationFrame(raf); raf = 0; }
      }); io.observe(element);
      const mutation = new MutationObserver(() => {
        paused = root.dataset.motion === "paused";
        if (paused) { cancelAnimationFrame(raf); raf = 0; } else scroll();
      }); mutation.observe(root, { attributes: true, attributeFilter: ["data-motion"] });
      const preference = () => { reduced = media.matches; last = 0; scroll(); };
      const visibility = () => { if (document.hidden) { cancelAnimationFrame(raf); raf = 0; } else scroll(); };
      const move = (e: PointerEvent) => { const box = element.getBoundingClientRect(); pointerX = (e.clientX - box.left) / box.width - .5; pointerY = (e.clientY - box.top) / box.height - .5; };
      const enter = () => { hover = true; };
      const leave = () => { hover = false; pointerX = pointerY = 0; };
      const contextLost = (e: Event) => { e.preventDefault(); contextAvailable = false; setReady(false); cancelAnimationFrame(raf); raf = 0; };
      const contextRestored = () => { contextAvailable = true; setReady(true); scroll(); };
      window.addEventListener("scroll", scroll, { passive: true });
      window.addEventListener("pointermove", move, { passive: true });
      element.addEventListener("pointerenter", enter); element.addEventListener("pointerleave", leave);
      media.addEventListener("change", preference); document.addEventListener("visibilitychange", visibility);
      renderer.domElement.addEventListener("webglcontextlost", contextLost);
      renderer.domElement.addEventListener("webglcontextrestored", contextRestored);
      resize(); setReady(true);
      destroy = () => {
        cancelAnimationFrame(raf); observe.disconnect(); io.disconnect(); mutation.disconnect();
        window.removeEventListener("scroll", scroll); window.removeEventListener("pointermove", move);
        element.removeEventListener("pointerenter", enter); element.removeEventListener("pointerleave", leave);
        media.removeEventListener("change", preference); document.removeEventListener("visibilitychange", visibility);
        renderer.domElement.removeEventListener("webglcontextlost", contextLost);
        renderer.domElement.removeEventListener("webglcontextrestored", contextRestored);
        const geometries = new Set<Three.BufferGeometry>(), materials = new Set<Three.Material>();
        scene.traverse((object) => { const mesh = object as Three.Mesh; if (mesh.geometry) geometries.add(mesh.geometry); if (mesh.material) for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) materials.add(material); });
        geometries.forEach(g => g.dispose()); materials.forEach(m => m.dispose()); renderer.dispose(); renderer.domElement.remove();
      };
    };
    initialize().catch(() => { if (!disposed) setReady(false); });
    return () => { disposed = true; destroy(); };
  }, []);

  return <div className="kinetic-core" ref={host} data-ready={ready} aria-hidden="true">
    <div className="core-fallback"><div /><div /><div /><span>✧</span></div>
  </div>;
}
