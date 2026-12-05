"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { saveVaultKey } from "@/components/docs/key-vault";
import type { KeyView } from "@/lib/accounts/types";
import { useState } from "react";

export function AuthForm({ mode, next }: { mode: "login" | "register"; next?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [field, setField] = useState<string | null>(null);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    setField(null);
    const form = new FormData(event.currentTarget);
    const payload =
      mode === "register"
        ? { username: form.get("username"), email: form.get("email"), password: form.get("password") }
        : { identifier: form.get("identifier"), password: form.get("password") };

    try {
      const response = await fetch(`/api/auth/${mode}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = (await response.json().catch(() => ({}))) as { ok?: boolean; error?: string; field?: string; key?: string; record?: KeyView };
      if (!response.ok || !body.ok) {
        setError(body.error ?? "Permintaan gagal.");
        setField(body.field ?? null);
        return;
      }
      if (body.key && body.record) saveVaultKey({ id: body.record.id, name: body.record.name, type: body.record.type, secret: body.key });
      router.push(next && next.startsWith("/") ? next : "/dashboard");
      router.refresh();
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Tidak bisa menghubungi server.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="auth-card" onSubmit={submit} noValidate>
      <header>
        <p className="auth-card__eyebrow">{mode === "login" ? "Masuk" : "Daftar"}</p>
        <h1>{mode === "login" ? "Selamat datang kembali" : "Buat akun Aomi"}</h1>
        <p className="auth-card__lede">
          {mode === "login"
            ? "Masuk untuk mengelola API key, melihat kuota harian, dan mengatur whitelist IP."
            : "Daftar dan dapatkan API key Free otomatis. Kuota default 100 request per hari."}
        </p>
      </header>

      {error ? <p className="docs-notice docs-notice--warn" role="alert">{error}</p> : null}

      {mode === "register" ? (
        <>
          <div className="auth-field">
            <label htmlFor="username">Username</label>
            <input id="username" name="username" autoComplete="username" required minLength={3} maxLength={24} placeholder="aomi" />
            {field === "username" ? <small>3 sampai 24 karakter, huruf/angka/titik/strip.</small> : null}
          </div>
          <div className="auth-field">
            <label htmlFor="email">Email</label>
            <input id="email" name="email" type="email" autoComplete="email" required maxLength={254} placeholder="kamu@email.com" />
          </div>
        </>
      ) : (
        <div className="auth-field">
          <label htmlFor="identifier">Email atau username</label>
          <input id="identifier" name="identifier" autoComplete="username" required maxLength={254} placeholder="kamu@email.com" />
        </div>
      )}

      <div className="auth-field">
        <label htmlFor="password">Password</label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete={mode === "login" ? "current-password" : "new-password"}
          required
          minLength={8}
          maxLength={128}
          placeholder="Minimal 8 karakter"
        />
        {field === "password" ? <small>{error}</small> : null}
      </div>

      <button type="submit" className="play-send" disabled={busy} style={{ width: "100%" }}>
        {busy ? "Memproses…" : mode === "login" ? "Masuk" : "Daftar"}
      </button>

      <p className="auth-card__switch">
        {mode === "login" ? (
          <>Belum punya akun? <Link href="/register">Daftar</Link></>
        ) : (
          <>Sudah punya akun? <Link href="/login">Masuk</Link></>
        )}
      </p>
      <p className="auth-card__note">
        API Documentation tetap bisa dibaca tanpa login. API key hanya diperlukan untuk memakai endpoint yang butuh autentikasi.
      </p>
    </form>
  );
}
