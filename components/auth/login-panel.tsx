"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { HumanVerification } from "../human-verification";

export function LoginPanel({ siteKey, next }: { siteKey: string; next?: string }) {
  const router = useRouter();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [token, setToken] = useState(""), [attempt, setAttempt] = useState(0);

  const gated = Boolean(siteKey);
  const ready = Boolean(identifier.trim() && password && (!gated || token));

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy || !ready) return;
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ identifier: identifier.trim(), password, token }),
        signal: AbortSignal.timeout(20000),
      });
      const body = (await response.json().catch(() => ({}))) as { ok?: boolean; error?: string; redirect?: string };
      if (!response.ok || !body.ok) {
        setError(body.error ?? "Belum bisa masuk. Coba lagi.");
        return;
      }
      const target = next && next.startsWith("/") ? next : body.redirect && body.redirect.startsWith("/") ? body.redirect : "/dashboard";
      router.push(target);
      router.refresh();
    } catch {
      setError("Belum terhubung. Periksa koneksimu, lalu coba lagi.");
    } finally {
      setToken("");
      setAttempt((value) => value + 1);
      setBusy(false);
    }
  }

  return (
    <section className="admin-login" aria-labelledby="login-heading">
      <div className="admin-login__heading">
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="5" y="10" width="14" height="11" rx="3" stroke="currentColor" strokeWidth="1.5" /><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>
        <h2 id="login-heading">Selamat datang lagi.</h2>
        <p>Masuk dan lanjutkan eksperimenmu.</p>
      </div>
      <form onSubmit={submit} aria-labelledby="login-heading" aria-describedby="login-help" aria-busy={busy}>
        <div className="admin-login__field">
          <label htmlFor="identifier">Email atau username</label>
          <input id="identifier" name="identifier" className="input" type="text" autoComplete="username" autoCapitalize="none" spellCheck={false} required maxLength={254} placeholder="Masukkan email atau username" value={identifier} disabled={busy} aria-invalid={Boolean(error)} aria-describedby={error ? "login-error" : undefined} onChange={(event) => { setIdentifier(event.target.value); setError(null); }} />
        </div>
        <div className="admin-login__field">
          <label htmlFor="password">Password</label>
          <div className="admin-login__password">
            <input id="password" name="password" className="input" type={visible ? "text" : "password"} autoComplete="current-password" required maxLength={128} placeholder="Masukkan password" value={password} disabled={busy} aria-invalid={Boolean(error)} aria-describedby={error ? "login-error" : undefined} onChange={(event) => { setPassword(event.target.value); setError(null); }} />
            <button type="button" className="admin-login__reveal" aria-label={visible ? "Sembunyikan password" : "Lihat password"} aria-controls="password" aria-pressed={visible} disabled={busy} onClick={() => setVisible(!visible)}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" stroke="currentColor" strokeWidth="1.5" /><circle cx="12" cy="12" r="3" stroke="currentColor" strokeWidth="1.5" />{visible ? <path d="m4 3 16 18" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /> : null}</svg>
            </button>
          </div>
        </div>
        {gated ? <HumanVerification key={attempt} siteKey={siteKey} action="admin_login" onToken={setToken} /> : null}
        <div className="admin-login__feedback">{error ? <p id="login-error" role="alert">{error}</p> : null}</div>
        <button type="submit" className="key key--primary admin-login__submit" disabled={busy || !ready}>{busy ? "Memeriksa…" : "Masuk"}</button>
        <p id="login-help" className="admin-login__help">
          Belum punya akun? <Link href={next ? `/register?next=${encodeURIComponent(next)}` : "/register"}>Daftar gratis</Link>
        </p>
      </form>
      <Link className="admin-login__back" href="/">Kembali ke beranda</Link>
    </section>
  );
}
