"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useEndpointRequest } from "./request-context";

interface RunResult {
  status: number;
  statusText: string;
  ms: number;
  bytes: number;
  contentType: string;
  headers: { name: string; value: string }[];
  body: unknown;
  text: string | null;
  blobUrl: string | null;
}

const SAMPLE_KEYS = ["Authorization", "x-api-key", "content-type", "x-quota-limit", "x-quota-remaining", "x-quota-used", "x-quota-reset", "x-ratelimit-limit", "x-ratelimit-remaining"];

export function EndpointPlayground() {
  const pathname = usePathname();
  const { endpoint, userKeys, signedIn, method, setMethod, values, setValues, source, setSource, manualKey, setManualKey, vault, selectedKey, needsPaste, activeKey, keyType, url, body } = useEndpointRequest();
  const [gate, setGate] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [missing, setMissing] = useState<string[]>([]);
  const [result, setResult] = useState<RunResult | null>(null);
  const [showHeaders, setShowHeaders] = useState(false);
  const controller = useRef<AbortController | null>(null);
  const blobRef = useRef<string | null>(null);

  useEffect(() => {
    return () => {
      controller.current?.abort();
      if (blobRef.current) URL.revokeObjectURL(blobRef.current);
    };
  }, []);

  const premiumBlocked = endpoint.access === "premium" && keyType === "free";
  const keyUnusable = selectedKey && "status" in selectedKey && selectedKey.status !== "active" ? selectedKey.status : null;

  function fillExample() {
    const next: Record<string, string> = {};
    for (const param of endpoint.params) next[param.name] = param.example ?? "";
    setValues(next);
    setMissing([]);
  }

  async function send() {
    if (busy) return;
    if (!signedIn) {
      setGate(true);
      return;
    }
    const absent = endpoint.params.filter((param) => param.required && !values[param.name]?.trim()).map((param) => param.name);
    setMissing(absent);
    setError(null);
    if (absent.length > 0) {
      setError(`Lengkapi parameter wajib dulu: ${absent.join(", ")}.`);
      document.getElementById(`play-${absent[0]}`)?.focus();
      return;
    }
    if (!activeKey) {
      setError("Pilih API key-mu atau tempel secret-nya dulu.");
      document.getElementById("play-manual-key")?.focus();
      return;
    }
    if (blobRef.current) {
      URL.revokeObjectURL(blobRef.current);
      blobRef.current = null;
    }
    controller.current = new AbortController();
    const request = controller.current;
    const timer = setTimeout(() => request.abort(), 58_000);
    const started = performance.now();
    setBusy(true);
    setResult(null);
    try {
      const headers: Record<string, string> = { accept: "application/json" };
      if (activeKey) headers.authorization = `Bearer ${activeKey}`;
      if (method === "POST") headers["content-type"] = "application/json";
      const response = await fetch(url, {
        method,
        headers,
        signal: request.signal,
        ...(method === "POST" ? { body: JSON.stringify(body) } : {}),
        cache: "no-store",
      });
      const contentType = response.headers.get("content-type") ?? "";
      const collected = SAMPLE_KEYS.map((name) => ({ name, value: response.headers.get(name) ?? "" })).filter((entry) => entry.value);
      const ms = Math.round(performance.now() - started);

      if (/^(image|audio|video)\//.test(contentType) || /application\/(octet-stream|pdf|zip|gzip)/.test(contentType)) {
        const blob = await response.blob();
        blobRef.current = URL.createObjectURL(blob);
        setResult({
          status: response.status,
          statusText: response.statusText,
          ms,
          bytes: blob.size,
          contentType,
          headers: collected,
          body: null,
          text: null,
          blobUrl: blobRef.current,
        });
      } else {
        const text = await response.text();
        let parsed: unknown = text;
        try {
          parsed = JSON.parse(text);
        } catch {
          parsed = null;
        }
        setResult({
          status: response.status,
          statusText: response.statusText,
          ms,
          bytes: new TextEncoder().encode(text).length,
          contentType,
          headers: collected,
          body: parsed,
          text: parsed === null ? text.slice(0, 20000) : null,
          blobUrl: null,
        });
      }
    } catch (problem) {
      setError(request.signal.aborted ? "Request dibatalkan atau melewati batas waktu." : problem instanceof Error ? problem.message : "Request gagal.");
    } finally {
      clearTimeout(timer);
      setBusy(false);
      controller.current = null;
    }
  }

  return (
    <div className="docs-panel" id="playground">
      <h2>API Playground</h2>
      <p className="play-hint">
        Request dikirim dari browser ini ke <code>{endpoint.path}</code>. Secret API key tidak pernah ditulis ke URL atau log.
      </p>

      <div className="play-form">
        <div className="play-field">
          <label htmlFor="play-source">API key</label>
          <select id="play-source" value={source} onChange={(event) => setSource(event.target.value)} disabled={!signedIn}>
            {!signedIn ? <option value="">Masuk dulu untuk memakai key-mu</option> : null}
            {signedIn && userKeys.length === 0 ? <option value="">Belum ada key</option> : null}
            {userKeys.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.name} · {entry.type}
                {entry.status === "active" ? "" : ` · ${entry.status}`}
                {vault.some((stored) => stored.id === entry.id) ? " · sesi ini" : ""}
              </option>
            ))}
            <option value="manual">Tempel key manual</option>
          </select>
          {signedIn && userKeys.length > 0 ? (
            <p className="play-hint">
              Key yang tersedia di sesi browser terisi otomatis ke request dan cURL. Untuk key dari sesi lain, tempel secret-nya sekali.
            </p>
          ) : null}
          {signedIn && userKeys.length === 0 ? <p className="play-hint">Kamu belum punya API key. Buat di Dashboard, lalu kembali ke sini.</p> : null}
          {!signedIn ? (
            <p className="play-hint">
              Setiap endpoint butuh API key. <button type="button" className="play-gate__inline" onClick={() => setGate(true)}>Masuk atau daftar</button> untuk membuat key gratis.
            </p>
          ) : null}
          {needsPaste ? <p className="play-hint">Secret key ini tidak disimpan di browser. Tempel key-nya di bawah.</p> : null}
        </div>

        {(signedIn && (source === "manual" || needsPaste)) ? (
          <div className="play-field">
            <label htmlFor="play-manual-key">Secret API key</label>
            <input
              id="play-manual-key"
              type="password"
              autoComplete="off"
              spellCheck={false}
              value={manualKey}
              onChange={(event) => setManualKey(event.target.value)}
              placeholder="aomix_..."
            />
          </div>
        ) : null}

        <div className="play-field">
          <label htmlFor="play-method">Method</label>
          <select id="play-method" value={method} onChange={(event) => setMethod(event.target.value)}>
            <option>GET</option>
            <option>POST</option>
          </select>
        </div>

        {endpoint.params.map((param) => (
          <div className="play-field" key={param.name}>
            <label htmlFor={`play-${param.name}`}>
              {param.name} {param.required ? <span className="docs-required">wajib</span> : <span>opsional</span>}
            </label>
            {param.enum?.length ? (
              <select
                id={`play-${param.name}`}
                value={values[param.name] ?? ""}
                onChange={(event) => setValues({ ...values, [param.name]: event.target.value })}
              >
                <option value="">Pilih nilai</option>
                {param.enum.map((option) => (
                  <option key={option} value={option}>{option}</option>
                ))}
              </select>
            ) : (
              <input
                id={`play-${param.name}`}
                type={param.type === "integer" || param.type === "number" ? "number" : "text"}
                inputMode={param.type === "integer" || param.type === "number" ? "numeric" : undefined}
                min={param.min}
                max={param.max}
                value={values[param.name] ?? ""}
                placeholder={param.example}
                onChange={(event) => setValues({ ...values, [param.name]: event.target.value })}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    void send();
                  }
                }}
              />
            )}
          </div>
        ))}

        {keyUnusable ? (
          <p className="docs-notice docs-notice--warn" role="status">
            Key ini berstatus {keyUnusable}. Request akan ditolak: pakai key aktif, atau minta admin memperpanjang/menerbitkan key baru.
          </p>
        ) : null}

        {premiumBlocked ? (
          <p className="docs-notice docs-notice--premium" role="status">
            Premium Access Required — key Free tidak bisa memakai endpoint ini. Minta admin menerbitkan Premium API Key.
          </p>
        ) : null}

        {error ? <p className="docs-notice docs-notice--warn" role="alert">{error}</p> : null}

        <div className="play-actions">
          <button type="button" className="play-send" onClick={() => void send()} disabled={busy}>
            {busy ? "Mengirim…" : "Send Request"}
          </button>
          {busy ? (
            <button type="button" className="play-ghost" onClick={() => controller.current?.abort()}>
              Batalkan
            </button>
          ) : null}
          {endpoint.params.length > 0 ? (
            <button type="button" className="play-ghost" onClick={fillExample}>
              Isi contoh
            </button>
          ) : null}
        </div>
      </div>

      {result ? (
        <div>
          <div className="play-meta" data-ok={result.status < 400}>
            <span>HTTP <strong>{result.status}</strong> {result.statusText}</span>
            <span><strong>{result.ms}</strong> ms</span>
            <span><strong>{result.bytes.toLocaleString("id-ID")}</strong> byte</span>
            <button type="button" className="docs-card__copy" onClick={() => setShowHeaders(!showHeaders)}>
              {showHeaders ? "Sembunyikan header" : `Header (${result.headers.length})`}
            </button>
          </div>
          {showHeaders ? (
            <div className="play-headers">
              {result.headers.map((header) => (
                <div key={header.name}>
                  <strong>{header.name}</strong>: {header.value}
                </div>
              ))}
            </div>
          ) : null}
          <div className="play-out">
            {result.blobUrl ? (
              <div className="docs-notice">
                <div>
                  <p>Respons berkas: {result.contentType}</p>
                  <a className="play-ghost" href={result.blobUrl} download>
                    Unduh hasil
                  </a>
                </div>
              </div>
            ) : result.body !== null ? (
              <pre>{JSON.stringify(result.body, null, 2)}</pre>
            ) : (
              <pre>{result.text}</pre>
            )}
          </div>
        </div>
      ) : (
        <p className="play-hint" style={{ marginTop: 16 }}>
          Tekan Send Request untuk melihat status, durasi, header, dan body respons di sini.
        </p>
      )}

      {gate ? (
        <div className="play-gate" role="dialog" aria-modal="true" aria-labelledby="play-gate-title" onClick={(event) => { if (event.target === event.currentTarget) setGate(false); }}>
          <div className="play-gate__card">
            <h3 id="play-gate-title">Masuk untuk mencoba endpoint ini</h3>
            <p>Semua request ke Aomi API wajib memakai API key. Daftar gratis, buat key pertamamu, lalu jalankan request dari sini.</p>
            <div className="play-gate__actions">
              <Link href={`/login?next=${encodeURIComponent(pathname || "/docs")}`} className="play-send">Masuk</Link>
              <Link href={`/register?next=${encodeURIComponent(pathname || "/docs")}`} className="play-ghost">Daftar</Link>
            </div>
            <button type="button" className="play-gate__close" onClick={() => setGate(false)}>Nanti saja</button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
