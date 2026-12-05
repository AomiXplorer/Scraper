"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import type { KeyView, PublicUser, QuotaSnapshot } from "@/lib/accounts/types";
import { readVault, saveVaultKey, removeVaultKey } from "@/components/docs/key-vault";

interface MeResponse {
  ok: boolean;
  user: PublicUser | null;
  quota?: QuotaSnapshot;
  keys?: KeyView[];
  whitelist?: { enabled: boolean; ips: string[] };
  isAdmin?: boolean;
}

function formatDate(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "—";
  return date.toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" });
}

function TypeBadge({ type }: { type: string }) {
  return <span className={`badge badge--${type === "premium" ? "premium" : "free"}`}>{type}</span>;
}

function StatusBadge({ status }: { status: string }) {
  const tone = status === "active" ? "active" : status === "expired" ? "expired" : "revoked";
  return <span className={`badge badge--${tone} badge--dot`}>{status}</span>;
}

export function AccountDashboard({ initial }: { initial: MeResponse }) {
  const [me, setMe] = useState<MeResponse>(initial);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [issued, setIssued] = useState<{ name: string; secret: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [customKey, setCustomKey] = useState("");
  const [newIp, setNewIp] = useState("");
  const [vaultIds, setVaultIds] = useState<string[]>([]);

  // Choosing the key body is reserved for Premium and admin accounts; the server enforces it too.
  // Compared inline so this client component keeps importing types only, never server modules.
  const canCustom = me.user?.role === "premium" || me.user?.role === "admin";
  const refreshVault = useCallback(() => setVaultIds(readVault().map((entry) => entry.id)), []);
  useEffect(() => {
    refreshVault();
  }, [refreshVault]);

  const reload = useCallback(async () => {
    const response = await fetch("/api/auth/me", { cache: "no-store" });
    const body = (await response.json()) as MeResponse;
    if (body.ok) setMe(body);
  }, []);

  async function call(path: string, init: RequestInit, success: string): Promise<Record<string, unknown> | null> {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const response = await fetch(path, { ...init, headers: { "content-type": "application/json", ...(init.headers ?? {}) } });
      const body = (await response.json().catch(() => ({}))) as Record<string, unknown>;
      if (!response.ok || body.ok !== true) {
        setError(typeof body.error === "string" ? body.error : "Permintaan gagal.");
        return null;
      }
      setMessage(success);
      await reload();
      return body;
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Tidak bisa menghubungi server.");
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function createKey() {
    const custom = canCustom ? customKey : "";
    if (canCustom && !custom) { setError("Isi API key custom yang ingin kamu pakai."); return; }
    const body = await call(editingKey ? `/api/account/keys/${editingKey}` : "/api/account/keys", { method: "POST", body: JSON.stringify(custom ? { customKey: custom } : {}) }, editingKey ? "API key diperbarui. Key sebelumnya langsung tidak berlaku." : "API key dibuat.");
    if (body && typeof body.key === "string") {
      const record = body.record as KeyView;
      setIssued({ name: record.name, secret: body.key });
      saveVaultKey({ id: record.id, name: record.name, type: record.type, secret: body.key });
      refreshVault();
      setEditingKey(null);
      setCustomKey("");
    }
  }

  async function regenerate(key: KeyView) {
    const body = await call(`/api/account/keys/${key.id}`, { method: "POST" }, "API key diregenerasi. Secret lama langsung tidak berlaku.");
    if (body && typeof body.key === "string") {
      setIssued({ name: key.name, secret: body.key });
      saveVaultKey({ id: key.id, name: key.name, type: key.type, secret: body.key });
      refreshVault();
    }
  }

  const quota = me.quota;
  const used = quota?.used ?? 0;
  const limit = quota?.limit ?? null;
  const percent = limit && limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 0;

  if (!me.user) {
    return (
      <div className="dash-empty">
        <h1>Sesi berakhir</h1>
        <p>Masuk lagi untuk melihat dashboard.</p>
        <Link className="play-send" href="/login">Masuk</Link>
      </div>
    );
  }

  const user = me.user;

  return (
    <div className="dash">
      <header className="dash__head">
        <div>
          <p className="dash__eyebrow">Dashboard</p>
          <h1>Halo, {user.username}</h1>
          <p className="dash__lede">Kelola API key, pantau kuota paket dan harian, dan atur whitelist IP dari satu tempat.</p>
        </div>
        <div className="dash__actions">
          <Link className="play-ghost" href="/docs">API Docs</Link>
          {me.isAdmin ? <Link className="play-ghost" href="/admin">Admin Panel</Link> : null}
          <button
            type="button"
            className="play-ghost"
            onClick={async () => {
              await fetch("/api/auth/logout", { method: "POST" });
              window.location.href = "/docs";
            }}
          >
            Keluar
          </button>
        </div>
      </header>

      {message ? <p className="docs-notice docs-notice--ok" role="status">{message}</p> : null}
      {error ? <p className="docs-notice docs-notice--warn" role="alert">{error}</p> : null}

      <div className="dash__grid">
        <section className="docs-panel" id="profil">
          <h2>Account</h2>
          <dl className="docs-kv">
            <dt>Username</dt><dd>{user.username}</dd>
            <dt>Email</dt><dd>{user.email}</dd>
            <dt>User ID</dt><dd><code>{user.id}</code></dd>
            <dt>Role</dt><dd><span className={`badge badge--${user.role === "free" ? "free" : "premium"}`}>{user.role === "admin" ? "Admin" : user.role === "premium" ? "Premium" : "Free"}</span></dd>
            {user.billing ? <><dt>Paket</dt><dd>{user.billing.plan_id} · {user.billing.expires_at ? `hingga ${formatDate(user.billing.expires_at)}` : "Lifetime"}</dd></> : null}
            <dt>Terdaftar</dt><dd>{formatDate(user.created_at)}</dd>
            <dt>Status</dt><dd><StatusBadge status={user.status} /></dd>
          </dl>
        </section>

        <section className="docs-panel">
          <h2>API Usage</h2>
          <dl className="docs-kv">
            <dt>{quota?.period === "package" ? "Kuota total paket" : "Limit harian"}</dt><dd>{limit === null ? "Unlimited" : `${limit.toLocaleString("id-ID")} request`}</dd>
            <dt>Terpakai</dt><dd>{used.toLocaleString("id-ID")}</dd>
            <dt>Sisa</dt><dd>{quota?.remaining === null ? "Unlimited" : (quota?.remaining ?? 0).toLocaleString("id-ID")}</dd>
            <dt>{quota?.period === "package" ? "Masa aktif" : "Reset"}</dt><dd>{quota?.period === "package" && !quota.reset_at ? "Lifetime" : `${formatDate(quota?.reset_at)} (UTC)`}</dd>
          </dl>
          <div className="dash-meter" role="img" aria-label={`Kuota terpakai ${percent}%`}>
            <span style={{ width: limit === null ? "0%" : `${percent}%` }} data-full={percent >= 100 || undefined} />
          </div>
          <p className="play-hint">
            {quota?.period === "package" ? "Kuota paket dipakai bersama seluruh API key dan tidak direset setiap hari. Paket baru bisa dibeli setelah kuota habis atau masa aktif selesai." : "Kuota berlaku untuk seluruh API key di akun ini. Menambah key tidak menambah kuota. Reset mengikuti UTC."}
          </p>
        </section>
      </div>

      <section className="docs-panel" style={{ marginTop: 18 }}>
        <div className="dash__sectionhead">
          <h2>API Key Management</h2>
          <span className="play-hint">{me.keys?.length ?? 0} key</span>
        </div>

        <div className="dash-keyform">
          {canCustom ? (
            <div className="play-field">
              <label htmlFor="new-key-custom">API key custom</label>
              <input
                id="new-key-custom"
                value={customKey}
                onChange={(event) => setCustomKey(event.target.value)}
                placeholder="Vierraachans"
                minLength={1}
                maxLength={128}
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
              />
            </div>
          ) : null}
          <button type="button" className="play-send" onClick={() => void createKey()} disabled={busy}>
            {editingKey ? "Simpan API key" : canCustom ? "Buat custom API key" : "Generate API key Free"}
          </button>
          {editingKey ? <button type="button" className="play-ghost" onClick={() => { setEditingKey(null); setCustomKey(""); }}>Batal</button> : null}
        </div>
        <p className="play-hint">
          {canCustom
            ? "Tentukan API key utuhmu: 1–128 karakter, huruf besar/kecil, angka, atau simbol tanpa spasi. Tidak ada awalan wajib. Contoh: Vierraachans."
            : "Saat daftar, API key Free dibuat otomatis dengan awalan aomix_. Kamu juga bisa membuat key acak tambahan. Custom API key tersedia untuk Premium dan admin."}
        </p>

        {issued ? (
          <div className="dash-secret" role="status">
            <div>
              <strong>API key kamu</strong>
              <p>Simpan sekarang. Secret tidak bisa dilihat lagi setelah halaman ini ditutup.</p>
            </div>
            <code>{issued.secret}</code>
            <button type="button" className="play-ghost" onClick={() => void navigator.clipboard?.writeText(issued.secret)}>Salin</button>
            <button type="button" className="play-ghost" onClick={() => setIssued(null)}>Tutup</button>
          </div>
        ) : null}

        <div className="dash-tablewrap">
          <table className="dash-table">
            <thead>
              <tr>
                <th>Key</th>
                <th>Type</th>
                <th>Status</th>
                <th>Dibuat</th>
                <th>Kedaluwarsa</th>
                <th>Terakhir dipakai</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {(me.keys ?? []).map((key) => (
                <tr key={key.id}>
                  <td><code>{key.masked}</code></td>
                  <td><TypeBadge type={canCustom ? "premium" : key.type} /></td>
                  <td><StatusBadge status={key.derived_status} /></td>
                  <td className="dash-muted">{formatDate(key.created_at)}</td>
                  <td className="dash-muted">{key.expires_at ? formatDate(key.expires_at) : "Lifetime"}</td>
                  <td className="dash-muted">{key.last_used_at ? formatDate(key.last_used_at) : "Belum"}</td>
                  <td>
                    <div className="dash-rowactions">
                      {vaultIds.includes(key.id) ? (
                        <button
                          type="button"
                          className="docs-card__copy"
                          onClick={() => {
                            const entry = readVault().find((item) => item.id === key.id);
                            if (entry) void navigator.clipboard?.writeText(entry.secret);
                          }}
                        >
                          Copy
                        </button>
                      ) : null}
                      {key.derived_status !== "revoked" ? (
                        <>
                          {canCustom ? <button type="button" className="docs-card__copy" disabled={busy} onClick={() => { setEditingKey(key.id); setCustomKey(""); document.getElementById("new-key-custom")?.focus(); }}>Ubah key</button> : null}
                          <button type="button" className="docs-card__copy" disabled={busy} onClick={() => void regenerate(key)}>
                            Regenerate
                          </button>
                          <button
                            type="button"
                            className="docs-card__copy"
                            disabled={busy}
                            onClick={async () => {
                              const body = await call(`/api/account/keys/${key.id}`, { method: "DELETE" }, "API key dicabut.");
                              if (body) {
                                removeVaultKey(key.id);
                                refreshVault();
                              }
                            }}
                          >
                            Revoke
                          </button>
                        </>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))}
              {(me.keys?.length ?? 0) === 0 ? (
                <tr><td colSpan={7} className="dash-muted">Belum ada API key. Buat satu di atas untuk mulai memakai API.</td></tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>

      <section className="docs-panel" style={{ marginTop: 18 }}>
        <div className="dash__sectionhead">
          <h2>IP Whitelist</h2>
          <label className="dash-switch">
            <input
              type="checkbox"
              checked={me.whitelist?.enabled ?? false}
              disabled={busy}
              onChange={(event) => void call("/api/account/whitelist", { method: "POST", body: JSON.stringify({ enabled: event.target.checked }) }, event.target.checked ? "Whitelist aktif." : "Whitelist dimatikan.")}
            />
            <span>Aktifkan whitelist</span>
          </label>
        </div>
        <p className="play-hint">
          Kalau aktif, hanya IP di daftar ini yang bisa memakai API key milikmu. IP dibaca dari header proxy yang tepercaya,
          jadi tidak bisa dipalsukan lewat header biasa.
        </p>
        <div className="dash-keyform">
          <div className="play-field">
            <label htmlFor="new-ip">Tambah IPv4 atau IPv6</label>
            <input id="new-ip" value={newIp} onChange={(event) => setNewIp(event.target.value)} placeholder="103.28.14.7" maxLength={45} />
          </div>
          <button
            type="button"
            className="play-ghost"
            disabled={busy}
            onClick={async () => {
              const body = await call("/api/account/whitelist", { method: "POST", body: JSON.stringify({ ip: newIp.trim() }) }, "IP ditambahkan.");
              if (body) setNewIp("");
            }}
          >
            Tambah IP
          </button>
        </div>
        <ul className="dash-iplist">
          {(me.whitelist?.ips ?? []).map((ip) => (
            <li key={ip}>
              <code>{ip}</code>
              <button
                type="button"
                className="docs-card__copy"
                disabled={busy}
                onClick={() => void call(`/api/account/whitelist?ip=${encodeURIComponent(ip)}`, { method: "DELETE" }, "IP dihapus.")}
              >
                Hapus
              </button>
            </li>
          ))}
          {(me.whitelist?.ips ?? []).length === 0 ? <li className="dash-muted">Belum ada IP. Whitelist tidak bisa diaktifkan sebelum daftar terisi.</li> : null}
        </ul>
      </section>
    </div>
  );
}
