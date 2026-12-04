"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { EndpointAccess, KeyView, PublicUser, QuotaSnapshot } from "@/lib/accounts/types";
import { saveVaultKey } from "@/components/docs/key-vault";

interface AdminUser extends PublicUser {
  key_summary: { total: number; premium: number; active: number };
  quota: QuotaSnapshot | null;
}

interface AdminKey extends KeyView {
  owner_username?: string | null;
  owner_email?: string | null;
}

interface AdminEndpoint {
  id: string;
  name: string;
  path: string;
  category: string;
  method: string;
  config: { access: EndpointAccess; enabled: boolean; daily_limit: number | null; updated_at: string; description?: string | null; doc_category?: string | null };
}

const EXPIRY_OPTIONS: { value: string; label: string }[] = [
  { value: "1", label: "1 hari" },
  { value: "7", label: "7 hari" },
  { value: "30", label: "30 hari" },
  { value: "90", label: "90 hari" },
  { value: "180", label: "180 hari" },
  { value: "365", label: "365 hari" },
  { value: "custom", label: "Tanggal khusus" },
  { value: "lifetime", label: "Lifetime" },
];

const QUOTA_OPTIONS: { value: string; label: string }[] = [
  { value: "100", label: "100 / hari" },
  { value: "500", label: "500 / hari" },
  { value: "1000", label: "1.000 / hari" },
  { value: "5000", label: "5.000 / hari" },
  { value: "custom", label: "Custom" },
  { value: "unlimited", label: "Unlimited" },
];

function when(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" }) : "—";
}

function Badge({ tone, children }: { tone: string; children: React.ReactNode }) {
  return <span className={`badge badge--${tone}`}>{children}</span>;
}

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init,
    headers: { "content-type": "application/json", ...(init?.headers ?? {}) },
    cache: "no-store",
  });
  const body = (await response.json().catch(() => ({}))) as T & { ok?: boolean; error?: string };
  if (!response.ok || body.ok !== true) throw new Error(body.error ?? "Permintaan gagal.");
  return body;
}

/* ------------------------------------------------------------------ users */

