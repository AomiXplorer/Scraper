"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

const endpoint = "/api/v1/games/family100";
type Result = { status: number; elapsed: number; body: string; ok: boolean };
export function LandingRequest() {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState("");
  const controller = useRef<AbortController | null>(null);
  const mounted = useRef(false);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; controller.current?.abort(); }; }, []);
  async function request() {
    if (controller.current) return;
    const current = new AbortController(); controller.current = current;
    setBusy(true); setError(""); setResult(null);
    const timeout = setTimeout(() => current.abort(), 20000);
    const start = performance.now();
    try {
      const response = await fetch(endpoint, { signal: current.signal, cache: "no-store" });
      const text = await response.text();
      let body: string;
      try { body = JSON.stringify(JSON.parse(text), null, 2); } catch { body = text; }
      if (mounted.current && !current.signal.aborted) setResult({ status: response.status, elapsed: Math.round(performance.now() - start), body: body.slice(0, 6000), ok: response.ok });
    } catch {
      if (!mounted.current) return;
      if (current.signal.aborted) setError("Request dihentikan atau melewati 20 detik. Kamu bisa mencoba lagi.");
      else setError("Request belum berhasil. Periksa koneksi lalu coba lagi.");
    } finally {
      clearTimeout(timeout); controller.current = null; if (mounted.current) setBusy(false);
    }
  }
  return (
    <div className="request-workbench" data-kind="product">
      <div className="request-workbench__heading"><h3>Request pertama kamu</h3><span>Games / Family 100</span></div>
      <div className="request-workbench__route"><span>GET</span><code>{endpoint}</code></div>
      <div className="request-workbench__command"><code><span>curl</span> {`"https://scraper.aznime.com${endpoint}"`}</code></div>
      <div className="request-workbench__actions">
        <button className="key key--primary" type="button" onClick={request} disabled={busy} aria-busy={busy}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="m9 5 7 7-7 7" /></svg>{busy ? "Mengirim request…" : "Kirim request"}</button>
        {busy && <button type="button" className="request-cancel" onClick={() => controller.current?.abort()}>Batalkan</button>}
        {!busy && <Link href="/docs/rest/games-family100">Lihat referensi</Link>}
      </div>
      <div className="request-workbench__response" aria-live="polite" aria-busy={busy}>
        <div className="request-workbench__meta"><span>Response</span>{result && <span data-ok={result.ok}>HTTP {result.status} <span className="request-time">{result.elapsed} ms</span></span>}</div>
        {error ? <p className="request-workbench__error" role="alert">{error}</p> : result ? <pre tabIndex={0} aria-label="Respons API"><code>{result.body}</code></pre> : <p className="request-workbench__empty">{busy ? "Menunggu respons dari API…" : "Jalankan request untuk melihat respons asli di sini."}</p>}
      </div>
    </div>
  );
}
