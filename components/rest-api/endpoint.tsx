"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { CopyButton } from "@/components/copy-button";
import { JsonView } from "@/components/json-view";
import type { PublicRestEndpoint } from "@/lib/rest-api/public-catalog";

type Result = { status: number; milliseconds: number; text?: string; json?: unknown; blob?: string; contentType?: string; size: number };
export function RestEndpoint({ endpoint, base, compact = false }: { endpoint: PublicRestEndpoint; base: string; compact?: boolean }) {
  const [panel, setPanel] = useState("request");
  const mounted = useRef(true);
  const responseHeading = useRef<HTMLHeadingElement>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [method, setMethod] = useState("GET");
  const [busy, setBusy] = useState(false), [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const controller = useRef<AbortController | null>(null), download = useRef<string | null>(null);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; controller.current?.abort(); if (download.current) URL.revokeObjectURL(download.current); }; }, []);
  useEffect(() => { if (compact && panel === "response" && busy) responseHeading.current?.focus({ preventScroll: true }); }, [busy, compact, panel]);
  const parameters = useMemo(() => Object.fromEntries(Object.entries(values).filter(([, value]) => value !== "")), [values]);
  const query = new URLSearchParams(parameters).toString();
  const url = `${base}${endpoint.path}${method === "GET" && query ? `?${query}` : ""}`;
  const curl = method === "POST" ? `curl -X POST '${base}${endpoint.path}' \\\n  -H 'Content-Type: application/json' \\\n  --data '${JSON.stringify(parameters).replace(/'/g, "'\\''")}'` : `curl '${url.replace(/'/g, "'\\''")}'`;
  const missing = endpoint.params.some(param => param.required && !values[param.name]?.trim());
  async function send(event: React.FormEvent) {
    event.preventDefault(); if (busy || missing || !endpoint.configured) return;
    if (download.current) { URL.revokeObjectURL(download.current); download.current = null; }
    controller.current = new AbortController(); const request = controller.current;
    const timer = setTimeout(() => request.abort(), 58_000);
    setBusy(true); setError(null); setResult(null); if (compact) setPanel("response"); const started = performance.now();
    try {
      const response = await fetch(`${endpoint.path}${method === "GET" && query ? `?${query}` : ""}`, { method, signal: request.signal, ...(method === "POST" ? { headers: { "content-type": "application/json" }, body: JSON.stringify(parameters) } : {}) });
      const type = response.headers.get("content-type") || "application/octet-stream";
      if (/^(image|audio|video)\//.test(type) || /application\/(octet-stream|pdf|zip|gzip)/.test(type)) {
        const blob = await response.blob(); if (!mounted.current || request.signal.aborted) return; download.current = URL.createObjectURL(blob);
        setResult({ status: response.status, milliseconds: Math.round(performance.now() - started), blob: download.current, contentType: type, size: blob.size });
      } else {
        const text = await response.text(); let json: unknown;
        try { json = JSON.parse(text); } catch { /* Preserve non-JSON errors for inspection. */ }
        if (!mounted.current || request.signal.aborted) return;
        setResult({ status: response.status, milliseconds: Math.round(performance.now() - started), text, json, size: new TextEncoder().encode(text).length });
      }
    } catch (problem) { if (mounted.current) setError(request.signal.aborted ? "Request dihentikan atau melewati batas waktu." : problem instanceof Error ? problem.message : "Request gagal."); }
    finally { clearTimeout(timer); if (mounted.current) setBusy(false); if (controller.current === request) controller.current = null; }
  }
  return <div className={compact ? "rest-try rest-try--compact" : "rest-try"}>
    {compact ? <div className="rest-dialog-tabs" role="tablist" aria-label="Detail endpoint">{[["request", "Coba API"], ["params", "Parameter"], ["response", "Respons"]].map(([id, label], index) => <button key={id} type="button" role="tab" id={`rest-tab-${id}`} aria-controls={`rest-panel-${id}`} aria-selected={panel === id} tabIndex={panel === id ? 0 : -1} onClick={() => setPanel(id)} onKeyDown={event => { const ids = ["request", "params", "response"]; let next = index; if (event.key === "ArrowRight") next = (index + 1) % 3; else if (event.key === "ArrowLeft") next = (index + 2) % 3; else if (event.key === "Home") next = 0; else if (event.key === "End") next = 2; else return; event.preventDefault(); setPanel(ids[next]); document.getElementById(`rest-tab-${ids[next]}`)?.focus(); }}>{label}</button>)}</div> : null}
    <section className="rest-reference" id="rest-panel-params" hidden={compact && panel !== "params"} role={compact ? "tabpanel" : undefined} aria-labelledby={compact ? "rest-tab-params" : "parameters-heading"}><h2 id="parameters-heading">Parameter</h2>{endpoint.params.length ? <div className="rest-param-list">{endpoint.params.map(param => <div key={param.name}><div><code>{param.name}</code><span>{param.type} ({param.required ? "wajib" : "opsional"})</span></div><p>{param.description}</p>{param.enum ? <p className="small">Pilihan: {param.enum.join(", ")}</p> : null}{param.min !== undefined || param.max !== undefined ? <p className="small">Batas: {param.min ?? "—"} sampai {param.max ?? "—"}</p> : null}</div>)}</div> : <p>Endpoint ini tidak membutuhkan parameter.</p>}</section>
    <section className="rest-console" id="rest-panel-request" hidden={compact && panel !== "request"} role={compact ? "tabpanel" : undefined} aria-labelledby={compact ? "rest-tab-request" : "try-heading"}><div className="rest-console__heading"><h2 id="try-heading">Coba API</h2><button type="button" className="copy" disabled={busy} onClick={() => setValues(Object.fromEntries(endpoint.params.map(param => [param.name, param.type === "boolean" ? param.example.toLowerCase() : param.example])))}>Isi contoh</button></div>
      {!endpoint.configured ? <p className="notice" role="status">Fitur ini belum tersedia. Aomi sedang menyiapkan koneksi sumbernya.</p> : null}
      <form onSubmit={send} aria-busy={busy}>
        <div className="rest-inputs"><div><label htmlFor="rest-method">Metode</label><select id="rest-method" className="select" value={method} disabled={busy} onChange={event => setMethod(event.target.value)}><option>GET</option><option>POST</option></select></div>
          {endpoint.params.map(param => <div key={param.name}><label htmlFor={`param-${param.name}`}>{param.name}{param.required ? <span> wajib</span> : null}</label>{param.enum?.length || param.type === "boolean" ? <select className="select" id={`param-${param.name}`} value={values[param.name] ?? ""} disabled={busy} required={param.required} onChange={event => setValues({ ...values, [param.name]: event.target.value })}><option value="">Pilih nilai</option>{(param.enum?.length ? param.enum : ["true", "false"]).map(value => <option key={value} value={value}>{value}</option>)}</select> : <input className="input" id={`param-${param.name}`} name={param.name} type={param.type === "integer" || param.type === "number" ? "number" : "text"} step={param.type === "integer" ? 1 : "any"} min={param.min} max={param.max} maxLength={2000} placeholder={param.example} value={values[param.name] ?? ""} disabled={busy} required={param.required} onChange={event => setValues({ ...values, [param.name]: event.target.value })} />}</div>)}
        </div>
        <div className="rest-request-actions"><button type="submit" className="key key--primary" disabled={busy || missing || !endpoint.configured}>{busy ? "Mengirim…" : "Kirim request"}</button>{busy ? <button type="button" className="key key--ghost" onClick={() => controller.current?.abort()}>Batalkan</button> : null}</div>
      </form>
      <div className="code-head"><span className="label">cURL</span><CopyButton value={curl} label="Salin" /></div><pre className="code-block rest-curl">{curl}</pre>
    </section>
    <section className="rest-response" id="rest-panel-response" hidden={compact && panel !== "response"} role={compact ? "tabpanel" : undefined} aria-labelledby={compact ? "rest-tab-response" : "response-heading"}><h2 ref={responseHeading} tabIndex={-1} id="response-heading">Respons</h2>{compact && busy ? <button type="button" className="key key--ghost" onClick={() => controller.current?.abort()}>Batalkan request</button> : null}{error ? <p role="alert" className="notice notice--error">{error}</p> : null}{!result && !error ? <p role="status">{busy ? "Menunggu jawaban sumber…" : "Kirim request untuk melihat respons di sini."}</p> : null}{result ? <><div className="rest-response__meta" data-ok={result.status < 400} role="status"><span>HTTP {result.status}</span><span>{result.milliseconds} ms</span><span>{result.size.toLocaleString("id-ID")} byte</span></div>{result.blob ? <div className="notice"><p>Respons berkas: {result.contentType}</p><a href={result.blob} download className="key key--ghost">Unduh hasil</a></div> : result.json !== undefined ? <JsonView value={result.json} maxHeight={600} /> : <pre className="code-block">{result.text}</pre>}</> : null}</section>
  </div>;
}
