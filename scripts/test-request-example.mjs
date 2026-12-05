import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { requestExample } from "../lib/request-example.ts";

const endpoint = { path: "/api/v1/ai/example", params: [{ name: "prompt" }, { name: "system" }, { name: "empty" }] };
const values = { prompt: "Aomi's $HOME `id` $(id); hello\n世界", system: 'Reply "briefly"' };
const key = "aomix_fixture_only";
// Execute against a shell function, never a real provider, to verify copied arguments survive quoting.
const argumentsFor = (curl) => {
  const result = spawnSync("sh", ["-c", `curl() { printf '%s\\0' "$@"; }; ${curl}`], { encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout.split("\0").slice(0, -1);
};
for (const method of ["GET", "POST"]) {
  const example = requestExample(endpoint, method, values, "https://vierraapi.my.id", key);
  const args = argumentsFor(example.curl);
  assert.deepEqual(args.slice(0, 2), ["-X", method]);
  const url = new URL(args[2]);
  assert.equal(url.origin, "https://vierraapi.my.id");
  assert.equal(url.pathname, endpoint.path);
  assert(!url.href.includes(key), "cURL keeps its key in a header");
  const copied = new URL(example.shareUrl);
  assert.equal(copied.origin, url.origin);
  assert.equal(copied.searchParams.get("apikey"), key);
  assert(args.includes(`Authorization: Bearer ${key}`));
  if (method === "GET") {
    assert.equal(url.searchParams.get("prompt"), values.prompt);
    assert.equal(url.searchParams.get("system"), values.system);
    assert(!url.searchParams.has("empty"));
    assert(!args.includes("--data-raw"));
  } else {
    assert.equal(url.search, "");
    assert(args.includes("Content-Type: application/json"));
    assert.deepEqual(JSON.parse(args[args.indexOf("--data-raw") + 1]), values);
  }
}
assert(argumentsFor(requestExample(endpoint, "GET", {}, "https://example.test", "").curl).includes("Authorization: Bearer YOUR_API_KEY"));
console.log("Request examples passed: complete URLs, GET query, POST JSON, actual key headers, guest placeholder, and shell-safe Unicode/quotes without executing user text.");

const special = requestExample(endpoint, "GET", values, "https://example.test", "Vi&?/#%'\"+");
assert.equal(new URL(special.shareUrl).searchParams.get("apikey"), "Vi&?/#%'\"+");
assert.equal(new URL(special.shareUrl).searchParams.get("prompt"), values.prompt);
