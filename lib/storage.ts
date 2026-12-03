const BUCKET = process.env.SUPABASE_STORAGE_BUCKET ?? "scrapers";

export const storageEnabled = Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);

export async function uploadScraperSource(path: string, source: string): Promise<void> {
  const base = (process.env.SUPABASE_URL ?? "").replace(/\/+$/, "");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
  const response = await fetch(`${base}/storage/v1/object/${BUCKET}/${path}`, {
    method: "POST",
    headers: {
      apikey: key,
      authorization: `Bearer ${key}`,
      "content-type": "text/javascript",
      "cache-control": "no-store",
      "x-upsert": "true",
    },
    body: source,
  });
  if (!response.ok) {
    throw new Error(`Storage upload failed with ${response.status}: ${(await response.text()).slice(0, 200)}`);
  }
}

export async function deleteScraperSource(path: string): Promise<void> {
  const base = (process.env.SUPABASE_URL ?? "").replace(/\/+$/, "");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
  await fetch(`${base}/storage/v1/object/${BUCKET}/${path}`, {
    method: "DELETE",
    headers: { apikey: key, authorization: `Bearer ${key}` },
  });
}
