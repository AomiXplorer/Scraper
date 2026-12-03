"use client";

import { useEffect, useRef, useState } from "react";
import type * as Three from "three";

const SESSION_KEY = "aomi-portal-intro-v1";

export function IntroSplash() {
  const [active, setActive] = useState(false);
  const host = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const skip = useRef<HTMLButtonElement>(null);
  const finish = useRef<() => void>(() => {});

  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    try { if (sessionStorage.getItem(SESSION_KEY)) return; } catch { /* Private browsing may deny storage. */ }
    setActive(true);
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
    skip.current?.focus({ preventScroll: true });
    let disposed = false, complete = false, raf = 0, restoreFocus = false;
    let releaseScene = () => {};
    const close = () => {
      if (disposed || complete) return;
      complete = true;
      restoreFocus = element.contains(document.activeElement);
      try { sessionStorage.setItem(SESSION_KEY, "seen"); } catch { /* The animation still completes without storage. */ }
      setActive(false);
    };
    finish.current = close;
    // Loading, texture errors and lost contexts must never block the application.
    const deadline = window.setTimeout(close, 6500);
    const preference = matchMedia("(prefers-reduced-motion: reduce)");
    const reduce = () => { if (preference.matches) close(); };
    const key = (event: KeyboardEvent) => { if (event.key === "Escape") close(); };
    preference.addEventListener("change", reduce);
    document.addEventListener("keydown", key);
    const initialize = async () => {
      const THREE = await import("three");
      if (disposed || complete) return;
      const css = getComputedStyle(element);
      const color = (name: string) => new THREE.Color(css.getPropertyValue(name).trim());
      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(38, 1, .1, 70);
      const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: "high-performance" });
      renderer.setPixelRatio(Math.min(devicePixelRatio, innerWidth < 700 ? 1.35 : 1.75));
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.setClearColor(0, 0);
      renderer.domElement.setAttribute("aria-hidden", "true");
      mount.appendChild(renderer.domElement);
      const textures = new Set<Three.Texture>();
      const geometries = new Set<Three.BufferGeometry>();
      const materials = new Set<Three.Material>();
      const geometry = <T extends Three.BufferGeometry,>(value: T) => { geometries.add(value); return value; };
      const material = <T extends Three.Material,>(value: T) => { materials.add(value); return value; };
      let resize: ResizeObserver | undefined;
      let pointerX = 0, pointerY = 0;
      const move = (event: PointerEvent) => {
        pointerX = event.clientX / innerWidth - .5;
        pointerY = event.clientY / innerHeight - .5;
      };
      const contextLost = (event: Event) => { event.preventDefault(); close(); };
      releaseScene = () => {
        cancelAnimationFrame(raf); resize?.disconnect();
        window.removeEventListener("pointermove", move);
        renderer.domElement.removeEventListener("webglcontextlost", contextLost);
        textures.forEach(value => value.dispose());
        geometries.forEach(value => value.dispose());
        materials.forEach(value => value.dispose());
        renderer.dispose(); renderer.forceContextLoss(); renderer.domElement.remove();
      };
      renderer.domElement.addEventListener("webglcontextlost", contextLost);
      window.addEventListener("pointermove", move, { passive: true });
      const mint = color("--anime-mint"), lilac = color("--anime-lilac"), rose = color("--anime-rose");
      scene.add(new THREE.AmbientLight(lilac, 2.4));
      const light = new THREE.DirectionalLight(mint, 5); light.position.set(2, 4, 5); scene.add(light);
      const portal = new THREE.Group(); portal.position.set(0, .1, -.75); scene.add(portal);
      const rings: Three.Mesh[] = [];
      for (let i = 0; i < 6; i++) {
        const ring = new THREE.Mesh(geometry(new THREE.TorusGeometry(1.75 + i * .13, i % 2 ? .014 : .028, 8, 112)), material(new THREE.MeshStandardMaterial({ color: i % 2 ? mint : lilac, metalness: .68, roughness: .3, transparent: true, opacity: i < 3 ? .8 : .35 })));
        ring.position.z = -.16 * i; portal.add(ring); rings.push(ring);
      }
      const arcs = new THREE.Group(); portal.add(arcs);
      for (let i = 0; i < 12; i++) {
        const arc = new THREE.Mesh(geometry(new THREE.TorusGeometry(2.62, .022, 6, 16, .2)), material(new THREE.MeshBasicMaterial({ color: i % 3 ? mint : rose })));
        arc.rotation.z = i / 12 * Math.PI * 2; arcs.add(arc);
      }
      // A soft halo is rendered on the GPU behind the supplied transparent artwork.
      const halo = new THREE.Mesh(geometry(new THREE.PlaneGeometry(7, 7)), material(new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        uniforms: { uMint: { value: mint }, uLilac: { value: lilac } },
        vertexShader: `varying vec2 vUv; void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
        fragmentShader: `varying vec2 vUv; uniform vec3 uMint; uniform vec3 uLilac; void main(){vec2 p=vUv-.5;float d=length(p);float a=exp(-d*d*24.0)*.15;float ring=exp(-pow((d-.29)*75.0,2.0))*.22;gl_FragColor=vec4(mix(uLilac,uMint,vUv.y),a+ring);}`,
      })));
      halo.position.z = -1.6; scene.add(halo);
      // Depth, orbital motion and a camera dolly make a real 3D entrance; the mascot remains the owner's exact illustration.
      const count = innerWidth < 700 ? 440 : 800;
      const seeds = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        seeds[i * 3] = ((i * 127.1) % 997) / 997;
        seeds[i * 3 + 1] = ((i * 311.7) % 991) / 991;
        seeds[i * 3 + 2] = ((i * 74.7) % 983) / 983;
      }
      const starsGeometry = geometry(new THREE.BufferGeometry());
      starsGeometry.setAttribute("position", new THREE.BufferAttribute(seeds, 3));
      const starsMaterial = material(new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        uniforms: { uTime: { value: 0 }, uBurst: { value: 0 }, uDpr: { value: renderer.getPixelRatio() }, uMint: { value: mint }, uRose: { value: rose } },
        vertexShader: `uniform float uTime; uniform float uBurst; uniform float uDpr; varying float vTint; varying float vAlpha; void main(){float a=position.x*6.283185+uTime*(.07+position.z*.08);float r=2.5+position.y*5.0+uBurst*position.y*9.0;vec3 p=vec3(cos(a)*r,sin(a)*r,(position.z-.5)*15.0+uBurst*8.0);vec4 mv=modelViewMatrix*vec4(p,1.0);gl_Position=projectionMatrix*mv;gl_PointSize=min(7.0,(1.0+position.z*2.0)*uDpr*8.0/max(2.0,-mv.z));vTint=position.x;vAlpha=.25+position.y*.6;}`,
        fragmentShader: `uniform vec3 uMint;uniform vec3 uRose;varying float vTint;varying float vAlpha;void main(){vec2 p=gl_PointCoord-.5;float a=1.0-smoothstep(.08,.5,length(p));gl_FragColor=vec4(mix(uMint,uRose,vTint),a*vAlpha);}`,
      }));
      scene.add(new THREE.Points(starsGeometry, starsMaterial));
      const shards = new THREE.InstancedMesh(geometry(new THREE.OctahedronGeometry(.045)), material(new THREE.MeshStandardMaterial({ color: rose, metalness: .5, roughness: .3 })), 36);
      const dummy = new THREE.Object3D(); portal.add(shards);
      const texture = await new THREE.TextureLoader().loadAsync("/mascot/aomi.webp");
      textures.add(texture);
      if (disposed || complete) { texture.dispose(); return; }
      texture.colorSpace = THREE.SRGBColorSpace;
      const mascotMaterial = material(new THREE.MeshBasicMaterial({ map: texture, transparent: true, opacity: 0, depthWrite: false }));
      const mascot = new THREE.Mesh(geometry(new THREE.PlaneGeometry(2.75, 2.75 * 1213 / 768)), mascotMaterial);
      mascot.position.set(0, -.18, .7); scene.add(mascot);
      resize = new ResizeObserver(() => {
        const box = mount.getBoundingClientRect();
        if (!box.width || !box.height) return;
        renderer.setSize(box.width, box.height); camera.aspect = box.width / box.height; camera.updateProjectionMatrix();
      }); resize.observe(mount);
      const ease = (value: number) => { const t = THREE.MathUtils.clamp(value, 0, 1); return t * t * (3 - 2 * t); };
      const started = performance.now(); let lastPaint = 0;
      const render = (now: number) => {
        if (disposed || complete) return;
        raf = requestAnimationFrame(render);
        if (document.hidden || now - lastPaint < 30) return;
        lastPaint = now;
        const t = (now - started) / 1000;
        const reveal = ease((t - .2) / 1.1), depart = ease((t - 2.7) / .8);
        const distance = Math.max(11.6, 5.5 / Math.max(.4, camera.aspect));
        camera.position.set(Math.sin(t * .7) * .25 + pointerX * .22, .1 - pointerY * .15, distance + (1 - reveal) * 3 - depart * 2.7);
        camera.lookAt(0, .1, 0);
        portal.scale.setScalar(.38 + reveal * .62 + depart * .55);
        portal.rotation.set((1 - reveal) * .9 + Math.sin(t) * .07, (1 - reveal) * -.8 + Math.sin(t * .6) * .12, t * .06);
        rings.forEach((ring, i) => { ring.rotation.set(Math.sin(t * .4 + i) * (i > 3 ? .8 : .18), Math.cos(t * .4 + i) * (i > 3 ? .65 : .2), t * (i % 2 ? .1 : -.1)); });
        arcs.rotation.z = -t * .22;
        for (let i = 0; i < 36; i++) {
          const a = i / 36 * Math.PI * 2 + t * .15;
          const r = 2.4 + Math.sin(i * 2.1) * .2;
          dummy.position.set(Math.cos(a) * r, Math.sin(a) * r, Math.sin(a * 3 + t) * .45);
          dummy.rotation.set(t + i, i, t * .6); dummy.updateMatrix(); shards.setMatrixAt(i, dummy.matrix);
        }
        shards.instanceMatrix.needsUpdate = true;
        mascotMaterial.opacity = reveal;
        mascot.position.y = -.25 + reveal * .12 + Math.sin(t * 1.4) * .035;
        mascot.position.z = -.5 + reveal * 1.2;
        mascot.quaternion.copy(camera.quaternion);
        starsMaterial.uniforms.uTime.value = t;
        starsMaterial.uniforms.uBurst.value = depart;
        element.style.setProperty("--intro-opacity", String(1 - depart));
        renderer.render(scene, camera);
        element.dataset.ready = "true";
        if (t >= 3.5) close();
      };
      raf = requestAnimationFrame(render);
    };
    initialize().catch(close);
    return () => {
      disposed = true; clearTimeout(deadline); releaseScene();
      preference.removeEventListener("change", reduce); document.removeEventListener("keydown", key);
      siblings.forEach((node, index) => { node.inert = previousInert[index]; });
      document.body.style.overflowY = previousOverflow;
      if (previousMotion === undefined) delete root.dataset.motion; else root.dataset.motion = previousMotion;
      if (restoreFocus || element.contains(document.activeElement)) {
        if (previousFocus && previousFocus !== document.body && previousFocus.isConnected) previousFocus.focus({ preventScroll: true });
        else { const main = root.querySelector<HTMLElement>("main"); main?.setAttribute("tabindex", "-1"); main?.focus({ preventScroll: true }); }
      }
      finish.current = () => {};
    };
  }, [active]);

  if (!active) return null;
  return (
    <div className="intro-splash" ref={host} role="dialog" aria-modal="true" aria-label="Selamat datang di Aomi">
      <div className="intro-splash__stage" ref={stage} />
      {/* Immediate visual while the WebGL bundle and texture load. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="intro-splash__fallback" src="/mascot/aomi.webp" width="768" height="1213" alt="" />
      <div className="intro-splash__heading"><p>Aomi</p><span>Scraping & REST API</span></div>
      <p className="intro-splash__welcome">Sedikit rasa penasaran. Banyak kemungkinan.</p>
      <button className="intro-splash__skip" type="button" ref={skip} onClick={() => finish.current()}>Masuk</button>
    </div>
  );
}
