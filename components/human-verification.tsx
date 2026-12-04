"use client";

import Script from "next/script";
import { useCallback, useEffect, useRef, useState } from "react";

type WidgetApi = {
  render: (host: HTMLElement, options: Record<string, unknown>) => string;
  remove: (id: string) => void;
};
declare global { interface Window { turnstile?: WidgetApi } }

/** Each submission mounts a fresh widget; tokens are never reused after an attempt. */
export function HumanVerification({ siteKey, action, onToken }: { siteKey: string; action: "admin_login" | "docs_access"; onToken: (token: string) => void }) {
  const host = useRef<HTMLDivElement>(null), widget = useRef<string | null>(null), notify = useRef(onToken);
  const widgetSize = useRef("flexible"), lastWidth = useRef(0);
  const frame = useRef(0), settle = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [error, setError] = useState("");
  notify.current = onToken;

  const measure = useCallback(() => {
    const box = host.current?.getBoundingClientRect();
    return box ? Math.round(box.width) : 0;
  }, []);

  const render = useCallback(() => {
    const width = measure();
    // Turnstile measures its container once, so wait for a real width before mounting.
    if (!host.current || !window.turnstile || widget.current !== null || !siteKey || width < 120) return;
    lastWidth.current = width;
    widgetSize.current = width < 280 ? "compact" : "flexible";
    // Expose the mode so the compact square can still be centred by CSS.
    host.current.dataset.size = widgetSize.current;
    const theme = document.documentElement.dataset.theme === "dark" ? "dark" : "light";
    try {
      widget.current = window.turnstile.render(host.current, {
        sitekey: siteKey, action, theme, size: widgetSize.current, language: "id",
        callback: (token: string) => { setError(""); notify.current(token); },
        "expired-callback": () => { notify.current(""); setError("Verifikasi kedaluwarsa. Selesaikan verifikasi lagi."); },
        "error-callback": () => { notify.current(""); setError("Verifikasi belum terhubung. Periksa koneksi atau muat ulang halaman."); },
        "timeout-callback": () => { notify.current(""); setError("Waktu verifikasi habis. Coba lagi."); },
      });
    } catch { setError("Verifikasi belum dapat ditampilkan. Muat ulang halaman untuk mencoba lagi."); }
  }, [siteKey, action, measure]);

  const reset = useCallback(() => {
    if (widget.current !== null) window.turnstile?.remove(widget.current);
    widget.current = null;
    lastWidth.current = 0;
    notify.current("");
    render();
  }, [render]);

  useEffect(() => {
    // The login card animates in, so retry on animation frames until it has a width.
    let tries = 0;
    const attempt = () => {
      render();
      if (widget.current === null && tries++ < 120) frame.current = requestAnimationFrame(attempt);
    };
    attempt();

    const observer = new MutationObserver(reset);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

    const resize = new ResizeObserver((entries) => {
      const width = Math.round(entries[0].contentRect.width);
      if (widget.current === null || Math.abs(width - lastWidth.current) < 12) return;
      // Re-mount so the widget re-measures instead of keeping a stale width.
      if (settle.current) clearTimeout(settle.current);
      settle.current = setTimeout(reset, 180);
    });
    if (host.current) resize.observe(host.current);

    return () => {
      cancelAnimationFrame(frame.current);
      if (settle.current) clearTimeout(settle.current);
      observer.disconnect();
      resize.disconnect();
      if (widget.current !== null) window.turnstile?.remove(widget.current);
      widget.current = null;
    };
  }, [render, reset]);

  return <div className="human-verification">
    <Script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit" strategy="afterInteractive" onReady={render} onError={() => { notify.current(""); setError("Cloudflare belum dapat dimuat. Periksa koneksi atau pemblokir konten, lalu muat ulang."); }} />
    <div ref={host} className="human-verification__widget" aria-label="Verifikasi manusia oleh Cloudflare" />
    {!siteKey ? <p role="alert">Verifikasi belum siap. Hubungi pengelola.</p> : null}
    {error ? <p role="alert">{error}</p> : null}
    <noscript>Aktifkan JavaScript untuk melakukan verifikasi manusia.</noscript>
  </div>;
}
