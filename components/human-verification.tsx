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
  const widgetSize = useRef("flexible");
  const [error, setError] = useState("");
  notify.current = onToken;
  const render = useCallback(() => {
    if (!host.current || !window.turnstile || widget.current !== null || !siteKey) return;
    const theme = document.documentElement.dataset.theme === "dark" ? "dark" : "light";
    widgetSize.current = host.current.clientWidth < 300 ? "compact" : "flexible";
    try {
      widget.current = window.turnstile.render(host.current, {
        sitekey: siteKey, action, theme, size: widgetSize.current, language: "id",
        callback: (token: string) => { setError(""); notify.current(token); },
        "expired-callback": () => { notify.current(""); setError("Verifikasi kedaluwarsa. Selesaikan verifikasi lagi."); },
        "error-callback": () => { notify.current(""); setError("Verifikasi belum terhubung. Periksa koneksi atau muat ulang halaman."); },
        "timeout-callback": () => { notify.current(""); setError("Waktu verifikasi habis. Coba lagi."); },
      });
    } catch { setError("Verifikasi belum dapat ditampilkan. Muat ulang halaman untuk mencoba lagi."); }
  }, [siteKey, action]);
  useEffect(() => {
    render();
    const observer = new MutationObserver(() => {
      if (widget.current !== null) window.turnstile?.remove(widget.current);
      widget.current = null; notify.current(""); render();
    });
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    const resize = new ResizeObserver(() => {
      const size = host.current && host.current.clientWidth < 300 ? "compact" : "flexible";
      if (widget.current === null || size === widgetSize.current) return;
      window.turnstile?.remove(widget.current); widget.current = null; notify.current(""); render();
    });
    if (host.current) resize.observe(host.current);
    return () => { observer.disconnect(); resize.disconnect(); if (widget.current !== null) window.turnstile?.remove(widget.current); widget.current = null; };
  }, [render]);
  return <div className="human-verification">
    <Script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit" strategy="afterInteractive" onReady={render} onError={() => { notify.current(""); setError("Cloudflare belum dapat dimuat. Periksa koneksi atau pemblokir konten, lalu muat ulang."); }} />
    <div ref={host} className="human-verification__widget" aria-label="Verifikasi manusia oleh Cloudflare" />
    {!siteKey ? <p role="alert">Verifikasi belum siap. Hubungi pengelola.</p> : null}
    {error ? <p role="alert">{error}</p> : null}
    <noscript>Aktifkan JavaScript untuk melakukan verifikasi manusia.</noscript>
  </div>;
}
