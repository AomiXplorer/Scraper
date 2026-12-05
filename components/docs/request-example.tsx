"use client";

import { useEffect, useRef, useState } from "react";
import { useEndpointRequest } from "./request-context";

export function DocsCopy({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  return <button type="button" className="docs-card__copy docs-request__copy" aria-live="polite" onClick={async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 1600);
    } catch { window.prompt(label, value); }
  }}>{copied ? "Tersalin" : label}</button>;
}

export function RequestExample() {
  const { endpoint, method, curl, shareUrl, activeKey, selectedKey, signedIn } = useEndpointRequest();
  return <section className="docs-panel docs-request" aria-labelledby="request-example-title">
    <h2 id="request-example-title">Request</h2>
    <div className="docs-request__path">
      <span className="badge badge--method">{method}</span>
      <code>{shareUrl}</code>
      <DocsCopy value={shareUrl} label="Salin path" />
    </div>
    <div className="docs-request__heading"><h3>cURL</h3><DocsCopy value={curl} label="Salin cURL" /></div>
    <pre className="docs-code" data-testid="request-curl"><code>{curl}</code></pre>
    <p className="play-hint">
      {activeKey ? <>Memakai {selectedKey ? `key ${selectedKey.masked}` : "key manual"} dari Playground. cURL yang disalin sudah menyertakan secret API key.</> : signedIn ? <>{selectedKey ? `Key akun terdeteksi: ${selectedKey.masked}.` : "Belum ada key yang dipilih."} Pilih atau tempel secret di <a href="#play-source">Playground</a> untuk mengisi cURL otomatis.</> : <>Masuk untuk memakai API key akunmu. Sementara ini, ganti <code>YOUR_API_KEY</code> dengan key-mu.</>}
    </p>
    <p className="play-hint">Method dan parameter mengikuti isian Playground. URL salinan menyertakan parameter apikey; cURL memakai header Authorization.</p>
    {endpoint.access === "limited" && endpoint.daily_limit ? <p className="play-hint">Batas endpoint: {endpoint.daily_limit} request/hari per akun.</p> : null}
  </section>;
}
