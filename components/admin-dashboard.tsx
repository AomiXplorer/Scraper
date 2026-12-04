"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { DeleteScraperDialog } from "./delete-scraper-dialog";

interface ScraperItem {
  id?: string;
  slug: string;
  version: string;
  meta: { name: string; description: string };
  endpoints: { id: string; path: string }[];
  active: boolean;
  origin: "repo" | "database";
  loadError?: string;
}

interface KeyRow {
  id: string;
  name: string;
  prefix: string;
  rate_limit: number;
  active: boolean;
  created_at: string;
  last_used_at: string | null;
}

interface RequestRow {
  id: number;
  source: string | null;
  endpoint: string | null;
  status: number;
  took_ms: number;
  cached: boolean;
  key_prefix: string | null;
  created_at: string;
}

interface ErrorRow {
  id: number;
  source: string | null;
  endpoint: string | null;
  code: string;
  message: string;
  created_at: string;
}

interface State {
  restApi?: { endpoints: number; categories: number; sankaConfigured: boolean; pending: number };
  environment: { dbEnabled: boolean; storageEnabled: boolean; requireKey: boolean };
  dbError: string | null;
  scrapers: ScraperItem[];
  keys: KeyRow[];
  requests: RequestRow[];
  errors: ErrorRow[];
  stats: { requests24h: number; errors24h: number; avgMs: number; bySource: { source: string; count: number }[] };
}

type Tab = "overview" | "scrapers" | "keys" | "requests" | "errors";

