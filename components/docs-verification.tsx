"use client";

import Link from "next/link";
import { useState } from "react";
import { HumanVerification } from "./human-verification";
import { docsReturnPath } from "@/lib/docs-access";

export function DocsVerification({ siteKey, returnTo = "/docs" }: { siteKey: string; returnTo?: string }) {
  const [token, setToken] = useState(""), [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  async function submit(event: React.FormEvent) {
    event.preventDefault(); if (!token || busy) return;
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/verification/docs", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token }), signal: AbortSignal.timeout(15000) });
      const result = await response.json();
      if (!response.ok || result.ok !== true) throw new Error(result.error || "Verifikasi belum berhasil.");
      window.location.replace(docsReturnPath(returnTo));
    } catch (problem) { setError(problem instanceof Error ? problem.message : "Verifikasi gagal. Coba lagi."); }
    finally { setToken(""); setAttempt(n => n + 1); setBusy(false); }
  }
  return <section className="docs-verification" aria-labelledby="docs-verification-title">
    <img src="/brand/aomi-mark.webp" width="48" height="48" alt="" />
    <p className="docs-verification__eyebrow">VIERRA & AOMI / API DOCS</p>
    <h1 id="docs-verification-title">Satu verifikasi,<br />lalu mulai eksplorasi.</h1>
    <p>Selesaikan verifikasi manusia untuk membuka dokumentasi dan mencoba API dari sini.</p>
    <form onSubmit={submit} aria-busy={busy}>
      <HumanVerification key={attempt} siteKey={siteKey} action="docs_access" onToken={setToken} />
      {error ? <p className="notice notice--error" role="alert">{error}</p> : null}
      <button className="key key--primary" type="submit" disabled={busy || !token}>{busy ? "Memverifikasi…" : "Buka API Docs"}</button>
    </form>
    <p className="docs-verification__note">Verifikasi ini hanya untuk halaman Docs. Endpoint REST API tetap menerima request dari aplikasi dan bot Node.js tanpa CAPTCHA.</p>
    <Link href="/">Kembali ke beranda</Link>
  </section>;
}
