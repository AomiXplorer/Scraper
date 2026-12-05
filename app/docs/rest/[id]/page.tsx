import Link from "next/link";
import { notFound } from "next/navigation";
import { CATEGORIES, getPublicEndpoints } from "@/lib/rest-api/public-catalog";
import { EndpointPlayground } from "@/components/docs/endpoint-playground";
import { RequestProvider } from "@/components/docs/request-context";
import { RequestExample } from "@/components/docs/request-example";
import { apiKeys } from "@/lib/accounts/store";
import { currentSession } from "@/lib/accounts/session";
import { derivedKeyStatus, hasPremiumRole, viewKey, type EndpointAccess } from "@/lib/accounts/types";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const endpoints = await getPublicEndpoints();
  const endpoint = endpoints.find((item) => item.id === id);
  return {
    title: endpoint ? `${endpoint.name} — Aomi REST API` : "Endpoint — Aomi REST API",
    description: endpoint?.description.slice(0, 160),
  };
}

const ACCESS_COPY: Record<EndpointAccess, { label: string; tone: string; body: string }> = {
  free: {
    label: "Free",
    tone: "free",
    body: "Wajib API key. Free API Key maupun Premium API Key sama-sama bisa memakai endpoint ini; tanpa key request dijawab 401 API_KEY_REQUIRED.",
  },
  premium: {
    label: "Premium",
    tone: "premium",
    body: "Premium Access Required — Use an active Premium API Key to access this endpoint. Key Free, key kedaluwarsa, atau key yang dicabut akan ditolak.",
  },
  limited: {
    label: "Limited",
    tone: "limited",
    body: "Endpoint ini punya batas harian khusus yang ditentukan admin. Batas dihitung per akun per hari (UTC).",
  },
  disabled: {
    label: "Nonaktif",
    tone: "disabled",
    body: "Endpoint ini sedang dinonaktifkan admin. Request akan dijawab 503 sampai diaktifkan kembali.",
  },
};

export default async function RestReference({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const endpoints = await getPublicEndpoints();
  const endpoint = endpoints.find((item) => item.id === id);
  if (!endpoint) notFound();

  const category = CATEGORIES.find((item) => item.key === endpoint.category);
  const active = await currentSession().catch(() => null);
  const keys = active ? await apiKeys.listForUser(active.user.id).catch(() => []) : [];
  const access = ACCESS_COPY[endpoint.access];
  const sampleBody = Object.fromEntries(endpoint.params.filter((param) => param.example).map((param) => [param.name, param.example]));
  const exampleResponse = JSON.stringify(
    {
      success: true,
      author: "RendyZ",
      data: "<payload dari sumber>",
      message: "Request berhasil",
      meta: { path: `/api/v1${endpoint.path.replace("/api/v1", "")}`, time_ms: 412, provider: "primary" },
    },
    null,
    2
  );

  return (
    <RequestProvider
      key={endpoint.id}
      endpoint={endpoint}
      signedIn={Boolean(active)}
      userKeys={keys.map(record => ({ id: record.id, name: record.name, type: active && hasPremiumRole(active.user.role) ? "premium" : record.type, status: derivedKeyStatus(record), masked: viewKey(record).masked }))}
    >
      <article className="docs-detail">
        <div style={{ minWidth: 0 }}>
          <nav className="aomi-docs__crumbs" aria-label="Breadcrumb">
            <Link href="/docs">Docs</Link>
            <span aria-hidden="true">/</span>
            <Link href={`/docs?category=${endpoint.category}`}>{category?.title ?? "Endpoint"}</Link>
            <span aria-hidden="true">/</span>
            <span>{endpoint.name}</span>
          </nav>

          <header>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
              <span className="badge badge--method">{endpoint.method}</span>
              <span className={`badge badge--${access.tone}`}>{access.label}</span>
              <span className={`badge ${endpoint.enabled ? "badge--active" : "badge--disabled"} badge--dot`}>{endpoint.enabled ? "Aktif" : "Nonaktif"}</span>
            </div>
            <h1 style={{ textTransform: "capitalize" }}>{endpoint.name}</h1>
            <p className="aomi-docs__lede">{endpoint.description}</p>
          </header>

          {!endpoint.configured ? (
            <p className="docs-notice" style={{ marginTop: 18 }}>
              Fitur ini menunggu koneksi sumbernya (SANKA_API_KEY belum diatur di deployment). Request bisa
              dijawab 503 PROVIDER_UNAVAILABLE sampai koneksi itu aktif.
            </p>
          ) : null}

          <RequestExample />

          <section className="docs-panel">
            <h2>Akses & autentikasi</h2>
            <p className={`docs-notice ${endpoint.access === "premium" ? "docs-notice--premium" : ""}`}>{access.body}</p>
            <p className="play-hint" style={{ marginTop: 10 }}>
              Hak akses melekat pada API key, bukan pada akun. Kalau kamu punya key Premium dan key Free, request memakai
              key Free tetap dihitung sebagai Free.
            </p>
          </section>

          <section className="docs-panel">
            <h2>Parameter</h2>
            {endpoint.params.length === 0 ? (
              <p>Endpoint ini tidak membutuhkan parameter.</p>
            ) : (
              <ul className="docs-params">
                {endpoint.params.map((param) => (
                  <li key={param.name}>
                    <div className="docs-params__head">
                      <code>{param.name}</code>
                      <span>{param.type}</span>
                      <span className={param.required ? "docs-required" : ""}>{param.required ? "wajib" : "opsional"}</span>
                    </div>
                    <p>{param.description}</p>
                    {param.example ? <p className="play-hint">Contoh: <code>{param.example}</code></p> : null}
                    {param.enum?.length ? <p className="play-hint">Pilihan: {param.enum.join(", ")}</p> : null}
                    {param.min !== undefined || param.max !== undefined ? (
                      <p className="play-hint">Batas: {param.min ?? "—"} sampai {param.max ?? "—"}</p>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </section>

          {endpoint.method === "POST" ? (
            <section className="docs-panel">
              <h2>Request body</h2>
              <p>Kirim JSON object. Nilai boleh string, angka, atau boolean.</p>
              <pre className="docs-code">{JSON.stringify(sampleBody, null, 2)}</pre>
            </section>
          ) : null}

          <section className="docs-panel">
            <h2>Contoh response</h2>
            <pre className="docs-code">{exampleResponse}</pre>
          </section>
        </div>

        <EndpointPlayground />
      </article>
    </RequestProvider>
  );
}