export function UsersPanel() {
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [detail, setDetail] = useState<{ keys: AdminKey[]; whitelist: { enabled: boolean; ips: string[] } } | null>(null);

  const load = useCallback(async () => {
    try {
      const body = await api<{ users: AdminUser[] }>(`/api/admin/users?q=${encodeURIComponent(query)}`);
      setUsers(body.users);
      setError(null);
    } catch (problem) {
      setError((problem as Error).message);
    }
  }, [query]);

  useEffect(() => {
    void load();
  }, [load]);

  async function act(path: string, init: RequestInit, success: string) {
    try {
      await api(path, init);
      setMessage(success);
      setError(null);
      await load();
      if (expanded) await openDetail(expanded);
    } catch (problem) {
      setError((problem as Error).message);
    }
  }

  async function openDetail(id: string) {
    setExpanded(id);
    try {
      const body = await api<{ keys: AdminKey[]; whitelist: { enabled: boolean; ips: string[] } }>("/api/admin/users", {
        method: "POST",
        body: JSON.stringify({ userId: id }),
      });
      setDetail({ keys: body.keys, whitelist: body.whitelist });
    } catch {
      setDetail(null);
    }
  }

  return (
    <div>
      {message ? <p className="notice">{message}</p> : null}
      {error ? <p className="notice notice--error">{error}</p> : null}
      <div className="admin-toolbar">
        <input className="input" placeholder="Cari username atau email" value={query} onChange={(event) => setQuery(event.target.value)} />
        <button type="button" className="key key--ghost" onClick={() => void load()}>Muat ulang</button>
      </div>
      <p className="small admin-role-legend">
        Free: endpoint gratis saja. Premium: semua endpoint premium terbuka. Admin: kelola user, key, dan endpoint.
      </p>

      <div className="admin-scraper-table">
        <table className="table">
          <thead>
            <tr>
              <th>User</th>
              <th>Role</th>
              <th>Status</th>
              <th>Kuota</th>
              <th>Key</th>
              <th>Terdaftar</th>
              <th>Aksi</th>
            </tr>
          </thead>
          <tbody>
            {users.map((user) => (
              <tr key={user.id}>
                <td>
                  <strong>{user.username}</strong>
                  <p className="small">{user.email}</p>
                  <p className="small mono">{user.id}</p>
                </td>
                <td>
                  <select
                    className="select"
                    value={user.role}
                    aria-label={`Role ${user.username}`}
                    onChange={(event) => {
                      const role = event.target.value;
                      if (role === user.role) return;
                      void act(`/api/admin/users/${user.id}`, { method: "PATCH", body: JSON.stringify({ role }) }, `Role ${user.username} jadi ${role}.`);
                    }}
                  >
                    <option value="free">Free</option>
                    <option value="premium">Premium</option>
                    <option value="admin">Admin</option>
                  </select>
                </td>
                <td><Badge tone={user.status === "active" ? "active" : "revoked"}>{user.status}</Badge></td>
                <td>
                  <p>{user.quota_limit === null ? "Unlimited" : `${user.quota_limit}/hari`}</p>
                  <p className="small">terpakai {user.quota?.used ?? 0}</p>
                  <select
                    className="select"
                    value=""
                    onChange={(event) => {
                      const value = event.target.value;
                      if (!value) return;
                      let quota: string | number = value;
                      if (value === "custom") {
                        const input = window.prompt("Kuota harian (angka)", String(user.quota_limit ?? 100));
                        if (!input) return;
                        quota = Number(input);
                      }
                      void act(`/api/admin/users/${user.id}`, { method: "PATCH", body: JSON.stringify({ quota }) }, `Kuota ${user.username} diperbarui.`);
                    }}
                  >
                    <option value="">Ubah kuota…</option>
                    {QUOTA_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                  </select>
                </td>
                <td>
                  <p>{user.key_summary.total} total</p>
                  <p className="small">{user.key_summary.premium} premium · {user.key_summary.active} aktif</p>
                </td>
                <td className="small">{when(user.created_at)}</td>
                <td>
                  <div className="admin-stack">
                    <button type="button" className="copy" onClick={() => void openDetail(user.id)}>
                      {expanded === user.id ? "Tutup" : "Detail"}
                    </button>
                    <button
                      type="button"
                      className="copy"
                      onClick={() => void act(`/api/admin/users/${user.id}`, { method: "PATCH", body: JSON.stringify({ status: user.status === "active" ? "disabled" : "active" }) }, `Status ${user.username} diubah.`)}
                    >
                      {user.status === "active" ? "Nonaktifkan" : "Aktifkan"}
                    </button>
                    <button
                      type="button"
                      className="copy admin-delete-action"
                      onClick={() => {
                        if (!window.confirm(`Hapus akun ${user.username} beserta semua API key-nya?`)) return;
                        void act(`/api/admin/users/${user.id}`, { method: "DELETE" }, `Akun ${user.username} dihapus.`);
                      }}
                    >
                      Hapus
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {users.length === 0 ? <tr><td colSpan={7} className="small">Belum ada user terdaftar.</td></tr> : null}
          </tbody>
        </table>
      </div>

      {expanded && detail ? (
        <div className="notice">
          <p><strong>Detail user</strong></p>
          <p className="small">Whitelist: {detail.whitelist.enabled ? "aktif" : "nonaktif"} · {detail.whitelist.ips.join(", ") || "belum ada IP"}</p>
          <table className="table">
            <thead><tr><th>Key</th><th>Type</th><th>Status</th><th>Dibuat</th><th>Expiry</th><th>Last used</th></tr></thead>
            <tbody>
              {detail.keys.map((key) => (
                <tr key={key.id}>
                  <td>{key.name}<p className="small mono">{key.masked}</p></td>
                  <td><Badge tone={key.type === "premium" ? "premium" : "free"}>{key.type}</Badge></td>
                  <td><Badge tone={key.derived_status === "active" ? "active" : key.derived_status === "expired" ? "expired" : "revoked"}>{key.derived_status}</Badge></td>
                  <td className="small">{when(key.created_at)}</td>
                  <td className="small">{key.expires_at ? when(key.expires_at) : "Lifetime"}</td>
                  <td className="small">{when(key.last_used_at)}</td>
                </tr>
              ))}
              {detail.keys.length === 0 ? <tr><td colSpan={6} className="small">User ini belum punya API key.</td></tr> : null}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------------- keys */

export function KeysPanel({ premiumOnly = false }: { premiumOnly?: boolean }) {
  const [keys, setKeys] = useState<AdminKey[]>([]);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [issued, setIssued] = useState<{ name: string; secret: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [expiry, setExpiry] = useState("30");

  const load = useCallback(async () => {
    try {
      const [keyBody, userBody] = await Promise.all([api<{ keys: AdminKey[] }>("/api/admin/keys"), api<{ users: AdminUser[] }>("/api/admin/users")]);
      setKeys(keyBody.keys);
      setUsers(userBody.users);
      setError(null);
    } catch (problem) {
      setError((problem as Error).message);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const visible = useMemo(() => (premiumOnly ? keys.filter((key) => key.type === "premium") : keys), [keys, premiumOnly]);

  async function act(path: string, init: RequestInit, success: string) {
    setBusy(true);
    try {
      const body = await api<{ key?: string; record?: AdminKey }>(path, init);
      setMessage(success);
      setError(null);
      if (typeof body.key === "string" && body.record) {
        setIssued({ name: body.record.name, secret: body.key });
        saveVaultKey({ id: body.record.id, name: body.record.name, type: body.record.type, secret: body.key });
      }
      await load();
      return body;
    } catch (problem) {
      setError((problem as Error).message);
      return null;
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      {message ? <p className="notice">{message}</p> : null}
      {error ? <p className="notice notice--error">{error}</p> : null}
      {issued ? (
        <div className="notice">
          <p>Secret untuk <strong>{issued.name}</strong> — tampil sekali:</p>
          <p className="mono" style={{ overflowWrap: "anywhere" }}>{issued.secret}</p>
          <button type="button" className="copy" onClick={() => void navigator.clipboard?.writeText(issued.secret)}>Salin</button>
          <button type="button" className="copy" onClick={() => setIssued(null)}>Tutup</button>
        </div>
      ) : null}

      <form
        className="admin-generator"
        onSubmit={async (event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          await act(
            "/api/admin/keys",
            {
              method: "POST",
              body: JSON.stringify({
                userId: form.get("userId"),
                name: form.get("name"),
                customKey: form.get("customKey"),
                type: form.get("type"),
                expiresIn: form.get("expiresIn"),
                expiresAt: form.get("expiresAt"),
                rateLimit: Number(form.get("rateLimit")) || undefined,
              }),
            },
            "API key dibuat."
          );
          (event.target as HTMLFormElement).reset();
          setExpiry("30");
        }}
      >
        <p className="label">Generate API key</p>
        <div className="admin-generator__grid">
          <div>
            <label className="field-label" htmlFor="gen-user">User tujuan</label>
            <select id="gen-user" name="userId" className="select" required defaultValue="">
              <option value="" disabled>Pilih user</option>
              <option value="owner">Owner (key legacy, tanpa akun)</option>
              {users.map((user) => <option key={user.id} value={user.id}>{user.username} · {user.email}</option>)}
            </select>
          </div>
          <div>
            <label className="field-label" htmlFor="gen-name">Nama key</label>
            <input id="gen-name" name="name" className="input" placeholder="bot-whatsapp" required maxLength={60} />
          </div>
          <div>
            <label className="field-label" htmlFor="gen-custom">Key custom (opsional)</label>
            <input id="gen-custom" name="customKey" className="input" placeholder="aomix_botku" maxLength={46} />
          </div>
          <div>
            <label className="field-label" htmlFor="gen-type">Tipe akses</label>
            <select id="gen-type" name="type" className="select" defaultValue="premium">
              <option value="free">Free — endpoint Free saja</option>
              <option value="premium">Premium — Free + Premium</option>
            </select>
          </div>
          <div>
            <label className="field-label" htmlFor="gen-expiry">Masa berlaku</label>
            <select id="gen-expiry" name="expiresIn" className="select" value={expiry} onChange={(event) => setExpiry(event.target.value)}>
              {EXPIRY_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </div>
          {expiry === "custom" ? (
            <div>
              <label className="field-label" htmlFor="gen-date">Tanggal kedaluwarsa</label>
              <input id="gen-date" name="expiresAt" type="datetime-local" className="input" required />
            </div>
          ) : null}
          <div>
            <label className="field-label" htmlFor="gen-rate">Limit / menit</label>
            <input id="gen-rate" name="rateLimit" type="number" min={10} max={6000} defaultValue={240} className="input" />
          </div>
        </div>
        <button type="submit" className="key key--primary" disabled={busy}>Generate key</button>
        <p className="small">Premium hanya terbit dari sini. User tidak punya jalur untuk mengubah tipe key sendiri. Kosongkan key custom untuk secret acak aomix_; key custom juga bisa dibuat sendiri oleh akun Premium dan admin.</p>
      </form>

      <div className="admin-scraper-table">
        <table className="table">
          <thead>
            <tr>
              <th>Owner</th>
              <th>Key</th>
              <th>Type</th>
              <th>Status</th>
              <th>Dibuat</th>
              <th>Expiry</th>
              <th>Last used</th>
              <th>Aksi</th>
            </tr>
          </thead>
          <tbody>
            {visible.map((key) => (
              <tr key={key.id}>
                <td>
                  {key.owner_username ?? "—"}
                  {key.owner_email ? <p className="small">{key.owner_email}</p> : null}
                </td>
                <td>{key.name}<p className="small mono">{key.masked}</p></td>
                <td><Badge tone={key.type === "premium" ? "premium" : "free"}>{key.type}</Badge></td>
                <td><Badge tone={key.derived_status === "active" ? "active" : key.derived_status === "expired" ? "expired" : "revoked"}>{key.derived_status}</Badge></td>
                <td className="small">{when(key.created_at)}</td>
                <td className="small">{key.expires_at ? when(key.expires_at) : "Lifetime"}</td>
                <td className="small">{when(key.last_used_at)}</td>
                <td>
                  <div className="admin-stack">
                    <button type="button" className="copy" disabled={busy} onClick={() => void act(`/api/admin/keys/${key.id}`, { method: "POST" }, "Key diregenerasi.")}>Regenerate</button>
                    <button
                      type="button"
                      className="copy"
                      disabled={busy}
                      onClick={() => void act(`/api/admin/keys/${key.id}`, { method: "PATCH", body: JSON.stringify({ expiresIn: 30 }) }, "Masa aktif diperpanjang 30 hari.")}
                    >
                      +30 hari
                    </button>
                    <button
                      type="button"
                      className="copy"
                      disabled={busy}
                      onClick={() => void act(`/api/admin/keys/${key.id}`, { method: "PATCH", body: JSON.stringify({ type: key.type === "premium" ? "free" : "premium" }) }, "Tipe key diubah.")}
                    >
                      {key.type === "premium" ? "Jadikan Free" : "Jadikan Premium"}
                    </button>
                    {key.derived_status !== "revoked" ? (
                      <button type="button" className="copy admin-delete-action" disabled={busy} onClick={() => void act(`/api/admin/keys/${key.id}`, { method: "DELETE" }, "Key dicabut.")}>Revoke</button>
                    ) : null}
                  </div>
                </td>
              </tr>
            ))}
            {visible.length === 0 ? <tr><td colSpan={8} className="small">{premiumOnly ? "Belum ada Premium key." : "Belum ada key."}</td></tr> : null}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------- endpoints */

const ACCESS_TONE: Record<EndpointAccess, string> = { free: "free", premium: "premium", limited: "limited", disabled: "disabled" };

export function EndpointsPanel() {
  const [endpoints, setEndpoints] = useState<AdminEndpoint[]>([]);
  const [categories, setCategories] = useState<{ key: string; title: string }[]>([]);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const [accessFilter, setAccessFilter] = useState("all");
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const body = await api<{ endpoints: AdminEndpoint[]; categories: { key: string; title: string }[] }>("/api/admin/endpoints");
      setEndpoints(body.endpoints);
      setCategories(body.categories);
      setError(null);
    } catch (problem) {
      setError((problem as Error).message);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function patch(body: Record<string, unknown>, success: string) {
    setBusy(true);
    try {
      await api("/api/admin/endpoints", { method: "PATCH", body: JSON.stringify(body) });
      setMessage(success);
      setError(null);
      await load();
    } catch (problem) {
      setError((problem as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    return endpoints.filter((endpoint) => {
      if (category !== "all" && endpoint.category !== category) return false;
      if (accessFilter !== "all" && endpoint.config.access !== accessFilter) return false;
      if (!term) return true;
      return `${endpoint.name} ${endpoint.path} ${endpoint.id}`.toLowerCase().includes(term);
    });
  }, [endpoints, query, category, accessFilter]);

  const counts = useMemo(() => {
    const map: Record<string, number> = { free: 0, premium: 0, limited: 0, disabled: 0 };
    for (const endpoint of endpoints) map[endpoint.config.access] = (map[endpoint.config.access] ?? 0) + 1;
    return map;
  }, [endpoints]);

  return (
    <div>
      {message ? <p className="notice">{message}</p> : null}
      {error ? <p className="notice notice--error">{error}</p> : null}

      <div className="admin-counts">
        <span><Badge tone="free">free</Badge> {counts.free}</span>
        <span><Badge tone="premium">premium</Badge> {counts.premium}</span>
        <span><Badge tone="limited">limited</Badge> {counts.limited}</span>
        <span><Badge tone="disabled">disabled</Badge> {counts.disabled}</span>
      </div>

      <div className="admin-generator">
        <p className="label">Update per kategori</p>
        <div className="admin-generator__grid">
          <div>
            <label className="field-label" htmlFor="bulk-category">Kategori</label>
            <select id="bulk-category" className="select" value={category} onChange={(event) => setCategory(event.target.value)}>
              <option value="all">Semua kategori (filter)</option>
              {categories.map((item) => <option key={item.key} value={item.key}>{item.title}</option>)}
            </select>
          </div>
          <div>
            <label className="field-label" htmlFor="bulk-access">Access untuk kategori</label>
            <select id="bulk-access" className="select" defaultValue="free">
              <option value="free">Free</option>
              <option value="premium">Premium</option>
              <option value="limited">Limited</option>
              <option value="disabled">Disabled</option>
            </select>
          </div>
          <div style={{ alignSelf: "end" }}>
            <button
              type="button"
              className="key key--primary"
              disabled={busy || category === "all"}
              onClick={() => {
                const select = document.getElementById("bulk-access") as HTMLSelectElement | null;
                if (!select) return;
                if (!window.confirm(`Ubah semua endpoint di kategori ${category} menjadi ${select.value}?`)) return;
                void patch({ category, access: select.value }, `Kategori ${category} diperbarui.`);
              }}
            >
              Terapkan ke kategori
            </button>
          </div>
        </div>
      </div>

      <div className="admin-toolbar">
        <input className="input" placeholder="Cari nama atau path" value={query} onChange={(event) => setQuery(event.target.value)} />
        <select className="select" value={accessFilter} onChange={(event) => setAccessFilter(event.target.value)}>
          <option value="all">Semua access</option>
          <option value="free">Free</option>
          <option value="premium">Premium</option>
          <option value="limited">Limited</option>
          <option value="disabled">Disabled</option>
        </select>
        <span className="small">{filtered.length} endpoint</span>
      </div>

      <div className="admin-scraper-table">
        <table className="table">
          <thead>
            <tr><th>Endpoint</th><th>Kategori dokumentasi</th><th>Access</th><th>Batas/hari</th><th>Status</th><th>Deskripsi</th><th>Diubah</th></tr>
          </thead>
          <tbody>
            {filtered.slice(0, 300).map((endpoint) => (
              <tr key={endpoint.id}>
                <td>
                  <strong style={{ textTransform: "capitalize" }}>{endpoint.name}</strong>
                  <p className="small mono">{endpoint.path}</p>
                </td>
                <td>
                  <select
                    className="select"
                    value={endpoint.config.doc_category ?? endpoint.category}
                    disabled={busy}
                    onChange={(event) => void patch({ id: endpoint.id, doc_category: event.target.value }, "Kategori dokumentasi diperbarui.")}
                  >
                    {categories.map((item) => <option key={item.key} value={item.key}>{item.title}</option>)}
                  </select>
                </td>
                <td>
                  <select
                    className="select"
                    value={endpoint.config.access}
                    disabled={busy}
                    onChange={(event) => void patch({ id: endpoint.id, access: event.target.value }, `${endpoint.name} → ${event.target.value}.`)}
                  >
                    <option value="free">Free</option>
                    <option value="premium">Premium</option>
                    <option value="limited">Limited</option>
                    <option value="disabled">Disabled</option>
                  </select>
                  <Badge tone={ACCESS_TONE[endpoint.config.access]}>{endpoint.config.access}</Badge>
                </td>
                <td>
                  {endpoint.config.access === "limited" ? (
                    <input
                      className="input"
                      type="number"
                      min={1}
                      defaultValue={endpoint.config.daily_limit ?? 50}
                      style={{ width: 90 }}
                      onBlur={(event) => {
                        const value = Number(event.target.value);
                        if (value && value !== endpoint.config.daily_limit) void patch({ id: endpoint.id, daily_limit: value }, "Batas harian diperbarui.");
                      }}
                    />
                  ) : (
                    <span className="small">—</span>
                  )}
                </td>
                <td>
                  <label className="dash-switch" style={{ gap: 6 }}>
                    <input
                      type="checkbox"
                      checked={endpoint.config.enabled}
                      disabled={busy}
                      onChange={(event) => void patch({ id: endpoint.id, enabled: event.target.checked }, event.target.checked ? "Endpoint diaktifkan." : "Endpoint dinonaktifkan.")}
                    />
                    <span className="small">{endpoint.config.enabled ? "aktif" : "nonaktif"}</span>
                  </label>
                </td>
                <td>
                  <button
                    type="button"
                    className="copy"
                    disabled={busy}
                    onClick={() => {
                      const current = endpoint.config.description ?? "";
                      const next = window.prompt(`Deskripsi dokumentasi untuk ${endpoint.name} (kosongkan untuk memakai deskripsi katalog)`, current);
                      if (next === null) return;
                      void patch({ id: endpoint.id, description: next }, "Deskripsi diperbarui.");
                    }}
                  >
                    {endpoint.config.description ? "Ubah" : "Tambah"}
                  </button>
                  {endpoint.config.description ? <p className="small" style={{ maxWidth: 240 }}>{endpoint.config.description}</p> : null}
                </td>
                <td className="small">{endpoint.config.updated_at ? when(endpoint.config.updated_at) : "default"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {filtered.length > 300 ? <p className="small">Menampilkan 300 pertama. Persempit dengan pencarian atau kategori.</p> : null}
    </div>
  );
}

/* ------------------------------------------------------------------ audit */

export function AuditPanel() {
  const [entries, setEntries] = useState<{ action: string; detail: Record<string, unknown>; created_at: string }[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<{ entries: { action: string; detail: Record<string, unknown>; created_at: string }[] }>("/api/admin/audit?limit=200")
      .then((body) => setEntries(body.entries))
      .catch((problem) => setError((problem as Error).message));
  }, []);

  return (
    <div>
      {error ? <p className="notice notice--error">{error}</p> : null}
      <p className="small">Semua tindakan admin tercatat: pembuatan key, perubahan tipe, perpanjangan, revoke, kuota, dan akses endpoint.</p>
      <div className="admin-scraper-table">
        <table className="table">
          <thead><tr><th>Waktu</th><th>Aksi</th><th>Detail</th></tr></thead>
          <tbody>
            {entries.map((entry, index) => (
              <tr key={`${entry.created_at}-${index}`}>
                <td className="small">{when(entry.created_at)}</td>
                <td className="mono">{entry.action}</td>
                <td className="small mono" style={{ maxWidth: 520, overflowWrap: "anywhere" }}>{JSON.stringify(entry.detail)}</td>
              </tr>
            ))}
            {entries.length === 0 ? <tr><td colSpan={3} className="small">Belum ada aktivitas.</td></tr> : null}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* --------------------------------------------------------------- overview */

export function PlatformOverview({
  platform,
}: {
  platform: {
    users: number;
    activeUsers: number;
    keys: number;
    freeKeys: number;
    premiumKeys: number;
    expiredKeys: number;
    revokedKeys: number;
    requestsToday: number;
    topEndpoints: { endpoint: string; count: number }[];
  };
}) {
  return (
    <div>
      <div className="admin-grid">
        <div className="tile"><p className="label">Total users</p><p className="figure">{platform.users}</p><p className="small">{platform.activeUsers} aktif</p></div>
        <div className="tile"><p className="label">API keys</p><p className="figure">{platform.keys}</p><p className="small">{platform.freeKeys} free · {platform.premiumKeys} premium</p></div>
        <div className="tile"><p className="label">Expired keys</p><p className="figure">{platform.expiredKeys}</p><p className="small">{platform.revokedKeys} dicabut</p></div>
        <div className="tile"><p className="label">Requests hari ini</p><p className="figure">{platform.requestsToday}</p></div>
      </div>

      <h2 style={{ fontSize: "var(--text-title)", marginTop: "var(--space-2xl)" }}>Endpoint paling dipakai hari ini</h2>
      {platform.topEndpoints.length ? (
        <table className="table">
          <thead><tr><th>Endpoint</th><th>Requests</th></tr></thead>
          <tbody>
            {platform.topEndpoints.map((row) => (
              <tr key={row.endpoint}><td className="mono">{row.endpoint}</td><td>{row.count}</td></tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="small">Belum ada request hari ini.</p>
      )}
    </div>
  );
}