export function AdminDashboard() {
  const [deleteTarget, setDeleteTarget] = useState<ScraperItem | null>(null);
  const [state, setState] = useState<State | null>(null);
  const [tab, setTab] = useState<Tab>("overview");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [issued, setIssued] = useState<string | null>(null);
  const [uploadPreview, setUploadPreview] = useState<{ meta: { slug: string; version: string }; format: string; endpoints: { id: string; path: string }[] } | null>(null);
  const [validatingUpload, setValidatingUpload] = useState(false);
  const [uploading, setUploading] = useState(false);
  const validationRequest = useRef(0);

  const load = useCallback(async () => {
    const response = await fetch("/api/admin/state", { cache: "no-store" });
    if (response.status === 401) {
      window.location.reload();
      return;
    }
    const body = (await response.json()) as { ok: boolean; error?: string } & State;
    if (!body.ok) {
      setError(body.error ?? "Could not load the dashboard");
      return;
    }
    setState(body);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function act(path: string, init: RequestInit, successText: string) {
    setError(null);
    setMessage(null);
    const response = await fetch(path, { ...init, headers: { "content-type": "application/json", ...(init.headers ?? {}) } });
    const body = (await response.json()) as { ok: boolean; error?: string };
    if (!body.ok) {
      setError(body.error ?? "That did not work");
      return null;
    }
    setMessage(successText);
    await load();
    return body;
  }

  if (!state) {
    return <p className="small">{error ?? "Loading the dashboard…"}</p>;
  }

  return (
    <div>
      <div className="tabs" role="tablist">
        {(["overview", "scrapers", "keys", "requests", "errors"] as Tab[]).map((item) => (
          <button
            key={item}
            role="tab"
            aria-selected={tab === item}
            className={tab === item ? "tab is-current" : "tab"}
            onClick={() => setTab(item)}
            type="button"
          >
            {item[0].toUpperCase() + item.slice(1)}
          </button>
        ))}
        <button
          type="button"
          className="tab"
          style={{ marginLeft: "auto" }}
          onClick={async () => {
            await fetch("/api/admin/logout", { method: "POST" });
            window.location.reload();
          }}
        >
          Sign out
        </button>
      </div>

      {message ? <p className="notice" style={{ marginBottom: "var(--space-md)" }}>{message}</p> : null}
      {error ? <p className="notice notice--error" style={{ marginBottom: "var(--space-md)" }}>{error}</p> : null}
      {!state.environment.dbEnabled ? (
        <p className="notice" style={{ marginBottom: "var(--space-md)" }}>
          No database is connected. The registry is read only: scrapers come from the repository, and
          keys, request logs and error logs are unavailable. Set <code>UPSTASH_REDIS_REST_URL</code> and{" "}
          <code>UPSTASH_REDIS_REST_TOKEN</code>.
        </p>
      ) : null}

      {state.restApi ? <div className="notice" style={{ marginBlock: "var(--space-lg)" }}><p>REST API: {state.restApi.endpoints} endpoint dalam {state.restApi.categories} kategori.</p>{state.restApi.pending ? <p className="small">{state.restApi.pending} fitur Sanka menunggu pengaturan <code>SANKA_API_KEY</code> di Vercel.</p> : null}</div> : null}
      {tab === "overview" ? (
        <div>
          <div className="admin-grid">
            <div className="tile">
              <p className="label">Requests, 24 h</p>
              <p className="figure">{state.stats.requests24h}</p>
            </div>
            <div className="tile">
              <p className="label">Errors, 24 h</p>
              <p className="figure">{state.stats.errors24h}</p>
            </div>
            <div className="tile">
              <p className="label">Average response</p>
              <p className="figure">{state.stats.avgMs} ms</p>
            </div>
          </div>

          <h2 style={{ fontSize: "var(--text-title)", marginTop: "var(--space-2xl)" }}>Traffic by source</h2>
          {state.stats.bySource.length ? (
            <table className="table">
              <thead>
                <tr>
                  <th>Source</th>
                  <th>Requests</th>
                </tr>
              </thead>
              <tbody>
                {state.stats.bySource.map((row) => (
                  <tr key={row.source}>
                    <td className="mono">{row.source}</td>
                    <td>{row.count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="small">No requests logged yet.</p>
          )}

          <h2 style={{ fontSize: "var(--text-title)", marginTop: "var(--space-2xl)" }}>Environment</h2>
          <ul className="facts">
            <li>Database: {state.environment.dbEnabled ? "connected" : "not configured"}</li>
            <li>Storage: {state.environment.storageEnabled ? "connected" : "not configured"}</li>
            <li>API keys required for public reads: {state.environment.requireKey ? "yes" : "no"}</li>
          </ul>
          {state.dbError ? <p className="notice notice--error">{state.dbError}</p> : null}
        </div>
      ) : null}

      {deleteTarget ? <DeleteScraperDialog target={deleteTarget} onClose={() => setDeleteTarget(null)} onDeleted={() => {
        const target = deleteTarget; setDeleteTarget(null); setMessage(`${target.meta.name} berhasil dihapus.`); setError(null);
        setState(current => current ? { ...current, scrapers: current.scrapers.filter(item => !(item.origin === "database" && item.id === target.id)) } : current);
        void load().catch(() => setError("Scraper sudah dihapus, tetapi daftar belum berhasil dimuat ulang."));
      }} /> : null}
      {tab === "scrapers" ? (
        <div>
          <div className="admin-scraper-table" role="region" aria-label="Daftar scraper" tabIndex={0}><table className="table">
            <thead>
              <tr>
                <th>Scraper</th>
                <th>Slug</th>
                <th>Endpoints</th>
                <th>Source</th>
                <th>State</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {state.scrapers.map((scraper) => (
                <tr key={`${scraper.slug}-${scraper.version}`}>
                  <td>{scraper.meta.name}{scraper.loadError ? <p className="small">{scraper.loadError}</p> : null}</td>
                  <td className="mono">
                    /{scraper.slug}/{scraper.version}
                  </td>
                  <td>{scraper.endpoints.length}</td>
                  <td>{scraper.origin === "repo" ? "repository" : "storage"}</td>
                  <td>
                    <span className={scraper.active ? "chip chip--accent" : "chip"}>{scraper.active ? "active" : "off"}</span>
                  </td>
                  <td>
<div className="admin-scraper-actions">                    <button
                      type="button"
                      className="copy"
                      disabled={scraper.origin !== "database" || !scraper.id || Boolean(scraper.loadError)}
                      onClick={async () => {
                        if (scraper.origin !== "database") {
                          setError("Repository scrapers are switched in scrapers/manifest.json, not here.");
                          return;
                        }
                        setError(null);
                        if (!scraper.id) {
                          setError("This scraper has no database row to change.");
                          return;
                        }
                        const body = await fetch("/api/admin/scrapers/" + scraper.id, {
                          method: "PATCH",
                          headers: { "content-type": "application/json" },
                          body: JSON.stringify({ active: !scraper.active }),
                        });
                        if (!body.ok) setError("Could not change the state");
                        await load();
                      }}
                    >
                      {scraper.active ? "Turn off" : "Turn on"}
                    </button>{scraper.origin === "database" && scraper.id ? <button type="button" className="copy admin-delete-action" onClick={() => setDeleteTarget(scraper)} aria-label={`Hapus ${scraper.meta.name}`}>Hapus</button> : <span className="small">Bawaan repo</span>}</div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table></div>

          <h2 style={{ fontSize: "var(--text-title)", marginTop: "var(--space-2xl)" }}>Add a scraper</h2>
          <form
            className="panel stack"
            style={{ marginTop: "var(--space-md)" }}
            onSubmit={async (event) => {
              event.preventDefault();
              const element = event.currentTarget;
              const form = new FormData(element);
              setError(null);
              setMessage(null);
              setUploading(true);
              try {
                const response = await fetch("/api/admin/scrapers", { method: "POST", body: form });
                const body = (await response.json()) as { ok: boolean; error?: string; endpoints?: number };
                if (!body.ok) throw new Error(body.error ?? "Upload ditolak");
                setMessage(`Scraper aktif dengan ${body.endpoints} endpoint.`);
                element.reset(); setUploadPreview(null);
                await load();
              } catch (error) { setError(error instanceof Error ? error.message : "Upload gagal. Coba lagi."); }
              finally { setUploading(false); }
            }}
          >
            <div className="admin-grid">
              <div>
                <label className="field-label" htmlFor="file">
                  File scraper (.mjs, .js, .cjs)
                </label>
                <input id="file" name="file" type="file" accept=".mjs,.js,.cjs" required className="input" disabled={uploading} style={{ paddingTop: 10 }} onChange={async (event) => {
                  const file = event.currentTarget.files?.[0];
                  const id = ++validationRequest.current;
                  setUploadPreview(null); setError(null); setValidatingUpload(Boolean(file));
                  if (!file) return;
                  try {
                    if (file.size > 200 * 1024) throw new Error("Ukuran file maksimal 200 KB.");
                    const response = await fetch("/api/admin/validate", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ source: await file.text(), filename: file.name }) });
                    const result = await response.json();
                    if (id !== validationRequest.current) return;
                    if (!result.ok) throw new Error(result.error ?? "File tidak dapat dibaca.");
                    setUploadPreview(result);
                  } catch (error) { if (id === validationRequest.current) setError(error instanceof Error ? error.message : "Validasi gagal."); }
                  finally { if (id === validationRequest.current) setValidatingUpload(false); }
                }} />
              </div>
              <div>
                <label className="field-label" htmlFor="slug">
                  Slug (optional)
                </label>
                <input id="slug" name="slug" className="input" placeholder={uploadPreview?.meta.slug ?? "Otomatis dari file"} />
              </div>
              <div>
                <label className="field-label" htmlFor="version">
                  Version (optional)
                </label>
                <input id="version" name="version" className="input" placeholder={uploadPreview?.meta.version ?? "v1"} />
              </div>
            </div>
            <p className="small">
              Mendukung kontrak Aomi dan client Node.js yang mengekspor fungsi. Fungsi, parameter,
              dan endpoint dikenali otomatis; bagian CLI tidak dijalankan. Modul tersedia: axios,
              cheerio, node:url, dan node:buffer. Maksimal 200 KB.
            </p>
            {validatingUpload ? <p className="small" role="status">Mengenali fungsi dan parameter…</p> : null}
            {uploadPreview ? <details className="notice"><summary>{uploadPreview.format === "node-client" ? "Client Node.js" : "Kontrak Aomi"} dikenali: {uploadPreview.endpoints.length} endpoint</summary><ul>{uploadPreview.endpoints.map(endpoint => <li key={endpoint.id}><code>GET {endpoint.path}</code></li>)}</ul></details> : null}
            <div>
              <button type="submit" className="key key--primary" disabled={!state.environment.storageEnabled || validatingUpload || uploading || !uploadPreview}>
                {uploading ? "Mengunggah…" : "Daftarkan scraper"}
              </button>
              {!state.environment.storageEnabled ? (
                <span className="small" style={{ marginLeft: 12 }}>
                  Needs Redis.
                </span>
              ) : null}
            </div>
          </form>
        </div>
      ) : null}

      {tab === "keys" ? (
        <div>
          {issued ? (
            <div className="notice" style={{ marginBottom: "var(--space-md)" }}>
              New key, shown once: <code>{issued}</code>
            </div>
          ) : null}
          <form
            className="panel"
            style={{ display: "flex", gap: "var(--space-md)", alignItems: "flex-end", flexWrap: "wrap" }}
            onSubmit={async (event) => {
              event.preventDefault();
              const form = new FormData(event.currentTarget);
              const result = (await act(
                "/api/admin/keys",
                {
                  method: "POST",
                  body: JSON.stringify({
                    name: form.get("name"),
                    rateLimit: Number(form.get("rateLimit")),
                  }),
                },
                "Key created."
              )) as { key?: string } | null;
              if (result?.key) setIssued(result.key);
              (event.target as HTMLFormElement).reset();
            }}
          >
            <div style={{ flex: "1 1 220px" }}>
              <label className="field-label" htmlFor="key-name">
                Name
              </label>
              <input id="key-name" name="name" className="input" placeholder="whatsapp-bot" required />
            </div>
            <div style={{ flex: "0 0 160px" }}>
              <label className="field-label" htmlFor="key-rate">
                Requests / minute
              </label>
              <input id="key-rate" name="rateLimit" className="input" type="number" defaultValue={240} min={10} max={6000} />
            </div>
            <button type="submit" className="key key--primary">
              Create key
            </button>
          </form>

          <table className="table" style={{ marginTop: "var(--space-lg)" }}>
            <thead>
              <tr>
                <th>Name</th>
                <th>Prefix</th>
                <th>Limit</th>
                <th>Last used</th>
                <th>State</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {state.keys.map((key) => (
                <tr key={key.id}>
                  <td>{key.name}</td>
                  <td className="mono">{key.prefix}…</td>
                  <td>{key.rate_limit}/min</td>
                  <td className="small">{key.last_used_at ? new Date(key.last_used_at).toLocaleString() : "never"}</td>
                  <td>{key.active ? "active" : "revoked"}</td>
                  <td>
                    {key.active ? (
                      <button
                        type="button"
                        className="copy"
                        onClick={() => act(`/api/admin/keys/${key.id}`, { method: "DELETE" }, "Key revoked.")}
                      >
                        Revoke
                      </button>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {state.keys.length === 0 ? <p className="small">No keys yet. Anonymous reads still work, rate limited by address.</p> : null}
        </div>
      ) : null}

      {tab === "requests" ? (
        <table className="table">
          <thead>
            <tr>
              <th>Time</th>
              <th>Source</th>
              <th>Endpoint</th>
              <th>Status</th>
              <th>ms</th>
              <th>Cache</th>
              <th>Key</th>
            </tr>
          </thead>
          <tbody>
            {state.requests.map((row) => (
              <tr key={row.id}>
                <td className="small">{new Date(row.created_at).toLocaleTimeString()}</td>
                <td className="mono">{row.source ?? "-"}</td>
                <td className="mono">{row.endpoint ?? "-"}</td>
                <td>{row.status}</td>
                <td>{row.took_ms}</td>
                <td>{row.cached ? "hit" : "miss"}</td>
                <td className="mono">{row.key_prefix ?? "anon"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}

      {tab === "errors" ? (
        <table className="table">
          <thead>
            <tr>
              <th>Time</th>
              <th>Source</th>
              <th>Endpoint</th>
              <th>Code</th>
              <th>Message</th>
            </tr>
          </thead>
          <tbody>
            {state.errors.map((row) => (
              <tr key={row.id}>
                <td className="small">{new Date(row.created_at).toLocaleTimeString()}</td>
                <td className="mono">{row.source ?? "-"}</td>
                <td className="mono">{row.endpoint ?? "-"}</td>
                <td className="mono">{row.code}</td>
                <td className="small">{row.message}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
    </div>
  );
}
