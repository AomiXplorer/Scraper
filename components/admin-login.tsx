"use client";

import { useState } from "react";
import Link from "next/link";
import { HumanVerification } from "./human-verification";

export function AdminLogin({ configured, siteKey }: { configured: boolean; siteKey: string }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [token, setToken] = useState(""), [attempt, setAttempt] = useState(0);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy || !token) return;
    setBusy(true); setError(null);
    try {
      const response = await fetch("/api/admin/login", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ username: username.trim(), password, token }), signal: AbortSignal.timeout(15000),
      });
      const body = (await response.json()) as { ok: boolean; error?: string };
      if (!response.ok || !body.ok) { setError(body.error ?? "Belum bisa masuk. Coba lagi."); return; }
      window.location.reload();
    } catch { setError("Belum terhubung. Periksa koneksimu, lalu coba lagi."); }
    finally { setToken(""); setAttempt(n => n + 1); setBusy(false); }
  }

  return (
    <section className="admin-login" aria-labelledby="login-heading">
      <div className="admin-login__heading">
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="5" y="10" width="14" height="11" rx="3" stroke="currentColor" strokeWidth="1.5" /><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>
        <h2 id="login-heading">Selamat datang lagi.</h2>
        <p>Masuk dan lanjutkan eksperimenmu.</p>
      </div>
      {configured ? <form onSubmit={submit} aria-labelledby="login-heading" aria-describedby="login-help" aria-busy={busy}>
        <div className="admin-login__field">
          <label htmlFor="username">Username</label>
          <input id="username" name="username" className="input" type="text" autoComplete="username" autoCapitalize="none" spellCheck={false} required maxLength={128} placeholder="Masukkan username" value={username} disabled={busy} aria-invalid={Boolean(error)} aria-describedby={error ? "login-error" : undefined} onChange={event => { setUsername(event.target.value); setError(null); }} />
        </div>
        <div className="admin-login__field">
          <label htmlFor="password">Password</label>
          <div className="admin-login__password">
            <input id="password" name="password" className="input" type={visible ? "text" : "password"} autoComplete="current-password" required maxLength={4096} placeholder="Masukkan password" value={password} disabled={busy} aria-invalid={Boolean(error)} aria-describedby={error ? "login-error" : undefined} onChange={event => { setPassword(event.target.value); setError(null); }} />
            <button type="button" className="admin-login__reveal" aria-label={visible ? "Sembunyikan password" : "Lihat password"} aria-controls="password" aria-pressed={visible} disabled={busy} onClick={() => setVisible(!visible)}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" stroke="currentColor" strokeWidth="1.5" /><circle cx="12" cy="12" r="3" stroke="currentColor" strokeWidth="1.5" />{visible ? <path d="m4 3 16 18" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /> : null}</svg>
            </button>
          </div>
        </div>
        <HumanVerification key={attempt} siteKey={siteKey} action="admin_login" onToken={setToken} />
        <div className="admin-login__feedback">{error ? <p id="login-error" role="alert">{error}</p> : null}</div>
        <button type="submit" className="key key--primary admin-login__submit" disabled={busy || !username.trim() || !password || !token}>{busy ? "Memeriksa…" : "Masuk ke dashboard"}</button>
        <p id="login-help" className="admin-login__help">Ruang ini khusus untuk pengelola Aomi.</p>
      </form> : <p className="notice notice--error" role="status">Ruang admin belum siap. Pengelola perlu menyelesaikan pengaturan akses terlebih dahulu.</p>}
      <Link className="admin-login__back" href="/">Kembali ke beranda</Link>
    </section>
  );
}
