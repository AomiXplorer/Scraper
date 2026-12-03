"use client";

import { useState } from "react";

export function AdminLogin({ configured }: { configured: boolean }) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const body = (await response.json()) as { ok: boolean; error?: string };
      if (!body.ok) {
        setError(body.error ?? "Sign in failed");
        return;
      }
      window.location.reload();
    } catch (problem) {
      setError((problem as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (!configured) {
    return (
      <div className="notice notice--error">
        Admin is not configured on this deployment. Set <code>ADMIN_PASSWORD</code> and{" "}
        <code>ADMIN_SESSION_SECRET</code> in the environment, then redeploy.
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="panel stack" style={{ maxWidth: 420 }}>
      <div>
        <label className="field-label" htmlFor="password">
          Admin password
        </label>
        <input
          id="password"
          className="input"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
      </div>
      {error ? <p className="notice notice--error">{error}</p> : null}
      <div>
        <button type="submit" className="key key--primary" disabled={busy || !password}>
          {busy ? "Checking" : "Sign in"}
        </button>
      </div>
      <p className="small">The session is an httpOnly cookie signed with the deployment secret, valid for 12 hours.</p>
    </form>
  );
}
