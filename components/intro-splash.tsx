"use client";

import { useEffect, useRef, useState } from "react";
import type * as Three from "three";

export function IntroSplash() {
  const [active, setActive] = useState(false);
  const host = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Every homepage mount, including a refresh, gets a fresh entrance.
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches) setActive(true);
  }, []);

  useEffect(() => {
    const element = host.current, mount = stage.current;
    if (!active || !element || !mount) return;
    const root = element.closest<HTMLElement>(".landing")!;
    const previousFocus = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflowY;
    const previousMotion = root.dataset.motion;
    const siblings = Array.from(root.children).filter((node): node is HTMLElement => node instanceof HTMLElement && node !== element);
    const previousInert = siblings.map(node => node.inert);
    siblings.forEach(node => { node.inert = true; });
    document.body.style.overflowY = "hidden";
    root.dataset.motion = "paused";
    element.focus({ preventScroll: true });
    let disposed = false, complete = false, raf = 0, restoreFocus = false;
    let releaseScene = () => {};
    const close = () => {
      if (disposed || complete) return;
      complete = true;
      restoreFocus = element.contains(document.activeElement);
      setActive(false);
    };
    // Automatic fail-open also covers missing textures, failed WebGL and stalled imports.
    const deadline = window.setTimeout(close, 7500);
    const preference = matchMedia("(prefers-reduced-motion: reduce)");
    const reduce = () => { if (preference.matches) close(); };
    preference.addEventListener("change", reduce);
    const initialize = async () => {
      const THREE = await import("three");
      if (disposed || complete) return;
      const css = getComputedStyle(element);
      const color = (name: string) => new THREE.Color(css.getPropertyValue(name).trim());
      const mint = color("--anime-mint"), lilac = color("--anime-lilac"), rose = color("--anime-rose");
      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(36, 1, .1, 80);
      const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: "high-performance" });
      renderer.setPixelRatio(Math.min(devicePixelRatio, innerWidth < 700 ? 1.35 : 1.75));
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.15;
      renderer.setClearColor(0, 0);
      renderer.domElement.setAttribute("aria-hidden", "true");
      mount.appendChild(renderer.domElement);
      const textures = new Set<Three.Texture>(), geometries = new Set<Three.BufferGeometry>(), materials = new Set<Three.Material>();
      const geometry = <T extends Three.BufferGeometry,>(value: T) => { geometries.add(value); return value; };
      const material = <T extends Three.Material,>(value: T) => { materials.add(value); return value; };
      let resize: ResizeObserver | undefined;
      const contextLost = (event: Event) => { event.preventDefault(); close(); };
      releaseScene = () => {
        cancelAnimationFrame(raf); resize?.disconnect();
        renderer.domElement.removeEventListener("webglcontextlost", contextLost);
        textures.forEach(value => value.dispose()); geometries.forEach(value => value.dispose()); materials.forEach(value => value.dispose());
        renderer.dispose(); renderer.forceContextLoss(); renderer.domElement.remove();
      };
      renderer.domElement.addEventListener("webglcontextlost", contextLost);
      scene.add(new THREE.AmbientLight(lilac, 1.6));
      const key = new THREE.DirectionalLight(mint, 5); key.position.set(-3, 5, 6); scene.add(key);
      const rim = new THREE.DirectionalLight(rose, 6); rim.position.set(4, 1, -2); scene.add(rim);
      const fill = new THREE.PointLight(lilac, 35, 25); fill.position.set(0, -2, 5); scene.add(fill);
      const face = material(new THREE.MeshStandardMaterial({ color: mint, metalness: .35, roughness: .24 }));
      const edge = material(new THREE.MeshStandardMaterial({ color: lilac, metalness: .6, roughness: .28 }));
      const petalMaterial = material(new THREE.MeshStandardMaterial({ color: rose, metalness: .3, roughness: .32 }));

      // The word is solid, bevelled geometry, with real side faces and parallax.
      const polygon = (points: number[][]) => new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
      const a = polygon([[0, 0], [.45, 1.6], [.85, 1.6], [1.3, 0], [.96, 0], [.86, .4], [.44, .4], [.34, 0]]);
      const aHole = new THREE.Path(); aHole.moveTo(.53, .7); aHole.lineTo(.77, .7); aHole.lineTo(.65, 1.18); aHole.closePath(); a.holes.push(aHole);
      const o = new THREE.Shape(); o.absellipse(.65, .8, .65, .82, 0, Math.PI * 2, false, 0);
      const oHole = new THREE.Path(); oHole.absellipse(.65, .8, .31, .47, 0, Math.PI * 2, true, 0); o.holes.push(oHole);
      const m = polygon([[0, 0], [0, 1.6], [.36, 1.6], [.73, .86], [1.1, 1.6], [1.46, 1.6], [1.46, 0], [1.12, 0], [1.12, 1.01], [.73, .27], [.34, 1.01], [.34, 0]]);
      const i = polygon([[0, 0], [0, 1.6], [.34, 1.6], [.34, 0]]);
      const word = new THREE.Group(); scene.add(word);
      const starts = [-2.48, -.98, .52, 2.18];
      const letters = [a, o, m, i].map((shape, index) => {
        const mesh = new THREE.Mesh(geometry(new THREE.ExtrudeGeometry(shape, { depth: .34, bevelEnabled: true, bevelSegments: 3, steps: 1, bevelSize: .045, bevelThickness: .045, curveSegments: 20 })), [face, edge]);
        mesh.position.set(starts[index], -.8, 0); word.add(mesh); return mesh;
      });

      // Faceted fragments trace a three-dimensional double helix, then scatter past the camera.
      const fragments = new THREE.InstancedMesh(geometry(new THREE.OctahedronGeometry(.12, 0)), petalMaterial, 72);
      const dummy = new THREE.Object3D(); scene.add(fragments);
      const ribbons = new THREE.Group(); scene.add(ribbons);
      for (let strand = 0; strand < 3; strand++) {
        const points = Array.from({ length: 64 }, (_, index) => {
          const t = index / 63, angle = t * Math.PI * 2.2 + strand * Math.PI * 2 / 3;
          return new THREE.Vector3(Math.sin(angle) * (2.5 + t * .6), (t - .5) * 6.5, Math.cos(angle) * 1.7 - 1.4);
        });
        const mesh = new THREE.Mesh(geometry(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 96, .018, 6, false)), material(new THREE.MeshStandardMaterial({ color: strand === 0 ? mint : strand === 1 ? lilac : rose, metalness: .4, roughness: .3, transparent: true, opacity: .65 })));
        ribbons.add(mesh);
      }
      const particleCount = innerWidth < 700 ? 180 : 300;
      const seeds = new Float32Array(particleCount * 3);
      for (let n = 0; n < particleCount; n++) {
        seeds[n * 3] = ((n * 127.1) % 997) / 997;
        seeds[n * 3 + 1] = ((n * 311.7) % 991) / 991;
        seeds[n * 3 + 2] = ((n * 74.7) % 983) / 983;
      }
      const dustGeometry = geometry(new THREE.BufferGeometry()); dustGeometry.setAttribute("position", new THREE.BufferAttribute(seeds, 3));
      const dustMaterial = material(new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        uniforms: { uTime: { value: 0 }, uBurst: { value: 0 }, uDpr: { value: renderer.getPixelRatio() }, uMint: { value: mint }, uRose: { value: rose } },
        vertexShader: `uniform float uTime;uniform float uBurst;uniform float uDpr;varying float vTint;void main(){float a=position.x*6.283185+uTime*.12;float r=3.0+position.y*5.0+uBurst*6.0;vec3 p=vec3(cos(a)*r,sin(a)*r,(position.z-.5)*18.0+uBurst*12.0);vec4 mv=modelViewMatrix*vec4(p,1.0);gl_Position=projectionMatrix*mv;gl_PointSize=min(6.0,(1.0+position.z*2.0)*uDpr*10.0/max(2.0,-mv.z));vTint=position.x;}`,
        fragmentShader: `uniform vec3 uMint;uniform vec3 uRose;varying float vTint;void main(){float a=1.0-smoothstep(.05,.5,length(gl_PointCoord-.5));gl_FragColor=vec4(mix(uMint,uRose,vTint),a*.6);}`,
      })); scene.add(new THREE.Points(dustGeometry, dustMaterial));

      const texture = await new THREE.TextureLoader().loadAsync("/mascot/aomi.webp"); textures.add(texture);
      if (disposed || complete) { texture.dispose(); return; }
      texture.colorSpace = THREE.SRGBColorSpace;
      const mascotMaterial = material(new THREE.MeshBasicMaterial({ map: texture, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }));
      const mascot = new THREE.Mesh(geometry(new THREE.PlaneGeometry(4 * 768 / 1213, 4)), mascotMaterial); scene.add(mascot);
      const fit = () => {
        const box = mount.getBoundingClientRect(); if (!box.width || !box.height) return;
        renderer.setSize(box.width, box.height); camera.aspect = box.width / box.height; camera.updateProjectionMatrix();
      }; fit(); resize = new ResizeObserver(fit); resize.observe(mount);
      const ease = (value: number) => { const t = THREE.MathUtils.clamp(value, 0, 1); return 1 - (1 - t) ** 3; };
      const smooth = (value: number) => { const t = THREE.MathUtils.clamp(value, 0, 1); return t * t * (3 - 2 * t); };
      const started = performance.now(); let lastPaint = 0;
      const render = (now: number) => {
        if (disposed || complete) return;
        raf = requestAnimationFrame(render);
        if (document.hidden || now - lastPaint < 30) return;
        lastPaint = now;
        const t = (now - started) / 1000;
        const assemble = ease(t / 1.2), reveal = smooth((t - 1.45) / .95), depart = smooth((t - 3.2) / .95);
        const compact = camera.aspect < .8;
        const distance = Math.max(10.5, 7.6 / Math.max(.4, camera.aspect));
        camera.position.set((1 - assemble) * 2.2 + Math.sin(t * .9) * .42, .25, distance + (1 - assemble) * 2.5 - depart * 4.5);
        camera.lookAt(0, .15, 0);
        word.position.set(0, reveal * (compact ? 3.15 : 1.95) + depart * 3, .5);
        word.rotation.set(-.16 + Math.sin(t * .9) * .07, -.55 + assemble * .7 + Math.sin(t) * .07, -.06 * (1 - assemble));
        word.scale.setScalar(compact ? .8 - reveal * .06 : 1 - reveal * .38);
        letters.forEach((letter, index) => {
          const local = ease((t - index * .1) / .9);
          letter.position.set(starts[index] + (1 - local) * (index - 1.5) * 2, -.8 + (1 - local) * (index % 2 ? 3 : -3), (1 - local) * (index % 2 ? -5 : 3));
          letter.rotation.set((1 - local) * .8, (1 - local) * (index % 2 ? -1.8 : 1.8), 0);
        });
        const mascotScale = compact ? 1.38 : 1;
        mascot.scale.setScalar(mascotScale * (.8 + reveal * .2));
        mascot.position.set(0, (compact ? -.65 : -.45) - (1 - reveal) * .55 + Math.sin(t * 1.6) * .035, -2.2 + reveal * 2.7);
        mascot.quaternion.copy(camera.quaternion); mascotMaterial.opacity = reveal * (1 - depart);
        ribbons.rotation.y = t * .28; ribbons.rotation.z = -.15 + Math.sin(t * .7) * .1;
        ribbons.scale.setScalar(.6 + assemble * .4 + depart * 1.4);
        for (let n = 0; n < 72; n++) {
          const fraction = n / 72, angle = fraction * Math.PI * 6 + t * .65;
          const r = 2.2 + Math.sin(n * 2.4) * .5 + depart * 8;
          const scatter = (1 - assemble) * 5;
          dummy.position.set(Math.cos(angle) * (r + scatter), (fraction - .5) * 7 + Math.sin(n) * scatter, Math.sin(angle) * 1.8 - .8 + depart * 12);
          dummy.rotation.set(t + n, t * .6 + n, fraction * 9);
          dummy.scale.setScalar(.45 + (n % 5) * .16); dummy.updateMatrix(); fragments.setMatrixAt(n, dummy.matrix);
        } fragments.instanceMatrix.needsUpdate = true;
        dustMaterial.uniforms.uTime.value = t; dustMaterial.uniforms.uBurst.value = depart;
        element.style.setProperty("--intro-opacity", String(1 - depart));
        element.style.setProperty("--intro-progress", String(Math.min(1, t / 4.15)));
        renderer.render(scene, camera); element.dataset.ready = "true";
        element.dataset.phase = t < 1.45 ? "assemble" : t < 3.2 ? "mascot" : "depart";
        if (t >= 4.15) close();
      }; raf = requestAnimationFrame(render);
    };
    initialize().catch(close);
    return () => {
      disposed = true; clearTimeout(deadline); releaseScene(); preference.removeEventListener("change", reduce);
      siblings.forEach((node, index) => { node.inert = previousInert[index]; });
      document.body.style.overflowY = previousOverflow;
      if (previousMotion === undefined) delete root.dataset.motion; else root.dataset.motion = previousMotion;
      if (restoreFocus || element.contains(document.activeElement)) {
        if (previousFocus && previousFocus !== document.body && previousFocus.isConnected) previousFocus.focus({ preventScroll: true });
        else { const main = root.querySelector<HTMLElement>("main"); main?.setAttribute("tabindex", "-1"); main?.focus({ preventScroll: true }); }
      }
    };
  }, [active]);

  if (!active) return null;
  return (
    <div className="intro-splash intro-splash--crystal" ref={host} role="status" aria-label="Animasi pembuka Aomi" aria-busy="true" tabIndex={-1}>
      <div className="intro-splash__stage" ref={stage} />
      {/* A static visual covers the brief bundle and texture load, never the page without JavaScript. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="intro-splash__fallback" src="/mascot/aomi.webp" width="768" height="1213" alt="" />
      <div className="intro-splash__caption"><p>Siap ngulik bareng?</p><span>Scraping & REST API</span><div className="intro-splash__timeline" aria-hidden="true"><span /></div></div>
    </div>
  );
}
