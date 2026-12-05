import type { PublicRestEndpoint } from "./rest-api/public-catalog";

/** Quote every shell argument, including apostrophes in prompts and JSON bodies. */
export function shellQuote(value: string): string {
  return `'${value.replaceAll("'", "'\\''")}'`;
}

export function requestExample(endpoint: PublicRestEndpoint, method: string, values: Record<string, string>, origin: string, key: string) {
  const body: Record<string, string> = {};
  for (const param of endpoint.params) {
    const value = values[param.name]?.trim();
    if (value) body[param.name] = value;
  }
  const query = method === "GET" ? new URLSearchParams(body).toString() : "";
  const path = `${endpoint.path}${query ? `?${query}` : ""}`;
  const url = `${origin}${path}`;
  const lines = [
    `curl -X ${method} ${shellQuote(url)}`,
    `-H ${shellQuote("Accept: application/json")}`,
    `-H ${shellQuote(`Authorization: Bearer ${key || "YOUR_API_KEY"}`)}`,
  ];
  if (method === "POST") lines.push(`-H ${shellQuote("Content-Type: application/json")}`, `--data-raw ${shellQuote(JSON.stringify(body))}`);
  const copiedUrl = new URL(path, origin);
  copiedUrl.searchParams.set("apikey", key || "YOUR_API_KEY");
  return { body, path, shareUrl: copiedUrl.toString(), curl: lines.join(" \\\n  ") };
}
